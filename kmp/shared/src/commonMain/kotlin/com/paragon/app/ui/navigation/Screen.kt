package com.paragon.app.ui.navigation

import io.ktor.http.encodeURLParameter

import com.paragon.shared.i18n.Textos
import com.paragon.shared.i18n.Texto
import com.paragon.shared.i18n.T

/**
 * Apartados de las pestañas Juegos y Club (22 dic 2026, docs/PLAN-VITRINA.md).
 * Van en la ruta para poder llegar a uno concreto desde un aviso o un enlace.
 */
enum class SeccionJuegos { MIOS, JUGAR, NOTICIAS, ESPORTS }
enum class SeccionClub { MURO, SESIONES, LIGAS, AMIGOS, CLAN }

/** `titleRes`: el título traducido (es/en/de/fr, ver android/i18n/textos.json). */
sealed class Screen(val route: String, val titleTexto: Texto) {
    val title: String get() = Textos.t(titleTexto)

    // Las cuatro pestañas: Hoy, Juegos, Club y Tú (22 dic 2026).
    object Dashboard : Screen("dashboard", T.nav_hoy)
    object Library : Screen("library?seccion={seccion}", T.nav_juegos) {
        fun routeFor(seccion: SeccionJuegos = SeccionJuegos.MIOS) = "library?seccion=${seccion.name}"
    }
    object Club : Screen("club?seccion={seccion}", T.nav_club) {
        fun routeFor(seccion: SeccionClub = SeccionClub.MURO) = "club?seccion=${seccion.name}"
    }
    // No es un item de la barra inferior — se llega desde una tarjeta de
    // juego (ver GameDetailScreen.kt), de ahí el argumento en la ruta.
    // `trofeo` (opcional): al abrirla desde un trofeo, la ficha baja hasta él.
    // `de` (opcional): handle de otra persona, para ver SU ficha de ese juego.
    object GameDetail : Screen("game/{gameId}?trofeo={trofeo}&de={de}", T.nav_ficha) {
        fun routeFor(gameId: String, trofeo: String? = null, de: String? = null): String {
            val params = listOfNotNull(
                trofeo?.let { "trofeo=" + it.encodeURLParameter() },
                de?.let { "de=" + it.encodeURLParameter() },
            )
            return "game/$gameId" + if (params.isEmpty()) "" else "?" + params.joinToString("&")
        }
    }
    object Settings : Screen("settings", T.nav_ajustes)
    object LinkedAccounts : Screen("linked_accounts", T.cuentas_titulo)
    object Apariencia : Screen("apariencia", T.apariencia_titulo)
    object Stats : Screen("stats", T.nav_estadisticas)
    /** `juego` (opcional): el que se caza; sin él, el anclado. */
    object Focus : Screen("focus?juego={juego}", T.nav_enfoque) {
        fun routeFor(gameId: String? = null) = if (gameId == null) "focus" else "focus?juego=${gameId.encodeURLParameter()}"
    }
    object Compare : Screen("compare?handle={handle}", T.nav_comparar) {
        fun routeFor(handle: String) = "compare?handle=$handle"
    }
    object Collections : Screen("collections", T.nav_carpetas)
    object Perfil : Screen("perfil", T.nav_tu)
    /** Todos tus platinos en 3D (22 dic 2026, ui/vitrina). `juego` (opcional): el que sale delante. */
    object Vitrina : Screen("vitrina?juego={juego}", T.vit_titulo) {
        fun routeFor(gameId: String? = null) = if (gameId == null) "vitrina" else "vitrina?juego=${gameId.encodeURLParameter()}"
    }
    object StuckTrophies : Screen("stuck_trophies", T.nav_atascados)
    object Sessions : Screen("sessions", T.nav_sesiones)
    object Ritmo : Screen("ritmo", T.ritmo_titulo)
    // Perfil completo de cualquiera (9 oct 2026), también el tuyo — ver ui/perfil.
    object Usuario : Screen("user/{handle}", T.nav_perfil) {
        fun routeFor(handle: String) = "user/$handle"
    }
    object PlatinosOferta : Screen("platinos_oferta", T.ofertas_titulo)
    /** Bandeja de avisos (16 oct 2026, ver src/lib/bandeja.ts). */
    object Avisos : Screen("avisos", T.avisos_titulo)
    /** Qué avisos recibir (20 oct 2026, Ajustes → Avisos). */
    object PreferenciasAvisos : Screen("avisos_preferencias", T.ajustes_avisos_fila)
    /** Sesiones con "Organizar" abierto y el juego y el trofeo ya elegidos (desde Trofeos atascados). */
    object OrganizarSesion : Screen("sessions/new?juego={juego}&trofeo={trofeo}", T.nav_sesiones) {
        fun routeFor(gameId: String, trophyId: String) =
            "sessions/new?juego=${gameId.encodeURLParameter()}&trofeo=${trophyId.encodeURLParameter()}"
    }
    /** "Pregúntale a Paragon" (6 nov 2026, ui/asistente). */
    object Preguntar : Screen("preguntar", T.asistente_titulo)
    /** Consolas y juegos que ya no tienes (8 nov 2026, ui/settings/RetiradosScreen). */
    object Retirados : Screen("retirados", T.retirados_titulo)
    object SessionDetail : Screen("session/{sesionId}", T.nav_sesiones) {
        fun routeFor(sesionId: String) = "session/$sesionId"
    }
}

/** Abrir la ficha de un juego de otra persona desde donde sea (la hoja de su perfil...). Lo da MainScreen. */
val LocalAbrirJuegoDe = androidx.compose.runtime.staticCompositionLocalOf<(handle: String, gameId: String) -> Unit> { { _, _ -> } }

/** Abrir el perfil de alguien por su handle (los platinos más rápidos de la ficha, el evento...). Lo da MainScreen. */
val LocalAbrirPerfil = androidx.compose.runtime.staticCompositionLocalOf<(handle: String) -> Unit> { { } }
