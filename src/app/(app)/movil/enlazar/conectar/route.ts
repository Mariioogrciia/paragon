import { cookies } from "next/headers";
import { auth } from "@/auth";
import { COOKIES_SESION, mintMobileSession } from "@/lib/mobileAuth";
import { cifrarParaApp, claveDeEnlaceValida } from "@/lib/enlaceMovil";
import { origenPublico, vieneDeLaWeb } from "@/lib/site";

/**
 * El botón «Conectar» de /movil/enlazar (auditoría de las apps, 13 dic 2026).
 * Aquí, y no al abrir la página, se cambia la sesión "prestada" del
 * navegador por la de la app y se manda a la app por `paragon://auth`.
 *
 * Solo POST y solo desde la propia web (`vieneDeLaWeb`, más la cookie
 * SameSite=Lax): un enlace o un formulario de otra web no puede gastar la
 * sesión de nadie. Termina en un 303 a `paragon://auth?c=…`: es la
 * navegación que sigue a pulsar el botón, así que Chrome (Custom Tab) y
 * Safari abren la app sin pedir otro toque.
 */
export async function POST(req: Request) {
  if (!vieneDeLaWeb(req)) return new Response("Origen no válido", { status: 403 });

  const datos = await req.formData().catch(() => null);
  const k = datos?.get("k");
  const origen = origenPublico(req);
  const volver = (ruta: string) =>
    new Response(null, { status: 303, headers: { Location: new URL(ruta, origen).toString(), "Cache-Control": "no-store" } });

  const pagina = claveDeEnlaceValida(k) ? `/movil/enlazar?k=${k}` : "/movil/enlazar";
  const session = await auth();
  if (!session?.user?.id) return volver(`/entrar?callbackUrl=${encodeURIComponent(pagina)}`);

  const store = await cookies();
  const sesionPrestada = COOKIES_SESION.map((name) => store.get(name)?.value).find(Boolean);
  // Sin sesión prestada o sin clave: la página explica qué pasa.
  if (!sesionPrestada || !claveDeEnlaceValida(k)) return volver(pagina);

  const token = await mintMobileSession(session.user.id, sesionPrestada);
  return new Response(null, {
    status: 303,
    headers: { Location: `paragon://auth?c=${cifrarParaApp(token, k)}`, "Cache-Control": "no-store" },
  });
}
