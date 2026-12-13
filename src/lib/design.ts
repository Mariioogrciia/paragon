import type { TrophyGrade } from "@/lib/types";
import { dominioPublico } from "@/lib/site";

/**
 * Convierte una URL relativa ("/uploads/foo.jpg", de un avatar subido a
 * mano vía /api/upload) en absoluta. Hace falta solo para las imágenes
 * generadas con `next/og` (Satori) — a diferencia del resto de la app, ahí
 * un `<img src="/uploads/...">` no funciona (Satori exige URL absoluta) y
 * revienta la generación entera de la imagen, no solo esa foto. El resto
 * de <img> normales de la app siguen usando rutas relativas sin problema.
 *
 * En produccion, el dominio de Paragon (`dominioPublico`, lib/site.ts); en
 * local se cae a `http://localhost:3000`, que es donde corre `next dev`.
 * Antes devolvia `undefined` en local, con el efecto practico de que ningun
 * avatar subido a mano salia en NINGUNA tarjeta social mientras se
 * desarrollaba — es decir, no habia forma de comprobar el hueco mas
 * probable de romperse sin desplegar a produccion.
 */
export function urlAbsolutaParaOg(url: string | undefined): string | undefined {
  if (!url) return undefined;
  if (/^https?:\/\//i.test(url)) return url;

  return `${dominioPublico()}${url.startsWith("/") ? "" : "/"}${url}`;
}

/**
 * Constantes visuales compartidas por las tarjetas de juego y trofeo.
 *
 * Los degradados están calcados de la maqueta: cada metal tiene su propia
 * rampa de color en vez de un color plano, y las carátulas sin icono caen en
 * una de doce combinaciones fijas elegidas por el id del juego, para que la
 * biblioteca no se vea con un mismo cuadrado gris repetido.
 */
export const GRADE_TILE: Record<TrophyGrade, string> = {
  platinum: "linear-gradient(150deg, #dff0f8, #7fbcd8 60%, #3f7d99)",
  gold: "linear-gradient(150deg, #f7e3a8, #e2b53e 60%, #9a7716)",
  silver: "linear-gradient(150deg, #eef1f4, #b9c2cc 60%, #7c8794)",
  bronze: "linear-gradient(150deg, #e8b98e, #c07b4a 60%, #8a5327)",
};

/**
 * Las plataformas sin metales (Steam) usan el azul de la casa: un logro suelto
 * no vale ni más ni menos que otro, y pintarlo de bronce sería mentir.
 */
export const PLAIN_TILE = "linear-gradient(150deg, var(--accent-2), var(--accent) 60%, color-mix(in srgb, var(--accent) 55%, black))";

export function tileFor(grade?: TrophyGrade): string {
  return grade ? GRADE_TILE[grade] : PLAIN_TILE;
}

/** Color plano del metal, o el azul neutro donde no hay metales. */
export function colorFor(grade?: TrophyGrade): string {
  return grade ? `var(--${grade})` : "var(--accent-2)";
}

const COVERS = [
  "linear-gradient(150deg, #d8a34a, #7a3f2a 60%, #2a1a2e)",
  "linear-gradient(150deg, #5a3f7d, #1e2a4a 65%, #0d1220)",
  "linear-gradient(150deg, #2f6f8f, #123a52 60%, #0b1a26)",
  "linear-gradient(150deg, #d4553f, #5e1f2c 60%, #1a0e18)",
  "linear-gradient(150deg, #2f7d6a, #0f3a3a 60%, #0a1a1c)",
  "linear-gradient(150deg, #c94f7c, #3a1c4a 60%, #12101f)",
  "linear-gradient(150deg, #e0703a, #6b2b2f 60%, #1c1020)",
  "linear-gradient(150deg, #4a6fd4, #22306b 60%, #0d1226)",
  "linear-gradient(150deg, #8f5ad8, #2b2059 60%, #0e0c1c)",
  "linear-gradient(150deg, #3f8f6f, #14453f 60%, #091a1a)",
  "linear-gradient(150deg, #d8b04a, #6b4a1f 60%, #1c1410)",
  "linear-gradient(150deg, #6f7d92, var(--border) 60%, #0d1218)",
];

function hash(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h;
}

/** Degradado de carátula determinista: el mismo juego siempre cae en el mismo. */
export function coverGradient(id: string): string {
  return COVERS[hash(id) % COVERS.length];
}

/** Iniciales de dos letras para la carátula cuando no hay icono de PSN. */
export function monogram(title: string): string {
  const words = title.split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return title.slice(0, 2).toUpperCase();
}

/**
 * "hoy" / "ayer" / "hace 5 d" en el idioma de la interfaz. Antes devolvía
 * siempre español (pendiente de i18n anotado en HANDOFF): ahora con
 * `Intl.RelativeTimeFormat`. En español da exactamente lo mismo que el texto
 * fijo de antes; en francés/alemán el estilo "narrow" sale raro ("-5 j"),
 * así que ahí se usa "short" ("il y a 5 j", "vor 5 Tagen").
 */
export function relativeDate(input?: string | Date | null, locale = "es"): string | null {
  if (!input) return null;

  const date = new Date(input);
  if (Number.isNaN(date.getTime())) return null;

  const now = new Date();
  
  // Limpiamos las horas para comparar solo días del calendario local
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const inputDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  
  const diffTime = today.getTime() - inputDay.getTime();
  const days = Math.round(diffTime / 86_400_000);

  const rtf = new Intl.RelativeTimeFormat(locale, {
    numeric: "auto",
    style: locale === "es" || locale === "en" ? "narrow" : "short",
  });
  if (days <= 0) return rtf.format(0, "day");
  if (days < 30) return rtf.format(-days, "day");
  // Meses y años, con la palabra entera (auditoría 13 dic 2026): en estilo
  // corto el español da «hace 2 m», que se lee como minutos.
  const largo = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "long" });
  if (days < 365) return largo.format(-Math.floor(days / 30), "month");
  return largo.format(-Math.floor(days / 365), "year");
}

/**
 * "hace 5 min", "hace 3 h", "hace 2 d": para lo que pasa en el día (la campana
 * de avisos, la cinta de la portada). `relativeDate` solo distingue días.
 * Mismo criterio de estilo: en francés y alemán el "narrow" sale raro
 * ("-5 min"), ahí va "short".
 */
export function haceRato(input: string | Date, locale = "es"): string {
  const rtf = new Intl.RelativeTimeFormat(locale, { style: locale === "es" || locale === "en" ? "narrow" : "short" });
  const minutos = Math.max(1, Math.round((Date.now() - new Date(input).getTime()) / 60_000));
  if (minutos < 60) return rtf.format(-minutos, "minute");
  const horas = Math.round(minutos / 60);
  if (horas < 24) return rtf.format(-horas, "hour");
  const dias = Math.round(horas / 24);
  if (dias < 30) return rtf.format(-dias, "day");
  return relativeDate(input, locale) ?? rtf.format(-dias, "day");
}

export interface Rarity {
  label: string;
  bg: string;
  fg: string;
}

/**
 * Etiqueta de rareza a partir del % de jugadores que tiene el trofeo.
 * Los cortes son los mismos que usa el resto del sitio para "raro".
 */
export function rarity(percent: number, idioma: string = "es"): Rarity {
  const e = ETIQUETAS_RAREZA[idioma] ?? ETIQUETAS_RAREZA.es;
  if (percent < 5) return { label: e[0], bg: "rgba(226, 181, 62, 0.14)", fg: "#e2b53e" };
  if (percent < 20) return { label: e[1], bg: "rgba(159, 212, 236, 0.14)", fg: "#9fd4ec" };
  if (percent < 40) return { label: e[2], bg: "rgb(var(--accent-rgb) / 0.14)", fg: "#7ab8ff" };
  return { label: e[3], bg: "rgba(135, 148, 168, 0.12)", fg: "var(--muted)" };
}

/** Ultra raro / Muy raro / Raro / Común en cada idioma de la interfaz (antes siempre en español). */
const ETIQUETAS_RAREZA: Record<string, [string, string, string, string]> = {
  es: ["Ultra raro", "Muy raro", "Raro", "Común"],
  en: ["Ultra rare", "Very rare", "Rare", "Common"],
  de: ["Ultra selten", "Sehr selten", "Selten", "Häufig"],
  fr: ["Ultra rare", "Très rare", "Rare", "Commun"],
  it: ["Ultra raro", "Molto raro", "Raro", "Comune"],
  pt: ["Ultra raro", "Muito raro", "Raro", "Comum"],
};

/**
 * Un porcentaje con el formato del idioma (auditoría 13 dic 2026): «12,2 %» en
 * español, «12.2%» en inglés. Antes salía `toFixed(1)` + «%» a pelo, a la
 * inglesa en todos los idiomas, junto a otros sitios que ya ponían «1,8 %».
 */
export function formatoPorcentaje(valor: number, locale: string, decimales = 1): string {
  return (valor / 100).toLocaleString(locale, {
    style: "percent",
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  });
}

/** Euros con el formato del idioma: «446,00 €» en español, no «446.00€». */
export function formatoEuros(valor: number, locale: string): string {
  return valor.toLocaleString(locale, { style: "currency", currency: "EUR" });
}
