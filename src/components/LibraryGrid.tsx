"use client";

/* eslint-disable @next/next/no-img-element -- imágenes de CDNs externos (PSN, Steam, Xbox, IGDB...), como en el resto de la web: next/image gastaría la cuota de optimización del plan Hobby */
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useInView } from "react-intersection-observer";
import { useLocale, useTranslations } from "next-intl";
import { nombreGenero } from "@/lib/generosPlataformas";
import { GameCard } from "@/components/GameCard";
import { Selector } from "@/components/ui/Selector";
import { RatingStars } from "@/components/RatingStars";
import { PinGameButton } from "@/components/PinGameButton";
import { AddManualGameModal } from "@/components/AddManualGameModal";
import { ImportLibraryModal } from "@/components/ImportLibraryModal";
import {
  companyOf,
  filterGames,
  libraryFacets,
  type GameStatus,
  type HorasBucket,
  type SortKey,
} from "@/lib/stats";
import type { Dificultad } from "@/lib/difficulty";
import { PLATFORM_LABEL, type Game, type Platform } from "@/lib/types";
import { Pegi } from "@/components/Pegi";
import { TiltCard } from "@/components/TiltCard";
import { coverGradient } from "@/lib/design";
import { MarcaDeclarado } from "@/components/MarcaDeclarado";
import { esDeclarada } from "@/lib/declarado";

const STATUS_KEYS: { key: string; value: GameStatus | "todos" }[] = [
  { key: "status.todos", value: "todos" },
  { key: "status.enCurso", value: "en-curso" },
  { key: "status.aPunto", value: "a-punto" },
  { key: "status.abandonado", value: "abandonado" },
  { key: "status.platinado", value: "platinado" },
  { key: "status.completado", value: "completado" },
  { key: "status.sinEmpezar", value: "sin-empezar" },
  { key: "status.deseados", value: "deseados" },
];

const SORT_KEYS: { key: string; value: SortKey }[] = [
  { key: "sort.reciente", value: "reciente" },
  { key: "sort.progreso", value: "progreso" },
  { key: "sort.pendientes", value: "pendientes" },
  { key: "sort.asequible", value: "asequible" },
  { key: "sort.titulo", value: "titulo" },
  { key: "sort.horas", value: "horas" },
];

const FIELD = { border: "1px solid var(--border)", background: "var(--background)" };

/** Mismo mapeo que `AcquisitionEditor.tsx` — el valor guardado es un código, no texto para enseñar. */
const ADQUISICION_KEYS: Record<string, string> = {
  fisico: "adquisicion.fisico",
  digital: "adquisicion.digital",
  ps_plus: "adquisicion.psPlus",
  game_pass: "adquisicion.gamePass",
  prestado: "adquisicion.prestado",
  gratis: "adquisicion.gratis",
};

/**
 * Cuántos juegos se pintan de golpe.
 *
 * Filtrar es instantáneo aunque haya mil juegos (es un filter en memoria), pero
 * *pintar* mil tarjetas con su imagen no lo es. Se pintan por tandas y el resto
 * entra al llegar al final del scroll.
 */
const POR_PAGINA = 24;

function Pill({
  active,
  onClick,
  children,
  className = "",
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`rounded-[9px] px-3.5 py-2 text-xs font-semibold tracking-[0.02em] transition-colors hover:text-foreground ${className}`}
      style={
        active
          ? { background: "var(--accent-grad)", color: "#061021" }
          : { background: "transparent", color: "var(--muted)" }
      }
    >
      {children}
    </button>
  );
}

export function LibraryGrid({
  games,
  handle,
  collections = [],
  esMio = false,
  initialStatus,
  initialSort,
}: {
  games: Game[];
  handle: string;
  collections?: { id: string; name: string; gameIds: string[] }[];
  esMio?: boolean;
  /**
   * Estado inicial del filtro, para llegar aquí ya filtrado desde fuera
   * (el panel enlaza a "A un paso del platino" con `?estado=a-punto`). Solo
   * se lee al montar: cambiar el prop después no debería resetear lo que el
   * usuario ya haya tocado a mano.
   */
  initialStatus?: GameStatus | "todos";
  /** Mismo mecanismo que `initialStatus`, para "Ver todas" de Horas por juego (`?orden=horas`). */
  initialSort?: SortKey;
}) {
  const t = useTranslations("Biblioteca.LibraryGrid");
  const idioma = useLocale();

  const STATUS = useMemo(
    () => STATUS_KEYS.map((s) => ({ label: t(s.key), value: s.value })),
    [t],
  );
  const SORTS = useMemo(
    () => SORT_KEYS.map((s) => ({ label: t(s.key), value: s.value })),
    [t],
  );
  const LABEL_ADQUISICION = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(ADQUISICION_KEYS).map(([code, key]) => [code, t(key)]),
      ) as Record<string, string>,
    [t],
  );

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<GameStatus | "todos">(initialStatus ?? "todos");
  const [platform, setPlatform] = useState<Platform | "todas">("todas");
  const [publisher, setPublisher] = useState("");
  const [genre, setGenre] = useState("");
  const [pegi, setPegi] = useState("");
  const [dificultad, setDificultad] = useState<Dificultad["nivel"] | 0>(0);
  const [horas, setHoras] = useState<HorasBucket | "">("");
  const [acquisitionFormat, setAcquisitionFormat] = useState<NonNullable<Game["acquisitionFormat"]> | "">("");
  const [porAmortizar, setPorAmortizar] = useState(false);
  const [soloFaltaDlc, setSoloFaltaDlc] = useState(false);
  const [collection, setCollection] = useState("");
  const [sort, setSort] = useState<SortKey>(initialSort ?? "reciente");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [view, setView] = useState<"lomos" | "grid" | "list" | "mosaic">("lomos");
  const [agrupar, setAgrupar] = useState(false);

  const facets = useMemo(() => libraryFacets(games), [games]);

  const visible = useMemo(() => {
    const carpeta = collections.find((c) => c.id === collection);
    const base = carpeta
      ? games.filter((g) => carpeta.gameIds.includes(g.id))
      : games;

    return filterGames(base, {
      search,
      status,
      platform,
      publisher: publisher || undefined,
      genre: genre || undefined,
      pegi: pegi || undefined,
      dificultad: dificultad || undefined,
      horas: horas || undefined,
      acquisitionFormat: acquisitionFormat || undefined,
      porAmortizar: porAmortizar || undefined,
      soloFaltaDlc: soloFaltaDlc || undefined,
      sort,
      sortDir,
    });
  }, [games, collections, collection, search, status, platform, publisher, genre, pegi, dificultad, horas, acquisitionFormat, porAmortizar, soloFaltaDlc, sort, sortDir]);

  // Número de cada pestaña de plataforma = lo que saldría al pulsarla con
  // los DEMÁS filtros que haya puestos (estado, carpeta, búsqueda...). Antes
  // contaba la biblioteca entera: "Steam (16)" y, al pulsar, "5 resultados"
  // porque había un filtro de estado activo (1 oct 2026).
  const conteoPlataformas = useMemo(() => {
    const carpeta = collections.find((c) => c.id === collection);
    const base = carpeta ? games.filter((g) => carpeta.gameIds.includes(g.id)) : games;
    const sinPlataforma = filterGames(base, {
      search,
      status,
      platform: "todas",
      publisher: publisher || undefined,
      genre: genre || undefined,
      pegi: pegi || undefined,
      dificultad: dificultad || undefined,
      horas: horas || undefined,
      acquisitionFormat: acquisitionFormat || undefined,
      porAmortizar: porAmortizar || undefined,
      soloFaltaDlc: soloFaltaDlc || undefined,
      sort,
      sortDir,
    });
    const cuenta = new Map<string, number>();
    for (const g of sinPlataforma) cuenta.set(g.platform, (cuenta.get(g.platform) ?? 0) + 1);
    return { porPlataforma: cuenta, total: sinPlataforma.length };
  }, [games, collections, collection, search, status, publisher, genre, pegi, dificultad, horas, acquisitionFormat, porAmortizar, soloFaltaDlc, sort, sortDir]);

  const grupos = useMemo(() => {
    if (!agrupar) return null;

    const sinEmpresa = t("sinEmpresa");
    const map = new Map<string, Game[]>();
    for (const game of visible) {
      const key = companyOf(game) ?? sinEmpresa;
      map.set(key, [...(map.get(key) ?? []), game]);
    }

    return [...map.entries()].sort(([a, ja], [b, jb]) => {
      if (a === sinEmpresa) return 1;
      if (b === sinEmpresa) return -1;
      return jb.length - ja.length || a.localeCompare(b, "es");
    });
  }, [agrupar, visible, t]);

  /* ------------------------- Carga progresiva ------------------------- */

  const [pagina, setPagina] = useState(1);
  const { ref: sentinela, inView } = useInView({ rootMargin: "400px" });

  // Cualquier cambio de filtro devuelve al principio: si no, al filtrar
  // seguiríamos "dentro" de la página 8 de una lista que ya no existe.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- vuelve a la página 1 al cambiar un filtro.
    setPagina(1);
  }, [search, status, platform, publisher, genre, pegi, dificultad, horas, acquisitionFormat, porAmortizar, soloFaltaDlc, collection, sort, sortDir]);

  const mostrados = useMemo(
    () => visible.slice(0, pagina * POR_PAGINA),
    [visible, pagina],
  );

  const hayMas = mostrados.length < visible.length;

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga la página siguiente cuando el IntersectionObserver ve el final de la lista.
    if (inView && hayMas) setPagina((p) => p + 1);
  }, [inView, hayMas]);

  const hayVariasPlataformas = facets.platforms.length > 1;
  const filtrado =
    Boolean(search) ||
    status !== "todos" ||
    platform !== "todas" ||
    Boolean(publisher) ||
    Boolean(genre) ||
    Boolean(pegi) ||
    Boolean(dificultad) ||
    Boolean(horas) ||
    Boolean(acquisitionFormat) ||
    porAmortizar ||
    soloFaltaDlc ||
    Boolean(collection);

  // Cuántos de los filtros "secundarios" (los que se esconden detrás de "Más
  // filtros") están puestos — para el aviso en el propio botón: no hace
  // falta abrir el panel para saber que hay algo filtrando ahí dentro.
  const filtrosSecundariosActivos = [
    collection,
    publisher,
    genre,
    pegi,
    dificultad,
    horas,
    acquisitionFormat,
    porAmortizar,
    soloFaltaDlc,
    agrupar,
  ].filter(Boolean).length;

  const renderGame = (game: Game) => {
    if (view === "lomos") {
      // Lomo de caja: alto según horas jugadas, franja del metal alcanzado.
      const pct = game.progressPercent ?? 0;
      const metal = pct >= 100 ? "#9fd4ec" : pct >= 75 ? "#e2b53e" : pct >= 40 ? "#b9c2cc" : pct > 0 ? "#c07b4a" : "var(--border)";
      const horas = (game.playtimeMinutes ?? 0) / 60;
      const alto = Math.round(Math.min(300, 170 + Math.sqrt(horas) * 9));
      return (
        <div key={game.id} className="lomo-hueco">
          <a
            href={game.isWishlist ? `/juego/${game.id}` : `/u/${handle}/${game.id}`}
            className="lomo"
            style={{ height: alto, ["--metal" as string]: metal, ...(game.iconUrl ? { ["--portada" as string]: `url(${game.iconUrl})` } : { background: coverGradient(game.id) }) }}
            title={`${game.title} · ${pct}%`}
          >
            <span className="lomo-franja" aria-hidden="true" />
            <span className="lomo-titulo">{game.title}</span>
            <span className="lomo-pct">{pct}%</span>
          </a>
          <div className="lomo-balda" aria-hidden="true" />
        </div>
      );
    }

    if (view === "grid") {
      // `PinGameButton` va FUERA de `GameCard` a propósito, no en una de sus
      // esquinas: toda la tarjeta es un `<Link>` (`TiltCard`) y un control
      // interactivo anidado ahí dentro navega a la ficha al pulsarlo en vez
      // de anclar/desanclar, aunque llame a `preventDefault`/
      // `stopPropagation` en su propio `onClick` — comprobado en vivo, no
      // solo en teoría. Mismo motivo por el que `RatingStars` tampoco vive
      // dentro de `GameCard`.
      return (
        <div key={game.id} className="relative">
          {esMio && !game.isWishlist && (
            <div className="absolute -top-2 right-2 z-10">
              <PinGameButton gameId={game.id} pinned={game.isPinned ?? false} />
            </div>
          )}
          <GameCard
            game={game}
            href={game.isWishlist ? `/juego/${game.id}` : `/u/${handle}/${game.id}`}
            hidePinBadge={esMio}
          />
          {(esMio || Boolean(game.rating)) && (
            <div className="absolute top-2 left-2 z-10 bg-black/50 backdrop-blur-md rounded-full px-1.5 py-0.5">
              <RatingStars gameId={game.id} initialRating={game.rating} soloLectura={!esMio} />
            </div>
          )}
        </div>
      );
    }
    
    if (view === "mosaic") {
      return (
        <TiltCard
          key={game.id}
          href={game.isWishlist ? `/juego/${game.id}` : `/u/${handle}/${game.id}`}
          className="group relative block aspect-[4/5] rounded-xl transition-all duration-300 hover:shadow-2xl hover:border-accent border border-border/50"
          innerClassName="overflow-hidden rounded-xl"
          style={{ background: coverGradient(game.id) }}
        >
          {game.iconUrl && (
            <div
              className="absolute inset-0 bg-cover bg-center bg-no-repeat transition-transform duration-500 group-hover:scale-110"
              style={{ backgroundImage: `url(${game.iconUrl})` }}
            />
          )}
          <div className={`absolute inset-0 flex flex-col justify-end p-4 transition-opacity duration-300 ${game.iconUrl ? "bg-black/60 opacity-0 group-hover:opacity-100" : "bg-gradient-to-t from-black/90 via-black/40 to-transparent opacity-100"}`}>
             <div className="transform translate-y-2 group-hover:translate-y-0 transition-transform">
               <div className="text-white font-bold text-sm leading-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] mb-2">{game.title}</div>
               <div className="flex items-center justify-between">
                 <span className="text-xs font-bold text-accent-text drop-shadow-md">{game.progressPercent}%</span>
                 <RatingStars gameId={game.id} initialRating={game.rating} soloLectura={!esMio} />
               </div>
             </div>
          </div>
          {game.pegi && <span className={`absolute right-2 top-2 transition-opacity ${game.iconUrl ? "opacity-0 group-hover:opacity-100" : "opacity-100"}`}><Pegi edad={game.pegi} /></span>}
        </TiltCard>
      );
    }
    
    // List view
    return (
      <div key={game.id} className="flex items-center gap-4 p-4 rounded-xl bg-surface border border-border hover:bg-surface-2 transition-colors">
        {game.iconUrl ? (
          <img loading="lazy" decoding="async" src={game.iconUrl} className="w-16 h-16 rounded-lg object-cover" alt="" />
        ) : (
          <div className="w-16 h-16 rounded-lg bg-surface-2" />
        )}
        <div className="flex-1 min-w-0">
          <a href={game.isWishlist ? `/juego/${game.id}` : `/u/${handle}/${game.id}`} className="font-bold text-lg hover:text-accent truncate block">{game.title}</a>
          <p className="text-xs text-muted mt-1">
            {game.deviceLabel}
            {esDeclarada(game.platform) && <MarcaDeclarado />} · {t("listPercentCompleted", { percent: game.progressPercent })}
          </p>
          {game.pegi && <div className="mt-1"><Pegi edad={game.pegi} /></div>}
        </div>
        <div>
          <RatingStars gameId={game.id} initialRating={game.rating} soloLectura={!esMio} />
        </div>
      </div>
    );
  };

  const [showAdvanced, setShowAdvanced] = useState(false);

  return (
    <div>
      <div className="mb-4 flex flex-col sm:flex-row flex-wrap items-start sm:items-center gap-3">
        <div
          className="flex w-full sm:w-auto sm:min-w-[220px] flex-1 items-center gap-2.5 rounded-xl px-3.5 transition-colors focus-within:border-accent"
          style={FIELD}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("searchPlaceholder")}
            className="min-w-0 flex-1 bg-transparent py-3 text-[0.9375rem] text-foreground outline-none placeholder:text-muted"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="shrink-0 text-xs font-semibold text-muted hover:text-foreground"
            >
              {t("clear")}
            </button>
          )}
        </div>

        <div className="flex w-full sm:w-auto flex-wrap items-center gap-2.5">
          <Selector
            value={sort} 
            onChange={(v) => setSort(v as SortKey)} 
            options={SORTS} 
            className="min-w-[160px] flex-1 sm:w-48 sm:flex-none"
          />

          <button 
            onClick={() => setSortDir(d => d === "asc" ? "desc" : "asc")}
            className="h-[38px] w-[38px] flex shrink-0 items-center justify-center rounded-[9px] text-[1.125rem] transition-colors hover:bg-surface-2 text-muted hover:text-foreground"
            style={FIELD}
            title={sortDir === "asc" ? t("sortAsc") : t("sortDesc")}
          >
            {sortDir === "asc" ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="19" x2="12" y2="5"></line>
                <polyline points="5 12 12 5 19 12"></polyline>
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="5" x2="12" y2="19"></line>
                <polyline points="19 12 12 19 5 12"></polyline>
              </svg>
            )}
          </button>

          <div className="flex gap-1 rounded-[9px] p-1 shrink-0" style={FIELD}>
            <button onClick={() => setView("lomos")} title={t("viewSpines")} aria-label={t("viewSpines")} aria-pressed={view === "lomos"} className={`p-1.5 rounded-md transition-colors ${view === "lomos" ? "bg-accent text-background" : "text-muted hover:text-foreground"}`}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="4" height="16" /><rect x="9" y="7" width="4" height="13" /><path d="m15.5 6.5 3.9-1 3.1 13.6-3.9 1z" /></svg>
            </button>
            <button onClick={() => setView("grid")} className={`p-1.5 rounded-md transition-colors ${view === "grid" ? "bg-accent text-background" : "text-muted hover:text-foreground"}`}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>
            </button>
            <button onClick={() => setView("mosaic")} className={`p-1.5 rounded-md transition-colors ${view === "mosaic" ? "bg-accent text-background" : "text-muted hover:text-foreground"}`}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
            </button>
            <button onClick={() => setView("list")} className={`p-1.5 rounded-md transition-colors ${view === "list" ? "bg-accent text-background" : "text-muted hover:text-foreground"}`}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
            </button>
          </div>

          {esMio && (
            <>
              <ImportLibraryModal />
              <AddManualGameModal />
            </>
          )}
        </div>
      </div>

      {/* 2. Filtros organizados en cuadrícula para alinear los anchos */}
      <div className="mb-6 flex flex-col gap-3">
        {/* Barra de estados (8 elementos). Usamos grid para que los 8 ocupen lo mismo. */}
        <div
          className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5 rounded-xl p-1"
          style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
        >
          {STATUS.map((s) => (
            <Pill 
              key={s.value} 
              active={status === s.value} 
              onClick={() => setStatus(s.value)}
              className="flex-1 w-full flex justify-center items-center text-center"
            >
              {s.label}
            </Pill>
          ))}
        </div>

        {/* Plataforma (lo más usado) y el botón que esconde el resto: antes
            se veían 6 desplegables + "Agrupar por empresa" a la vez, siempre,
            aunque nadie los tocara — mucho ruido visual para filtros que la
            mayoría usa poco. */}
        <div className="flex flex-wrap items-center gap-3">
          {hayVariasPlataformas && (
            <div
              // `flex-wrap` y `min-w-0`: con 5 plataformas y etiquetas largas
              // ("Añadido a mano (4)"), en un movil de 375px los botones no
              // caben en una linea y, sin envolver, se salian de la pantalla
              // y provocaban scroll horizontal en toda la pagina (medido: 401px
              // de contenido en 375px de ancho).
              // `w-full` en el móvil y `flex-1` solo desde `sm`: con `flex-1`
              // (base 0) la caja nunca bajaba a su propia línea, así que al
              // filtrar ("N resultados" + "Limpiar filtros" en la misma fila)
              // se quedaba en ~60px y las plataformas salían en columna, una
              // letra encima de "Más filtros" (captura del 5 nov 2026).
              className="flex w-full flex-wrap min-w-0 rounded-xl p-1 gap-1.5 sm:w-auto sm:flex-1 sm:min-w-[240px] sm:flex-nowrap"
              style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
            >
              <Pill active={platform === "todas"} onClick={() => setPlatform("todas")} className="flex-1 flex justify-center whitespace-nowrap text-center">
                {t("allPlatforms")}
              </Pill>
              {facets.platforms.map((p) => (
                <Pill
                  key={p.value}
                  active={platform === p.value}
                  onClick={() => setPlatform(p.value as Platform)}
                  className="flex-1 flex items-center justify-center gap-1 whitespace-nowrap text-center"
                >
                  {t("platformCount", { label: PLATFORM_LABEL[p.value as Platform], count: conteoPlataformas.porPlataforma.get(p.value) ?? 0 })}
                  {esDeclarada(p.value) && <MarcaDeclarado />}
                </Pill>
              ))}
            </div>
          )}

          <button
            onClick={() => setShowAdvanced((v) => !v)}
            className="flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-[0.8125rem] font-semibold transition-colors"
            style={
              showAdvanced || filtrosSecundariosActivos > 0
                ? { background: "rgb(var(--accent-rgb) / 0.12)", border: "1px solid rgb(var(--accent-rgb) / 0.3)", color: "var(--accent-text)" }
                : { ...FIELD, color: "var(--muted)" }
            }
          >
            {t("moreFilters")}
            {filtrosSecundariosActivos > 0 && (
              <span
                className="flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[0.6875rem] font-bold"
                style={{ background: "var(--accent)", color: "#061021" }}
              >
                {filtrosSecundariosActivos}
              </span>
            )}
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`transition-transform duration-200 ${showAdvanced ? "rotate-180" : ""}`}
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {filtrado && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[0.8125rem] text-muted">{t("resultsCount", { count: visible.length })}</span>
              <button
                onClick={() => {
                  setStatus("todos");
                  setPlatform("todas");
                  setCollection("");
                  setPublisher("");
                  setGenre("");
                  setPegi("");
                  setDificultad(0);
                  setHoras("");
                  setAcquisitionFormat("");
                  setPorAmortizar(false);
                  setSoloFaltaDlc(false);
                  setSearch("");
                  setAgrupar(false);
                }}
                className="rounded-[10px] px-4 py-2 text-[0.8125rem] font-semibold text-muted hover:text-foreground transition-colors"
                style={FIELD}
              >
                {t("clearFilters")}
              </button>
            </div>
          )}
        </div>

        {/* Desplegables secundarios: solo se pintan si "Más filtros" está
            abierto — antes vivían siempre visibles, aquí es donde estaba el
            grueso del ruido. */}
        {showAdvanced && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3">
          {collections.length > 0 && (
            <Selector
              value={collection}
              onChange={setCollection}
              placeholder={t("folderPlaceholder")}
              options={[
                { value: "", label: t("folderPlaceholder") },
                ...collections.map(c => ({ value: c.id, label: c.name, count: c.gameIds.length }))
              ]}
              className="w-full"
            />
          )}

          {facets.publishers.length > 0 && (
            <Selector
              value={publisher}
              onChange={setPublisher}
              placeholder={t("publisherPlaceholder")}
              options={[
                { value: "", label: t("publisherPlaceholder") },
                ...facets.publishers.map(p => ({ value: p.value, label: p.value, count: p.count }))
              ]}
              className="w-full"
            />
          )}

          {facets.genres.length > 0 && (
            <Selector
              value={genre}
              onChange={setGenre}
              placeholder={t("genrePlaceholder")}
              options={[
                { value: "", label: t("genrePlaceholder") },
                ...facets.genres.map(g => ({ value: g.value, label: nombreGenero(g.value, idioma), count: g.count }))
              ]}
              className="w-full"
            />
          )}

          {facets.pegis.length > 1 && (
            <Selector
              value={pegi}
              onChange={setPegi}
              placeholder={t("pegiPlaceholder")}
              options={[
                { value: "", label: t("pegiPlaceholder") },
                ...facets.pegis.map((p) => ({ value: p.value, label: t("pegiOption", { value: p.value }), count: p.count })),
              ]}
              className="w-full"
            />
          )}

          {facets.dificultades.length > 1 && (
            <Selector
              value={dificultad ? String(dificultad) : ""}
              onChange={(v) => setDificultad((v ? Number(v) : 0) as Dificultad["nivel"] | 0)}
              placeholder={t("difficultyPlaceholder")}
              options={[
                { value: "", label: t("difficultyPlaceholder") },
                ...facets.dificultades.map((d) => ({
                  value: String(d.nivel),
                  // La etiqueta sola ya no basta para distinguir el filtro:
                  // con la escala a 10 tramos, dos niveles seguidos pueden
                  // compartir nombre (7 y 8 son los dos "Muy difícil").
                  label: t("difficultyOption", { label: d.etiqueta, level: d.nivel }),
                  count: d.count,
                })),
              ]}
              className="w-full"
            />
          )}

          {facets.horas.length > 1 && (
            <Selector
              value={horas}
              onChange={(v) => setHoras(v as HorasBucket | "")}
              placeholder={t("hoursPlaceholder")}
              options={[
                { value: "", label: t("hoursPlaceholder") },
                ...facets.horas.map((h) => ({ value: h.value, label: h.label, count: h.count })),
              ]}
              className="w-full"
            />
          )}

          {/* "En mi estantería" (físico), "de suscripción" (PS Plus/Game
              Pass) — mismo dato (`acquisitionFormat`), un único desplegable
              en vez de dos filtros sueltos: nadie tiene tantos formatos
              distintos a la vez como para que hagan falta chips aparte. */}
          {facets.acquisitionFormats.length > 1 && (
            <Selector
              value={acquisitionFormat}
              onChange={(v) => setAcquisitionFormat(v as NonNullable<Game["acquisitionFormat"]> | "")}
              placeholder={t("formatPlaceholder")}
              options={[
                { value: "", label: t("formatPlaceholder") },
                ...facets.acquisitionFormats.map((f) => ({
                  value: f.value,
                  label: LABEL_ADQUISICION[f.value] ?? f.value,
                  count: f.count,
                })),
              ]}
              className="w-full"
            />
          )}

          {/* "Por amortizar": mismo umbral (>5€/hora) y mismos dos
              requisitos (precio Y horas puestos) que `costePorHora` en
              Estadísticas — un botón, no un desplegable, porque es
              sí/no, no una categoría. */}
          <button
            onClick={() => setPorAmortizar((v) => !v)}
            className="col-span-1 rounded-[10px] px-4 py-2 text-[0.8125rem] font-semibold transition-colors"
            style={
              porAmortizar
                ? { background: "rgb(var(--accent-rgb) / 0.12)", border: "1px solid rgb(var(--accent-rgb) / 0.3)", color: "var(--accent-text)" }
                : { ...FIELD, color: "var(--muted)" }
            }
          >
            {t("porAmortizar")}
          </button>

          {/* "Solo falta el DLC": Platinado (o 100% de Steam) pero el % global
              no llega al 100 — casi siempre un DLC de pago con trofeos
              propios sin conseguir. Mismo criterio de botón sí/no que "Por
              amortizar", no una categoría del desplegable de Estado. */}
          <button
            onClick={() => setSoloFaltaDlc((v) => !v)}
            className="col-span-1 rounded-[10px] px-4 py-2 text-[0.8125rem] font-semibold transition-colors"
            style={
              soloFaltaDlc
                ? { background: "rgb(var(--accent-rgb) / 0.12)", border: "1px solid rgb(var(--accent-rgb) / 0.3)", color: "var(--accent-text)" }
                : { ...FIELD, color: "var(--muted)" }
            }
          >
            {t("soloFaltaDlc")}
          </button>

          {/* Agrupar por empresa: es un modo de visualización, no un filtro
              que reduzca resultados, pero vive aquí dentro porque solo
              interesa a quien ya está afinando la búsqueda. */}
          {facets.publishers.length > 0 && (
            <button
              onClick={() => setAgrupar((v) => !v)}
              className="col-span-1 rounded-[10px] px-4 py-2 text-[0.8125rem] font-semibold transition-colors"
              style={
                agrupar
                  ? { background: "rgb(var(--accent-rgb) / 0.12)", border: "1px solid rgb(var(--accent-rgb) / 0.3)", color: "var(--accent-text)" }
                  : { ...FIELD, color: "var(--muted)" }
              }
            >
              {t("agruparPorEmpresa")}
            </button>
          )}
        </div>
        )}
      </div>

      {visible.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface px-4 py-8 text-center text-sm text-muted">
          {t("noResults")}
        </p>
      ) : grupos ? (
        <div className="space-y-8">
          {grupos.map(([empresa, juegos]) => (
            <section key={empresa}>
              <div className="mb-3 flex items-baseline gap-3">
                <h3 className="font-heading text-lg font-bold">{empresa}</h3>
                <span className="text-xs text-muted">{t("groupCount", { count: juegos.length })}</span>
              </div>
              <div className={view === "lomos" ? "flex flex-wrap items-end gap-y-8" : view === "list" ? "flex flex-col gap-2" : (view === "mosaic" ? "grid gap-3 grid-cols-3 sm:grid-cols-4 lg:grid-cols-6" : "grid gap-3 sm:grid-cols-2 lg:grid-cols-4")}>
                {juegos.map(renderGame)}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <>
          <motion.div
            layout
            className={view === "lomos" ? "flex flex-wrap items-end gap-y-8" : view === "list" ? "flex flex-col gap-2" : (view === "mosaic" ? "grid gap-3 grid-cols-3 sm:grid-cols-4 lg:grid-cols-6" : "grid gap-3 sm:grid-cols-2 lg:grid-cols-4")}
          >
            {/*
              Antes esto iba envuelto en `AnimatePresence mode="popLayout"`
              con `whileInView` para la entrada. Escribir en el buscador
              dispara un cambio de filtro por cada pulsación (g, gr, gra,
              gran, grand...): cada una recalcula `visible` antes de que
              `AnimatePresence` termine de digerir la salida de las tarjetas
              de la pulsación anterior. Con una biblioteca grande (200+
              juegos) el resultado era tarjetas "fantasma" que se quedaban
              clavadas en pantalla a opacidad 1 aunque ya no estuvieran en
              `visible` — el contador decía "5 resultados" y seguían
              viéndose 27 tarjetas. Sin `AnimatePresence` no hay animación de
              salida (una tarjeta que deja de cumplir el filtro desaparece
              al instante, sin fundido), pero desaparece de verdad siempre —
              que el filtro se equivoque en el número de tarjetas es un fallo
              real de datos, no una animación de menos.
            */}
            {mostrados.map((game) => (
              <motion.div
                key={game.id}
                layout
                initial={{ opacity: 0, y: 30, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
              >
                {renderGame(game)}
              </motion.div>
            ))}
          </motion.div>

          {/* Sentinela: al entrar en pantalla se pinta la página siguiente. */}
          {hayMas && (
            <div ref={sentinela} className="py-8 text-center text-[0.8125rem] text-muted">
              {t("loadingMore")}
            </div>
          )}
        </>
      )}
    </div>
  );
}
