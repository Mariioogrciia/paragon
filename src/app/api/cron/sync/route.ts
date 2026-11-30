import { NextResponse } from "next/server";
import { and, eq, inArray, isNull, lt, ne, not, sql } from "drizzle-orm";
import { db } from "@/db";
import { games, notificationLog, platformAccounts, rateLimits, sessions, syncRuns, userGames, userTrophies } from "@/db/schema";
import { resyncLibraries } from "@/lib/profiles";
import { plataformasPausadas } from "@/lib/ajustesSistema";
import { syncGameTrophies } from "@/lib/sync";
import { pegiPorTitulo } from "@/lib/igdb/client";
import { HORAS_CADUCIDAD, HORAS_CADUCIDAD_XBOX } from "@/lib/syncHealth";
import { cerrarLigaMensualSiToca, cerrarLigasPrivadasVencidas } from "@/lib/trophyCase";
import { comprobarAlertasPrecio } from "@/lib/priceAlerts";
import { enviarResumenesSemanales } from "@/lib/resumenSemanal";
import { enviarCorreosSemanales } from "@/lib/correo";
import { cerrarGuerrasVencidas } from "@/lib/clanWars";
import { traeSecretoCron } from "@/lib/secretoCron";
import { avisarAdelantos, avisarLanzamientos, avisarPerdibles, avisarUnoParaPlatino } from "@/lib/avisosAutomaticos";
import { recordarSesiones } from "@/lib/sesiones";
import { revisarRetosCoop } from "@/lib/coop";
import { cerrarRetosAmigos } from "@/lib/retosAmigos";
import { cerrarTemporadaAnteriorSiToca } from "@/lib/temporadas";
import { registrarHorasDelDia } from "@/lib/horasPeriodo";
import { revisarCredencialPsn } from "@/lib/credencialPsn";
import { limpiarAvisosViejos } from "@/lib/bandeja";
import { vigilarServidor } from "@/lib/vigilancia";
import { limpiarRegistro, registrar } from "@/lib/registro";
import { limpiarTrafico } from "@/lib/trafico";
import { apuntarPasadaCron, idDesarrollador } from "@/lib/avisoDesarrollador";

/**
 * Sincronización desatendida.
 *
 * Hasta ahora los datos solo se refrescaban al vincular una cuenta o al pulsar
 * "Sincronizar ahora": quien no entraba, se quedaba con la biblioteca de la
 * última visita. Esto la mantiene al día sola y, sobre todo, es lo que hace
 * que el histórico (`lib/history.ts`) tenga sentido: sin pasadas regulares,
 * los trofeos aparecen todos de golpe el día que alguien abre la web.
 *
 * NO sincroniza a todo el mundo en cada pasada, a propósito: una cuenta con
 * PSN y Steam se lleva decenas de segundos (biblioteca entera + detalle de los
 * juegos recientes de Steam), así que la función se quedaría sin tiempo a la
 * tercera persona. Se cogen los más desactualizados y el resto entra en la
 * pasada siguiente.
 *
 * El plan Hobby de Vercel solo deja una ejecución diaria (no por hora, que es
 * lo que pedía este cron al principio y Vercel rechazó el despliegue), así
 * que la rotación entre usuarios es más lenta: cubre a todos en varios días
 * en vez de en un día. Los límites de abajo van generosos porque, aun así,
 * quien de verdad corta cada bloque es el chequeo de tiempo transcurrido, no
 * estos números.
 */

/** Segundos de la función. Vercel corta a 60 en el plan Hobby. */
export const maxDuration = 300;

/**
 * Presupuesto real de tiempo, en ms — no los 60s de `maxDuration` de arriba.
 *
 * Hallazgo real del 17 de septiembre de 2026: el cron de verdad
 * (cron-job.org, cada 15 min) tiene su PROPIO timeout de cliente, fijo en
 * 30s en el plan gratis (no se puede subir, Vercel sí aguantaría 60s). Con
 * los topes de abajo en sus valores antiguos, una pasada normal tardaba
 * 22-44s — por encima de esos 30s casi siempre, así que cron-job.org
 * cortaba la conexión y marcaba "Fallido (timeout)" aunque Vercel SÍ
 * terminara bien del todo unos segundos después (confirmado con los logs
 * reales de Vercel: 200 en 36.9s). El resultado real era el mismo que si de
 * verdad hubiera fallado: cron-job.org nunca ve el 200, así que desde fuera
 * parece que el cron "no avanza", aunque el código en sí no tuviera ningún
 * bug. Con el presupuesto real puesto en 22s (dejando los 8s que faltan
 * hasta los 30s de cron-job.org de colchón para la ida y vuelta de la
 * petición en sí, DNS, TLS...) la función tiene que devolver su respuesta
 * bastante antes de que cron-job.org se rinda.
 */
const PRESUPUESTO_MS = 70_000;
// Cloud Run (19 nov 2026): de 22 s a 70 s. Lo de arriba es de cuando lo
// llamaba cron-job.org con su tope de 30 s; ahora lo llaman GitHub Actions
// (curl con --max-time 200) y Cloud Scheduler, y Cloud Run aguanta 300 s.
// Con 22 s (y el tope duro de 27 s) una biblioteca grande no terminaba
// NUNCA desde el cron: salía «sin respuesta tras 27s» en cada pasada. 70 s
// cada 30 min son ~100.000 s de CPU al mes, dentro de la capa gratuita.

/**
 * Cuántos USUARIOS se intentan como mucho en una pasada — es solo un tope,
 * no un objetivo: el bucle de abajo ya corta en cuanto se acaba
 * `PRESUPUESTO_MS`, así que subir esto no puede hacer que una pasada se
 * pase de tiempo, solo le da más margen para aprovecharlo si sobra.
 *
 * Subido de 2 a 4 el 21 de septiembre de 2026: con solo 8 usuarios reales
 * y `POR_PASADA=2`, la rotación completa tardaba 4 pasadas (~1h) en volver
 * a tocar la misma cuenta — quien ganaba un trofeo lo veía aparecer en
 * Paragon hasta una hora después, no en los 15 min que parece prometer el
 * cron. Con 4, la rotación baja a ~30 min. Si la base de usuarios crece
 * mucho, esto habrá que revisarlo otra vez (más usuarios reales = cada uno
 * vuelve a esperar más, haga lo que haga este número).
 */
const POR_PASADA = 10; // 19 nov 2026: con 70 s de presupuesto caben más (el bucle corta igual al acabarse).

/** Horas mínimas entre dos resincronizaciones completas de la misma persona desde el cron. */
const HORAS_ENTRE_RESYNC = 2;

/**
 * Cuántas fichas de juego se rellenan por pasada.
 *
 * La biblioteca guarda el total de trofeos de cada juego, pero la fecha de
 * cada trofeo solo llega al pedir su detalle, y eso se hacía únicamente al
 * abrir la ficha. Resultado: el histórico solo conoce los juegos que alguien
 * ha abierto alguna vez. Rellenando unos cuantos por pasada, el histórico se
 * completa solo con el tiempo en vez de depender de que el usuario navegue.
 *
 * Bajado de 15 a 6 el 17 de septiembre de 2026, mismo motivo que
 * `PRESUPUESTO_MS` de arriba.
 */
const DETALLES_POR_PASADA = 6;

/**
 * Tope aparte para Xbox dentro de esa misma tanda: OpenXBL (xbl.io) va en un
 * nivel gratis de 150 peticiones/hora COMPARTIDO entre todos los usuarios
 * con Xbox vinculado, no por cuenta — ver el aviso de riesgo en
 * lib/xbl/client.ts. Sin este tope, una pasada con muchas fichas de Xbox sin
 * detalle podría agotar el cupo de la hora entera para todo el mundo.
 */
const XBL_DETALLES_POR_PASADA = 3;

/**
 * Cuántos juegos se intentan clasificar por pasada. Van todos en UNA consulta
 * a IGDB, así que el número puede ser generoso sin gastar cuota — pero
 * bajado de 60 a 30 el 17 de septiembre de 2026, mismo motivo que
 * `PRESUPUESTO_MS` de arriba: una respuesta más grande de IGDB también
 * tarda más en llegar, y ahora cada segundo cuenta el doble que antes.
 */
const PEGI_POR_PASADA = 30;

/**
 * Margen para cerrar. Si al terminar con una cuenta/ficha/lote queda menos
 * que esto, no se empieza otra: mejor dejarla para la pasada siguiente que
 * que la corten a medias y quede a saber cómo.
 *
 * Bajado de 25s a 8s el 17 de septiembre de 2026 junto con `PRESUPUESTO_MS`:
 * con un presupuesto total de 22s, un margen de 25s no dejaría currar nada
 * en absoluto (el primer chequeo ya fallaría). 8s de margen deja un tope de
 * arranque de ~14s para cada cuenta/ficha/lote — de sobra visto lo rápido
 * que responden PSN/Steam/Xbox en la práctica (0,3-1,5s por biblioteca).
 */
const MARGEN_MS = 8_000;

/**
 * Tope DURO por cuenta/ficha, contado desde el arranque — auditoría del 25
 * sept 2026, tras un 504 real ("Task timed out after 60 seconds") a las
 * 10:00 UTC de ese día. `PRESUPUESTO_MS` solo se comprueba ENTRE una cuenta
 * y la siguiente: si una sola llamada se queda colgada (psn-api no acepta
 * `signal`, así que no hay forma de ponerle timeout a la petición misma), la
 * pasada entera esperaba hasta que Vercel la mataba. Con esto, la pasada
 * abandona esa cuenta (queda para la siguiente) y responde igualmente.
 */
const LIMITE_DURO_MS = PRESUPUESTO_MS + 40_000; // 110 s: una biblioteca grande que empieza tarde aún termina.

function conTope<T>(trabajo: Promise<T>, arranque: number): Promise<T> {
  const restante = Math.max(arranque + LIMITE_DURO_MS - Date.now(), 0);
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  const tope = new Promise<never>((_, rechazar) => {
    temporizador = setTimeout(() => rechazar(new Error(`sin respuesta tras ${LIMITE_DURO_MS / 1000}s`)), restante);
  });
  return Promise.race([trabajo, tope]).finally(() => clearTimeout(temporizador));
}

export async function GET(request: Request) {
  const secreto = process.env.CRON_SECRET;

  // Vercel manda este cabecera solo si CRON_SECRET está definido. Sin secreto
  // configurado la ruta queda abierta a cualquiera, y sincronizar es caro:
  // mejor no arrancar que dejar un botón de gastar cuota a la vista.
  if (!secreto) {
    return NextResponse.json(
      { error: "Falta CRON_SECRET en el servidor." },
      { status: 503 },
    );
  }

  if (!traeSecretoCron(request.headers.get("authorization"), secreto)) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const arranque = Date.now();

  // Un usuario puede tener varias cuentas; `resyncLibraries` ya las recorre
  // todas, así que aquí interesa el usuario, ordenado por su cuenta más
  // rancia. Los NULL (nunca sincronizados o nunca intentados) van primero.
  //
  // Se ordena por `lastAttemptedAt`, NO por `syncedAt` — bug real en
  // producción (18 sept 2026): `syncedAt` solo avanza en un ÉXITO
  // (a propósito, ver el comentario en schema.ts), así que una cuenta que
  // falla siempre (token caducado, cuenta puesta en privado...) se quedaba
  // siendo "la más rancia" para SIEMPRE — con `POR_PASADA` fijo en 2, esa
  // única cuenta rota ocupaba los dos huecos de cada pasada del cron para
  // siempre, dejando a TODO EL MUNDO detrás suyo sin sincronizar
  // indefinidamente (confirmado en vivo: 2h+ sin ninguna sincronización
  // real para nadie, con el cron respondiendo 200 OK cada 15 min sin hacer
  // nada útil). `lastAttemptedAt` sí avanza aunque falle, así que una
  // cuenta rota vuelve a intentarse de vez en cuando pero ya no bloquea a
  // las demás.
  const pausadas = [...(await plataformasPausadas())] as (typeof platformAccounts.$inferSelect)["platform"][];
  const cuentasQueSeSincronizan = and(
    ne(platformAccounts.platform, "epic"),
    eq(platformAccounts.isPublic, true),
    pausadas.length > 0 ? not(inArray(platformAccounts.platform, pausadas)) : undefined,
  );
  const pendientes = await db
    .select({
      userId: platformAccounts.userId,
      masAntiguo: sql<Date | null>`min(${platformAccounts.lastAttemptedAt})`,
    })
    .from(platformAccounts)
    // Solo las cuentas que resyncLibraries de verdad intenta (30 nov 2026):
    // Epic (va por la extensión) y las privadas se saltan, así que su
    // `lastAttemptedAt` se queda con una fecha vieja para siempre; con el
    // `min(...)` de abajo, esas personas salían las primeras en TODAS las
    // pasadas aunque su PSN se acabara de sincronizar, ocupando huecos (una
    // con 301 juegos, decenas de segundos cada vez).
    // Las pausadas desde Admin, tampoco: resyncLibraries las salta igual.
    .where(cuentasQueSeSincronizan)
    .groupBy(platformAccounts.userId)
    // Solo quien lleve más de HORAS_ENTRE_RESYNC sin intentarse (7 oct 2026):
    // antes cada llamada (cada 10 min desde GitHub) resincronizaba a los 4
    // más antiguos aunque se hubieran hecho hace un rato, y era lo que se
    // comía la CPU del plan de Vercel. Abrir la app ya sincroniza al momento.
    .having(sql`min(${platformAccounts.lastAttemptedAt}) is null or min(${platformAccounts.lastAttemptedAt}) < now() - make_interval(hours => ${HORAS_ENTRE_RESYNC})`)
    // El orden va entero en SQL crudo: envolverlo en asc() lo deja como
    // "nulls first asc", que Postgres rechaza.
    .orderBy(sql`min(${platformAccounts.lastAttemptedAt}) asc nulls first`)
    .limit(POR_PASADA);

  const resultados: { userId: string; juegos?: number; error?: string }[] = [];
  let agotado = false;

  for (const fila of pendientes) {
    if (Date.now() - arranque > PRESUPUESTO_MS - MARGEN_MS) {
      agotado = true;
      break;
    }

    // Intento apuntado ANTES de empezar (30 nov 2026): si se abandona por el
    // tope duro, la sincronización sigue por detrás; sin esto, la siguiente
    // pasada volvía a coger a la misma persona y las dos escribían a la vez.
    // Solo las cuentas que se van a intentar (las mismas de la cola): si no,
    // Admin enseñaba Epic o las privadas como «intentadas» sin tocarlas.
    await db
      .update(platformAccounts)
      .set({ lastAttemptedAt: new Date() })
      .where(and(eq(platformAccounts.userId, fila.userId), cuentasQueSeSincronizan))
      .catch((error) => console.error("[cron-sync] apuntar intento", error));

    try {
      const juegos = await conTope(resyncLibraries(fila.userId), arranque);
      resultados.push({ userId: fila.userId, juegos });
    } catch (error) {
      // Que una cuenta falle (perfil puesto en privado, PSN caída, token
      // caducado) no puede tumbar la pasada entera.
      console.error("[cron-sync]", fila.userId, error);
      resultados.push({
        userId: fila.userId,
        error: error instanceof Error ? error.message : "error desconocido",
      });
    }
  }

  // Con el tiempo que sobre, rellenar fichas sin detalle: es lo que da fechas
  // de trofeo al histórico. Van las de plataformas con cuenta legible, porque
  // las privadas fallarían una a una en cada pasada, para siempre.
  let detalles = 0;

  if (!agotado) {
    // ISO string, NO un Date crudo dentro de sql`...` — mismo aviso que en
    // syncHealth.ts (línea 55): el driver no conoce el tipo de columna en
    // fragmentos sql crudos, así que lo pasa como `text`, y Postgres
    // revienta con "operator does not exist: timestamp without time zone < text"
    // (bug real en producción 23 sept 2026). El `::timestamp` del CASE de
    // abajo es lo que fuerza el tipo correcto.
    const caducado = new Date(Date.now() - HORAS_CADUCIDAD * 60 * 60 * 1000).toISOString();
    // Xbox caduca antes que el resto — ver HORAS_CADUCIDAD_XBOX en syncHealth.ts.
    const caducadoXbox = new Date(Date.now() - HORAS_CADUCIDAD_XBOX * 60 * 60 * 1000).toISOString();

    const sinDetalle = await db
      .select({
        userId: userGames.userId,
        gameId: userGames.gameId,
        platform: games.platform,
        accountId: platformAccounts.accountId,
      })
      .from(userGames)
      .innerJoin(games, eq(games.id, userGames.gameId))
      .innerJoin(
        platformAccounts,
        and(
          eq(platformAccounts.userId, userGames.userId),
          eq(platformAccounts.platform, games.platform),
          eq(platformAccounts.isPublic, true),
        ),
      )
      // Nunca sincronizada, sincronizada pero incompleta (la biblioteca dice
      // que tienes más trofeos de los que hay guardados con detalle), o
      // sincronizada hace más de HORAS_CADUCIDAD — este último caso es el
      // que faltaba hasta el 15 de septiembre de 2026: esta consulta solo
      // arreglaba fichas rotas, nunca refrescaba una completa pero vieja.
      // Con eso, PSN se quedaba sin ninguna vía automática para limpiar su
      // "sin refrescar" (Ajustes → Plataformas): la sincronización de
      // cuenta (syncLibrary) no toca detalle de PSN, y esta era la única
      // fase que sí podía — solo que no miraba la edad, solo si faltaba.
      //
      // Los nombres de tabla y columna se interpolan desde el esquema, no a
      // mano: escritos a pelo salía "user_trophies"/"game_id" (plural y snake
      // case), que aquí no existen — las tablas son "user_trophy"/"user_game"
      // con columnas en camelCase entrecomilladas, y la consulta reventaba con
      // un 500 en cada pasada del cron.
      .where(
        sql`${games.platform} <> 'epic' and (${userGames.trophiesSyncedAt} is null
          or ${userGames.trophiesSyncedAt} < (case when ${games.platform} = 'xbox' then ${caducadoXbox} else ${caducado} end)::timestamp
          or coalesce(${userGames.earnedTotal}, 0) > (
          select count(*) from ${userTrophies}
          where ${userTrophies.gameId} = ${userGames.gameId}
            and ${userTrophies.userId} = ${userGames.userId}
            and ${userTrophies.earned} = true
        ))`,
      )
      // Bug real encontrado en vivo (18 sept 2026): esta cola es GLOBAL
      // (todos los usuarios a la vez) y ordenaba solo por antigüedad — con
      // DETALLES_POR_PASADA en 6 cada 15 min, un juego "solo viejo" (ya
      // tiene su detalle, hace más de HORAS_CADUCIDAD que no se refresca,
      // nada nuevo de verdad) le quitaba el turno a un juego con un
      // TROFEO REAL esperando (`earnedTotal` de la biblioteca por encima de
      // lo guardado — alguien lo jugó y consiguió algo, pero el detalle
      // todavía no lo sabe). El usuario lo notaba como "el cron no
      // funciona" hasta que abría la ficha del juego a mano, que sí fuerza
      // ese sync concreto (ver el `outOfSync` de `getGameDetail`). Ahora los
      // "fuera de sincronía" van SIEMPRE primero; entre ellos y entre el
      // resto, el más rancio primero.
      .orderBy(sql`
        (coalesce(${userGames.earnedTotal}, 0) > (
          select count(*) from ${userTrophies}
          where ${userTrophies.gameId} = ${userGames.gameId}
            and ${userTrophies.userId} = ${userGames.userId}
            and ${userTrophies.earned} = true
        )) desc,
        ${userGames.trophiesSyncedAt} asc nulls first
      `)
      .limit(DETALLES_POR_PASADA);

    let xboxDetalles = 0;

    for (const ficha of sinDetalle) {
      if (Date.now() - arranque > PRESUPUESTO_MS - MARGEN_MS) {
        agotado = true;
        break;
      }

      try {
        // El join ya descarta "manual", que no tiene API detrás.
        if (ficha.platform === "manual") continue;

        if (ficha.platform === "xbox") {
          if (xboxDetalles >= XBL_DETALLES_POR_PASADA) continue;
          xboxDetalles++;
        }

        await conTope(
          syncGameTrophies(ficha.userId, { platform: ficha.platform, accountId: ficha.accountId }, ficha.gameId),
          arranque,
        );
        detalles++;
      } catch (error) {
        console.error("[cron-sync] detalle", ficha.gameId, error);
      }
    }
  }

  // Clasificación por edades. La única fuente que la tiene para todo el
  // catálogo es IGDB: Steam solo da `required_age`, que vale 0 en casi todos
  // los juegos, y PSN no la da en absoluto. Va en lote (una consulta por
  // tanda) porque son cientos de juegos y una llamada por cabeza se comería
  // el límite de IGDB.
  let clasificados = 0;

  if (!agotado) {
    try {
      const sinPegi = await db
        .select({ id: games.id, title: games.title })
        .from(games)
        .where(isNull(games.pegi))
        // Al azar: los juegos que IGDB no conoce se quedarían para siempre los
        // primeros de la cola y taparían al resto en cada pasada.
        .orderBy(sql`random()`)
        .limit(PEGI_POR_PASADA);

      if (sinPegi.length > 0) {
        // Se le pasa hasta cuándo puede buscar: el resto queda para la
        // pasada siguiente, que es mejor que morir a mitad.
        const encontrados = await pegiPorTitulo(
          sinPegi.map((g) => g.title),
          arranque + PRESUPUESTO_MS - MARGEN_MS,
        );

        // Antes esto era un UPDATE por juego (hasta 30 round-trips
        // secuenciales) dentro de un presupuesto ya recortado a propósito a
        // 22s por los timeouts reales de cron-job.org (ver el comentario
        // grande al principio de este archivo) — un único UPDATE con CASE
        // hace lo mismo en un solo viaje.
        const clasificadosAhora = sinPegi.filter((juego) => encontrados.has(juego.title));
        if (clasificadosAhora.length > 0) {
          await db.execute(sql`
            UPDATE ${games} SET pegi = CASE id
              ${sql.join(
                clasificadosAhora.map((juego) => sql`WHEN ${juego.id} THEN ${encontrados.get(juego.title)}`),
                sql` `,
              )}
            END
            WHERE id IN (${sql.join(clasificadosAhora.map((juego) => sql`${juego.id}`), sql`, `)})
          `);
          clasificados += clasificadosAhora.length;
        }
      }
    } catch (error) {
      // Que IGDB falle no puede tumbar la sincronización, que es lo importante.
      console.error("[cron-sync] pegi", error);
    }
  }

  // Limpieza de `sync_run`: solo alimenta el "Historial de sincronización"
  // de Ajustes → Plataformas, que ya limita a las 20 más recientes
  // (getSyncHistory) — nadie mira más atrás de 30 días. Añadido el 15 de
  // septiembre de 2026: con el cron corriendo cada 15 min de verdad (antes
  // 1 vez al día), la tabla pasó de 4-40 filas/día a ~800/día — sin límite,
  // crecería para siempre. Un DELETE barato (unos pocos miles de filas hoy),
  // corre siempre, incluso si `agotado` — es independiente del resto y no
  // vale la pena dejarlo para la pasada siguiente.
  // Alertas de precio (lib/priceAlerts.ts): unas pocas por pasada, con el
  // tiempo que sobre. Cada una es una llamada a Steam (cacheada 1 h), así
  // que con el cron cada 10 min cada alerta se revisa varias veces al día.
  let avisosPrecio = 0;
  if (!agotado) {
    try {
      avisosPrecio = await comprobarAlertasPrecio(arranque + PRESUPUESTO_MS - MARGEN_MS / 2);
    } catch (error) {
      console.error("[cron-sync] alertas de precio", error);
    }
  }

  // Resumen semanal por Discord (lib/resumenSemanal.ts): solo hace algo los
  // domingos por la tarde, unos pocos usuarios por pasada.
  let resumenesSemanales = 0;
  if (!agotado) {
    try {
      resumenesSemanales = await enviarResumenesSemanales(arranque + PRESUPUESTO_MS - MARGEN_MS / 2);
    } catch (error) {
      console.error("[cron-sync] resumen semanal", error);
    }
    // Y por correo, a quien se dio de alta (lib/correo.ts).
    try {
      resumenesSemanales += await enviarCorreosSemanales(arranque + PRESUPUESTO_MS - MARGEN_MS / 2);
    } catch (error) {
      console.error("[cron-sync] resumen por correo", error);
    }
  }

  // Avisos automáticos (lib/avisosAutomaticos.ts): perdibles al empezar un
  // juego, lanzamientos de deseados y adelantos en la liga del mes. Cada
  // uno en su try: que falle uno no se lleva por delante a los otros.
  const avisosAuto = { perdibles: 0, unoParaPlatino: 0, lanzamientos: 0, adelantos: 0, sesiones: 0, retosCoop: 0, retosAmigos: 0 };
  if (!agotado) {
    const limite = arranque + PRESUPUESTO_MS - MARGEN_MS / 2;
    for (const [clave, tarea] of [
      ["perdibles", () => avisarPerdibles(limite)],
      ["unoParaPlatino", () => avisarUnoParaPlatino(limite)],
      ["lanzamientos", () => avisarLanzamientos(limite)],
      ["adelantos", () => avisarAdelantos(limite)],
      ["sesiones", () => recordarSesiones(limite)],
      ["retosCoop", () => revisarRetosCoop(limite)],
      ["retosAmigos", () => cerrarRetosAmigos(limite)],
    ] as const) {
      if (Date.now() > limite) break;
      try {
        avisosAuto[clave] = await tarea();
      } catch (error) {
        console.error(`[cron-sync] avisos ${clave}`, error);
      }
    }
  }

  // Aviso al desarrollador si el NPSSO del servidor falla o está a punto de
  // caducar (lib/credencialPsn.ts). Va siempre: usa el token en caché, y es
  // justo lo que explica una pasada en la que PSN no sincroniza a nadie.
  let credencialPsn: string | null = null;
  try {
    credencialPsn = await revisarCredencialPsn();
  } catch (error) {
    console.error("[cron-sync] credencial PSN", error);
  }

  // Registro diario de horas (lib/horasPeriodo.ts): solo inserta los juegos
  // cuyo total ha cambiado, así que en la mayoría de pasadas no escribe nada.
  let horasRegistradas = 0;
  try {
    horasRegistradas = await registrarHorasDelDia();
  } catch (error) {
    console.error("[cron-sync] registro de horas", error);
  }

  const RETENCION_SYNC_RUN_DIAS = 30;
  let borrados = 0;

  try {
    const limite = new Date(Date.now() - RETENCION_SYNC_RUN_DIAS * 24 * 60 * 60 * 1000);
    const eliminadas = await db.delete(syncRuns).where(lt(syncRuns.createdAt, limite)).returning({ id: syncRuns.id });
    borrados = eliminadas.length;
  } catch (error) {
    console.error("[cron-sync] limpieza sync_run", error);
  }

  // Vigilancia (lib/vigilancia.ts): avisa al desarrollador si la
  // sincronización ha fallado para todos o, una vez por hora, si Steam,
  // Xbox o IGDB rechazan su clave. Nunca lanza.
  const vigilancia = await vigilarServidor(resultados);

  // Bandeja de avisos (lib/bandeja.ts): fuera lo de hace más de 60 días.
  try {
    await limpiarAvisosViejos();
  } catch (error) {
    console.error("[cron-sync] limpieza de avisos", error);
  }

  // Sesiones caducadas: Auth.js solo borra una al intentar usarla, así que
  // los tokens de la app Android y de la extensión que nadie vuelve a usar
  // (ver lib/mobileAuth.ts) se quedaban en `session` para siempre.
  try {
    await db.delete(sessions).where(lt(sessions.expires, new Date()));
  } catch (error) {
    console.error("[cron-sync] limpieza session", error);
  }

  // Contadores del limitador (lib/rateLimit.ts): la ventana más larga es de
  // 10 minutos, así que lo de hace más de un día ya no cuenta para nada.
  // Falla en silencio si la tabla aún no existe (scripts/migraciones/crear-tabla-rate-limit.mts).
  try {
    await db.delete(rateLimits).where(lt(rateLimits.ventana, new Date(Date.now() - 24 * 60 * 60 * 1000)));
  } catch {
    // Sin tabla todavía: nada que limpiar.
  }

  // Palmarés: cerrar el mes que acaba de terminar y las ligas privadas
  // vencidas. Ver el comentario grande al principio de lib/trophyCase.ts —
  // se hace aquí, no en un cron aparte, porque son comprobaciones baratas e
  // idempotentes (el índice único hace que repetirlas de más no duplique
  // nada) y el plan Hobby de Vercel no da crons ilimitados. Va siempre,
  // incluso con `agotado`: no toca ninguna API externa, solo la propia base.
  let premiosLigaMensual = 0;
  let guerrasCerradas = 0;
  let temporadasCerradas = 0;
  let premiosLigasPrivadas = 0;
  try {
    premiosLigaMensual = await cerrarLigaMensualSiToca();
    temporadasCerradas = await cerrarTemporadaAnteriorSiToca().catch((error) => {
      console.error("[cron-sync] temporada", error);
      return 0;
    });
    guerrasCerradas = await cerrarGuerrasVencidas().catch((error) => {
      console.error("[cron-sync] guerras de clanes", error);
      return 0;
    });
    premiosLigasPrivadas = await cerrarLigasPrivadasVencidas();
  } catch (error) {
    console.error("[cron-sync] palmarés", error);
  }

  // Latido: la hora de esta pasada, para Admin → Sistema (lib/avisoDesarrollador.ts).
  // Las marcas horarias de la vigilancia de hace más de dos días ya no sirven.
  try {
    const desarrollador = await idDesarrollador();
    if (desarrollador) {
      await apuntarPasadaCron(desarrollador);
      await db
        .delete(notificationLog)
        .where(and(eq(notificationLog.tipo, "vigilancia-hora"), lt(notificationLog.enviadoAt, new Date(Date.now() - 2 * 86_400_000))));
    }
  } catch (error) {
    console.error("[cron-sync] latido", error);
  }

  // Registro de eventos (lib/registro.ts, Admin → Registro): el resumen de
  // la pasada, cada cuenta que falla y las alertas mandadas. Y limpieza de lo
  // viejo del registro y del tráfico (lib/trafico.ts).
  const fallidas = resultados.filter((r) => r.error !== undefined);
  for (const f of fallidas.slice(0, 20)) await registrar("aviso", "sync", f.error ?? "Error al sincronizar", { userId: f.userId });
  for (const alerta of vigilancia) await registrar("error", "vigilancia", alerta);
  if (credencialPsn) await registrar("error", "psn", `NPSSO de PSN: ${credencialPsn}`);
  await registrar(fallidas.length > 0 && fallidas.length === resultados.length ? "error" : "info", "cron", `Pasada: ${resultados.length - fallidas.length} sincronizadas, ${fallidas.length} con error`, {
    segundos: Math.round((Date.now() - arranque) / 1000),
    fichasRellenadas: detalles,
    pendientesPorTiempo: agotado,
  });
  await limpiarRegistro();
  await limpiarTrafico();

  return NextResponse.json({
    sincronizados: resultados.filter((r) => r.error === undefined).length,
    fallidos: resultados.filter((r) => r.error !== undefined).length,
    fichasRellenadas: detalles,
    clasificacionesPegi: clasificados,
    syncRunBorrados: borrados,
    avisosPrecio,
    avisosAuto,
    horasRegistradas,
    guerrasCerradas,
    temporadasCerradas,
    resumenesSemanales,
    credencialPsn,
    vigilancia,
    premiosLigaMensual,
    premiosLigasPrivadas,
    pendientesPorTiempo: agotado,
    segundos: Math.round((Date.now() - arranque) / 1000),
    resultados,
  });
}
