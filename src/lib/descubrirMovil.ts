import type { DiscoverGame } from "@/lib/discover";
import type { IgdbGameResult, ReleasePrecision } from "@/lib/igdb/client";
import type { EsportsMatch, EsportsTeam } from "@/lib/pandascore";
import type { NewsItem } from "@/lib/rss";

/**
 * Lo que Descubrir, Noticias y eSports mandan a la app (22 dic 2026): los
 * mismos datos que las páginas de la web, en una sola forma por tipo. Las
 * fechas van en ISO con su precisión y las cifras sin texto: el idioma lo pone
 * la app. Funciones puras, con prueba en tests/descubrirMovil.test.ts.
 */

export interface JuegoMovil {
  igdbId: number;
  title: string;
  coverUrl: string | null;
  genres: string[];
  platforms: string[];
  releaseDate: string | null;
  releasePrecision: ReleasePrecision;
  pegi: string | null;
  /** Cuánta gente de Paragon lo ha jugado este mes (solo en tendencias). */
  jugadores: number | null;
  /** Nota media de la comunidad sobre 5 (solo en joyas). */
  nota: number | null;
}

/** Juegos de IGDB: lanzamientos y destacados. */
export function juegoDeIgdb(g: IgdbGameResult): JuegoMovil {
  return {
    igdbId: g.igdbId,
    title: g.title,
    coverUrl: g.coverUrl ?? null,
    genres: g.genres,
    platforms: g.platforms,
    releaseDate: g.releasePrecision === "tbd" ? null : (g.releaseDate ?? null),
    releasePrecision: g.releaseDate ? g.releasePrecision : "tbd",
    pegi: g.pegi ?? null,
    jugadores: null,
    nota: null,
  };
}

/** Juegos de la comunidad: tendencias y joyas. No traen fecha ni plataformas. */
export function juegoDeComunidad(g: DiscoverGame & { recientes?: number; notaMedia?: number }): JuegoMovil {
  return {
    igdbId: g.igdbId,
    title: g.title,
    coverUrl: g.iconUrl ?? null,
    genres: g.genres,
    platforms: [],
    releaseDate: null,
    releasePrecision: "tbd",
    pegi: null,
    jugadores: g.recientes ?? null,
    nota: g.notaMedia ?? null,
  };
}

const MAX_RESUMEN = 280;

export function noticiaMovil(n: NewsItem & { juego?: string }) {
  const resumen = (n.summary ?? "").replace(/\s+/g, " ").trim();
  return {
    id: n.id,
    title: n.title,
    url: n.link,
    fecha: n.pubDate,
    resumen: resumen.length > MAX_RESUMEN ? `${resumen.slice(0, MAX_RESUMEN).trimEnd()}…` : resumen,
    imagen: n.imageUrl ?? null,
    juego: n.juego ?? null,
  };
}

/** Sin enlace no hay nada que abrir: `getGamingNews` pone "#" cuando falta. */
export const noticiaValida = (n: NewsItem) => /^https?:\/\//.test(n.link);

/** Los escudos de PandaScore salen por nuestro dominio (ver api/esports/img). */
function escudo(url: string): string | null {
  if (!url) return null;
  return url.startsWith("https://cdn-api.pandascore.co/") ? `/api/esports/img?u=${encodeURIComponent(url)}` : url;
}

const equipo = (t: EsportsTeam) => ({ nombre: t.name, siglas: t.acronym ?? null, escudo: escudo(t.logo), puntos: t.score });

export function partidoMovil(p: EsportsMatch) {
  return {
    id: p.id,
    juego: p.game,
    liga: p.league,
    torneo: p.tournament ?? null,
    fecha: p.date,
    formato: p.format,
    directo: p.streamUrl,
    local: equipo(p.team1),
    visitante: equipo(p.team2),
  };
}

/** Sin clave de PandaScore, la web enseña partidos de ejemplo; la app, ninguno. */
export const partidoReal = (p: EsportsMatch) => !p.id.startsWith("mock-");
