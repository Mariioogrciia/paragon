/**
 * El dominio de Paragon (21 oct 2026, comprado en Cloudflare). El principal
 * es el `www`: `paragontrophies.com` redirige a él (lo hace Vercel) y
 * `platinos-nine.vercel.app` también, salvo /api y /movil (next.config.ts),
 * para no romper las apps y la extensión ya instaladas.
 *
 * Fijo y no `VERCEL_PROJECT_PRODUCTION_URL`: Vercel pone ahí el dominio más
 * corto, que es el que redirige, y las URLs absolutas (tarjetas sociales,
 * sitemap, enlaces de los DM) tienen que ir al bueno. Si cambia, cambiarlo
 * aquí, en kmp (`URL_BASE`, `BASE_URL`) y en extension/.
 */
export const DOMINIO = "www.paragontrophies.com";

/**
 * Dominio publico del sitio, en absoluto. En local, `localhost:3000`, que es
 * donde corre `next dev`.
 *
 * Vive aqui y no en `lib/design.ts` porque lo usan tanto el layout raiz como
 * `sitemap.ts` y `robots.ts`, que no tienen nada que ver con diseno.
 */
export function dominioPublico(): string {
  return dominioProduccion() ? `https://${DOMINIO}` : "http://localhost:3000";
}

/**
 * El dominio sin protocolo desplegado (Vercel, o Cloud Run desde el 10 nov
 * 2026); null en local. PARAGON_PRODUCCION lo pone el Dockerfile ya al
 * compilar: robots.txt, el sitemap y demás páginas estáticas se generan en
 * `next build`, donde Cloud Run (K_SERVICE) todavía no existe.
 */
export function dominioProduccion(): string | null {
  return process.env.VERCEL || process.env.PARAGON_PRODUCCION || process.env.K_SERVICE ? DOMINIO : null;
}

/**
 * El origen público para construir URLs a partir de una petición (16 nov
 * 2026). En Cloud Run, `request.url` lleva la dirección interna del
 * contenedor (`http://0.0.0.0:8080`), no el dominio: las redirecciones
 * mandaban ahí al navegador (ERR_ADDRESS_INVALID al guardar el perfil) y las
 * vueltas de Steam y Discord se pedían a una dirección imposible. En
 * producción hay un solo dominio, así que se usa siempre; en local, el de la
 * petición.
 */
export function origenPublico(req: Request): string {
  return dominioProduccion() ? `https://${DOMINIO}` : new URL(req.url).origin;
}

/** `request.url` con el origen público: misma ruta y consulta. */
export function urlPublica(req: Request): URL {
  const interna = new URL(req.url);
  return new URL(interna.pathname + interna.search, origenPublico(req));
}

/**
 * Un POST que viene de un formulario de la propia web (auditoría de las
 * apps, 13 dic 2026): los botones «Conectar» de /movil/enlazar y
 * /movil/enlazar-extension. La cookie de sesión ya es SameSite=Lax (otra web
 * no puede mandarla en un POST), y esto es la segunda llave: si el navegador
 * dice de dónde viene la petición, tiene que ser de aquí.
 */
export function vieneDeLaWeb(req: Request): boolean {
  const origen = req.headers.get("origin");
  return origen === null || origen === origenPublico(req);
}

/**
 * Los perfiles públicos de quien hace Paragon: los mismos enlaces que el pie
 * (components/Footer.tsx). Van en los datos estructurados del sitio
 * (lib/datosEstructurados.ts) para que los buscadores sepan quién está detrás.
 */
export const PERFILES_AUTOR = [
  "https://www.instagram.com/mariioogrciia/",
  "https://www.tiktok.com/@mariioogrciia",
  "https://github.com/Mariioogrciia",
  "https://www.linkedin.com/in/mario-garc%C3%ADa-romero-453348304",
];
