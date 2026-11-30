import "server-only";
import { and, desc, eq, inArray, isNull, like, sql } from "drizzle-orm";
import { db } from "@/db";
import { activities, gameTrophies, games, platformAccounts, steamAccountExtra, userGames, userTrophies, syncRuns, users } from "@/db/schema";
import { cuentasSteamExtra } from "@/lib/steamExtraDatos";
import { juntarLogros } from "@/lib/juntarLogros";
import { avisoPermitido } from "@/lib/avisosPreferencias";
import { fetchLibrary as fetchPsnLibrary, fetchTrophies } from "@/lib/psn/client";
import type { AuthorizationPayload } from "psn-api";
import {
  fetchAchievements,
  fetchLibrary as fetchSteamLibrary,
  fetchStoreMetadata,
} from "@/lib/steam/client";
import { fetchAchievements as fetchXblAchievements, fetchLibrary as fetchXblLibrary } from "@/lib/xbl/client";
import * as retro from "@/lib/retro/client";
import { conClaveXbl } from "@/lib/claveXbl";

/** Juegos de RetroAchievements cuyo detalle se trae en cada sincronización (los más recientes). */
const RETRO_DETAIL_LIMIT = 15;
import {
  fetchAchievements as fetchEpicAchievements,
  fetchLibrary as fetchEpicLibrary,
  bibliotecaDesdeResumenes,
  logrosDesdeDatos,
} from "@/lib/epic/client";
import type { EpicDatosExtension } from "@/lib/epic/extensionData";
import { parseGameKey, type Game, type Platform, type Trophy } from "@/lib/types";
import { anunciarLogrosNuevos } from "@/lib/discordBot";
import { enviarTelegramSiVinculado } from "@/lib/telegram";
import { enviarPush } from "@/lib/webPush";
import { enviarPushFcm } from "@/lib/fcm";
import { avisarAmigosDePlatino, guardarAviso } from "@/lib/bandeja";
import { horasCaducidadDe } from "@/lib/syncHealth";

/**
 * Trae datos de las plataformas y los guarda.
 *
 * Todo lo que llega de fuera pasa por aquí antes de llegar a una pantalla. Las
 * páginas leen siempre de nuestra base, nunca de PSN ni de Steam — así un
 * amigo de la plataforma ve tu progreso aunque la API de turno jamás le
 * dejaría consultarlo, y así el día que queramos rachas o histórico ya
 * tenemos de dónde sacarlos.
 */

export interface SyncAccount {
  platform: Platform;
  accountId: string;
}

/**
 * En un UPSERT, el valor que traía la fila que chocó. Evita repetir a mano
 * cada columna en el `set`, que es donde se cuelan los despistes.
 */
function sqlExcluded(column: string) {
  return sql.raw(`excluded."${column}"`);
}

/** Postgres admite hasta 65535 parámetros por sentencia; troceamos de sobra. */
const CHUNK = 200;

function chunked<T>(items: T[], size = CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * Cuántos juegos de Steam traen su detalle al vincular o resincronizar.
 *
 * Steam no da el porcentaje de logros en la llamada de biblioteca: hay que
 * pedirlo juego a juego. Con 300 juegos eso son 900 peticiones, demasiado para
 * una acción de usuario. Traemos los más recientes y el resto se rellena solo
 * al abrir cada ficha.
 */
const STEAM_DETAIL_LIMIT = 40;
const STEAM_CONCURRENCY = 6;

/**
 * Lo mismo que STEAM_DETAIL_LIMIT, pero mucho más bajo: OpenXBL (xbl.io) va
 * en un nivel gratis de 150 peticiones/hora — ver la nota de riesgo en
 * lib/xbl/client.ts. Vincular una cuenta ya gasta 3 peticiones antes de
 * llegar aquí (buscar el gamertag, la biblioteca, comprobar que se puede
 * leer), y cada juego puede necesitar más de una página. 15 juegos con
 * concurrencia 2 deja margen de sobra para no agotar el cupo en una sola
 * vinculación.
 */
const XBL_DETAIL_LIMIT = 15;
const XBL_CONCURRENCY = 2;

/**
 * Epic no tiene un cupo conocido (no es una API oficial con límites
 * publicados, ver lib/epic/client.ts) — mismos números que Steam por
 * prudencia, no porque se sepa que hace falta.
 */
const EPIC_DETAIL_LIMIT = 40;
const EPIC_CONCURRENCY = 6;

/**
 * Solo se usa cuando `syncLibrary` recibe `psnAuth` (extensión de
 * navegador, ver linkPsnWithOwnToken): el token del usuario es efímero —
 * vive lo que dura esta petición y no se guarda — así que el detalle
 * juego a juego hay que traerlo YA, en la misma pasada, o no se podrá
 * traer nunca más con el token del servidor (no somos amigos de esta
 * cuenta). El resto de vinculaciones de PSN no pasan por aquí: siguen
 * cargando el detalle perezosamente al abrir cada ficha, con el token
 * maestro (ver getGameDetail en lib/profiles.ts).
 */
const PSN_OWN_TOKEN_DETAIL_LIMIT = 40;
const PSN_OWN_TOKEN_CONCURRENCY = 4;

/**
 * De una lista de `gameId`, cuáles necesitan de verdad que se les vuelva a
 * pedir el detalle: nunca sincronizados, o sincronizados hace más de
 * `HORAS_CADUCIDAD` (mismo umbral que ya usa `lib/syncHealth.ts` para pintar
 * "sin refrescar" en Ajustes → Plataformas — un solo criterio de "está
 * fresco", no dos que se puedan desincronizar).
 *
 * Encontrado el 11 de septiembre de 2026 viendo un 504 real de producción:
 * `syncLibrary` repetía las llamadas de detalle de Steam/Xbox (esquema +
 * rareza global de cada logro) en CADA resincronización de la cuenta, sin
 * mirar si esos juegos ya estaban al día — una sola cuenta de Steam con sus
 * ~40 juegos "recientes" ya bastaba para agotar los 60s de Vercel a base de
 * repetir siempre el mismo trabajo. Con este filtro, el caso normal (ya
 * sincronizado hace poco) no vuelve a tocar la red.
 */
async function soloDesactualizados(userId: string, gameIds: string[], platform: Platform): Promise<string[]> {
  if (gameIds.length === 0) return [];

  const desde = new Date(Date.now() - horasCaducidadDe(platform) * 60 * 60 * 1000);

  const filas = await db
    .select({ gameId: userGames.gameId, trophiesSyncedAt: userGames.trophiesSyncedAt })
    .from(userGames)
    .where(and(eq(userGames.userId, userId), inArray(userGames.gameId, gameIds)));

  const frescos = new Set(
    filas.filter((f) => f.trophiesSyncedAt !== null && f.trophiesSyncedAt >= desde).map((f) => f.gameId),
  );

  return gameIds.filter((id) => !frescos.has(id));
}

/**
 * Juegos de Steam de esta persona cuyo detalle de logros todavía no se ha
 * traído (`trophiesSyncedAt` nulo), los más jugados primero.
 *
 * Al vincular, solo se traen los STEAM_DETAIL_LIMIT más recientes (Steam no
 * da los logros en la llamada de biblioteca: hay que pedirlos juego a juego)
 * y el resto "se rellena al abrir cada ficha" — así que justo después de
 * vincular casi toda la biblioteca de Steam salía sin logros y parecía que
 * no se habían vinculado (queja real, 5 oct 2026). `completarDetalleSteam`
 * termina ese trabajo por lotes, en cuanto se vincula.
 */
export async function juegosSteamSinDetalle(userId: string): Promise<string[]> {
  const filas = await db
    .select({ gameId: userGames.gameId })
    .from(userGames)
    .where(and(eq(userGames.userId, userId), like(userGames.gameId, "steam-%"), isNull(userGames.trophiesSyncedAt)))
    .orderBy(desc(sql`coalesce(${userGames.playtimeMinutes}, 0)`));
  return filas.map((f) => f.gameId);
}

export interface ProgresoSteam {
  /** Juegos cuyo detalle se ha traído en esta llamada. */
  hechos: number;
  /** Juegos que siguen sin detalle. */
  restantes: number;
}

/**
 * Un lote de `completarDetalleSteam`: trae el detalle de logros de los
 * juegos de Steam que faltan, hasta `lote` juegos o hasta agotar
 * `presupuestoMs` (lo que llegue primero), y dice cuántos quedan. Se llama
 * en bucle desde el cliente (web y app) hasta que `restantes` sea 0; si en
 * una llamada no se consigue ninguno (`hechos` 0), el cliente para — son
 * juegos que Steam no deja leer, no hay nada que reintentar ahora.
 */
export async function completarDetalleSteam(
  userId: string,
  opts: { lote?: number; presupuestoMs?: number } = {},
): Promise<ProgresoSteam> {
  const [cuenta] = await db
    .select({ accountId: platformAccounts.accountId, isPublic: platformAccounts.isPublic })
    .from(platformAccounts)
    .where(and(eq(platformAccounts.userId, userId), eq(platformAccounts.platform, "steam")))
    .limit(1);
  if (!cuenta || !cuenta.isPublic) return { hechos: 0, restantes: 0 };

  const pendientes = await juegosSteamSinDetalle(userId);
  if (pendientes.length === 0) return { hechos: 0, restantes: 0 };

  const lote = pendientes.slice(0, opts.lote ?? 24);
  const limite = Date.now() + (opts.presupuestoMs ?? 35_000);
  let hechos = 0;

  await mapLimit(lote, STEAM_CONCURRENCY, async (gameId) => {
    // Con el tiempo agotado no se arranca ninguno nuevo (los que ya van, terminan).
    if (Date.now() > limite) return;
    await syncGameTrophies(userId, { platform: "steam", accountId: cuenta.accountId }, gameId);
    hechos++;
  });

  return { hechos, restantes: pendientes.length - hechos };
}

/** Lanza las tareas de N en N: ni una a una (lento) ni todas (Steam corta). */
async function mapLimit<T>(items: T[], limit: number, run: (item: T) => Promise<void>) {
  let cursor = 0;

  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const item = items[cursor++];
      try {
        await run(item);
      } catch {
        // Un juego que falle no puede tumbar la sincronización entera.
      }
    }
  });

  await Promise.all(workers);
}

/* ------------------------------- Biblioteca ------------------------------- */

/**
 * Juego de PSN con los trofeos ya contados de su lista DESPUÉS de lo último
 * que cambió en Sony: lo contado vale más que el resumen de la biblioteca.
 */
const psnYaContado = sql`(${userGames.trophiesSyncedAt} is not null and excluded."lastPlayedAt" is not null and excluded."lastPlayedAt" <= ${userGames.trophiesSyncedAt})`;

async function saveLibrary(userId: string, library: Game[]): Promise<void> {
  for (const batch of chunked(library)) {
    await db
      .insert(games)
      .values(
        batch.map((g) => ({
          id: g.id,
          platform: g.platform,
          nativeId: parseGameKey(g.id).nativeId,
          title: g.title,
          deviceLabel: g.deviceLabel,
          iconUrl: g.iconUrl,
          service: g.service ?? null,
          definedTotal: g.definedTotal,
          defined: (g.defined as unknown as Record<string, number>) ?? null,
        })),
      )
      .onConflictDoUpdate({
        target: games.id,
        set: {
          title: sqlExcluded("title"),
          deviceLabel: sqlExcluded("deviceLabel"),
          // `coalesce(actual, nueva)`, NO al revés: la biblioteca de Steam
          // siempre manda la URL "clásica" (cdn.../steam/apps/<id>/header.jpg),
          // que en juegos recientes devuelve 404 (Steam los sirve con hash
          // desde otra ruta — ver headerImage() y syncStoreMetadata() más
          // abajo, que SÍ trae la buena). Sin este coalesce, cada
          // sincronización (cada 15 min) volvía a pisar la URL ya arreglada
          // con la rota de siempre — encontrado de verdad: Battlefield 6 y
          // otros se "arreglaban" una vez y volvían a salir sin foto en la
          // siguiente pasada.
          iconUrl: sql`coalesce(${games.iconUrl}, excluded."iconUrl")`,
          // Steam manda 0 aquí: el total de verdad llega con el detalle, así
          // que no pisamos lo que ya supiéramos con un cero.
          definedTotal: sql`greatest(${games.definedTotal}, excluded."definedTotal")`,
          defined: sql`coalesce(excluded."defined", ${games.defined})`,
        },
      });

    await db
      .insert(userGames)
      .values(
        batch.map((g) => ({
          userId,
          gameId: g.id,
          progressPercent: g.progressPercent,
          earnedTotal: g.earnedTotal,
          earned: (g.earned as unknown as Record<string, number>) ?? null,
          lastPlayedAt: g.lastPlayedAt ? new Date(g.lastPlayedAt) : null,
          playtimeMinutes: g.playtimeMinutes ?? null,
          playtimeRecentMinutes: g.playtimeRecentMinutes ?? null,
        })),
      )
      .onConflictDoUpdate({
        target: [userGames.userId, userGames.gameId],
        set: {
          // `least(100, …)`: un porcentaje mal contado por la plataforma (390 %)
          // se quedaba para siempre, porque aquí solo puede subir.
          // PlayStation (15 nov 2026): lo de Sony tal cual, sin `greatest`.
          // Con «solo sube», un número mal contado una vez (un GTA V al
          // 390 %, 27 trofeos donde la consola dice 25) se quedaba para
          // siempre; y el porcentaje de Sony SÍ baja de verdad cuando sale un
          // DLC con trofeos nuevos. El «solo sube» es para las demás, que
          // juntan varias cuentas o mandan 0 hasta tener el detalle.
          progressPercent: sql`case when ${userGames.gameId} like 'psn-%' then least(100, excluded."progressPercent") else least(100, greatest(${userGames.progressPercent}, excluded."progressPercent")) end`,
          // Y si ya se contaron los trofeos con la lista del juego y Sony no
          // ha movido nada desde entonces (su `lastUpdatedDateTime` no es
          // posterior), manda lo contado: si no, cada pasada de la
          // biblioteca volvía a poner el resumen malo encima (16 nov 2026).
          earnedTotal: sql`case when ${userGames.gameId} like 'psn-%' then (case when ${psnYaContado} then ${userGames.earnedTotal} else excluded."earnedTotal" end) else greatest(${userGames.earnedTotal}, excluded."earnedTotal") end`,
          earned: sql`case when ${userGames.gameId} like 'psn-%' and ${psnYaContado} then ${userGames.earned} else coalesce(excluded."earned", ${userGames.earned}) end`,
          // `greatest` (ignora los null) en vez de quedarse con lo último: con
          // dos cuentas de Steam que tienen el mismo juego (ver
          // lib/steamExtra.ts), cada sincronización pisaba a la otra y las
          // horas subían y bajaban. Las horas solo crecen, y la última vez
          // que se jugó es la más reciente de las dos.
          lastPlayedAt: sql`greatest(${userGames.lastPlayedAt}, excluded."lastPlayedAt")`,
          playtimeMinutes: sql`greatest(${userGames.playtimeMinutes}, excluded."playtimeMinutes")`,
          // A diferencia de `playtimeMinutes` (que solo crece), esta es una
          // ventana móvil de 2 semanas: se sobrescribe entera en cada
          // sincronización, incluso a `null` si ya no se ha jugado — lo
          // contrario (coalesce) dejaría un juego "reciente" para siempre.
          playtimeRecentMinutes: sqlExcluded("playtimeRecentMinutes"),
        },
      });
  }
}

/**
 * Biblioteca completa de una cuenta.
 *
 * En PSN el porcentaje de cada juego viene en la misma llamada. En Steam no:
 * por eso, después de guardar, se traen los logros de los juegos más recientes
 * (ver STEAM_DETAIL_LIMIT).
 */
interface OpcionesSync {
  forzarDetalle?: boolean;
  psnAuth?: AuthorizationPayload;
  /** Epic leído por la extensión del navegador: se usa esto en vez de consultar a Epic desde el servidor (que Epic bloquea). */
  epicDatos?: EpicDatosExtension;
}

export async function syncLibrary(userId: string, account: SyncAccount, opts: OpcionesSync = {}): Promise<number> {
  const juegos = await syncLibraryDeCuenta(userId, account, opts);
  if (account.platform !== "steam") return juegos;

  // Cuentas de Steam extra (15 oct 2026, ver lib/steamExtra.ts): cada vez que
  // se sincroniza la principal —cron, "Sincronizar", la app— también las
  // demás, y sus juegos se suman a la misma biblioteca. Una que falle no
  // tumba la principal.
  let total = juegos;
  for (const extra of await cuentasSteamExtra(userId)) {
    if (!extra.isPublic || extra.accountId === account.accountId) continue;
    try {
      total += await syncLibraryDeCuenta(userId, { platform: "steam", accountId: extra.accountId }, { forzarDetalle: opts.forzarDetalle });
      await db
        .update(steamAccountExtra)
        .set({ syncedAt: new Date() })
        .where(and(eq(steamAccountExtra.userId, userId), eq(steamAccountExtra.accountId, extra.accountId)));
    } catch (error) {
      console.error("[sync] cuenta de Steam extra", extra.accountId, error);
    }
  }
  return total;
}

/** Solo la biblioteca de UNA cuenta de Steam extra (al añadirla), sin volver a pasar por la principal. */
export function syncCuentaSteamExtra(userId: string, steamId: string): Promise<number> {
  return syncLibraryDeCuenta(userId, { platform: "steam", accountId: steamId });
}

async function syncLibraryDeCuenta(userId: string, account: SyncAccount, opts: OpcionesSync = {}): Promise<number> {
  // Google y Ubisoft no tienen lector propio todavía. Sin esta salida,
  // "cualquier plataforma que no sea psn/steam/xbox/epic" caía por defecto
  // en el lector de Steam y le pedía la biblioteca a Steam con, p. ej., un
  // usuario de Ubisoft — de ahí que su cuenta se vincule con `legible:
  // false` (ver resolveUbisoft/resolveGoogle en profiles.ts), lo que ya
  // evita llegar aquí. Se deja explícito por si algo cambia esa bandera sin
  // tocar esto.
  if (
    account.platform !== "psn" &&
    account.platform !== "steam" &&
    account.platform !== "xbox" &&
    account.platform !== "epic" &&
    account.platform !== "retro"
  )
    return 0;

  const library =
    account.platform === "psn"
      ? await fetchPsnLibrary(account.accountId, opts.psnAuth)
      : account.platform === "steam"
        ? await fetchSteamLibrary(account.accountId)
        : account.platform === "xbox"
          ? await conClaveXbl(userId, () => fetchXblLibrary(account.accountId))
          : account.platform === "retro"
            ? await retro.fetchLibrary(account.accountId)
            : opts.epicDatos
            ? bibliotecaDesdeResumenes(opts.epicDatos.resumenes)
            : await fetchEpicLibrary(account.accountId);

  if (library.length === 0) return 0;

  // La fila de esta sincronización va AL PRINCIPIO (5 oct 2026): así los
  // trofeos nuevos que detecte el detalle de esta misma pasada (abajo) se
  // le suman con `sumarTrofeosNuevos`. Antes "Trofeos nuevos" se calculaba
  // restando el total de la biblioteca antes y después — y salía siempre 0:
  // Steam y Xbox no dan cuántos logros tienes en la biblioteca, y en todas
  // las plataformas casi todo se detecta por el detalle de cada juego (el
  // paso de detalles del cron, abrir la ficha, "¿Ya lo tengo?"), que va
  // fuera de esta función.
  await db.insert(syncRuns).values({
    id: crypto.randomUUID(),
    userId,
    platform: account.platform,
    games: library.length,
    newTrophies: 0,
  });

  await saveLibrary(userId, library);

  if (account.platform === "steam") {
    const recientes = library
      .filter((g) => (g.playtimeMinutes ?? 0) > 0)
      .slice(0, STEAM_DETAIL_LIMIT);

    // Solo los que de verdad estén desactualizados — ver el comentario de
    // `soloDesactualizados`. Sin esto, cada resincronización repetía las
    // ~40 llamadas de detalle aunque ya estuvieran frescas. `forzarDetalle`
    // (solo desde "Sincronizar ahora", nunca desde el cron) se lo salta a
    // propósito: es un gesto explícito del propio usuario esperando ver YA
    // un trofeo que sabe que tiene, no algo que deba esperar a que caduque
    // el caché de 6h.
    const pendientes = opts.forzarDetalle
      ? recientes.map((g) => g.id)
      : await soloDesactualizados(userId, recientes.map((g) => g.id), "steam");

    await mapLimit(pendientes, STEAM_CONCURRENCY, async (gameId) => {
      await syncGameTrophies(userId, account, gameId);
    });
  }

  if (account.platform === "xbox") {
    // Xbox no da `playtimeMinutes` (a diferencia de Steam), así que el
    // filtro de "recientes" es por `lastPlayedAt`, que la biblioteca sí trae.
    const recientes = library.filter((g) => g.lastPlayedAt).slice(0, XBL_DETAIL_LIMIT);
    const pendientes = opts.forzarDetalle
      ? recientes.map((g) => g.id)
      : await soloDesactualizados(userId, recientes.map((g) => g.id), "xbox");

    await mapLimit(pendientes, XBL_CONCURRENCY, async (gameId) => {
      await syncGameTrophies(userId, account, gameId);
    });
  }

  if (account.platform === "psn" && opts.psnAuth) {
    // Sin `opts.psnAuth` (el caso normal: cuenta amiga de la maestra) el
    // detalle se sigue trayendo perezoso, como siempre — este bloque es
    // solo para la sesión efímera de la extensión (ver el comentario de
    // PSN_OWN_TOKEN_DETAIL_LIMIT).
    const psnAuth = opts.psnAuth;
    const recientes = library
      .slice()
      .sort((a, b) => (b.lastPlayedAt ?? "").localeCompare(a.lastPlayedAt ?? ""))
      .slice(0, PSN_OWN_TOKEN_DETAIL_LIMIT);

    await mapLimit(recientes, PSN_OWN_TOKEN_CONCURRENCY, async (game) => {
      await syncGameTrophies(userId, account, game.id, psnAuth);
    });
  }

  if (account.platform === "retro") {
    // RetroAchievements: la biblioteca ya trae el progreso; el detalle (los
    // logros uno a uno) de los jugados más recientemente.
    const recientes = library.slice(0, RETRO_DETAIL_LIMIT);
    const pendientes = opts.forzarDetalle
      ? recientes.map((g) => g.id)
      : await soloDesactualizados(userId, recientes.map((g) => g.id), "retro");
    await mapLimit(pendientes, 2, async (gameId) => {
      await syncGameTrophies(userId, account, gameId);
    });
  }

  if (account.platform === "epic") {
    // Epic no da `playtimeMinutes` ni `lastPlayedAt` en el resumen — el
    // único indicio de "esto se ha jugado" que trae la propia llamada de
    // biblioteca es tener algún logro ya conseguido.
    const recientes = library.filter((g) => g.earnedTotal > 0).slice(0, EPIC_DETAIL_LIMIT);
    // Con datos de la extensión, el detalle son los juegos que ya vienen en
    // el envío (los frescos que acaba de leer el navegador): ni se consulta
    // a Epic ni se mira la caducidad.
    const pendientes = opts.epicDatos
      ? library.map((g) => g.id).filter((id) => opts.epicDatos!.detalles.has(parseGameKey(id).nativeId))
      : opts.forzarDetalle
        ? recientes.map((g) => g.id)
        : await soloDesactualizados(userId, recientes.map((g) => g.id), "epic");

    await mapLimit(pendientes, EPIC_CONCURRENCY, async (gameId) => {
      await syncGameTrophies(userId, account, gameId, undefined, opts.epicDatos);
    });
  }

  return library.length;
}

/* --------------------------------- Detalle -------------------------------- */

/**
 * Los logros de un juego de Steam con TODAS las cuentas de Steam del usuario
 * (la principal y las extra, ver lib/steamExtra.ts): conseguido si lo tiene
 * cualquiera, con la fecha más antigua. Sin cuentas extra es exactamente la
 * llamada de siempre. Steam devuelve la lista entera del juego también a
 * quien no lo tiene (todo sin conseguir), así que juntar es seguro.
 */
async function logrosSteamDeTodas(userId: string, cuenta: string, appId: string): Promise<Trophy[]> {
  const extra = await cuentasSteamExtra(userId);
  const base = await fetchAchievements(cuenta, appId);
  if (extra.length === 0) return base;

  // Todas menos la que ya se ha pedido: las extra públicas y, si se está
  // sincronizando una extra, también la principal (si no, sus logros se
  // darían por no conseguidos).
  const [principal] = await db
    .select({ accountId: platformAccounts.accountId })
    .from(platformAccounts)
    .where(and(eq(platformAccounts.userId, userId), eq(platformAccounts.platform, "steam")))
    .limit(1);
  const otrasCuentas = [principal?.accountId, ...extra.filter((c) => c.isPublic).map((c) => c.accountId)]
    .filter((id): id is string => !!id && id !== cuenta);

  const otras = await Promise.allSettled(otrasCuentas.map((id) => fetchAchievements(id, appId)));
  return juntarLogros(base, otras.flatMap((r) => (r.status === "fulfilled" ? [r.value] : [])));
}

/**
 * Suma `n` trofeos nuevos a la última sincronización de esa cuenta (la
 * tabla "Sincronizaciones recientes" del panel de admin y Ajustes →
 * Plataformas). Los trofeos se detectan juego a juego, en el detalle, y no
 * siempre dentro de `syncLibrary`: se atribuyen a la pasada más reciente
 * de esa plataforma. Si aún no hay ninguna, no se apunta en ningún sitio.
 */
async function sumarTrofeosNuevos(userId: string, platform: string, n: number): Promise<void> {
  if (n <= 0) return;
  await db.execute(sql`
    update ${syncRuns} set "newTrophies" = "newTrophies" + ${n}
    where ${syncRuns.id} = (
      select ${syncRuns.id} from ${syncRuns}
      where ${syncRuns.userId} = ${userId} and ${syncRuns.platform} = ${platform}
      order by ${syncRuns.createdAt} desc
      limit 1
    )
  `);
}

/** Devuelve los trofeos de este lote que pasan a "conseguido" en esta misma
 * sincronización — ni estaban guardados como conseguidos antes, ni son un
 * trofeo que ya sabíamos que tenía. Es lo único que necesita el aviso de
 * Discord (lib/discordBot.ts): sin esto, cada sincronización volvería a
 * "avisar" de trofeos de hace años. */
async function nuevosEnEsteLote(userId: string, gameId: string, batch: Trophy[]): Promise<Trophy[]> {
  const conseguidos = batch.filter((t) => t.earned);
  if (conseguidos.length === 0) return [];

  const yaEstaban = await db
    .select({ trophyId: userTrophies.trophyId })
    .from(userTrophies)
    .where(
      and(
        eq(userTrophies.userId, userId),
        eq(userTrophies.gameId, gameId),
        eq(userTrophies.earned, true),
        inArray(
          userTrophies.trophyId,
          conseguidos.map((t) => t.id),
        ),
      ),
    );
  const yaEstabanSet = new Set(yaEstaban.map((r) => r.trophyId));

  return conseguidos.filter((t) => !yaEstabanSet.has(t.id));
}

async function saveTrophies(
  userId: string,
  gameId: string,
  trophies: Trophy[],
): Promise<Trophy[]> {
  const nuevos: Trophy[] = [];

  for (const batch of chunked(trophies)) {
    // Se comprueba ANTES de escribir: después del upsert de abajo, todo el
    // lote está ya marcado como conseguido y no habría forma de distinguir
    // lo nuevo de lo de siempre.
    nuevos.push(...(await nuevosEnEsteLote(userId, gameId, batch)));

    await db
      .insert(gameTrophies)
      .values(
        batch.map((t) => ({
          gameId,
          trophyId: t.id,
          name: t.name,
          detail: t.detail,
          grade: t.grade ?? null,
          hidden: t.hidden ?? false,
          iconUrl: t.iconUrl,
          groupId: t.groupId ?? "default",
          groupName: t.groupName ?? null,
          xp: t.xp ?? null,
        })),
      )
      .onConflictDoUpdate({
        target: [gameTrophies.gameId, gameTrophies.trophyId],
        set: {
          name: sqlExcluded("name"),
          detail: sqlExcluded("detail"),
          iconUrl: sqlExcluded("iconUrl"),
          groupId: sqlExcluded("groupId"),
          groupName: sqlExcluded("groupName"),
          xp: sqlExcluded("xp"),
        },
      });

    await db
      .insert(userTrophies)
      .values(
        batch.map((t) => ({
          userId,
          gameId,
          trophyId: t.id,
          earned: t.earned,
          earnedAt: t.earnedAt ? new Date(t.earnedAt) : null,
          rarityPercent: t.rarityPercent ?? null,
          progressCurrent: t.progress?.current ?? null,
          progressTarget: t.progress?.target ?? null,
        })),
      )
      .onConflictDoUpdate({
        target: [userTrophies.userId, userTrophies.gameId, userTrophies.trophyId],
        set: {
          earned: sqlExcluded("earned"),
          earnedAt: sqlExcluded("earnedAt"),
          rarityPercent: sqlExcluded("rarityPercent"),
          progressCurrent: sqlExcluded("progressCurrent"),
          progressTarget: sqlExcluded("progressTarget"),
        },
      });
  }

  return nuevos;
}

/**
 * Metadatos de catálogo de un juego de Steam (desarrolladora, editora, géneros).
 *
 * Se piden una sola vez por juego: la API de la tienda va muy limitada de
 * peticiones y esto no cambia nunca. Si falla, el juego se queda sin empresa y
 * ya está; no es motivo para romper la sincronización de logros.
 */
async function syncStoreMetadata(gameId: string, nativeId: string): Promise<void> {
  const [row] = await db
    .select({ syncedAt: games.metadataSyncedAt, title: games.title })
    .from(games)
    .where(eq(games.id, gameId))
    .limit(1);

  if (row?.syncedAt) return;

  const metadata = await fetchStoreMetadata(nativeId);

  // La API de la tienda no da igdbId (no es lo suyo) — sin este emparejado
  // aparte, un juego de Steam sincronizado DESPUÉS del script de migración
  // masiva se quedaba sin igdbId para siempre, aunque el resto de sus
  // metadatos sí llegaran bien. Con el título que ya tenemos guardado (de
  // la biblioteca de Steam) basta para buscarlo, igual que hace
  // `syncIgdbMetadata` para PSN/Xbox.
  let igdbId: number | null = null;
  if (row?.title) {
    try {
      igdbId = (await searchGamesWithFallback(row.title, 1, "steam"))[0]?.igdbId ?? null;
    } catch {
      // Sin IGDB no pasa nada: el resto de metadatos de Steam sigue
      // guardándose igual más abajo.
    }
  }

  if (!metadata && igdbId === null) return;

  await db
    .update(games)
    .set({
      developer: metadata?.developer ?? null,
      publisher: metadata?.publisher ?? null,
      genres: metadata?.genres ?? null,
      pegi: metadata?.pegi ?? null,
      // La carátula buena es la que da la tienda, con su hash. La ruta clásica
      // (cdn.../steam/apps/<id>/header.jpg) devuelve un placeholder de 1 KB en
      // los juegos recientes — por eso Battlefield 6 salía sin foto.
      ...(metadata?.headerImage ? { iconUrl: metadata.headerImage } : {}),
      igdbId,
      metadataSyncedAt: new Date(),
    })
    .where(eq(games.id, gameId));
}

import { searchGamesWithFallback } from "@/lib/igdb/client";
import { porcentajeHaciaAbajo } from "@/lib/porcentaje";

async function syncIgdbMetadata(gameId: string, title: string): Promise<void> {
  const [row] = await db
    .select({ syncedAt: games.metadataSyncedAt })
    .from(games)
    .where(eq(games.id, gameId))
    .limit(1);

  if (row?.syncedAt) return;

  try {
    const results = await searchGamesWithFallback(title, 1, parseGameKey(gameId).platform);
    const metadata = results[0];
    
    // We mark it as synced even if we found nothing, so we don't query IGDB every time.
    if (!metadata) {
      await db.update(games).set({ metadataSyncedAt: new Date() }).where(eq(games.id, gameId));
      return;
    }

    await db
      .update(games)
      .set({
        developer: metadata.developer ?? null,
        publisher: metadata.publisher ?? null,
        genres: metadata.genres ?? null,
        pegi: metadata.pegi ?? null,
        // Optional: only update coverUrl if the game doesn't have an icon yet, or overwrite it?
        // PSN already gives a good iconUrl in the library. Let's keep the IGDB one if provided.
        ...(metadata.coverUrl ? { iconUrl: metadata.coverUrl } : {}),
        // Se traía el emparejamiento con IGDB (developer/publisher/genres...)
        // pero nunca se guardaba el propio `igdbId` — el campo que de verdad
        // hace falta para agrupar el mismo juego entre plataformas
        // (lib/community.ts) y para recomendaciones. Sin esto, cualquier
        // juego de PSN/Xbox sincronizado DESPUÉS del script de migración
        // masiva se quedaba sin igdbId para siempre, en silencio.
        igdbId: metadata.igdbId ?? null,
        metadataSyncedAt: new Date(),
      })
      .where(eq(games.id, gameId));
  } catch (error) {
    console.error("Error fetching IGDB metadata:", error);
  }
}

export interface PlatinoNuevo {
  nombre: string;
  iconUrl: string | null;
}

export interface SyncGameTrophiesResult {
  totalTrophies: number;
  /**
   * Rellenado solo cuando esta pasada ha descubierto un platino de VERDAD
   * nuevo (no la primera sincronización, ver `primeraSincronizacion` más
   * abajo — el mismo criterio que ya usaba el aviso de Discord/push,
   * `platino` un poco más abajo). Es lo que permite una celebración en el
   * momento (ver `refrescarJuego`) sin tener que fiarse de comparar
   * contadores de antes/después, que no dice CUÁL trofeo fue.
   */
  platinoNuevo: PlatinoNuevo | null;
}

/**
 * Logros de un juego para un usuario.
 *
 * En Steam, además, es el momento en el que se sabe cuántos logros tiene el
 * juego y cuántos lleva el jugador: la llamada de biblioteca no lo dice, así
 * que el progreso se calcula aquí.
 */
export async function syncGameTrophies(
  userId: string,
  account: SyncAccount,
  gameId: string,
  // Solo lo usa el flujo de "sincronizar con mi propia sesión de PSN" (ver
  // linkPsnWithOwnToken) — el resto de llamadas sigue con el token del
  // servidor de siempre.
  psnAuthOverride?: AuthorizationPayload,
  // Solo en el flujo de Epic con la extensión del navegador (ver
  // linkEpicWithExtension): los logros salen de lo que envió el navegador.
  epicDatos?: EpicDatosExtension,
): Promise<SyncGameTrophiesResult> {
  const { platform, nativeId } = parseGameKey(gameId);

  // Antes de tocar nada: si nunca se ha traído el detalle de este juego
  // (recién vinculada la cuenta, o un juego que se añadió a la biblioteca
  // pero cuyos logros no se habían pedido todavía), CUALQUIER trofeo
  // conseguido sale como "nuevo" en la comprobación de más abajo — aunque
  // sea un platino de hace 5 años. Sin este aviso, vincular una cuenta con
  // 200 juegos ya jugados mandaría 200 "¡enhorabuena!" al Discord de golpe.
  const [{ trophiesSyncedAt: yaSincronizadoAntes } = { trophiesSyncedAt: null }] = await db
    .select({ trophiesSyncedAt: userGames.trophiesSyncedAt })
    .from(userGames)
    .where(and(eq(userGames.userId, userId), eq(userGames.gameId, gameId)))
    .limit(1);
  const primeraSincronizacion = yaSincronizadoAntes === null;

  let trophies: Trophy[];

  if (platform === "psn") {
    const [row] = await db
      .select({ service: games.service, title: games.title })
      .from(games)
      .where(eq(games.id, gameId))
      .limit(1);

    trophies = await fetchTrophies(
      account.accountId,
      nativeId,
      row?.service ?? "trophy2",
      psnAuthOverride,
    );

    if (row?.title) {
      await syncIgdbMetadata(gameId, row.title);
    }
  } else if (platform === "xbox") {
    trophies = await conClaveXbl(userId, () => fetchXblAchievements(account.accountId, nativeId));

    // Xbox no tiene una API de tienda pública como Steam (syncStoreMetadata
    // es específica de appid de Steam) — se empareja por título en IGDB,
    // igual que PSN.
    const [row] = await db.select({ title: games.title }).from(games).where(eq(games.id, gameId)).limit(1);
    if (row?.title) {
      await syncIgdbMetadata(gameId, row.title);
    }
  } else if (platform === "retro") {
    trophies = await retro.fetchAchievements(account.accountId, nativeId);
    const [row] = await db.select({ title: games.title }).from(games).where(eq(games.id, gameId)).limit(1);
    if (row?.title) await syncIgdbMetadata(gameId, row.title);
  } else if (platform === "epic") {
    // El "nativeId" de un juego de Epic es el sandboxId (ver fetchLibrary),
    // no un id de tienda como el appid de Steam, así que no hay
    // syncStoreMetadata que valga aquí — se empareja por título en IGDB,
    // igual que PSN/Xbox.
    const delNavegador = epicDatos?.detalles.get(nativeId);
    trophies = epicDatos
      ? delNavegador
        ? logrosDesdeDatos(delNavegador.catalogo, delNavegador.jugador)
        : []
      : await fetchEpicAchievements(account.accountId, nativeId);

    const [row] = await db.select({ title: games.title }).from(games).where(eq(games.id, gameId)).limit(1);
    if (row?.title) {
      await syncIgdbMetadata(gameId, row.title);
    }
  } else {
    trophies = await logrosSteamDeTodas(userId, account.accountId, nativeId);
    await syncStoreMetadata(gameId, nativeId);
  }

  if (trophies.length === 0) {
    // Un juego sin logros no es un error: hay muchos en Steam. Lo marcamos
    // como sincronizado para no volver a pedirlo en cada visita.
    await db
      .update(userGames)
      .set({ trophiesSyncedAt: new Date() })
      .where(and(eq(userGames.userId, userId), eq(userGames.gameId, gameId)));

    return { totalTrophies: 0, platinoNuevo: null };
  }

  const nuevos = await saveTrophies(userId, gameId, trophies);

  const earnedTotal = trophies.filter((t) => t.earned).length;

  // Steam y Xbox comparten el mismo motivo: ninguna de las dos da el
  // progreso en la llamada de biblioteca, así que se calcula aquí, con los
  // logros de verdad ya en la mano — igual que definedTotal más abajo.
  // PlayStation (15 nov 2026): el porcentaje lo da Sony (por metales), pero
  // la cuenta de trofeos y la de cada metal salen de la lista de verdad,
  // con todos los grupos y DLC: el resumen de la biblioteca a veces viene
  // mal y aquí se corrige al abrir el juego.
  const porMetal = (g: string) => trophies.filter((t) => t.earned && t.grade === g).length;
  const progreso =
    platform === "steam" || platform === "xbox" || platform === "epic" || platform === "retro"
      ? {
          earnedTotal,
          // Hacia abajo (30 nov 2026): con Math.round, 199/200 salía 100 % y contaba
          // como platino en rankings sin estar completo.
          progressPercent: porcentajeHaciaAbajo(earnedTotal, trophies.length),
        }
      : platform === "psn"
        ? {
            earnedTotal,
            earned: { platinum: porMetal("platinum"), gold: porMetal("gold"), silver: porMetal("silver"), bronze: porMetal("bronze") },
          }
        : {};

  await db
    .update(userGames)
    .set({ trophiesSyncedAt: new Date(), ...progreso })
    .where(and(eq(userGames.userId, userId), eq(userGames.gameId, gameId)));

  if (platform === "steam" || platform === "xbox" || platform === "epic" || platform === "retro") {
    await db
      .update(games)
      .set({ definedTotal: trophies.length })
      .where(eq(games.id, gameId));
  }

  // Se guarda fuera del `if` de abajo para poder devolverlo al final — es
  // lo que permite a quien llame (p. ej. "¿Ya lo tengo?" en Modo Enfoque)
  // celebrar el platino EN EL MOMENTO en vez de solo enseñar un contador.
  let platinoNuevo: PlatinoNuevo | null = null;

  // Se pide título/carátula ya al final (con cualquier metadato recién
  // sincronizado arriba ya guardado) y solo si de verdad hay algo nuevo que
  // avisar en una sincronización que NO es la primera — no vale la pena
  // esta consulta extra en cada sincronización silenciosa, que es la
  // inmensa mayoría, y la primera vez nunca es "nuevo" de verdad.
  if (nuevos.length > 0 && !primeraSincronizacion) {
    await sumarTrofeosNuevos(userId, platform, nuevos.length);
    const [info] = await db
      .select({ title: games.title, iconUrl: games.iconUrl })
      .from(games)
      .where(eq(games.id, gameId))
      .limit(1);

    await anunciarLogrosNuevos(userId, {
      gameId,
      juego: info?.title ?? gameId,
      iconUrl: info?.iconUrl,
      nuevos,
    });

    // Mismo "es de verdad nuevo" que el aviso de Discord de arriba — un
    // push por juego y sincronización, no uno por trofeo, por la misma
    // razón (evitar una tormenta de avisos al vincular una cuenta con
    // biblioteca atrasada). enviarPush() no hace nada si el usuario no
    // tiene ninguna suscripción guardada.
    const [usuario] = await db.select({ handle: users.handle }).from(users).where(eq(users.id, userId)).limit(1);
    const url = usuario?.handle ? `/u/${usuario.handle}/${gameId}` : "/";
    const platino = nuevos.find((t) => t.grade === "platinum");
    if (platino) platinoNuevo = { nombre: platino.name, iconUrl: platino.iconUrl ?? info?.iconUrl ?? null };
    const titulo = info?.title ?? gameId;
    const aviso = platino
      ? { title: "🏆 ¡Platino conseguido!", body: titulo, url }
      : {
          title: titulo,
          body: nuevos.length === 1 ? "1 trofeo nuevo" : `${nuevos.length} trofeos nuevos`,
          url,
        };
    // `icon`/`imageUrl` es la carátula del juego que ya se pidió arriba
    // (`info.iconUrl`) para el título — antes se dejaba fuera de los dos
    // avisos aunque las dos funciones ya la soportaban (idea #23 del
    // brainstorm de v1.0, "notificaciones ricas"). `enviarPushFcm` es la
    // app nativa (Android); `enviarPush` es Web Push (navegador/PWA) — un
    // usuario puede tener las dos suscripciones a la vez, de ahí mandar por
    // los dos canales, mismo patrón que ya usa sendFriendRequest.
    // Categoría "trofeos" (Ajustes → Avisos): quien la apaga deja de recibir
    // este push; el DM de Discord de logros tiene su propio interruptor.
    if (await avisoPermitido(userId, "trofeos")) {
      await Promise.all([
        enviarPush(userId, { ...aviso, icon: info?.iconUrl ?? undefined }),
        enviarPushFcm(userId, { ...aviso, imageUrl: info?.iconUrl ?? undefined }),
        guardarAviso(userId, { titulo: aviso.title, texto: aviso.body, ruta: aviso.url, imagen: info?.iconUrl ?? null }),
        enviarTelegramSiVinculado(userId, { titulo: aviso.title, texto: aviso.body, ruta: aviso.url }),
      ]);
    }

    // Se acaba de conseguir DE VERDAD (no es la primera sincronización, ver
    // `primeraSincronizacion` arriba) — si este era el juego anclado como
    // "objetivo actual" (ver togglePinGameAction, app/actions.ts), se
    // desancla solo. Sin esto, el banner del perfil seguiría anunciando "a
    // por este platino ahora" de un juego ya conseguido hasta que alguien
    // se acordara de desanclarlo a mano.
    if (platino) {
      await db
        .update(userGames)
        .set({ pinnedAt: null })
        .where(and(eq(userGames.userId, userId), eq(userGames.gameId, gameId)));
      // Al feed de Comunidad, para que los amigos puedan aplaudirlo y
      // comentarlo. Id fijo por persona y juego: un platino solo se
      // anuncia una vez (y cuadra con scripts/migraciones/crear-tablas-auditoria-3.mts).
      await db
        .insert(activities)
        .values({ id: `plat-${userId}-${gameId}`, userId, type: "platinum", gameId })
        .onConflictDoNothing()
        .catch((error) => console.error("[sync] actividad de platino", error));
      // Y a la campana de sus amigos (lib/bandeja.ts), sin push.
      await avisarAmigosDePlatino(userId, { gameId, titulo, imagen: info?.iconUrl ?? null });
    }
  }

  return { totalTrophies: trophies.length, platinoNuevo };
}
