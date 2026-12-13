import createNextIntlPlugin from 'next-intl/plugin';
import type { NextConfig } from "next";
import { politicaCsp } from "./src/lib/csp";

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

// En Vercel o en Cloud Run (10 nov 2026, mudanza por el límite de CPU del
// plan gratis de Vercel). Cloud Run define K_SERVICE; el Dockerfile, ENVIO.
const enVercel = Boolean(process.env.VERCEL);

const nextConfig: NextConfig = {
  // Sin `x-powered-by: Next.js` (auditoría 13 dic 2026): no aporta nada y
  // le dice a cualquiera qué hay detrás.
  poweredByHeader: false,
  // Cloud Run: carpeta `.next/standalone` con su propio server.js y solo los
  // node_modules que hacen falta (ver Dockerfile). En Vercel no se usa.
  ...(enVercel ? {} : { output: "standalone" as const }),
  // Versión del Service Worker (`/sw.js?v=`, ver ServiceWorkerRegister.tsx):
  // un valor por despliegue para que se reinstale y renueve la copia offline.
  env: {
    NEXT_PUBLIC_BUILD_ID: (process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GIT_SHA)?.slice(0, 8) ?? "dev",
  },
  // Dominios conocidos de carátulas/capturas externas para poder usar
  // next/image en vez de <img> a pelo (auditoría de rendimiento, 22 sept
  // 2026): IGDB y Steam están fijos en nuestro propio código, así que se
  // pueden declarar con seguridad. Xbox/PSN NO están aquí a propósito: sus
  // URLs de imagen (avatar, carátula) llegan dinámicas dentro de la
  // respuesta de `xbl.io` y de `psn-api`, no están fijadas por nosotros, y
  // next/image da un error duro (no solo una imagen rota) contra cualquier
  // host que no esté en esta lista — añadirlos a ciegas sin poder probarlos
  // contra una cuenta real hoy habría podido tumbar las carátulas de Xbox y
  // PSN en vez de solo optimizarlas. Antes de migrar esos componentes,
  // confirmar el/los hostname(s) reales contra una cuenta viva y añadirlos
  // aquí.
  // Caché del navegador para páginas dinámicas (22 oct 2026): volver atrás o
  // repetir una pestaña dentro de 30 s no vuelve a pedir el render al
  // servidor. Las acciones que cambian datos ya invalidan esta caché.
  experimental: {
    staleTimes: { dynamic: 30 },
    // 404 con el diseño de Paragon con dos raíces de rutas (app/global-not-found.tsx).
    globalNotFound: true,
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.igdb.com" },
      { protocol: "https", hostname: "cdn.cloudflare.steamstatic.com" },
      { protocol: "https", hostname: "shared.akamai.steamstatic.com" },
    ],
  },
  // `sharp` (libvips nativo, unos 15 MB en Linux) no lo usa ya nuestro
  // código — `lib/coverAura.ts` decodifica con jpeg-js/pngjs —, pero sigue
  // instalado como dependencia opcional de Next y el trazado lo metía en
  // TODAS las funciones. En Vercel el optimizador de `/_next/image` corre en
  // su propia infraestructura, no dentro de nuestras funciones, así que
  // aquí no hace falta. Motivo: Functions Storage del plan Hobby al 90%
  // (9 GB / 10 GB, 25 sept 2026) — son MB × cada despliegue conservado.
  // Ojo: `next start` en local sí lo necesita para `/_next/image` (lo
  // encuentra en node_modules igual; esto solo afecta a lo que se sube).
  // Fuera de Vercel (Cloud Run) el optimizador corre en nuestro servidor y
  // SÍ necesita sharp, así que solo se excluye en Vercel.
  outputFileTracingExcludes: enVercel ? { "/**": ["node_modules/sharp/**", "node_modules/@img/**"] } : {},
  // Cabeceras de seguridad (auditoría del 25 sept 2026): hasta ahora solo
  // salía el HSTS que pone Vercel. Sin `frame-ancestors`/X-Frame-Options,
  // cualquier web podía meter Paragon en un iframe invisible y hacer que
  // alguien con sesión pulsara botones sin saberlo (clickjacking). No hay
  // CSP completa a propósito: con scripts inline de Next, YouTube, Vercel
  // Analytics y carátulas de media docena de CDNs, una CSP estricta sin
  // poder probarla contra todo eso rompería más de lo que protege.
  // Permissions-Policy no toca `screen-wake-lock` (lo usa el Modo Enfoque).
  //
  // Con el dominio propio (21 oct 2026), además:
  // - HSTS con includeSubDomains: Vercel ya manda HSTS, pero sin subdominios;
  //   así ningún subdominio de paragontrophies.com se puede servir por http.
  //   Sin `preload` a propósito: entrar en esa lista es casi irreversible.
  // - CSP mínima que no rompe nada de lo de arriba: sin <object>/<embed>
  //   (plugins) y sin <base> ajeno (que cambiaría a dónde apuntan los
  //   enlaces relativos).
  // - COOP: otra pestaña abierta desde Paragon no puede tocar esta ventana;
  //   "allow-popups" para no romper ventanas que abra Paragon.
  async headers() {
    return [
      // Las fuentes latin-ext de public/fuentes (globals.css), un año y sin
      // revalidar (30 nov 2026): no cambian nunca; si cambiaran, con otro nombre.
      {
        source: "/fuentes/:archivo*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          // CSP completa en modo SOLO INFORMAR (5 nov 2026): no bloquea nada,
          // apunta en Admin → Registro lo que bloquearía (lib/csp.ts).
          { key: "Content-Security-Policy-Report-Only", value: politicaCsp() },
        ],
      },
    ];
  },
  // La web instalable ya no sale de `app/manifest.ts` sino de un manifiesto por
  // idioma (app/manifiesto/[idioma], 21 oct 2026); la dirección de siempre, para
  // lo ya instalado, da el español.
  async rewrites() {
    return [{ source: "/manifest.webmanifest", destination: "/manifiesto/es" }];
  },
  async redirects() {
    return [
      {
        // Dominio propio (21 oct 2026, ver DOMINIO en lib/site.ts): quien
        // entre por la dirección vieja va a la nueva. Menos /api: las apps
        // ya instaladas pueden seguir llamando a vercel.app, y una redirección
        // a otro dominio les haría perder la sesión (el móvil no reenvía la
        // cabecera Authorization a otro host). /movil sí redirige desde el
        // 13 dic 2026 (auditoría de las apps): son páginas que se abren en el
        // navegador, y conectar la app o la extensión tiene que pasar por el
        // dominio bueno, no por una copia vieja que crea sesiones sin pedir
        // confirmación.
        source: "/:path((?!api/|_next/).*)",
        has: [{ type: "host", value: "platinos-nine.vercel.app" }],
        destination: "https://www.paragontrophies.com/:path",
        permanent: true,
      },
      {
        // `/rankings` se elimino: era una copia de lo que `/amigos` ya
        // enseñaba (las tablas "Esta semana"/"Este mes" salian de la MISMA
        // `getPeriodRankings`, y su ranking general por XP es la misma
        // Clasificacion).
        //
        // Va aqui y no con `redirect()` en una pagina a proposito: desde una
        // pagina, Next resuelve el salto con un `<meta http-equiv="refresh">`
        // de 1 segundo (comprobado en el HTML servido), que es peor
        // experiencia y peor para los buscadores. Desde la configuracion es
        // un 308 de verdad, resuelto antes de renderizar nada.
        source: "/rankings",
        destination: "/amigos",
        permanent: true,
      },
    ];
  },
};

export default withNextIntl(nextConfig);
