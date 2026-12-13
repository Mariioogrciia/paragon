import { auth } from "@/auth";
import { mintExtensionSession } from "@/lib/mobileAuth";
import { origenPublico, vieneDeLaWeb } from "@/lib/site";

/**
 * El botón «Conectar» de /movil/enlazar-extension (auditoría de las apps,
 * 13 dic 2026): solo aquí se crea el token de la extensión, y solo con un
 * POST desde la propia web (`vieneDeLaWeb`, más la cookie SameSite=Lax).
 *
 * Responde una página mínima, no una redirección: el token tiene que llegar
 * en el HTML para que lo lea el content script (extension/content.js, que
 * corre en `/movil/enlazar-extension*` y por tanto también aquí, incluso en
 * las copias de la extensión anteriores a este cambio). Nunca en la URL.
 */
export async function POST(req: Request) {
  if (!vieneDeLaWeb(req)) return new Response("Origen no válido", { status: 403 });

  const session = await auth();
  if (!session?.user?.id) {
    const entrar = new URL("/entrar?callbackUrl=/movil/enlazar-extension", origenPublico(req));
    return new Response(null, { status: 303, headers: { Location: entrar.toString() } });
  }

  const token = await mintExtensionSession(session.user.id);
  // El token es base64url (lib/mobileAuth.ts), pero se escapa igual.
  const atributo = token.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Extensión conectada · Paragon</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0a0a0a; color: #f5f5f5; font: 16px/1.5 system-ui, sans-serif; }
  main { max-width: 28rem; padding: 4rem 1.5rem; text-align: center; }
  h1 { font-size: 1.25rem; margin: 0; }
  p { color: #a3a3a3; font-size: 0.875rem; margin-top: 0.75rem; }
</style>
</head>
<body>
<main>
  <h1>Extensión conectada</h1>
  <p>Ya puedes cerrar esta pestaña: la extensión de Paragon queda conectada a tu cuenta y lista para sincronizar.</p>
  <div id="paragon-extension-token" data-token="${atributo}" hidden></div>
</main>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
