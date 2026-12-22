package com.paragon.app.ui.navigation

import kotlinx.coroutines.CancellationException

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import io.ktor.http.decodeURLPart

/**
 * Tocar una notificación lleva a su pantalla (15 oct 2026). Los avisos del
 * servidor llevan la ruta de la WEB (`/juego/…`, `/sesiones/…`, `/u/…`); la
 * plataforma la deja aquí al tocar el aviso (Android: ComposeMainActivity;
 * iOS: AppDelegate.swift → AppIOS.abrirAviso) y MainScreen la abre en cuanto
 * está lista, también si la app arrancaba desde cero.
 */
object EnlaceAviso {
    var pendiente by mutableStateOf<String?>(null)
}

/**
 * La ruta de la app que corresponde a una de la web, o null si no hay
 * pantalla equivalente (entonces se queda en Inicio). `miHandle`: un aviso
 * de un juego tuyo (`/u/<tú>/<juego>`, el del platino) abre TU ficha, no la
 * de "otra persona".
 */
fun rutaAppDeAviso(rutaWeb: String, miHandle: String?): String? {
    val sinDominio = rutaWeb.trim().let { if (it.contains("://")) "/" + it.substringAfter("://").substringAfter('/', "") else it }
    val partes = sinDominio.substringBefore('?').substringBefore('#')
        .split('/').filter { it.isNotEmpty() }
        .map { try { it.decodeURLPart() } catch (e: CancellationException) { throw e } catch (e: Exception) { it } }
    return when (partes.firstOrNull()) {
        "juego" -> partes.getOrNull(1)?.let { Screen.GameDetail.routeFor(it) }
        "u" -> {
            val handle = partes.getOrNull(1)?.removePrefix("@") ?: return null
            val juego = partes.getOrNull(2)
            when {
                juego == null -> Screen.Usuario.routeFor(handle)
                handle.equals(miHandle, ignoreCase = true) -> Screen.GameDetail.routeFor(juego)
                else -> Screen.GameDetail.routeFor(juego, de = handle)
            }
        }
        "sesiones" -> partes.getOrNull(1)?.let { Screen.SessionDetail.routeFor(it) } ?: Screen.Sessions.route
        // Lo de otros vive en la pestaña Club, cada cosa en su apartado.
        "amigos" -> Screen.Club.routeFor(SeccionClub.AMIGOS)
        "ligas" -> Screen.Club.routeFor(SeccionClub.LIGAS)
        "clanes" -> Screen.Club.routeFor(SeccionClub.CLAN)
        "ritmo" -> Screen.Ritmo.route
        // "No podemos leer tu cuenta" (perfil puesto en privado): a las cuentas vinculadas.
        "vincular" -> Screen.LinkedAccounts.route
        "ajustes" -> when (partes.getOrNull(1)) {
            "plataformas" -> Screen.LinkedAccounts.route
            "avisos" -> Screen.PreferenciasAvisos.route
            "apariencia" -> Screen.Apariencia.route
            "ocultar" -> Screen.Retirados.route
            null -> Screen.Settings.route
            else -> null
        }
        // App Links (5 nov 2026) y accesos directos del icono: un enlace de la
        // web a una de estas pantallas abre la app en ella.
        "enfoque" -> Screen.Focus.routeFor()
        "comparar" -> partes.getOrNull(1)?.removePrefix("@")?.let { Screen.Compare.routeFor(it) } ?: Screen.Club.routeFor(SeccionClub.AMIGOS)
        "feed" -> Screen.Club.routeFor(SeccionClub.MURO)
        "descubrir" -> Screen.Library.routeFor(SeccionJuegos.JUGAR)
        "noticias" -> Screen.Library.routeFor(SeccionJuegos.NOTICIAS)
        "esports" -> Screen.Library.routeFor(SeccionJuegos.ESPORTS)
        // Rutas propias de la app (no existen en la web): las usan los
        // accesos directos del icono, que no saben el @ de nadie.
        "biblioteca" -> Screen.Library.routeFor()
        "vitrina" -> Screen.Vitrina.routeFor()
        "estadisticas" -> Screen.Stats.route
        "avisos" -> Screen.Avisos.route
        // 8 nov 2026: el resto de pantallas, para los accesos directos y para
        // recorrerlas todas en el emulador (kmp/capturas/capturar.sh).
        "panel" -> Screen.Dashboard.route
        "perfil" -> Screen.Perfil.route
        "carpetas" -> Screen.Collections.route
        "atascados" -> Screen.StuckTrophies.route
        "ofertas" -> Screen.PlatinosOferta.route
        "preguntar" -> Screen.Preguntar.route
        else -> null
    }
}
