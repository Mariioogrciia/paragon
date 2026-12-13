import { redirect } from "next/navigation";
import { auth } from "@/auth";

export const metadata = { title: "Conectar extensión · Paragon", robots: { index: false } };

/**
 * Puente entre el login web (cookie normal, `auth()`) y la extensión de
 * navegador que sincroniza PSN sin pedir el NPSSO a mano (ver
 * extension/background.js y /api/extension/psn-sync).
 *
 * A diferencia de /movil/enlazar (el mismo puente para la app nativa), aquí
 * NO hay una "sesión prestada" que consumir: el usuario sigue con su
 * pestaña de Paragon abierta con su cookie de siempre, y el token que se
 * genera es uno TERCERO, propio de la extensión — cerrar sesión en el
 * navegador o desinstalar la extensión son cosas independientes entre sí y
 * de la sesión web.
 *
 * Abrir esta página ya no crea el token (auditoría de las apps, 13 dic
 * 2026): antes cada visita dejaba uno nuevo de 30 días escrito en el HTML.
 * Ahora lo crea el botón «Conectar» (POST a ./conectar, route.ts), y es esa
 * respuesta la que lleva el `data-token` que lee el content script de la
 * extensión (extension/content.js; su `matches` cubre las dos direcciones).
 */
export default async function EnlazarExtensionPage() {
  const session = await auth();
  if (!session?.user) redirect("/entrar?callbackUrl=/movil/enlazar-extension");

  return (
    <main className="mx-auto max-w-md px-6 py-16 text-center">
      <h1 className="font-heading text-xl font-bold">Conectar la extensión de Paragon</h1>
      <p className="mt-3 text-sm text-muted">
        La extensión podrá sincronizar con tu cuenta los trofeos de PlayStation y los logros de Epic que lea en este
        navegador. Para desconectarla, cierra las demás sesiones en Ajustes → Inicio de sesión y seguridad.
      </p>
      <form method="post" action="/movil/enlazar-extension/conectar" className="mt-6">
        <button
          type="submit"
          className="w-full rounded-xl bg-accent px-5 py-3 font-semibold text-background transition-opacity hover:opacity-90"
        >
          Conectar
        </button>
      </form>
      <p className="mt-4 text-xs text-muted">
        Pulsa solo si has abierto esta página desde la extensión de Paragon. Si no, cierra esta pestaña.
      </p>
    </main>
  );
}
