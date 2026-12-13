/* eslint-disable @next/next/no-img-element */
import Link from "@/components/Enlace";
import { notFound } from "next/navigation";
import { getRetirados } from "@/lib/retirados";
import { MAX_CAZAS } from "@/lib/retiradosReglas";
import { extrasPlatinables } from "@/lib/platinablesExtras";
import { MarcasJuego } from "@/components/MarcasJuego";
import { getTranslations, getLocale } from "next-intl/server";
import { auth } from "@/auth";
import { Avatar } from "@/components/Avatar";
import { CollectionPicker } from "@/components/Collections";
import { GameNotes } from "@/components/GameNotes";
import { AcquisitionEditor } from "@/components/AcquisitionEditor";
import { CommunityRating } from "@/components/CommunityRating";
import { Stars } from "@/components/Stars";
import { gradeLabel, TrophyIcon } from "@/components/TrophyIcon";
import { TrophyPhoto } from "@/components/TrophyList";
import { ReviewEditor } from "@/components/ReviewEditor";
import { TrophyList } from "@/components/TrophyList";
import { ManualGameStatus } from "@/components/ManualGameStatus";
import { listCollections } from "@/lib/collections";
import { getGameDetails } from "@/lib/igdb/client";
import { colorFor, coverGradient, formatoPorcentaje, rarity, relativeDate } from "@/lib/design";
import { getGameDetail, getLibrary, getProfileByHandle, resolveAvatarUrl } from "@/lib/profiles";
import { getCommunityRating } from "@/lib/ratings";
import { gameProgress, nextSteps, repartoDlc, summarise } from "@/lib/stats";
import { aUnTrofeoDelPlatino, getHitoReservado, proximoHito } from "@/lib/milestones";
import { generarDiarioPlatino } from "@/lib/diarioPlatino";
import { DiarioPlatino } from "@/components/DiarioPlatino";
import { ReservarHitoButton } from "@/components/ReservarHitoButton";
import { AvisoHitoReservado } from "@/components/AvisoHitoReservado";
import { dificultadDeJuego } from "@/lib/difficulty";
import { estimarEta } from "@/lib/eta";
import { EtaPlatinoCard } from "@/components/EtaPlatino";
import { PlanPlatinoCard } from "@/components/PlanPlatino";
import { planPlatino } from "@/lib/planPlatino";
import { HltbCard } from "@/components/HltbCard";
import { AutoSyncHltb } from "@/components/AutoSyncHltb";
import type { Trophy } from "@/lib/types";
import { Pegi } from "@/components/Pegi";
import { CompartirImagen } from "@/components/CompartirImagen";
import { BackButton } from "@/components/BackButton";
import { AutoSyncJuego } from "@/components/AutoSyncJuego";
import { IgnorarHoras } from "@/components/IgnorarHoras";
import { horasDeLaPlataforma } from "@/lib/horasIgnoradas";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { games } from "@/db/schema";
import { MarcaDeclarado } from "@/components/MarcaDeclarado";
import { esDeclarada } from "@/lib/declarado";
import { idiomaActual } from "@/lib/trofeosIdioma";
import { Suspense } from "react";
import { EstadisticasJuegoCard } from "@/components/EstadisticasJuegoCard";

async function ProximoRow({ trophy }: { trophy: Trophy }) {
  const [t, idioma] = await Promise.all([getTranslations("Biblioteca"), getLocale()]);
  const r = trophy.rarityPercent !== undefined ? rarity(trophy.rarityPercent, idioma) : null;

  return (
    <div
      className="grid grid-cols-[52px_1fr] items-center gap-4 rounded-2xl p-4 sm:grid-cols-[52px_1fr_190px] sm:gap-[18px]"
      style={{ border: "1px solid var(--border)", background: "linear-gradient(var(--surface), var(--background))" }}
    >
      <TrophyPhoto trophy={trophy} size={52} />

      <div className="min-w-0">
        <p className="text-[0.9375rem] font-semibold">{trophy.name}</p>
        {trophy.detail && <p className="mt-1 text-[0.8125rem] text-muted">{trophy.detail}</p>}

        {trophy.progress && trophy.progress.current > 0 && (
          <div className="mt-2.5 flex max-w-[300px] items-center gap-3">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.round((trophy.progress.current / trophy.progress.target) * 100)}%`,
                  background: "var(--gold)",
                }}
              />
            </div>
            <span className="text-xs font-bold tabular-nums">
              {trophy.progress.current}/{trophy.progress.target}
            </span>
          </div>
        )}
      </div>

      <div className="col-span-2 flex items-center justify-between gap-3 sm:col-span-1 sm:block sm:text-right">
        <p className="text-[0.6875rem] font-bold uppercase tracking-[0.1em]" style={{ color: colorFor(trophy.grade) }}>
          {gradeLabel(trophy.grade, t)}
        </p>
        {r && (
          <p
            className="mt-1.5 inline-block rounded-full px-2.5 py-1 text-[0.6875rem] font-bold uppercase tracking-[0.08em]"
            style={{ background: r.bg, color: r.fg }}
          >
            {r.label} · {formatoPorcentaje(trophy.rarityPercent!, idioma)}
          </p>
        )}
      </div>
    </div>
  );
}

/** Título de pestaña con el juego: antes salía solo "Paragon" en todas las fichas. */
export async function generateMetadata({ params }: { params: Promise<{ handle: string; gameId: string }> }) {
  const { handle, gameId } = await params;
  const [juego] = await db.select({ title: games.title }).from(games).where(eq(games.id, decodeURIComponent(gameId))).limit(1);
  return { title: juego ? `${juego.title} · @${handle} · Paragon` : "Paragon" };
}

export default async function JuegoPage({
  params,
}: {
  params: Promise<{ handle: string; gameId: string }>;
}) {
  const idioma = await getLocale();
  const { handle, gameId } = await params;

  const t = await getTranslations("Biblioteca");

  const profile = await getProfileByHandle(handle);
  if (!profile) notFound();

  const game = await getGameDetail(profile, gameId, await idiomaActual());
  if (!game) notFound();
  // Tus marcas (lib/retirados.ts): instalado, oculto en tu perfil y fecha objetivo.
  // Un juego oculto de tu perfil público no se abre para nadie más (8 nov 2026).
  const marcas = await getRetirados(profile.userId);
  if (marcas.ocultosPerfil.has(game.id) && (await auth())?.user?.id !== profile.userId) notFound();

  // Fondo de la cabecera (7 oct 2026, "la veo sosa"): el artwork del juego
  // en IGDB (o una captura); sin nada, la carátula ampliada y desenfocada.
  // getGameDetails va cacheado 6 h (lib/igdb/client.ts).
  const detallesIgdb = game.igdbId ? await getGameDetails(game.igdbId).catch(() => null) : null;
  const fondoCabecera = detallesIgdb?.artworkUrl ?? detallesIgdb?.screenshots?.[0] ?? null;

  const progress = gameProgress(game);
  const siguientes = nextSteps(game.trophies);
  const played = relativeDate(game.lastPlayedAt, idioma);

  // Las carpetas son de quien mira, no de quien se mira: solo tiene sentido
  // organizar la biblioteca propia.
  const session = await auth();
  const esMio = session?.user?.id === profile.userId;
  // Amigos que lo tienen empezado y sin platinar (lib/platinablesExtras.ts), para hacerlo juntos.
  const amigosAMedias = esMio && !gameProgress(game).platinumEarned
    ? ((await extrasPlatinables(profile.userId, [game.id]).catch(() => null))?.get(game.id)?.amigos ?? [])
    : [];
  // Dato original de la plataforma (aunque esté ignorado) para el interruptor
  // "ignorar horas" — `game.playtimeMinutes` ya viene sin las ignoradas.
  const horasPlataforma = esMio ? await horasDeLaPlataforma(profile.userId, gameId).catch(() => null) : null;
  const carpetas = esMio ? await listCollections(profile.userId) : [];
  const valoracion = await getCommunityRating(game.id);

  // Cerrojo de Hitos: solo se calcula en tu propio perfil — es tu reserva,
  // a nadie más le importa ni puede tocarla (ver toggleReservarHitoAction).
  const hito = esMio
    ? await (async () => {
        const { games: bibliotecaCompleta } = await getLibrary(profile);
        const platinosActuales = summarise(bibliotecaCompleta).platinos;
        return {
          numero: proximoHito(platinosActuales),
          faltan: proximoHito(platinosActuales) - platinosActuales,
          reservado: await getHitoReservado(profile.userId, platinosActuales),
        };
      })()
    : null;

  // ¿Toca refrescar este juego solo, en segundo plano? Las cuatro
  // condiciones, todas necesarias (ver AutoSyncJuego.tsx para el porqué de
  // cada una):
  //
  // 1. Es TU juego. Si no, cualquiera podría gastar cuota de APIs ajena solo
  //    abriendo el perfil público de otra persona muchas veces.
  // 2. PSN o Steam. Xbox NO: OpenXBL da 150 peticiones/hora compartidas
  //    entre TODOS los usuarios de Paragon (ver lib/xbl/client.ts), así que
  //    refrescar al abrir una ficha se comería la cuota de todo el mundo.
  //    Los juegos manuales tampoco tienen nada que sincronizar.
  // 3. Hace más de 6 horas de la última comprobación. Menos que eso no
  //    compensa: el trofeo lleva ahí desde la última vez que miraste.
  // 4. Ya se ha sincronizado alguna vez. Si no, `getGameDetail` acaba de
  //    hacerlo él mismo unas líneas más arriba, de forma bloqueante.
  const HORAS_PARA_REFRESCAR = 6;
  const sincronizadoHace = game.trophiesSyncedAt
    // eslint-disable-next-line react-hooks/purity -- Server Component: se renderiza una vez por petición, Date.now() es la hora de esa petición.
    ? Date.now() - new Date(game.trophiesSyncedAt).getTime()
    : null;
  const tocaRefrescar =
    esMio &&
    (game.platform === "psn" || game.platform === "steam") &&
    sincronizadoHace !== null &&
    sincronizadoHace > HORAS_PARA_REFRESCAR * 60 * 60 * 1000;

  // El platino solo depende del juego base: contar también los trofeos de DLC
  // inflaba "lo que te falta" con cosas que no cuentan para él.
  const reparto = repartoDlc(game.trophies);
  const dificultad = dificultadDeJuego(game.trophies);
  const diario = progress.platinumEarned ? generarDiarioPlatino(game.trophies) : null;
  const faltanBase = reparto.base.total - reparto.base.earned;

  const faltanParaPlatino =
    progress.hasPlatinum && !progress.platinumEarned
      ? reparto.base.total > 0
        ? faltanBase
        : progress.total - progress.earned
      : null;

  // Sin sistema de platino (Steam), la meta es simplemente terminar el
  // juego: lo que falta es el resto del total. Con platino, es lo mismo que
  // ya se enseña arriba en "Trofeos para el platino".
  const faltanParaMeta = faltanParaPlatino ?? (
    !progress.hasPlatinum && progress.percent < 100 ? progress.total - progress.earned : 0
  );
  const eta = faltanParaMeta > 0 ? estimarEta(game.trophies, faltanParaMeta) : null;
  // Plan de platino guiado (5 nov 2026): solo mientras quede algo por hacer.
  const plan = faltanParaMeta > 0 ? planPlatino(game.trophies) : null;

  return (
    <div className="-mx-4 -mt-9 sm:-mx-7">
      <div
        className="relative overflow-hidden border-b border-border"
        style={{ background: "linear-gradient(135deg, #2b1b3f 0%, #16233d 55%, #0b1018 100%)" }}
      >
        {fondoCabecera ? (
          <img src={fondoCabecera} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover opacity-45" />
        ) : (
          game.iconUrl && (
            <img src={game.iconUrl} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-30 blur-2xl" />
          )
        )}
        {/* Oscurece de abajo y desde la izquierda, donde va el texto. */}
        <div
          className="absolute inset-0"
          style={{ background: "linear-gradient(rgba(10, 13, 19, 0.35), rgba(10, 13, 19, 0.92)), linear-gradient(90deg, rgba(10, 13, 19, 0.75), rgba(10, 13, 19, 0.15))" }}
        />
        <div className="relative mx-auto max-w-[1240px] px-7 pb-9 pt-7">
          <BackButton
            fallbackHref={`/u/${handle}`}
            label={t("GameDetailPage.backLabel", { handle })}
            className="mb-0 inline-flex rounded-full px-3.5 py-1.5 normal-case tracking-normal"
            dark
          />

          <div className="mt-7 grid items-end gap-6 lg:grid-cols-[150px_1fr_280px]">
            <span
              className="relative flex h-[100px] w-[100px] shrink-0 items-center justify-center overflow-hidden rounded-[20px] lg:h-[150px] lg:w-[150px]"
              style={{ background: coverGradient(game.id), boxShadow: "0 20px 50px rgba(0, 0, 0, 0.55)" }}
            >
              {game.iconUrl && (
                <img loading="lazy" decoding="async" src={game.iconUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
              )}
            </span>

            <div className="min-w-0">
              <p className="mb-2.5 flex items-center gap-2.5 text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-muted">
                <span
                  className="rounded-md px-2.5 py-1"
                  style={{ background: "rgb(var(--accent-rgb) / 0.14)", border: "1px solid rgb(var(--accent-rgb) / 0.3)", color: "var(--accent-text)" }}
                >
                  {game.deviceLabel}
                  {esDeclarada(game.platform) && <MarcaDeclarado />}
                </span>
                {game.pegi && <Pegi edad={game.pegi} size="md" />}
                {played && t("GameDetailPage.playedAgo", { played })}
              </p>

              <h1 className="font-heading text-4xl font-bold uppercase leading-none tracking-[-0.01em] lg:text-[3.25rem]">
                {game.title}
              </h1>

              {/* flex-wrap: con el botón de Reservar hito nuevo son ya 3
                  píldoras en esta fila — sin envolver, en móvil se saldría
                  del ancho de la pantalla en vez de bajar a una segunda
                  línea. */}
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Link
                  href={`/juego/${game.igdbId ?? game.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1.5 text-xs font-semibold text-muted transition-colors hover:bg-white/10 hover:text-white"
                  title={t("GameDetailPage.globalPageTitleAttr")}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="2" y1="12" x2="22" y2="12" />
                    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                  </svg>
                  {t("GameDetailPage.globalPageLink")}
                </Link>
                <a
                  href={`https://www.google.com/search?q=${encodeURIComponent(t("GameDetailPage.externalGuideQuery", { title: game.title }))}`}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1.5 text-xs font-semibold text-muted transition-colors hover:bg-white/10 hover:text-white"
                  title={t("GameDetailPage.externalGuideTitleAttr")}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
                  </svg>
                  {t("GameDetailPage.externalGuideLink")}
                </a>
                {esMio && hito && !progress.platinumEarned && (
                  <ReservarHitoButton
                    gameId={game.id}
                    numero={hito.numero}
                    reservadoInicial={hito.reservado?.gameId === game.id}
                  />
                )}
              </div>
              {esMio && (
                <MarcasJuego
                  gameId={game.id}
                  instaladoInicial={marcas.instalados.has(game.id)}
                  ocultoInicial={marcas.ocultosPerfil.has(game.id)}
                  reservado={!progress.platinumEarned && hito?.reservado?.gameId === game.id}
                  fechaInicial={marcas.fechaObjetivo}
                  cazaInicial={marcas.cazas.includes(game.id)}
                  platinado={progress.platinumEarned}
                  textos={{
                    caza: t("GameDetailPage.marcas.caza"),
                    cazaActiva: t("GameDetailPage.marcas.cazaActiva"),
                    cazaAyuda: t("GameDetailPage.marcas.cazaAyuda"),
                    cazaLlena: t("GameDetailPage.marcas.cazaLlena", { n: MAX_CAZAS }),
                    instalado: t("GameDetailPage.marcas.instalado"),
                    instaladoAyuda: t("GameDetailPage.marcas.instaladoAyuda"),
                    oculto: t("GameDetailPage.marcas.oculto"),
                    ocultoTitulo: t("GameDetailPage.marcas.ocultoTitulo"),
                    fecha: t("GameDetailPage.marcas.fecha"),
                    quedan: t("GameDetailPage.marcas.quedan", { n: "{n}" }),
                    queda1: t("GameDetailPage.marcas.queda1"),
                    hoy: t("GameDetailPage.marcas.hoy"),
                    tarde: t("GameDetailPage.marcas.tarde", { n: "{n}" }),
                    tarde1: t("GameDetailPage.marcas.tarde1"),
                    quitarFecha: t("GameDetailPage.marcas.quitarFecha"),
                  }}
                />
              )}
              {amigosAMedias.length > 0 && (
                <p className="mt-3 text-sm text-muted">
                  {t("GameDetailPage.marcas.amigos")}{" "}
                  {amigosAMedias.map((a, i) => (
                    <span key={a.handle ?? i}>
                      {i > 0 && ", "}
                      {a.handle ? (
                        <Link href={`/u/${a.handle}/${game.id}`} className="font-semibold text-foreground hover:text-[var(--accent-text)]">
                          {a.nombre ?? `@${a.handle}`}
                        </Link>
                      ) : (
                        a.nombre
                      )}{" "}
                      ({a.percent} %)
                    </span>
                  ))}
                  {" · "}
                  <Link href="/sesiones" className="font-semibold text-accent hover:underline">
                    {t("GameDetailPage.marcas.sesion")}
                  </Link>
                </p>
              )}

              <div className="mt-5 flex max-w-[560px] items-center gap-4">
                <div
                  className="relative h-3 flex-1 overflow-hidden rounded-full"
                  style={{ background: "rgba(10, 13, 19, 0.7)", border: "1px solid var(--border)" }}
                >
                  <div
                    className="absolute inset-y-0 left-0 rounded-full"
                    style={{ width: `${progress.percent}%`, background: "var(--accent-grad-h)" }}
                  />
                </div>
                <span className="font-heading text-2xl font-bold">{progress.percent}%</span>
              </div>

              {/* El desglose por metal solo existe en PSN; donde no lo hay,
                  el dato honesto es cuántos logros llevas del total. */}
              <div className="mt-4 flex flex-wrap items-center gap-5">
                {game.defined && game.earned ? (
                  (["platinum", "gold", "silver", "bronze"] as const).map((grade) => (
                    <div key={grade} className="flex items-center gap-2">
                      <TrophyIcon grade={grade} size={18} />
                      <span className="font-heading text-[0.9375rem] font-bold">
                        {game.earned![grade]}
                      </span>
                      <span className="text-[0.6875rem] text-muted">
                        {t("GameDetailPage.ofLabel")} {game.defined![grade]} {gradeLabel(grade, t).toLowerCase()}
                        {game.defined![grade] === 1 ? "" : "s"}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="flex items-center gap-2">
                    <TrophyIcon grade="platinum" size={18} />
                    <span className="font-heading text-[0.9375rem] font-bold">
                      {progress.earned}
                    </span>
                    <span className="text-[0.6875rem] text-muted">
                      {t("GameDetailPage.ofAchievements", { count: progress.total })}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {faltanParaPlatino !== null && (
              <div
                className="rounded-[18px] p-[22px]"
                style={{ border: "1px solid var(--border)", background: "rgba(13, 19, 28, 0.75)", backdropFilter: "blur(8px)" }}
              >
                <p className="font-heading text-5xl font-bold leading-[0.9] text-platinum lg:text-[3.5rem]">
                  {faltanParaPlatino}
                </p>
                <p className="mt-2.5 text-[0.6875rem] font-bold uppercase tracking-[0.12em]" style={{ color: "var(--accent-text)" }}>
                  {t("GameDetailPage.trophiesForPlatinum")}
                </p>
                {reparto.tieneDlc && (
                  <p className="mt-2 text-[0.6875rem] text-muted">
                    {t("GameDetailPage.excludingDlc", { count: reparto.dlc.total - reparto.dlc.earned })}
                  </p>
                )}
              </div>
            )}

            {/* Platino hecho pero quedan trofeos: son de DLC, y sin decirlo
                la barra al 77% parece que falta juego por terminar. */}
            {reparto.baseCompletoConDlcPendiente && (
              <div
                className="rounded-[18px] p-[22px]"
                style={{ border: "1px solid var(--border)", background: "rgba(13, 19, 28, 0.75)", backdropFilter: "blur(8px)" }}
              >
                <p className="font-heading text-5xl font-bold leading-[0.9] text-platinum lg:text-[3.5rem]">
                  {reparto.dlc.total - reparto.dlc.earned}
                </p>
                <p className="mt-2.5 text-[0.6875rem] font-bold uppercase tracking-[0.12em]" style={{ color: "var(--accent-text)" }}>
                  {t("GameDetailPage.pendingDlcTrophies")}
                </p>
                <p className="mt-2 text-[0.6875rem] text-muted">
                  {t("GameDetailPage.baseCompleteDlcRemaining")}
                </p>
              </div>
            )}

            {esMio && progress.platinumEarned && (
              <CompartirImagen
                url={`/api/trophy-card/${handle}/${encodeURIComponent(game.id)}`}
                nombreArchivo={`paragon-platino-${game.id}.png`}
                tituloCompartir={t("GameDetailPage.sharePlatinumTitle", { title: game.title })}
                className="flex items-center justify-center gap-2 rounded-[18px] p-[18px] text-[0.8125rem] font-bold text-platinum transition-colors hover:text-white disabled:opacity-50"
                style={{ border: "1px solid rgb(159 212 236 / 0.35)", background: "rgba(13, 19, 28, 0.75)" }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                  <polyline points="16 6 12 2 8 6" />
                  <line x1="12" y1="2" x2="12" y2="15" />
                </svg>
                {t("GameDetailPage.sharePlatinum")}
              </CompartirImagen>
            )}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1240px] space-y-9 px-7 pb-24 pt-9">
        {tocaRefrescar && <AutoSyncJuego gameId={game.id} />}

        {dificultad && (
          <section
            className="rounded-[18px] p-5"
            style={{ border: "1px solid var(--border)", background: "var(--surface)" }}
          >
            <h2 className="mb-2.5 text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-muted">
              {t("GameDetailPage.difficultyHeading", {
                basis: dificultad.desdePlatino ? "platinum" : "hundred",
              })}
            </h2>

            <div className="flex flex-wrap items-center gap-3.5">
              <span
                className="rounded-lg px-3 py-1.5 text-[0.9375rem] font-bold text-white"
                style={{ background: dificultad.color }}
              >
                {dificultad.etiqueta}
              </span>

              {/* Diez barritas (escala 1-10, la misma que usan sitios como
                  PSNProfiles): se ve de un vistazo sin tener que saber qué
                  significa un 0,4% de rareza. */}
              <span className="flex items-center gap-1" aria-hidden="true">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <span
                    key={n}
                    className="h-4 w-2 rounded-sm"
                    style={{
                      background: n <= dificultad.nivel ? dificultad.color : "var(--border)",
                    }}
                  />
                ))}
              </span>

              <span className="text-[0.8125rem] text-muted">
                {t.rich("GameDetailPage.rarityStat", {
                  strong: (chunks) => (
                    <strong style={{ color: "var(--foreground)" }}>{chunks}</strong>
                  ),
                  percent: dificultad.rareza.toFixed(1),
                })}
              </span>
            </div>

            <p className="mt-3 text-[0.6875rem] leading-relaxed text-muted">
              {t("GameDetailPage.difficultyExplanation")}
            </p>
          </section>
        )}

        {/* Estadísticas dentro del juego (Steam): sin bloquear la ficha. */}
        {game.platform === "steam" && (
          <Suspense fallback={null}>
            <EstadisticasJuegoCard profile={profile} gameId={game.id} />
          </Suspense>
        )}

        <HltbCard hltb={game.hltb} />
        {/* `undefined` = nunca comprobado; `{}` = comprobado y sin dato —
            solo se dispara la búsqueda en el primer caso, para no repetirla
            en cada visita de un juego que de verdad no tiene tiempo en HLTB.
            `esMio &&` es IMPRESCINDIBLE, no cosmético — bug real encontrado
            en producción (10 sept 2026, verificado en el navegador):
            `syncHltbAction` (app/actions.ts) llama a `requireUserId()`, que
            hace `redirect("/entrar")` si no hay sesión. Sin este guard,
            CUALQUIER visitante sin sesión que mirara la ficha pública de un
            juego sin HLTB sincronizado (la mayoría — solo 2 juegos PSN lo
            tienen en producción ahora mismo) era expulsado a /entrar al
            segundo de cargar la página, sin poder ver la ficha. Mismo
            criterio que ya usa `AutoSyncJuego` un poco más arriba. */}
        {esMio && game.hltb === undefined && <AutoSyncHltb gameId={game.id} title={game.title} />}

        {eta && <EtaPlatinoCard eta={eta} esMio={esMio} />}

        {plan && plan.faltan > 0 && <PlanPlatinoCard plan={plan} gameId={game.id} esMio={esMio} />}

        {diario && <DiarioPlatino diario={diario} titulo={game.title} />}

        <section
          className="rounded-[18px] p-5"
          style={{ border: "1px solid var(--border)", background: "var(--surface)" }}
        >
          <div className="mb-2.5 flex items-center justify-between gap-3">
            <h2 className="text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-muted">
              {t("GameDetailPage.communityRatingHeading")}
            </h2>
            <Link
              href={`/juego/${encodeURIComponent(game.igdbId ?? game.id)}`}
              className="text-xs font-semibold text-accent hover:underline"
            >
              {t("GameDetailPage.viewAllStatsAndReviews")}
            </Link>
          </div>
          <CommunityRating rating={valoracion} />
        </section>

        {(esMio || game.review || game.rating) && (
          <section>
            {esMio ? (
              <ReviewEditor 
                gameId={game.id} 
                initialReview={game.review} 
                initialRating={game.rating ?? null} 
              />
            ) : (
              (game.review || game.rating) && (
                <div className="flex gap-3 p-5 border rounded-xl bg-surface border-border">
                  <Avatar src={resolveAvatarUrl(profile)} name={profile.displayName ?? handle} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap gap-2 mb-3 items-center">
                      <span className="text-xs font-bold uppercase tracking-widest text-[rgb(var(--accent-rgb))]">
                        {t("GameDetailPage.reviewBy", { name: profile.displayName ?? handle })}
                      </span>
                      {game.rating && <Stars value={game.rating} size={13} />}
                      {game.reviewDate && <span className="text-xs text-muted">{game.reviewDate.split("T")[0]}</span>}
                    </div>
                    {game.review && (
                      <p className="text-[0.9375rem] leading-relaxed whitespace-pre-wrap italic">
                        &quot;{game.review}&quot;
                      </p>
                    )}
                  </div>
                </div>
              )
            )}
          </section>
        )}

        {esMio && <CollectionPicker collections={carpetas} gameId={game.id} />}

        {esMio && <GameNotes gameId={game.id} initialNotes={game.notes} />}

        {esMio && horasPlataforma && horasPlataforma.minutos >= 60 && (
          <IgnorarHoras gameId={game.id} minutos={horasPlataforma.minutos} ignoradas={horasPlataforma.ignoradas} />
        )}

        {esMio && (
          <AcquisitionEditor
            gameId={game.id}
            format={game.acquisitionFormat}
            price={game.pricePaid}
            playtimeMinutes={game.playtimeMinutes}
          />
        )}

        {siguientes.length > 0 && (
          <section>
            <div className="mb-1.5 flex flex-wrap items-center gap-3">
              <h2 className="font-heading text-2xl font-bold">{t("GameDetailPage.nextStepsHeading")}</h2>
              <span
                className="rounded-full px-2.5 py-1 text-[0.6875rem] font-bold uppercase tracking-[0.08em]"
                style={{ background: "rgb(var(--accent-rgb) / 0.14)", border: "1px solid rgb(var(--accent-rgb) / 0.32)", color: "var(--accent-text)" }}
              >
                {t("GameDetailPage.nextStepsBadge")}
              </span>

              {/* Solo para el dueño: el modo enfoque sincroniza contra la
                  plataforma, así que en un perfil ajeno no pinta nada. */}
              {esMio && (
                <Link
                  href={`/u/${handle}/${gameId}/enfoque`}
                  className="ml-auto rounded-[10px] px-3.5 py-2 text-[0.8125rem] font-bold text-background transition-all hover:-translate-y-0.5 hover:shadow-[0_0_16px_rgb(var(--accent-rgb) / 0.4)]"
                  style={{ background: "var(--accent-grad)" }}
                >
                  {t("GameDetailPage.focusModeLink")}
                </Link>
              )}
            </div>
            <p className="mb-4 text-[0.8125rem] text-muted">
              {t("GameDetailPage.nextStepsExplanation")}
            </p>
            <div className="grid gap-2.5">
              {siguientes.map((trophy) => (
                <ProximoRow key={trophy.id} trophy={trophy} />
              ))}
            </div>
          </section>
        )}

        {game.platform === "manual" ? (
          esMio && <ManualGameStatus gameId={game.id} completed={progress.percent === 100} />
        ) : (
          <section>
            {esMio && hito?.reservado && hito.reservado.gameId !== game.id && aUnTrofeoDelPlatino(game) && (
              <AvisoHitoReservado hito={hito.reservado} handle={handle} />
            )}
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
              <h2 className="font-heading text-2xl font-bold">{t("GameDetailPage.allTrophiesHeading")}</h2>
              <span className="text-[0.8125rem] text-muted">
                {t("GameDetailPage.trophiesEarnedOf", { earned: progress.earned, total: progress.total })}
              </span>
            </div>
            <TrophyList
              trophies={game.trophies}
              gameTitle={game.title}
              gameId={game.id}
              platform={game.platform}
              esMio={esMio}
              showcaseTrophies={profile.showcaseTrophies ?? []}
            />
          </section>
        )}
      </div>
    </div>
  );
}
