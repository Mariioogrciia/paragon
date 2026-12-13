import Link from "@/components/Enlace";
import { metaPublica } from "@/lib/seo";
import { notFound, permanentRedirect } from "next/navigation";
import { HuecoAnuncio } from "@/components/HuecoAnuncio";
import { JsonLd } from "@/components/JsonLd";
import { datosJuego } from "@/lib/datosEstructurados";
import { dominioPublico } from "@/lib/site";
import { getTranslations, getLocale } from "next-intl/server";
import { nombreGenero, plataformasOrdenadas } from "@/lib/generosPlataformas";
import { auth } from "@/auth";
import { Avatar } from "@/components/Avatar";
import { PlatinosRapidos } from "@/components/PlatinosRapidos";
import { enlaceAfiliado, relTienda } from "@/lib/afiliados";
import { CommunityRating } from "@/components/CommunityRating";
import { CommunityDifficulty } from "@/components/CommunityDifficulty";
import { Stars } from "@/components/Stars";
import { StatTile } from "@/components/StatTile";
import { relativeDate } from "@/lib/design";
import { getGlobalGame, getGlobalGameStats, getGameReviews, ownsGame, getGameTrophyBreakdown, getMiProgreso, type MiProgreso } from "@/lib/community";
import { getCommunityRating } from "@/lib/ratings";
import { getDificultadComunidad, getMiVoto } from "@/lib/communityDifficulty";
import { getProfileByUserId } from "@/lib/profiles";
import { comparativaPreciosSteam, extraerSteamAppId } from "@/lib/prices";
import { historicoPreciosSteam } from "@/lib/itad";
import { PriceHistoryChart } from "@/components/PriceHistoryChart";
import { PLATFORM_LABEL } from "@/lib/types";
import { Pegi } from "@/components/Pegi";
import { getGameDetails, IgdbNotConfiguredError, releaseLabelEs } from "@/lib/igdb/client";
import { GameDetailsSidebar } from "@/components/GameDetailsSidebar";
import { ScreenshotStrip } from "@/components/ScreenshotStrip";
import { CardCarousel } from "@/components/CardCarousel";
import { PosterCard } from "@/components/PosterCard";
import { GameHeaderLogo } from "@/components/GameHeaderLogo";
import { GameVideos } from "@/components/GameVideos";
import { GameLanguages } from "@/components/GameLanguages";
import { GameDlcs } from "@/components/GameDlcs";
import { GameTrophyBreakdown } from "@/components/GameTrophyBreakdown";
import { SiteIcon } from "@/components/SiteIcon";
import { GameGuideLink } from "@/components/GameGuideLink";
import { BackButton } from "@/components/BackButton";
import { GameWishlistCard } from "@/components/GameWishlistCard";
import { CollectionPicker } from "@/components/Collections";
import { listCollections } from "@/lib/collections";
import { TrophyIcon } from "@/components/TrophyIcon";
import { AlertaPrecio } from "@/components/AlertaPrecio";
import { precioSteamEs } from "@/lib/steamPrecio";
import { getAlertaPrecio } from "@/lib/priceAlerts";

/**
 * La IMAGEN de la tarjeta social sale de `api/og/juego/[id]` (antes era un
 * `opengraph-image.tsx`, ver esa ruta). Lo que hay que declarar aqui es el titulo y
 * la descripcion de openGraph: sin ellos se heredan los del layout raiz y la
 * tarjeta salia titulada "Paragon" en vez de con el nombre del juego —
 * comprobado en el HTML, no supuesto.
 */
export async function metadatosFichaJuego({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const game = await getGlobalGame(decodeURIComponent(id));
  if (!game) return { title: "Juego · Paragon" };

  // Lo que se busca de verdad (12 nov 2026): "trofeos de X", "platino X", "lista de logros X".
  const titulo = game.hasPlatinum
    ? `Trofeos de ${game.title}: lista, platino y dificultad · Paragon`
    : `Logros de ${game.title}: lista completa y dificultad · Paragon`;
  const partes = [game.developer ?? game.publisher, (game.genres ?? []).slice(0, 2).map((g) => nombreGenero(g, "es")).join(", ")].filter(Boolean);
  const descripcion = game.hasPlatinum
    ? `Todos los trofeos de ${game.title} con su rareza, lo difícil que es el platino y cuánto tarda la comunidad en sacarlo${partes.length ? ` (${partes.join(" · ")})` : ""}.`
    : `Todos los logros de ${game.title} con su rareza, la dificultad del 100 % y el progreso de la comunidad${partes.length ? ` (${partes.join(" · ")})` : ""}.`;

  // Tarjeta social en dirección fija (api/og), la misma para la versión con
  // sesión y para la copia pública cacheada.
  const imagen = `/api/og/juego/${encodeURIComponent(id)}`;
  const meta = metaPublica(`/juego/${id}`, titulo, descripcion);
  return { ...meta, openGraph: { ...meta.openGraph, images: [imagen] }, twitter: { ...meta.twitter, images: [imagen] } };
}

export async function FichaJuego({
  params,
  conSesion = true,
}: {
  params: Promise<{ id: string }>;
  /** `false` en la copia pública cacheable (`(publico)`): ni se mira la sesión. */
  conSesion?: boolean;
}) {
  const idioma = await getLocale();
  const { id } = await params;
  const gameId = decodeURIComponent(id);

  const game = await getGlobalGame(gameId);
  if (!game) notFound();

  // Si hemos accedido con un ID legado (psn-...) pero tiene igdbId, redirigimos a la versión canónica unificada.
  if (!/^\d+$/.test(gameId) && game.igdbId) {
    // 308 y no 307 (12 nov 2026): así Google junta las dos URLs en la buena.
    permanentRedirect(`/juego/${game.igdbId}`);
  }

  const [stats, rating, dificultadComunidad, reviews, session, detalles, trophyBreakdown] = await Promise.all([
    getGlobalGameStats(gameId),
    getCommunityRating(gameId),
    getDificultadComunidad(gameId),
    getGameReviews(gameId),
    conSesion ? auth() : Promise.resolve(null),
    // Capturas, historia, temas, modos de juego y enlaces oficiales: viven en
    // IGDB, no en nuestra base (games no guarda ese detalle) — se piden en
    // vivo, cacheadas por el propio cliente de IGDB (ver getGameDetails).
    // Sin credenciales de IGDB, la ficha sigue funcionando: solo sin ese
    // bloque, igual que ya hace "Próximos lanzamientos".
    game.igdbId
      ? getGameDetails(game.igdbId).catch((error) => {
          if (!(error instanceof IgdbNotConfiguredError)) console.error("[juego-detalle-igdb]", error);
          return null;
        })
      : Promise.resolve(null),
    game.igdbId ? getGameTrophyBreakdown(game.igdbId) : Promise.resolve([]),
  ]);

  // AppID de Steam: el de nuestra propia base si alguien ya sincronizó una
  // copia (game.steamId), o si no el que enlaza IGDB (detalles.websites,
  // categoría "Steam") — así el comparador y el histórico de precios
  // funcionan para cualquier juego de PC del catálogo, no solo para los que
  // ya tiene alguien en su biblioteca. Necesita `detalles`, así que va
  // después del Promise.all de arriba, no dentro.
  const steamAppId = game.steamId ?? extraerSteamAppId(detalles?.websites);

  const [precios, historicoPrecios, precioSteam, alertaPrecio] = await Promise.all([
    // Buscamos ofertas si sabemos el ID de Steam
    steamAppId ? comparativaPreciosSteam(steamAppId) : Promise.resolve(null),
    // Histórico de precio a lo largo del tiempo (ITAD) — devuelve [] en
    // silencio si falta ITAD_API_KEY o no hay AppID de Steam, igual que el
    // resto de integraciones opcionales.
    steamAppId ? historicoPreciosSteam(steamAppId) : Promise.resolve([]),
    // Precio real en euros (Steam España) para la tarjeta de alerta de
    // precio: el de CheapShark de arriba es en dólares de EE. UU.
    steamAppId ? precioSteamEs(steamAppId) : Promise.resolve(null),
    steamAppId && session?.user?.id
      ? getAlertaPrecio(session.user.id, steamAppId).catch(() => null)
      : Promise.resolve(null),
  ]);

  let miFicha: string | null = null;
  // El id específico (p. ej. "steam-123") que posee el usuario, no el id de
  // la URL: en una ficha unificada por igdbId, `gameId` puede ser el
  // numérico y la biblioteca (`/u/[handle]/[gameId]`) espera el namespaced.
  let miGameId: string | null = null;
  let miVotoDificultad: number | null = null;
  let miProgreso: MiProgreso | null = null;
  // Las carpetas son propias de quien mira, no del juego — solo hace falta
  // pedirlas cuando de verdad hay sesión, igual que el resto de este bloque.
  let carpetas: Awaited<ReturnType<typeof listCollections>> = [];
  if (session?.user?.id) {
    let profile;
    [profile, miGameId, miVotoDificultad, carpetas] = await Promise.all([
      getProfileByUserId(session.user.id),
      ownsGame(session.user.id, gameId),
      getMiVoto(session.user.id, gameId),
      listCollections(session.user.id),
    ]);
    if (profile?.handle && miGameId) miFicha = `/u/${profile.handle}/${miGameId}`;
    if (miGameId) miProgreso = await getMiProgreso(session.user.id, miGameId);
  }
  const tieneJuego = miGameId !== null;

  const t = await getTranslations("Biblioteca.JuegoPage");
  const locale = await getLocale();

  // Arte de fondo: el artwork de IGDB o, si el juego no tiene, su primera
  // captura. Antes solo el artwork, y tapado por un velo del 75% que lo
  // dejaba casi negro — la cabecera parecía vacía (auditoría, 28 sept 2026).
  const fondoCabecera = detalles?.artworkUrl ?? detalles?.screenshots[0];

  // Para buscadores: ficha del juego (lib/datosEstructurados.ts).
  const datosBuscador = datosJuego(dominioPublico(), {
    id: gameId,
    titulo: game.title,
    imagen: game.iconUrl ?? null,
    descripcion: detalles?.summary ?? null,
    desarrolladora: game.developer ?? null,
    editora: game.publisher ?? null,
    generos: game.genres ?? [],
    plataformas: plataformasOrdenadas(detalles?.platforms ?? []),
    fechaSalida: detalles?.releasePrecision === "day" && detalles.releaseDate ? detalles.releaseDate.slice(0, 10) : null,
    nota: rating ? { media: rating.average, votos: rating.votes } : null,
  });

  return (
    <div className="-mx-4 -mt-9 sm:-mx-7">
      <JsonLd datos={datosBuscador} />
      <div
        className="relative overflow-hidden border-b border-border"
        style={
          fondoCabecera
            ? {
                backgroundImage: `url(${fondoCabecera})`,
                backgroundSize: "cover",
                backgroundPosition: "center",
              }
            : { background: "linear-gradient(135deg, #2b1b3f 0%, #16233d 55%, #0b1018 100%)" }
        }
      >
        <div
          className="absolute inset-0"
          style={{
            // Degradado y no un velo plano: el arte se ve arriba y se funde
            // hacia abajo, donde van el logo y los datos, que necesitan fondo
            // oscuro para leerse.
            background: fondoCabecera
              ? "linear-gradient(180deg, rgba(11, 16, 24, 0.35) 0%, rgba(11, 16, 24, 0.7) 55%, rgba(11, 16, 24, 0.96) 100%)"
              : "linear-gradient(rgba(10, 13, 19, 0.25), rgba(10, 13, 19, 0.9))",
          }}
        />
        <div className="relative mx-auto max-w-[1240px] px-7 pb-9 pt-7">
          <BackButton fallbackHref="/descubrir" dark />
          <div className="mt-2 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0 flex-1">
              <GameHeaderLogo title={game.title} steamId={steamAppId} />

              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-3 text-[0.8125rem] font-bold text-foreground">
                  {detalles?.totalRating && (
                    <div className="flex items-center gap-1.5 text-accent">
                      <span>⭐</span>
                      <span>{(detalles.totalRating / 10).toFixed(1)} / 10</span>
                    </div>
                  )}
                  {detalles?.totalRating && <span className="text-muted/50">|</span>}
                  
                  <div className="flex items-center gap-1.5 uppercase tracking-wider text-[0.6875rem]">
                    {PLATFORM_LABEL[game.platform] ?? game.deviceLabel}
                  </div>
                  
                  {detalles?.releasePrecision && detalles.releasePrecision !== "tbd" && detalles.releaseDate && (
                    <>
                      <span className="text-muted/50">|</span>
                      <span className="text-muted font-medium">{releaseLabelEs(detalles.releaseDate, detalles.releasePrecision)}</span>
                    </>
                  )}
                  
                  {(game.developer || game.publisher) && (
                    <>
                      <span className="text-muted/50">|</span>
                      <span className="text-muted font-medium">
                        {game.developer ?? game.publisher}
                      </span>
                    </>
                  )}
                  {game.pegi && (
                    <>
                      <span className="text-muted/50">|</span>
                      <Pegi edad={game.pegi} size="sm" />
                    </>
                  )}
                </div>

                {game.genres && game.genres.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {game.genres.map((g) => (
                      <span
                        key={g}
                        className="rounded-full px-2.5 py-1 text-[0.6875rem] font-semibold text-muted"
                        style={{ border: "1px solid var(--border)" }}
                      >
                        {nombreGenero(g, locale)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-4 lg:items-end">
              {miFicha && (
                <Link
                  href={miFicha}
                  className="rounded-[10px] px-4 py-2.5 text-[0.8125rem] font-bold text-background whitespace-nowrap text-center"
                  style={{ background: "var(--accent-grad)" }}
                >
                  {t("verFicha")}
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1240px] gap-9 px-7 pb-24 pt-6 lg:grid lg:grid-cols-[1fr_300px] lg:items-start">
      {/* min-w-0: una columna `1fr` de grid no se encoge por debajo del
          ancho de su contenido más ancho por defecto (a diferencia de flex).
          Sin esto, la tira de capturas/vídeos (mucho más ancha que la
          columna) no se recortaba a sí misma — empujaba TODA la página a
          scroll horizontal, en vez de scrollear solo la tira por dentro. */}
      <div className="min-w-0 space-y-9">
        {/* `game.summary` solo lo trae `getGlobalGame` cuando el juego no
            tiene NINGUNA fila local (juego de catálogo puro, ver
            lib/community.ts) — cuando sí la tiene (el caso normal: alguien
            ya lo tiene vinculado desde PSN/Steam/Xbox/Epic), el resumen
            rico viene de IGDB en `detalles`, ya pedido más abajo para las
            capturas/vídeos. Sin este `??`, cualquier juego vinculado desde
            una plataforma se quedaba sin "Acerca de" aunque IGDB sí lo
            tuviera. */}
        {(detalles?.summary ?? game.summary) && (
          <section className="max-w-[820px]">
            <h2 className="mb-2 font-heading text-2xl font-bold">{t("acercaDe")}</h2>
            <p className="text-lg leading-relaxed text-foreground/85" lang="en">{detalles?.summary ?? game.summary}</p>
            {/* IGDB solo da el resumen en inglés — mejor decirlo que dejar un
                párrafo en otro idioma sin explicación en mitad de la ficha. */}
            {locale !== "en" && <p className="mt-2 text-xs text-muted">{t("acercaDeFuente")}</p>}
          </section>
        )}

        {detalles && <ScreenshotStrip screenshots={detalles.screenshots} title={game.title} />}

        {detalles?.storyline && (
          <section className="max-w-[820px]">
            <h2 className="mb-2 font-heading text-2xl font-bold">{t("historia")}</h2>
            <p className="text-[0.9375rem] leading-relaxed text-foreground/85 whitespace-pre-wrap">{detalles.storyline}</p>
          </section>
        )}

        {detalles?.videos && <GameVideos videos={detalles.videos} />}
        {detalles?.languages && <GameLanguages languages={detalles.languages} />}
        {detalles?.dlcs && <GameDlcs dlcs={detalles.dlcs} />}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile value={stats.owners} label={t("enBiblioteca")} />
          <StatTile value={stats.playing} label={t("jugandoAhora")} />
          <StatTile
            value={stats.completed}
            label={game.hasPlatinum ? t("al100") : t("completado")}
          />
          {game.hasPlatinum ? (
            <StatTile value={stats.platinumed} label={t("platinado")} accent="var(--platinum)" />
          ) : (
            <StatTile
              value={stats.owners > 0 ? `${Math.round((stats.completed / stats.owners) * 100)}%` : "—"}
              label={t("tasaFinalizacion")}
            />
          )}
        </div>

        <section>
          <div className="mb-4 flex flex-wrap items-baseline gap-3">
            <h2 className="font-heading text-2xl font-bold">{t("resenasComunidad")}</h2>
            <span className="text-[0.8125rem] text-muted">
              {t("resenasCount", { count: reviews.length })}
            </span>
            <Link
              href={`/juego/${encodeURIComponent(game.id)}/guias`}
              className="ml-auto text-xs font-bold uppercase tracking-wide text-accent hover:underline"
            >
              {t("guiasEscritas")}
            </Link>
          </div>

          {reviews.length === 0 ? (
            <p className="rounded-xl border border-border bg-surface px-4 py-8 text-center text-sm text-muted">
              {t("sinResenas")}
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {reviews.map((r) => (
                <div
                  key={r.userId}
                  className="rounded-2xl p-5"
                  style={{ border: "1px solid var(--border)", background: "var(--surface)" }}
                >
                  <div className="flex items-start gap-3">
                    <Avatar src={r.image} name={r.name ?? r.handle ?? "?"} size={36} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {r.handle ? (
                          <Link href={`/u/${r.handle}`} className="font-semibold hover:underline">
                            {r.name ?? `@${r.handle}`}
                          </Link>
                        ) : (
                          <span className="font-semibold">{r.name ?? t("alguien")}</span>
                        )}
                        {r.rating != null && <Stars value={r.rating} size={12} />}
                        {r.reviewDate && (
                          <span className="text-xs text-muted">{relativeDate(r.reviewDate, idioma)}</span>
                        )}
                      </div>
                      <p className="mt-2 text-[0.9375rem] leading-relaxed whitespace-pre-wrap text-foreground/85">
                        {r.review}
                      </p>
                      {r.handle && (
                        <Link
                          href={`/u/${r.handle}/${game.id}`}
                          className="mt-2 inline-block text-xs font-semibold text-accent hover:underline"
                        >
                          {t("verSuFicha")}
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Platinos más rápidos (5 nov 2026): solo lee la base, vale en la copia de la CDN. */}
        <PlatinosRapidos gameId={gameId} />

        {detalles && detalles.similarGames.length > 0 && (
          <section>
            <h2 className="mb-4 font-heading text-2xl font-bold">{t("juegosSimilares")}</h2>
            <CardCarousel>
              {detalles.similarGames.map((g) => (
                <PosterCard key={g.igdbId} game={{ igdbId: g.igdbId, title: g.title, iconUrl: g.coverUrl, genres: [] }} />
              ))}
            </CardCarousel>
          </section>
        )}
      </div>

      <div className="flex flex-col gap-9">
        {miProgreso && (
          <div className="flex flex-col gap-3 rounded-2xl p-5" style={{ border: "1px solid rgb(var(--accent-rgb) / 0.35)", background: "linear-gradient(var(--surface), rgb(var(--accent-rgb) / 0.06))" }}>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-heading text-lg font-bold">{t("miProgreso.titulo")}</h2>
              <span className="font-heading text-2xl font-bold tabular-nums">{miProgreso.progressPercent}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full" style={{ width: `${miProgreso.progressPercent}%`, background: "var(--accent-grad)" }} />
            </div>
            <p className="text-sm">
              {t("miProgreso.trofeos", { conseguidos: miProgreso.earnedTotal, total: miProgreso.definedTotal })}
              {" · "}
              <span className="text-muted">{t("miProgreso.faltan", { n: Math.max(0, miProgreso.definedTotal - miProgreso.earnedTotal) })}</span>
            </p>
            {miProgreso.platinoDefinido && (
              <p className="flex items-center gap-2 text-xs font-bold" style={{ color: miProgreso.platinoConseguido ? "var(--platinum)" : "var(--muted)" }}>
                <TrophyIcon grade="platinum" size={14} />
                {miProgreso.platinoConseguido ? t("miProgreso.platino") : t("miProgreso.sinPlatino")}
              </p>
            )}
            {(miProgreso.playtimeMinutes || miProgreso.lastPlayedAt) && (
              <p className="text-xs text-muted">
                {miProgreso.playtimeMinutes ? t("miProgreso.horas", { horas: Math.round(miProgreso.playtimeMinutes / 60) }) : null}
                {miProgreso.playtimeMinutes && miProgreso.lastPlayedAt ? " · " : null}
                {miProgreso.lastPlayedAt ? t("miProgreso.ultimaVez", { cuando: relativeDate(miProgreso.lastPlayedAt, idioma) ?? "" }) : null}
              </p>
            )}
            {miFicha && (
              <Link href={miFicha} className="text-xs font-bold uppercase tracking-wide text-accent hover:underline">
                {t("verFicha")} →
              </Link>
            )}
          </div>
        )}
        <div className="flex flex-col gap-4 rounded-2xl p-5" style={{ border: "1px solid var(--border)", background: "var(--surface)" }}>
          <CommunityRating rating={rating} />
          <div className="h-px w-full bg-border/50" />
          <CommunityDifficulty
            gameId={game.id}
            media={dificultadComunidad?.media ?? null}
            votos={dificultadComunidad?.votos ?? 0}
            miVoto={miVotoDificultad}
            puedeVotar={tieneJuego}
          />
        </div>

        {/* Solo si ya está en tu biblioteca: sin un `games.id` propio no hay
            a qué carpeta añadirlo (una carpeta agrupa filas de `user_game`,
            no fichas globales por igdbId). Mismo componente que ya usa
            `/u/[handle]/[gameId]` — añadir y quitar es el mismo botón
            (toggleGameCollectionAction), no dos acciones distintas. */}
        {tieneJuego && miGameId && <CollectionPicker collections={carpetas} gameId={miGameId} />}

        <GameGuideLink title={game.title} />

        <GameTrophyBreakdown breakdown={trophyBreakdown} />
        {detalles && (
          <GameDetailsSidebar
            developer={game.developer}
            publisher={game.publisher}
            releaseLabel={detalles.releasePrecision !== "tbd" ? releaseLabelEs(detalles.releaseDate, detalles.releasePrecision) : undefined}
            platforms={detalles.platforms}
            genres={game.genres ?? []}
            themes={detalles.themes}
            gameModes={detalles.gameModes}
            websites={detalles.websites}
            franchises={detalles.franchises}
          />
        )}

        {steamAppId && (
          <AlertaPrecio
            steamAppId={steamAppId}
            gameId={game.id}
            titulo={game.title}
            precio={precioSteam}
            alerta={alertaPrecio?.precioObjetivo ?? null}
            conSesion={Boolean(session?.user?.id)}
          />
        )}

        {/* Al final de la columna a propósito: es la última pieza que se
            consulta, no la primera decisión — valoración, dificultad, logros
            y especificaciones van antes. */}
        {precios && (
          <div className="flex flex-col gap-4 rounded-2xl p-5" style={{ border: "1px solid var(--border)", background: "var(--surface)" }}>
            <div>
              <h2 className="font-heading text-lg font-bold">{t("dondeComprarlo")}</h2>
              {precios.precioMasBajoHistorico != null && (
                <p className="mt-0.5 text-xs text-muted">
                  {t("minimoHistorico", { precio: precios.precioMasBajoHistorico.toFixed(2) })}
                </p>
              )}
            </div>

            <div className="overflow-hidden rounded-xl" style={{ border: "1px solid var(--border)" }}>
              {precios.ofertas.slice(0, 6).map((oferta, i) => {
                // Afiliados (lib/afiliados.ts): solo cambia algo si hay código para esa tienda.
                const enlace = enlaceAfiliado(oferta.url);
                return (
                <a
                  key={oferta.tienda}
                  href={enlace.url}
                  target="_blank"
                  rel={relTienda(enlace.afiliado)}
                  className="flex flex-wrap items-center gap-x-2 gap-y-0.5 border-b border-border px-3.5 py-2.5 last:border-0 transition-colors hover:bg-surface-2"
                >
                  {/* Logo de la tienda: la lista se lee de un vistazo, sin
                      tener que leer el nombre de cada fila. */}
                  <SiteIcon label={oferta.tienda} size={14} />
                  <span className="min-w-0 flex-1 truncate text-[0.8125rem] font-semibold">{oferta.tienda}</span>
                  {/* Dólares, no euros: CheapShark solo da precios de tiendas de EE. UU.
                      (comprobado contra Steam: coinciden con `cc=us`, no con
                      `cc=es`). Antes se pintaban con "€" y en juegos como The
                      Witcher 3 (39,99 $ frente a 49,99 €) el precio era falso. */}
                  <span className="shrink-0 font-heading text-sm font-bold">{oferta.precio.toFixed(2)} US$</span>
                  {i === 0 && (
                    <span
                      className="shrink-0 rounded-full px-1.5 py-0.5 text-[0.5625rem] font-bold uppercase tracking-[0.05em]"
                      style={{ background: "rgba(78, 201, 138, 0.14)", color: "#4ec98a", border: "1px solid rgba(78, 201, 138, 0.3)" }}
                    >
                      {t("masBarato")}
                    </span>
                  )}
                  {oferta.ahorro > 0 && (
                    <span className="shrink-0 text-[0.6875rem] font-bold text-good">-{oferta.ahorro}%</span>
                  )}
                </a>
                );
              })}
            </div>
            <p className="-mt-2 text-[0.6875rem] text-muted">
              {t("preciosDisclaimer")}
              {precios.ofertas.some((o) => o.viaCheapShark)
                ? t("preciosDisclaimerSufijoCheapShark")
                : t("preciosDisclaimerSufijoSolo")}
              {precios.ofertas.slice(0, 6).some((o) => enlaceAfiliado(o.url).afiliado) && ` ${t("afiliados")}`}
            </p>

            {historicoPrecios.length > 0 && (
              <div>
                <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-muted">{t("precioTiempo")}</h3>
                <PriceHistoryChart puntos={historicoPrecios} compact />
                <p className="mt-2 text-[0.6875rem] text-muted">{t("historicoViaITAD")}</p>
              </div>
            )}
          </div>
        )}

        {/* Al final de todo: solo si de verdad hace falta (no está ya en tu
            biblioteca ni en deseados) y hay sesión — si no, no hay nada real
            que rellenar aquí y se deja como está. */}
        {session?.user && !tieneJuego && game.igdbId && (
          <GameWishlistCard
            igdbId={game.igdbId}
            title={game.title}
            coverUrl={game.iconUrl}
            genres={game.genres ?? []}
            developer={game.developer}
            publisher={game.publisher}
          />
        )}
        {/* Anuncio, solo con AdSense configurado (lib/publicidad.ts). */}
        <HuecoAnuncio />
      </div>
    </div>
    </div>
  );
}
