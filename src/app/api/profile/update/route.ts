import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getDb } from "@/db";
import { eq, sql } from "drizzle-orm";
import { getParagonLevel } from "@/lib/paragonLevel";
import { BANNER_REQUISITOS, FRAME_INSIGNIA, FRAME_REQUISITOS, marcoDisponible } from "@/lib/level";
import { bannerPresetKey } from "@/lib/bannerPresets";
import { TITULO_POR_CLAVE, tituloDesbloqueado } from "@/lib/titulos";
import { EFECTO_POR_CLAVE, efectoDisponible } from "@/lib/efectosNombre";
import { userBadges, users } from "@/db/schema";
import { normalizeSectionOrder } from "@/lib/profileSections";
import { contieneLenguajeOfensivo } from "@/lib/contentFilter";
import { isHandleTaken } from "@/lib/profiles";
import { COLOR_RE, HANDLE_RE, esUrlHttp, esZonaHoraria } from "@/lib/validacionPerfil";
import { limitar } from "@/lib/rateLimit";
import { origenPublico } from "@/lib/site";

const TEMAS_VALIDOS = ["dark", "light", "oled", "high-contrast"];

export async function POST(request: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.redirect(new URL("/entrar", origenPublico(request)));
    }
    if (!(await limitar("perfil", session.user.id))) {
      return NextResponse.redirect(new URL("/ajustes?error=demasiados_intentos", origenPublico(request)));
    }

    const formData = await request.formData();
    const handle = formData.get("handle") as string | null;
    const firstName = formData.get("firstName") as string | null;
    const lastName = formData.get("lastName") as string | null;
    const timezone = formData.get("timezone") as string | null;
    const profileTitle = formData.get("profileTitle") as string | null;
    const profileBackgroundGameId = formData.get("profileBackgroundGameId") as string | null;
    const profileBannerUrl = formData.get("profileBannerUrl") as string | null;
    const image = formData.get("image") as string | null;
    const profileColor = formData.get("profileColor") as string | null;
    const profileFrameSolicitado = formData.get("profileFrame") as string | null;
    const statusText = formData.get("statusText") as string | null;
    const theme = formData.get("theme") as string | null;
    const profileSectionOrderRaw = formData.get("profileSectionOrder") as string | null;
    const tituloDesbloqueadoSolicitado = formData.get("tituloDesbloqueado") as string | null;
    const efectoNombreSolicitado = formData.get("efectoNombre") as string | null;

    // Bloquea el guardado entero si cualquiera de los campos que otros
    // pueden ver (nombre, título, estado) lleva lenguaje ofensivo — nada
    // ofensivo llega a guardarse, ni siquiera el resto de campos "limpios"
    // del mismo envío, para no complicar qué se guardó y qué no.
    const textosAComprobar = [handle, firstName, lastName, profileTitle, statusText].filter(
      (v): v is string => Boolean(v && v.trim()),
    );
    if (textosAComprobar.some((texto) => contieneLenguajeOfensivo(texto))) {
      return NextResponse.redirect(new URL("/ajustes?error=contenido_ofensivo", origenPublico(request)));
    }

    // Mismas reglas que `chooseHandleAction` (actions.ts) y
    // /api/mobile/profile/handle — antes esta ruta guardaba el handle tal
    // cual llegaba (auditoría del 25 sept 2026): vacío, con espacios,
    // mayúsculas o "/" rompía `/u/[handle]`. Un campo vacío ya no borra el
    // handle: se deja el que había.
    const handleNormalizado = handle?.trim().toLowerCase() || null;
    if (handleNormalizado) {
      if (!HANDLE_RE.test(handleNormalizado)) {
        return NextResponse.redirect(new URL("/ajustes?error=handle_invalido", origenPublico(request)));
      }
      if (await isHandleTaken(handleNormalizado, session.user.id)) {
        return NextResponse.redirect(new URL("/ajustes?error=handle_cogido", origenPublico(request)));
      }
    }

    // Resto de campos libres (auditoría del 25 sept 2026): el color acababa
    // en `--accent` y las URLs en `url(...)`/`<img>` del perfil público sin
    // comprobar nada. Imagen y banner: solo http(s) — o `preset:` en el
    // banner (ver lib/bannerPresets.ts). Un valor inválido corta el guardado
    // entero, igual que el filtro de lenguaje de arriba.
    const imagen = image?.trim() || null;
    const banner = profileBannerUrl?.trim() || null;
    const color = profileColor?.trim() || null;
    const zona = timezone?.trim() || "Europe/Madrid";
    if (
      (imagen && !esUrlHttp(imagen)) ||
      (banner && !banner.startsWith("preset:") && !esUrlHttp(banner)) ||
      (color && !COLOR_RE.test(color)) ||
      !esZonaHoraria(zona)
    ) {
      return NextResponse.redirect(new URL("/ajustes?error=datos_invalidos", origenPublico(request)));
    }

    // El desplegable de /ajustes dice "Nivel 10+/50+/100+", pero hasta ahora
    // nada lo comprobaba: cualquiera podía guardar el marco de fuego a nivel
    // 1. Se recalcula el nivel real aquí, en el servidor, en vez de fiarse de
    // lo que mande el formulario.
    let profileFrame = profileFrameSolicitado?.trim() || null;
    // Un marco que no existe se descarta (antes se guardaba tal cual).
    if (profileFrame && FRAME_REQUISITOS[profileFrame] === undefined && FRAME_INSIGNIA[profileFrame] === undefined) profileFrame = null;
    // Lo mismo para banners de plataforma y títulos especiales: el nivel y
    // las insignias se miran aquí, no se fían del formulario.
    const presetBanner = bannerPresetKey(banner);
    const tituloPedido = tituloDesbloqueadoSolicitado?.trim() ? TITULO_POR_CLAVE.get(tituloDesbloqueadoSolicitado.trim()) : undefined;
    let bannerFinal = banner;
    let tituloFinal: string | null = null;
    const efectoPedido = efectoNombreSolicitado?.trim() ? EFECTO_POR_CLAVE.get(efectoNombreSolicitado.trim()) : undefined;
    let efectoFinal: string | null = null;
    if (profileFrame || (presetBanner && BANNER_REQUISITOS[presetBanner] !== undefined) || tituloPedido || efectoPedido) {
      const [nivel, insignias, [equipado]] = await Promise.all([
        getParagonLevel(session.user.id),
        getDb().select({ id: userBadges.badgeId }).from(userBadges).where(eq(userBadges.userId, session.user.id)),
        // Lo que ya lleva puesto (30 nov 2026): si baja de nivel (p. ej. se
        // corrige un 100 % que no lo era), lo que ya tenía se queda; solo no
        // puede elegir algo NUEVO que ya no le toca. Antes se le quitaba en
        // silencio al guardar cualquier otra cosa.
        getDb()
          .select({
            profileFrame: users.profileFrame,
            profileBannerUrl: users.profileBannerUrl,
            tituloDesbloqueado: users.tituloDesbloqueado,
            efectoNombre: users.efectoNombre,
          })
          .from(users)
          .where(eq(users.id, session.user.id))
          .limit(1),
      ]);
      const ids = insignias.map((i) => i.id);
      if (profileFrame && profileFrame !== equipado?.profileFrame && !marcoDisponible(profileFrame, nivel.level, ids)) profileFrame = null;
      if (presetBanner && banner !== equipado?.profileBannerUrl && nivel.level < (BANNER_REQUISITOS[presetBanner] ?? 0)) bannerFinal = null;
      if (tituloPedido && (tituloPedido.clave === equipado?.tituloDesbloqueado || tituloDesbloqueado(tituloPedido, nivel.level, ids))) tituloFinal = tituloPedido.clave;
      if (efectoPedido && (efectoPedido.clave === equipado?.efectoNombre || efectoDisponible(efectoPedido, nivel.level, ids))) efectoFinal = efectoPedido.clave;
    }

    let profileSectionOrder: string[] | null = null;
    if (profileSectionOrderRaw) {
      try {
        const parsed = JSON.parse(profileSectionOrderRaw);
        if (Array.isArray(parsed)) profileSectionOrder = normalizeSectionOrder(parsed);
      } catch {
        // Orden inválido: se ignora y se guarda `null` (orden por defecto).
      }
    }

    // We update everything but the email, because email is linked to the OAuth provider

    const db = getDb();
    // El nombre que ven los demás es el de estos dos campos (17 nov 2026):
    // antes se guardaban aparte y en el perfil, rankings y comentarios salía
    // siempre el nombre completo que dio Google o Discord al registrarse.
    // Vacíos, se ve el @.
    // Por caracteres (Array.from), no por unidades UTF-16: un emoji en la
    // posición 50 se partía y quedaba «�».
    const nombre = Array.from(firstName?.trim() ?? "").slice(0, 50).join("") || null;
    const apellido = Array.from(lastName?.trim() ?? "").slice(0, 50).join("") || null;
    const nombreVisible = [nombre, apellido].filter(Boolean).join(" ");
    // Solo si se han tocado esos dos campos (30 nov 2026): quien los rellenó
    // cuando no se usaban para nada (y creía que eran privados) no tiene que
    // verlos publicados por cambiar el fondo o el color.
    // Se compara con lo que ENSEÑABA el formulario, con la misma regla que
    // ProfileForm: sin nombre propio guardado, el nombre de Google o Discord
    // partido en nombre + apellidos (salvo que el visible sea ya el @).
    const [antes] = await db
      .select({ firstName: users.firstName, lastName: users.lastName, name: users.name, handle: users.handle })
      .from(users)
      .where(eq(users.id, session.user.id))
      .limit(1);
    let mostrado: [string | null, string | null] = [antes?.firstName ?? null, antes?.lastName ?? null];
    if (antes && antes.firstName == null && antes.lastName == null && antes.name && antes.name !== antes.handle) {
      const [n, ...resto] = antes.name.trim().split(/\s+/);
      // Con el mismo tope de 50 caracteres que nombre/apellido: si no, un
      // nombre de Google con una palabra larguísima contaba como «tocado»
      // en cada guardado y se recortaba sin querer.
      const tope = (t: string) => Array.from(t).slice(0, 50).join("") || null;
      mostrado = [tope(n ?? ""), tope(resto.join(" "))];
    }
    const nombreTocado = !antes || mostrado[0] !== nombre || mostrado[1] !== apellido;
    await db.update(users).set({
      ...(handleNormalizado ? { handle: handleNormalizado } : {}),
      firstName: nombre,
      lastName: apellido,
      // Vacíos = «enséñame el @», siempre (así sigue al @ si cambia); con
      // nombre, solo si se ha tocado.
      ...(!nombreVisible
        ? { name: sql`coalesce(${handleNormalizado}, ${users.handle})` }
        : nombreTocado
          ? { name: nombreVisible }
          : {}),
      timezone: zona,
      profileTitle: profileTitle?.trim().slice(0, 60) || null,
      profileBackgroundGameId: profileBackgroundGameId?.trim().slice(0, 200) || null,
      profileBannerUrl: bannerFinal,
      tituloDesbloqueado: tituloFinal,
      efectoNombre: efectoFinal,
      image: imagen,
      ...(imagen ? { avatarPersonalizado: true } : {}),
      profileColor: color,
      profileFrame,
      statusText: statusText?.trim().slice(0, 100) || null,
      theme: theme && TEMAS_VALIDOS.includes(theme) ? theme : "dark",
      profileSectionOrder,
    }).where(eq(users.id, session.user.id));

    // Redirect back to settings page
    return NextResponse.redirect(new URL("/ajustes", origenPublico(request)));
  } catch (error) {
    console.error("Error updating profile:", error);
    return NextResponse.redirect(new URL("/ajustes?error=update_failed", origenPublico(request)));
  }
}
