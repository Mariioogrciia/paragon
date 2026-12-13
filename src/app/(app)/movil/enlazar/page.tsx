import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { auth } from "@/auth";
import { COOKIES_SESION } from "@/lib/mobileAuth";
import { claveDeEnlaceValida } from "@/lib/enlaceMovil";
import { getTranslations } from "next-intl/server";

/**
 * Auth.js usa sesión en base de datos (no JWT): la cookie que pone al
 * entrar con Google/Discord es literalmente el `sessionToken` que ya vive
 * en la tabla `session` — el nombre cambia entre local (http) y producción
 * (https, con el prefijo `__Secure-`).
 */
const COOKIE_NAMES = COOKIES_SESION;

/**
 * Puente entre el login (Google/Discord, sin contraseña) y la app nativa de
 * Android. La cookie que llega aquí es "prestada" (la puso el login por
 * Custom Tab/Chrome) — al pulsar «Conectar», `mintMobileSession`
 * (en ./conectar/route.ts) la cambia por un token propio
 * del móvil y BORRA la prestada, para que cerrar sesión en el Chrome de ese
 * teléfono y cerrar sesión en la app sean cosas independientes (ver
 * lib/mobileAuth.ts). Ese token propio es el que se manda a la app por un
 * esquema propio — la Custom Tab se cierra sola al activarse el
 * intent-filter de `paragon://auth` en Android, sin que la persona tenga
 * que copiar nada a mano.
 *
 * La app ya NO abre esto directamente para entrar (eso sería enseñar la
 * página web `/entrar` de por medio) — abre `/movil/entrar/google` o
 * `/movil/entrar/discord`, que llevan derechas al proveedor real y solo
 * caen aquí ya CON sesión, como paso final. El `redirect("/entrar")` de
 * abajo es solo una red de seguridad para quien llegue aquí sin sesión por
 * algún otro camino (token caducado, cookie borrada a mano...).
 */
export default async function EnlazarMovilPage({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  const { k } = await searchParams;
  const vuelta = claveDeEnlaceValida(k) ? `/movil/enlazar?k=${k}` : "/movil/enlazar";
  const session = await auth();
  if (!session?.user) redirect(`/entrar?callbackUrl=${encodeURIComponent(vuelta)}`);

  const store = await cookies();
  const sesionPrestada = COOKIE_NAMES.map((name) => store.get(name)?.value).find(Boolean);

  const t = await getTranslations("Onboarding");

  if (!sesionPrestada) {
    return (
      <main className="mx-auto max-w-md px-6 py-16 text-center">
        <h1 className="font-heading text-xl font-bold">{t("movilEnlazar.error.title")}</h1>
        <p className="mt-3 text-sm text-muted">
          {t("movilEnlazar.error.description")}
        </p>
      </main>
    );
  }

  // Sin clave = app antigua que todavía espera el token en claro: ya no se
  // le da (ver lib/enlaceMovil.ts). Se comprueba ANTES de gastar la sesión.
  if (!claveDeEnlaceValida(k)) {
    return (
      <main className="mx-auto max-w-md px-6 py-16 text-center">
        <h1 className="font-heading text-xl font-bold">{t("movilEnlazar.actualizar.title")}</h1>
        <p className="mt-3 text-sm text-muted">{t("movilEnlazar.actualizar.description")}</p>
      </main>
    );
  }

  // Abrir esta página ya no crea la sesión (auditoría de las apps, 13 dic
  // 2026): bastaba con que alguien con la sesión iniciada abriera un enlace
  // preparado para que se le cerrara la sesión del navegador y le quedara
  // una de 30 días de más. Ahora hace falta pulsar «Conectar», que es un
  // POST a ./conectar (route.ts) y solo desde esta misma web.
  return (
    <main className="mx-auto max-w-md px-6 py-16 text-center">
      <h1 className="font-heading text-xl font-bold">{t("movilEnlazar.confirmar.title")}</h1>
      <p className="mt-3 text-sm text-muted">
        {t("movilEnlazar.confirmar.description")}
      </p>
      <form method="post" action="/movil/enlazar/conectar" className="mt-6">
        <input type="hidden" name="k" value={k} />
        <button
          type="submit"
          className="w-full rounded-xl bg-accent px-5 py-3 font-semibold text-background transition-opacity hover:opacity-90"
        >
          {t("movilEnlazar.confirmar.boton")}
        </button>
      </form>
      <p className="mt-4 text-xs text-muted">{t("movilEnlazar.confirmar.aviso")}</p>
    </main>
  );
}
