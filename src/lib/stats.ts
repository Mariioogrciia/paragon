import { dificultadDesdeRareza, type Dificultad } from "@/lib/difficulty";
import {
  emptyCounts,
  PLATFORMS_WITH_METALS,
  type Game,
  type Library,
  type Platform,
  type Trophy,
  type TrophyCounts,
} from "@/lib/types";

export type GameStatus = "platinado" | "completado" | "en-curso" | "sin-empezar" | "deseados" | "a-punto" | "abandonado";

export interface GameProgress {
  earned: number;
  total: number;
  percent: number;
  status: GameStatus;
  hasPlatinum: boolean;
  platinumEarned: boolean;
}

/**
 * Progreso de un juego, en el lenguaje común a todas las plataformas.
 *
 * "Platinado" solo existe donde hay platino (PSN). En Steam el equivalente de
 * terminar un juego es el 100%, y por eso cae en "completado": no es que le
 * falte algo, es que esa plataforma no tiene metales.
 */
/**
 * Si esto cuenta como un platino, aunque no lo sea literalmente.
 *
 * Steam no tiene sistema de platino — su "terminar el juego" es el 100% de
 * logros. Contarlo aparte (como "completado", no "platinado") era honesto
 * pero le restaba mérito: para quien juega en Steam, sacarse todos los
 * logros de un juego largo es exactamente el mismo hito que un platino en
 * PSN. Así que cuenta como platino en las estadísticas (recuento de
 * platinos, insignias, XP de nivel) y en el estado que se enseña — en todo
 * salvo en el propio dato crudo `earned.platinum`, que sigue reflejando lo
 * que de verdad devuelve cada API.
 */
/*
 * Firma estructural (`Pick`, no `Game` entero) para que la puedan usar
 * tambien las consultas agregadas que NO cargan la biblioteca completa —
 * `clasificacionAmigos` (lib/rankings.ts) trae solo estos tres campos de
 * cada fila. Cualquier `Game` sigue valiendo tal cual; lo que se evita es
 * la tentacion de reimplementar la regla en SQL, que ya ha divergido entre
 * sitios en el pasado (ver docs/HANDOFF.md).
 */
export function esPlatinoEquivalente(
  game: Pick<Game, "earned" | "platform" | "progressPercent">,
): boolean {
  if ((game.earned?.platinum ?? 0) > 0) return true;
  // Steam no tiene trofeo de platino propio: el 100% de sus logros es lo más
  // parecido que hay. Epic (progreso declarado, ver lib/declarado.ts) NO
  // cuenta: su 100% no vale como platino ni en el perfil ni en rankings.
  // RetroAchievements (5 nov 2026): masterizar o completar un juego (100 %)
  // es su "platino", igual que en Steam.
  return (game.platform === "steam" || game.platform === "retro") && game.progressPercent === 100;
}

/**
 * ¿Queda algo por cazar en este juego? (17 nov 2026). No es lo mismo que
 * `esPlatinoEquivalente`: un juego de PSN SIN platino al 100 % no cuenta como
 * platino (ni en rankings ni en el perfil), pero ya no le queda nada, y salía
 * en «A un paso del platino» con «faltan 0». Para listas de lo pendiente.
 */
export function nadaQueCazar(
  game: Pick<Game, "earned" | "platform" | "progressPercent" | "earnedTotal" | "definedTotal">,
): boolean {
  // Por el porcentaje, no por earnedTotal >= definedTotal: el resumen de
  // PSN ha llegado a contar de más (27 donde la consola dice 25) y el juego
  // desaparecía de lo pendiente sin estar acabado.
  return esPlatinoEquivalente(game) || game.progressPercent >= 100;
}

export function gameProgress(game: Game): GameProgress {
  const earned = game.earnedTotal;
  const total = game.definedTotal;
  const hasPlatinum = (game.defined?.platinum ?? 0) > 0;
  const platinumEarned = esPlatinoEquivalente(game);

  let status: GameStatus;
  if (game.isWishlist) {
    status = "deseados";
  } else if (platinumEarned) {
    status = "platinado";
  } else if (!hasPlatinum && game.progressPercent === 100) {
    status = "completado";
  } else if (earned === 0) {
    status = "sin-empezar";
  } else if (game.progressPercent >= 80) {
    status = "a-punto";
  } else if (game.lastPlayedAt && (new Date().getTime() - new Date(game.lastPlayedAt).getTime()) > 1000 * 60 * 60 * 24 * 365) {
    status = "abandonado";
  } else {
    status = "en-curso";
  }

  return {
    earned,
    total,
    percent: game.progressPercent,
    status,
    hasPlatinum,
    platinumEarned,
  };
}

/**
 * Qué hacer a continuación en un juego.
 *
 * Orden: primero lo ya empezado (un hito parcial dice que vas a medias), luego
 * lo más común entre jugadores — la mejor señal automática de "esto es lo fácil
 * que te queda". El platino va siempre al final: no es una tarea, es la
 * consecuencia de terminar el resto.
 */
export function nextSteps(trophies: Trophy[], limit = 4): Trophy[] {
  const fraction = (t: Trophy) =>
    t.progress ? t.progress.current / t.progress.target : 0;
  // "default" es el juego base; cualquier otro groupId es una expansión (ver
  // TrophyList). El platino no depende de estos, así que recomendarlos antes
  // que lo que sí hace falta para el platino era mandar a por lo que menos
  // importa primero.
  const esDlc = (t: Trophy) => (t.groupId ?? "default") !== "default";

  return trophies
    .filter((t) => !t.earned)
    .sort((a, b) => {
      if (a.grade === "platinum") return 1;
      if (b.grade === "platinum") return -1;

      const dlc = Number(esDlc(a)) - Number(esDlc(b));
      if (dlc !== 0) return dlc;

      const started = fraction(b) - fraction(a);
      if (started !== 0) return started;

      return (b.rarityPercent ?? 0) - (a.rarityPercent ?? 0);
    })
    .slice(0, limit);
}

export interface PlayerSummary {
  platinos: number;
  juegos: number;
  trofeos: number;
  counts: TrophyCounts;
  /** Media de completado sobre los juegos empezados. */
  completadoMedio: number;
  /** Cuántos juegos aporta cada plataforma vinculada. */
  porPlataforma: Partial<Record<Platform, number>>;
  /** Si hay algún juego de una plataforma que de verdad da oro/plata/bronce. */
  tieneMetales: boolean;
  /**
   * Logros ganados en plataformas sin desglose por metal (Steam, Xbox) — no
   * están en `counts` (que solo suma metal real) pero tampoco deben
   * desaparecer sin más: es la cifra que hace visible que esas plataformas
   * también cuentan, solo que a su manera.
   */
  logrosSinMetal: number;
}

export function summarise(allGames: Game[]): PlayerSummary {
  // Un deseado no es un juego que tengas: es una intención. Contarlo en
  // "Juegos" inflaba la biblioteca con títulos que ni siquiera has tocado.
  const games = allGames.filter((g) => !g.isWishlist);

  const counts = emptyCounts();
  const porPlataforma: Partial<Record<Platform, number>> = {};
  let trofeos = 0;
  let logrosSinMetal = 0;

  for (const g of games) {
    // El desglose por metal solo lo dan las plataformas que los tienen; el
    // total, en cambio, cuenta siempre. `esPlatinoEquivalente` suma también
    // los 100% de Steam, que no tienen trofeo de platino que contar pero
    // cuentan como uno.
    counts.platinum += esPlatinoEquivalente(g) ? 1 : 0;
    counts.gold += g.earned?.gold ?? 0;
    counts.silver += g.earned?.silver ?? 0;
    counts.bronze += g.earned?.bronze ?? 0;

    if (!PLATFORMS_WITH_METALS.includes(g.platform)) {
      logrosSinMetal += g.earnedTotal;
    } else {
      // Lo que el total del juego cuenta y su desglose por metal no
      // (auditoría 13 dic 2026: el perfil decía 4849 trofeos y los metales +
      // logros sumaban 68 menos). Pasa con Epic, cuyo progreso declarado trae
      // el total sin metales, y con resúmenes de PSN que no cuadran. Va a
      // «logros» para que la fila sume lo mismo que el total.
      const conMetal =
        (g.earned?.platinum ?? 0) + (g.earned?.gold ?? 0) + (g.earned?.silver ?? 0) + (g.earned?.bronze ?? 0);
      logrosSinMetal += Math.max(0, g.earnedTotal - conMetal);
    }

    trofeos += g.earnedTotal;
    porPlataforma[g.platform] = (porPlataforma[g.platform] ?? 0) + 1;
  }

  const empezados = games.filter((g) => g.progressPercent > 0);

  return {
    platinos: counts.platinum,
    juegos: games.length,
    trofeos,
    counts,
    completadoMedio:
      empezados.length === 0
        ? 0
        : Math.round(
            empezados.reduce((n, g) => n + g.progressPercent, 0) / empezados.length,
          ),
    porPlataforma,
    tieneMetales: games.some((g) => PLATFORMS_WITH_METALS.includes(g.platform)),
    logrosSinMetal,
  };
}

/* ------------------------------ Búsqueda y filtros ----------------------------- */

export type SortKey = "reciente" | "progreso" | "titulo" | "pendientes" | "asequible" | "horas";

export interface LibraryFilters {
  search?: string;
  platform?: Platform | "todas";
  status?: GameStatus | "todos";
  publisher?: string;
  genre?: string;
  pegi?: string;
  /** Nivel de dificultad estimada (lib/difficulty.ts), 1 (regalado) a 10 (brutal). */
  dificultad?: Dificultad["nivel"];
  horas?: HorasBucket;
  /** De dónde lo tienes (`Game.acquisitionFormat`) — solo lo que el usuario haya rellenado a mano. */
  acquisitionFormat?: NonNullable<Game["acquisitionFormat"]>;
  /** Más de 5€/hora jugada — mismo umbral que sugería la idea, solo con juegos que tienen precio Y horas puestos (ver `costePorHora` en lib/backlog.ts, mismo criterio). */
  porAmortizar?: boolean;
  /**
   * Ya tienes el Platino (o el 100% de Steam) pero el juego no llega al 100%
   * global — casi siempre porque salió un DLC de pago con trofeos propios
   * que no has conseguido. Sin esto no había forma de aislar solo esos: la
   * píldora "Platinado" ya los incluye mezclados con los que SÍ están al
   * 100% del todo (ver `esPlatinoEquivalente`, no depende de `progressPercent`).
   */
  soloFaltaDlc?: boolean;
  sort?: SortKey;
  sortDir?: "asc" | "desc";
}

/**
 * Tramos de horas jugadas. Ninguna plataforma da horas por fecha, así que
 * este filtro es sobre el total acumulado de siempre (mismo aviso que
 * `lib/personalRankings.ts` sobre las horas: es lo único que hay).
 */
export type HorasBucket = "sin-horas" | "0-10" | "10-50" | "50-100" | "100+";

const TRAMOS_HORAS: { value: HorasBucket; label: string; min: number; max: number }[] = [
  { value: "sin-horas", label: "Sin horas registradas", min: -1, max: 0 },
  { value: "0-10", label: "Menos de 10 h", min: 0, max: 10 },
  { value: "10-50", label: "10 - 50 h", min: 10, max: 50 },
  { value: "50-100", label: "50 - 100 h", min: 50, max: 100 },
  { value: "100+", label: "Más de 100 h", min: 100, max: Infinity },
];

function horasDe(game: Game): number {
  return (game.playtimeMinutes ?? 0) / 60;
}

function enTramoDeHoras(game: Game, tramo: HorasBucket): boolean {
  const def = TRAMOS_HORAS.find((t) => t.value === tramo);
  if (!def) return true;

  const horas = horasDe(game);
  // "Sin horas registradas": ni playtimeMinutes ni horas ganadas, distinto de
  // "menos de 10h", que sí tiene alguna hora contada.
  if (tramo === "sin-horas") return !game.playtimeMinutes;

  return horas > def.min && horas <= def.max;
}

/** Quita acentos y mayúsculas: buscar "pokemon" tiene que encontrar "Pokémon". */
function normalise(text: string): string {
  // NFD separa cada letra acentuada en letra + marca combinante, y el rango de
  // abajo (U+0300–U+036F) borra esas marcas. Se ven como caracteres vacíos en
  // el editor: no los borres, son el filtro.
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

/** La empresa por la que agrupamos: la editora, y si no la hay, quien lo hizo. */
export function companyOf(game: Game): string | null {
  return game.publisher ?? game.developer ?? null;
}

/**
 * Dificultad estimada de un juego DE LA BIBLIOTECA (no de su ficha completa):
 * `getLibrary` ya trae `platinumRarity` con una subconsulta (ver
 * profiles.ts), así que esto no pide los trofeos uno a uno para filtrar
 * trescientos juegos a la vez. Null cuando no hay rareza de platino que
 * mirar (Steam, o un platino sin sincronizar todavía).
 */
export function dificultadDeGame(game: Game): Dificultad | null {
  if (game.platinumRarity === undefined) return null;
  return dificultadDesdeRareza(game.platinumRarity, true);
}

export function filterGames(games: Game[], filters: LibraryFilters): Game[] {
  const needle = filters.search ? normalise(filters.search.trim()) : "";

  const filtered = games.filter((game) => {
    if (needle) {
      const haystack = normalise(
        [game.title, game.developer, game.publisher, ...(game.genres ?? [])]
          .filter(Boolean)
          .join(" "),
      );
      if (!haystack.includes(needle)) return false;
    }

    if (filters.platform && filters.platform !== "todas") {
      if (game.platform !== filters.platform) return false;
    }

    if (filters.status && filters.status !== "todos") {
      if (filters.status === "completado") {
        // "Al 100%" es aparte de `gameProgress().status === "completado"` a
        // propósito: ese estado derivado excluye cualquier juego que también
        // cuente como platino (ver esPlatinoEquivalente — un 100% de Steam YA
        // cuenta como platino, y un platino de verdad en PSN también), así
        // que para casi cualquier biblioteca de PSN/Steam esa categoría
        // estaba prácticamente vacía siempre — la píldora "Al 100%" no
        // filtraba nada aunque el usuario tuviera decenas de juegos al 100%.
        // Aquí "Al 100%" es justo eso: el propio porcentaje, sin importar si
        // ese 100% también se cuenta como platino en las estadísticas.
        if (game.isWishlist || game.progressPercent !== 100) return false;
      } else if (gameProgress(game).status !== filters.status) {
        return false;
      }
    }

    if (filters.publisher && companyOf(game) !== filters.publisher) return false;

    if (filters.genre && !(game.genres ?? []).includes(filters.genre)) return false;

    if (filters.pegi && game.pegi !== filters.pegi) return false;

    if (filters.dificultad) {
      const d = dificultadDeGame(game);
      if (!d || d.nivel !== filters.dificultad) return false;
    }

    if (filters.horas && !enTramoDeHoras(game, filters.horas)) return false;

    if (filters.acquisitionFormat && game.acquisitionFormat !== filters.acquisitionFormat) return false;

    if (filters.porAmortizar) {
      // Mismos dos requisitos que `costePorHora` (lib/backlog.ts) — sin
      // precio Y horas puestos, el juego no entra ni a favor ni en contra,
      // no se adivina si está "por amortizar" con datos que no hay.
      if (game.pricePaid == null || !game.playtimeMinutes || game.playtimeMinutes <= 0) return false;
      const costeHora = game.pricePaid / (game.playtimeMinutes / 60);
      if (costeHora <= 5) return false;
    }

    if (filters.soloFaltaDlc) {
      if (game.isWishlist) return false;
      if (!esPlatinoEquivalente(game)) return false;
      if (game.progressPercent === 100) return false;
    }

    return true;
  });

  const sorted = sortGames(filtered, filters.sort ?? "reciente");
  if (filters.sortDir === "asc") {
    return sorted.reverse();
  }
  return sorted;
}

export function sortGames(games: Game[], sort: SortKey): Game[] {
  const copy = [...games];

  switch (sort) {
    case "titulo":
      return copy.sort((a, b) => a.title.localeCompare(b.title, "es"));
    case "progreso":
      return copy.sort((a, b) => b.progressPercent - a.progressPercent);
    case "pendientes":
      // Lo que menos te queda primero, ignorando lo que ya está terminado y lo
      // que no has empezado: son los dos casos donde "lo que falta" no dice nada.
      return copy.sort((a, b) => {
        const restante = (g: Game) => {
          const p = gameProgress(g);
          if (p.total === 0 || p.percent === 100 || p.earned === 0) return Infinity;
          return p.total - p.earned;
        };
        return restante(a) - restante(b);
      });
    case "horas":
      // Más horas jugadas primero — destino del "Ver más" de Horas por
      // juego en Estadísticas (PlaytimeBarChart.tsx): ese gráfico ya
      // enseña la lista entera al expandir, pero solo como barras; aquí
      // es la misma información con todo lo demás de la Biblioteca
      // (búsqueda, filtros, carátulas) para quien quiera algo más que
      // una lista plana.
      return copy.sort((a, b) => (b.playtimeMinutes ?? 0) - (a.playtimeMinutes ?? 0));
    case "asequible":
      // El platino más alcanzable primero: el que más gente ha sacado. Los
      // ya platinados y los que no tienen dato de rareza van al final — no
      // son candidatos a "¿qué me pongo a platinar?".
      return copy.sort((a, b) => {
        const puntua = (g: Game) => {
          const p = gameProgress(g);
          if (p.platinumEarned || g.platinumRarity === undefined) return -1;
          return g.platinumRarity;
        };
        const pa = puntua(a);
        const pb = puntua(b);
        if (pa < 0 && pb < 0) return 0;
        if (pa < 0) return 1;
        if (pb < 0) return -1;
        return pb - pa;
      });
    default:
      return copy.sort((a, b) =>
        (b.lastPlayedAt ?? "").localeCompare(a.lastPlayedAt ?? ""),
      );
  }
}

export interface Facet {
  value: string;
  count: number;
}

/**
 * Los valores por los que se puede filtrar, con cuántos juegos tiene cada uno.
 *
 * Se calculan sobre la biblioteca entera, no sobre lo ya filtrado: si al elegir
 * una editora desaparecieran las demás del desplegable, no habría forma de
 * cambiar de opinión sin borrar el filtro.
 */
export interface DificultadFacet {
  nivel: Dificultad["nivel"];
  etiqueta: string;
  color: string;
  count: number;
}

export interface HorasFacet {
  value: HorasBucket;
  label: string;
  count: number;
}

export function libraryFacets(games: Game[]): {
  publishers: Facet[];
  genres: Facet[];
  platforms: Facet[];
  /** Edades PEGI presentes en la biblioteca, ordenadas de menor a mayor. */
  pegis: Facet[];
  /** Solo los niveles que de verdad tiene algún juego (no los seis siempre). */
  dificultades: DificultadFacet[];
  /** Solo los tramos de horas que de verdad tiene algún juego. */
  horas: HorasFacet[];
  /** Solo los formatos de adquisición (`Game.acquisitionFormat`) que de verdad tiene algún juego — casi nadie rellena los seis. */
  acquisitionFormats: Facet[];
} {
  const tally = (values: (string | null | undefined)[]) => {
    const map = new Map<string, number>();
    for (const value of values) {
      if (!value) continue;
      map.set(value, (map.get(value) ?? 0) + 1);
    }
    return [...map.entries()]
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, "es"));
  };

  const pegis = tally(games.map((g) => g.pegi)).sort(
    (a, b) => Number(a.value) - Number(b.value),
  );

  const dificultadesMap = new Map<Dificultad["nivel"], DificultadFacet>();
  for (const game of games) {
    const d = dificultadDeGame(game);
    if (!d) continue;
    const previa = dificultadesMap.get(d.nivel);
    dificultadesMap.set(d.nivel, {
      nivel: d.nivel,
      etiqueta: d.etiqueta,
      color: d.color,
      count: (previa?.count ?? 0) + 1,
    });
  }

  const horas: HorasFacet[] = TRAMOS_HORAS.map((tramo) => ({
    value: tramo.value,
    label: tramo.label,
    count: games.filter((g) => enTramoDeHoras(g, tramo.value)).length,
  })).filter((f) => f.count > 0);

  return {
    publishers: tally(games.map(companyOf)),
    genres: tally(games.flatMap((g) => g.genres ?? [])),
    // Los deseados NO cuentan como plataforma. Se guardan como juegos
    // "manual" (asi es como los mete "+ Añadir a Deseados" desde Descubrir),
    // asi que la fila de filtros acababa enseñando "Añadido a mano (4)"
    // cuando el usuario no habia añadido nada a mano: eran 4 juegos de su
    // lista de deseados, que ya tienen su propio filtro de estado. "Añadido
    // a mano" solo debe salir si de verdad has metido tu un juego en tu
    // biblioteca.
    platforms: tally(games.filter((g) => !g.isWishlist).map((g) => g.platform)),
    pegis,
    dificultades: [...dificultadesMap.values()].sort((a, b) => a.nivel - b.nivel),
    horas,
    acquisitionFormats: tally(games.filter((g) => !g.isWishlist).map((g) => g.acquisitionFormat)),
  };
}

/**
 * Clave para saber si dos juegos son "el mismo", cruzando plataformas: sin
 * acentos, sin © ® ™, sin distinguir mayúsculas ni puntuación. Más agresiva
 * que `normalise` (que es para el buscador) porque aquí un falso negativo
 * (no juntar dos copias del mismo juego) es peor que uno positivo.
 */
function claveDeJuego(title: string): string {
  return title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export interface GrupoDeJuego {
  /** El juego con más horas del grupo — el que se enseña y al que se enlaza. */
  principal: Game;
  /** Todas las copias agrupadas (una si el juego solo está en una plataforma). */
  copias: Game[];
  /** Suma de horas de todas las copias. */
  horasTotal: number;
}

/**
 * Agrupa juegos por título A TRAVÉS de plataformas y suma sus horas.
 *
 * El mismo juego en Steam y en PSN son dos filas nuestras — es la decisión
 * de arquitectura correcta, porque sus trofeos no coinciden — pero para "tu
 * juego más jugado" sí hay que sumarlas: si no, un juego que tienes en dos
 * sitios sale con menos horas que uno que solo tienes en uno, aunque le
 * hayas dedicado más tiempo en total.
 */
export function gruposPorTitulo(games: Game[]): GrupoDeJuego[] {
  const grupos = new Map<string, Game[]>();

  for (const g of games) {
    if (g.isWishlist) continue;
    const clave = claveDeJuego(g.title);
    grupos.set(clave, [...(grupos.get(clave) ?? []), g]);
  }

  return [...grupos.values()]
    .map((copias) => {
      const horasTotal = copias.reduce((total, g) => total + (g.playtimeMinutes ?? 0), 0) / 60;
      const principal = [...copias].sort(
        (a, b) => (b.playtimeMinutes ?? 0) - (a.playtimeMinutes ?? 0) || b.earnedTotal - a.earnedTotal,
      )[0];
      return { principal, copias, horasTotal };
    })
    .sort((a, b) => b.horasTotal - a.horasTotal);
}

/* --------------------------------- Comparativa --------------------------------- */

export interface SharedGame {
  id: string;
  title: string;
  iconUrl?: string;
  platform: Platform;
  /** Progreso por jugador, en el mismo orden que las librerías recibidas. */
  progress: GameProgress[];
  /**
   * Horas jugadas por jugador, mismo orden que `progress`. `undefined`
   * cuando esa plataforma no las da (PSN no siempre las tiene) — se
   * distingue de "0 horas" a propósito, para no enseñar un 0 que en
   * realidad es "no lo sabemos".
   */
  horas: (number | undefined)[];
}

/**
 * Juegos que aparecen en todas las bibliotecas recibidas.
 *
 * Acepta N jugadores a propósito: hoy lo usa la comparativa con un amigo, y es
 * lo mismo que hará falta para comparar con un grupo entero.
 */
export function sharedGames(libraries: Library[]): SharedGame[] {
  if (libraries.length === 0) return [];

  const [first, ...rest] = libraries;

  const rows: SharedGame[] = [];

  for (const game of first.games) {
    const others = rest.map((lib) => lib.games.find((g) => g.id === game.id));
    if (others.some((g) => !g)) continue;

    const todos = [game, ...(others as Game[])];

    rows.push({
      id: game.id,
      title: game.title,
      iconUrl: game.iconUrl,
      platform: game.platform,
      progress: todos.map(gameProgress),
      horas: todos.map((g) => (g.playtimeMinutes != null ? g.playtimeMinutes / 60 : undefined)),
    });
  }

  return rows.sort((a, b) => b.progress[0].percent - a.progress[0].percent);
}

/* ------------------------------ Juego base y DLC ------------------------------ */

export interface RepartoDlc {
  base: { earned: number; total: number };
  dlc: { earned: number; total: number };
  /** Si el juego tiene contenido descargable con trofeos. */
  tieneDlc: boolean;
  /** Platino conseguido y juego base al 100%, pero quedan trofeos de DLC. */
  baseCompletoConDlcPendiente: boolean;
}

/**
 * Separa lo que es del juego base de lo que viene en DLC.
 *
 * Importa porque el platino SOLO depende del juego base: se puede tener el
 * platino y seguir con la barra al 77% porque faltan trofeos de expansiones.
 * Sin distinguirlo, la ficha parece decir que te falta juego por terminar, y
 * un aviso de "te queda 1 para el platino" se equivocaría contando trofeos
 * que no cuentan para él.
 *
 * PSN agrupa los trofeos en "default" (el juego) y "001", "002"... (cada
 * DLC). En Steam no hay grupos: todo llega junto y esto devuelve todo como
 * base, que es lo honesto — no tenemos el dato.
 */
export function repartoDlc(trophies: Trophy[]): RepartoDlc {
  const esDlc = (t: Trophy) => (t.groupId ?? "default") !== "default";

  const base = trophies.filter((t) => !esDlc(t));
  const dlc = trophies.filter(esDlc);

  const cuenta = (lista: Trophy[]) => ({
    earned: lista.filter((t) => t.earned).length,
    total: lista.length,
  });

  const baseCuenta = cuenta(base);
  const dlcCuenta = cuenta(dlc);

  return {
    base: baseCuenta,
    dlc: dlcCuenta,
    tieneDlc: dlcCuenta.total > 0,
    baseCompletoConDlcPendiente:
      baseCuenta.total > 0 &&
      baseCuenta.earned === baseCuenta.total &&
      dlcCuenta.total > dlcCuenta.earned,
  };
}
