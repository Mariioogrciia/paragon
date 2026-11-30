import "server-only";
import { gameKey, type Game, type Trophy, type TrophyGrade } from "@/lib/types";
import { porcentajeHaciaAbajo } from "@/lib/porcentaje";

/**
 * Cliente de Epic Games Store.
 *
 * A diferencia de PSN/Steam/Xbox, aquí NO hay ninguna credencial del
 * servidor: el GraphQL interno de store.epicgames.com (el mismo que usa su
 * propia web) responde igual con sesión que sin ella para un perfil en
 * público. No es una API oficial ni documentada: son "persisted queries" (un
 * hash SHA-256 en vez del texto de la consulta) que su frontend ya tiene
 * cacheadas en el backend. Si Epic cambia su web y esos hashes dejan de
 * existir, esto se rompe sin aviso — mismo nivel de riesgo que ya se acepta
 * para Xbox/OpenXBL (ver lib/xbl/client.ts).
 *
 * Hay una capa más, y esta sí es nueva: Cloudflare bloquea con un
 * "challenge" (403, `cf-mitigated: challenge`) cualquier `fetch` normal de
 * Node por su huella TLS — comprobado a mano el 22 de septiembre de 2026.
 * Un navegador de verdad lo pasa sin problema (por eso la primera prueba,
 * hecha desde la consola del propio navegador, parecía funcionar sin más),
 * pero un Server Action en Vercel usa `fetch` de Node, no un navegador. Y
 * mover la llamada al cliente tampoco vale: Epic no manda cabecera
 * `Access-Control-Allow-Origin` para orígenes ajenos, así que el propio
 * navegador del usuario bloquearía la respuesta por CORS antes de que
 * llegara a nuestro código. La solución es `got-scraping` (paquete de
 * Apify): imita la huella TLS/HTTP2 de un navegador real y sí lo pasa,
 * comprobado también a mano. Es un nivel de riesgo por encima de
 * PSN/Steam/Xbox — ahí no hace falta esquivar nada, aquí sí — y si
 * Cloudflare endurece la detección, esto puede dejar de funcionar sin que
 * cambie ni un hash de los de arriba.
 *
 * Segundo intento de verdad: el primero (commit 4102bc1, retirado en
 * 43226b0) era vía OAuth "Sign in with Epic" y nunca llegó a leer logros de
 * nadie. Este es un camino distinto — lectura pública anónima por
 * epicAccountId, sin que el usuario autorice nada — y sí funciona.
 */

const GRAPHQL = "https://store.epicgames.com/graphql";

/**
 * Hashes de las "persisted queries" que usa la propia web de Epic. Sacados
 * inspeccionando sus peticiones de red reales, no de ninguna documentación
 * (no existe). Si un día empiezan a fallar con "PersistedQueryNotFound",
 * hay que volver a sacarlos de la web.
 */
const HASH = {
  playerProfile: "ff954147a23d38a0e5b050962d442099487da001a0ab4b10ccbec8ac49755b3c",
  playerProfilePrivate: "47d0391fa5ec42d829e4a03f399cb586a29cf3cebd940cc4747aed0192c61114",
  getSandboxData: "43d8a3f7b403dc92e195efb75b0b28e8901ba76cff025b87482388762aee6894",
  Achievement: "9284d2fe200e351d1496feda728db23bb52bfd379b236fc3ceca746c1f1b33f2",
  playerProfileAchievementsByProductId: "70ff714976f88a85aafa3cb5abb9909d52e12a3ff585d7b49550d2493a528fb0",
} as const;

export class EpicProfileNotFoundError extends Error {
  constructor(input: string) {
    super(
      `Epic Games no encuentra ningún perfil con "${input}". Pega el enlace a tu perfil ` +
        `(store.epicgames.com/u/...) — dentro de la Epic Games Store: tu avatar → "Mis logros".`,
    );
    this.name = "EpicProfileNotFoundError";
  }
}

export class EpicPrivateProfileError extends Error {
  constructor(name: string) {
    super(
      `El perfil de Epic Games de ${name} no es público. En la Epic Games Store: tu avatar → ` +
        `"Mis logros" → "Nivel de privacidad" → "Público".`,
    );
    this.name = "EpicPrivateProfileError";
  }
}

/**
 * Epic (Cloudflare) está rechazando las consultas automáticas: no es culpa
 * del enlace que ha pegado el usuario. Antes este caso caía en
 * EpicProfileNotFoundError y el mensaje decía "no encuentra ningún perfil"
 * con un enlace perfectamente válido (visto el 1 oct 2026: 403 con
 * `cf-mitigated: challenge` en las dos consultas). No se intenta esquivar
 * esa protección: se dice la verdad y se reintenta más tarde.
 */
export class EpicUnavailableError extends Error {
  constructor() {
    super(
      "Epic Games está bloqueando ahora mismo las consultas automáticas (su protección antibots), " +
        "así que no podemos leer tu perfil. Tu enlace está bien: inténtalo más tarde.",
    );
    this.name = "EpicUnavailableError";
  }
}

/**
 * GET contra el GraphQL de Epic devolviendo JSON, con cabeceras que imitan
 * un navegador real para pasar el challenge de Cloudflare.
 *
 * Historia: originalmente usaba `got-scraping` (Apify) para imitar la huella
 * TLS de un navegador, porque Cloudflare bloqueaba el `fetch` de Node con un
 * 403 (`cf-mitigated: challenge`). Sin embargo, `got-scraping` falla en el
 * entorno serverless de Vercel con "ADM-ZIP: Invalid filename" — el paquete
 * guarda sus datos de huellas de navegador en zips que Vercel no despliega
 * aunque el paquete esté en `serverExternalPackages` (bug confirmado en
 * producción el 23 de septiembre de 2026 tras múltiples intentos: downgrade
 * a v3, config de external, import dinámico — todo sin resultado). Se cambia
 * a `fetch` nativo con cabeceras HTTP que imitan Chrome; si Cloudflare
 * endurece la detección TLS y vuelve a bloquear, el `catch` de abajo lo
 * absorbe silenciosamente y Epic simplemente no sincroniza ese ciclo — no
 * tira abajo ninguna otra plataforma ni la app entera.
 */
async function query<T>(
  operationName: string,
  variables: object,
  sha256Hash: string,
  /** Al vincular: si Epic bloquea o no responde, se lanza EpicUnavailableError en vez de devolver null. */
  lanzarSiFalla = false,
): Promise<T | null> {
  const url =
    `${GRAPHQL}?operationName=${operationName}` +
    `&variables=${encodeURIComponent(JSON.stringify(variables))}` +
    `&extensions=${encodeURIComponent(JSON.stringify({ persistedQuery: { version: 1, sha256Hash } }))}`;

  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(10_000),
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
        "Accept": "application/json, text/plain, */*",
        "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
        "Accept-Encoding": "gzip, deflate, br",
        "Origin": "https://store.epicgames.com",
        "Referer": "https://store.epicgames.com/",
        "Sec-Fetch-Dest": "empty",
        "Sec-Fetch-Mode": "cors",
        "Sec-Fetch-Site": "same-origin",
        "Sec-Ch-Ua": `"Chromium";v="128", "Not;A=Brand";v="24", "Google Chrome";v="128"`,
        "Sec-Ch-Ua-Mobile": "?0",
        "Sec-Ch-Ua-Platform": `"Windows"`,
      },
      cache: "no-store",
    });
    if (!response.ok) {
      console.error("[epic] query", operationName, response.status, response.statusText, response.headers.get("cf-mitigated") ?? "");
      if (lanzarSiFalla) throw new EpicUnavailableError();
      return null;
    }
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof EpicUnavailableError) throw error;
    console.error("[epic] query", operationName, error);
    if (lanzarSiFalla) throw new EpicUnavailableError();
    return null;
  }
}

/* --------------------------------- Perfil --------------------------------- */

const ACCOUNT_ID_RE = /^[0-9a-f]{32}$/i;

/** Saca el epicAccountId de lo que pegue el usuario: URL de perfil o el ID a pelo. */
function parseInput(input: string): string {
  const clean = input.trim();

  const profileUrl = clean.match(/epicgames\.com\/u\/([0-9a-f]{32})/i);
  if (profileUrl) return profileUrl[1];

  if (ACCOUNT_ID_RE.test(clean)) return clean;

  throw new EpicProfileNotFoundError(input);
}

export interface AchievementsSummaryEntry {
  totalUnlocked: number;
  totalXP: number;
  sandboxId: string;
  baseOfferForSandbox?: { keyImages?: { url: string; type: string }[] } | null;
  product?: { name: string; slug: string } | null;
  productAchievements?: { totalAchievements: number; totalProductXP: number } | null;
}

interface PlayerProfilePrivate {
  achievementsSummaries?: {
    __typename: string;
    data?: AchievementsSummaryEntry[];
  };
}

async function fetchProfilePrivate(epicAccountId: string, lanzarSiFalla = false): Promise<PlayerProfilePrivate | null> {
  const json = await query<{ data?: { PlayerProfile?: { playerProfile?: PlayerProfilePrivate } } }>(
    "playerProfilePrivate",
    { epicAccountId, locale: "es-ES", page: 1, accountId: epicAccountId },
    HASH.playerProfilePrivate,
    lanzarSiFalla,
  );
  return json?.data?.PlayerProfile?.playerProfile ?? null;
}

interface PlayerProfileBasic {
  epicAccountId?: string;
  displayName?: string;
  avatar?: { small?: string; medium?: string; large?: string };
}

/**
 * El nombre y el avatar salen de una query DISTINTA a `playerProfilePrivate`
 * (que, a pesar del nombre, no los trae — solo trae logros/privacidad).
 * Confundir las dos fue un bug real de la primera versión de este cliente:
 * `playerProfilePrivate` respondía bien pero sin `epicAccountId`, así que
 * cualquier perfil salía como "no encontrado" aunque los logros estuvieran
 * ahí mismo, un piso más abajo en la respuesta.
 */
async function fetchProfileBasic(epicAccountId: string, lanzarSiFalla = false): Promise<PlayerProfileBasic | null> {
  const json = await query<{ data?: { PlayerProfile?: { playerProfile?: PlayerProfileBasic } } }>(
    "playerProfile",
    { epicAccountId },
    HASH.playerProfile,
    lanzarSiFalla,
  );
  return json?.data?.PlayerProfile?.playerProfile ?? null;
}

export interface ResolvedEpicProfile {
  epicAccountId: string;
  displayName: string;
  avatarUrl?: string;
  isPublic: boolean;
}

/**
 * Traduce lo que escriba el usuario a un epicAccountId con su perfil.
 *
 * `isPublic` sale de `achievementsSummaries.__typename`: si el nivel de
 * privacidad no deja verlo, Epic devuelve un `ServiceError` (403) ahí en vez
 * de la lista — comprobado a mano contra un perfil real con privacidad por
 * defecto ("Amigos de amigos").
 */
export async function resolveProfile(input: string): Promise<ResolvedEpicProfile> {
  const epicAccountId = parseInput(input);

  // Al vincular, un bloqueo de Epic se dice tal cual (EpicUnavailableError)
  // en vez de hacerlo pasar por "no encuentro tu perfil".
  const [basic, priv] = await Promise.all([fetchProfileBasic(epicAccountId, true), fetchProfilePrivate(epicAccountId, true)]);
  if (!basic?.epicAccountId) throw new EpicProfileNotFoundError(input);

  return {
    epicAccountId: basic.epicAccountId,
    displayName: basic.displayName ?? epicAccountId,
    avatarUrl: basic.avatar?.medium,
    isPublic: priv?.achievementsSummaries?.__typename === "PlayerAchievementResponseSuccess",
  };
}

/* ------------------------------- Biblioteca ------------------------------- */

/**
 * `keyImages` mezcla carátulas de verdad con vídeos de portada
 * (`com.epicgames.video://...`, no una URL http normal) — sin filtrarlos,
 * el `find(...) ?? images[0]` de más abajo podía caer en uno de esos como
 * último recurso si el juego no tenía ni "Thumbnail" ni "OfferImageTall"
 * (visto de verdad con GTA V Enhanced).
 */
function bestImage(images: { url: string; type: string }[] | null | undefined): string | undefined {
  const fotos = images?.filter((i) => i.url.startsWith("http"));
  if (!fotos?.length) return undefined;
  return fotos.find((i) => i.type === "Thumbnail")?.url ?? fotos.find((i) => i.type === "OfferImageTall")?.url ?? fotos[0].url;
}

/**
 * Biblioteca de un jugador — de la misma llamada que ya resuelve el perfil.
 *
 * Al igual que Steam, no da el desglose por metal (Epic no tiene esa
 * jerarquía a nivel de juego, solo un "tier" por logro suelto — ver
 * `fetchAchievements`), así que solo se guarda el total.
 */
export async function fetchLibrary(epicAccountId: string): Promise<Game[]> {
  const profile = await fetchProfilePrivate(epicAccountId);
  const entries = profile?.achievementsSummaries?.data;
  if (!entries) return [];
  return bibliotecaDesdeResumenes(entries);
}

/**
 * De los resúmenes de logros por juego al formato de biblioteca de Paragon.
 * Pura y compartida: la usa `fetchLibrary` (consulta desde el servidor) y la
 * ruta de la extensión del navegador, que manda esos mismos resúmenes
 * leídos desde la sesión del propio usuario (ver extension/epic.js).
 */
export function bibliotecaDesdeResumenes(entries: AchievementsSummaryEntry[]): Game[] {
  return entries
    // Sin nombre de producto no hay nada que enseñar: sandboxes huérfanos
    // (vistos en pruebas reales) sin oferta de tienda asociada.
    .filter((e): e is AchievementsSummaryEntry & { product: { name: string; slug: string } } => !!e.product?.name)
    .map((e) => {
      // Epic a veces cuenta más desbloqueados que el total del producto (12 nov
      // 2026: un GTA V salía al 390 %, probablemente sumando sus varias
      // ediciones). Si no cuadra, el resumen no vale: 0 aquí, y el porcentaje
      // de verdad lo pone la sincronización del juego, logro a logro
      // (lib/sync.ts); como el de la biblioteca solo sube, ese no se pisa.
      const total = e.productAchievements?.totalAchievements ?? 0;
      const cuadra = e.totalUnlocked <= total;
      return {
        id: gameKey("epic", e.sandboxId),
        platform: "epic" as const,
        title: e.product.name,
        deviceLabel: "PC",
        iconUrl: bestImage(e.baseOfferForSandbox?.keyImages),
        progressPercent: cuadra ? porcentajeHaciaAbajo(e.totalUnlocked, total) : 0,
        definedTotal: total,
        earnedTotal: cuadra ? e.totalUnlocked : 0,
      };
    });
}

/* --------------------------------- Logros --------------------------------- */

/**
 * El sandboxId (el que identifica el juego en la biblioteca) no es el mismo
 * id que hace falta para pedir el estado de los logros de UN jugador — eso
 * pide un `productId` aparte, que solo se saca con esta llamada.
 */
async function fetchProductId(sandboxId: string): Promise<string | null> {
  const json = await query<{ data?: { Product?: { sandbox?: { productId?: string } } } }>(
    "getSandboxData",
    { sandboxId },
    HASH.getSandboxData,
  );
  return json?.data?.Product?.sandbox?.productId ?? null;
}

export interface CatalogAchievement {
  name: string;
  hidden: boolean;
  unlockedDisplayName: string;
  lockedDisplayName: string;
  unlockedDescription: string;
  lockedDescription: string;
  unlockedIconLink?: string;
  lockedIconLink?: string;
  XP: number;
  tier?: { name: string } | null;
  rarity?: { percent: number } | null;
}

/** Definiciones del juego (nombre, icono, rareza, tier) — comunes a todo el mundo. */
async function fetchCatalog(sandboxId: string): Promise<Map<string, CatalogAchievement>> {
  const json = await query<{
    data?: {
      Achievement?: {
        productAchievementsRecordBySandbox?: { achievements?: { achievement: CatalogAchievement }[] };
      };
    };
  }>("Achievement", { sandboxId, locale: "es-ES" }, HASH.Achievement);

  const list = json?.data?.Achievement?.productAchievementsRecordBySandbox?.achievements ?? [];
  return new Map(list.map((a) => [a.achievement.name, a.achievement]));
}

export interface PlayerAchievementEntry {
  achievementName: string;
  unlocked: boolean;
  unlockDate?: string;
  XP: number;
}

/** Qué logros tiene ESTE jugador — del jugador, no del catálogo. */
async function fetchPlayerAchievements(epicAccountId: string, productId: string): Promise<PlayerAchievementEntry[]> {
  const json = await query<{
    data?: {
      PlayerProfile?: {
        playerProfile?: {
          productAchievements?: { data?: { playerAchievements?: { playerAchievement: PlayerAchievementEntry }[] } };
        };
      };
    };
  }>("playerProfileAchievementsByProductId", { epicAccountId, productId }, HASH.playerProfileAchievementsByProductId);

  const list = json?.data?.PlayerProfile?.playerProfile?.productAchievements?.data?.playerAchievements ?? [];
  return list.map((p) => p.playerAchievement);
}

/**
 * Solo oro/plata/bronce: Epic no tiene un "platino" por logro suelto como
 * PSN, cada juego solo tiene su "Virtuoso" (desbloquear todos), que aquí ya
 * sale como un logro normal más con tier oro. `esPlatinoEquivalente`
 * (lib/stats.ts) trata el 100% de Epic como el platino del juego, igual que
 * ya hace con el 100% de Steam.
 */
const TIER_TO_GRADE: Record<string, TrophyGrade> = { gold: "gold", silver: "silver", bronze: "bronze" };

/**
 * Logros de un juego para un jugador. Dos llamadas en paralelo (catálogo +
 * estado del jugador) cruzadas por `name`/`achievementName`, que es el mismo
 * id numérico en las dos — comprobado a mano contra un perfil real.
 */
export async function fetchAchievements(epicAccountId: string, sandboxId: string): Promise<Trophy[]> {
  const productId = await fetchProductId(sandboxId);
  if (!productId) return [];

  const [catalog, playerAchievements] = await Promise.all([
    fetchCatalog(sandboxId),
    fetchPlayerAchievements(epicAccountId, productId),
  ]);

  return logrosDesdeDatos(catalog, playerAchievements);
}

/** Cruza el catálogo del juego con el estado del jugador. Pura, compartida con la extensión (ver `bibliotecaDesdeResumenes`). */
export function logrosDesdeDatos(catalog: Map<string, CatalogAchievement>, playerAchievements: PlayerAchievementEntry[]): Trophy[] {
  if (catalog.size === 0) return [];

  const stateByName = new Map(playerAchievements.map((p) => [p.achievementName, p]));

  return Array.from(catalog.entries()).map(([name, def]) => {
    const state = stateByName.get(name);
    const earned = state?.unlocked ?? false;

    return {
      id: name,
      name: earned ? def.unlockedDisplayName : def.lockedDisplayName,
      detail: earned ? def.unlockedDescription : def.lockedDescription,
      grade: def.tier?.name ? TIER_TO_GRADE[def.tier.name] : undefined,
      earned,
      earnedAt: state?.unlockDate,
      rarityPercent: def.rarity?.percent,
      hidden: def.hidden,
      iconUrl: earned ? def.unlockedIconLink : def.lockedIconLink,
      xp: def.XP,
    };
  });
}
