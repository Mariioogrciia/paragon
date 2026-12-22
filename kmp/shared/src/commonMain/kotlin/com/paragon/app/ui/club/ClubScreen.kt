package com.paragon.app.ui.club

import kotlinx.coroutines.CancellationException

import androidx.compose.foundation.background
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import com.paragon.app.data.network.ApiClient
import com.paragon.app.util.DestinoQr
import com.paragon.app.util.escanearQr
import com.paragon.app.util.interpretarQr
import com.paragon.shared.red.HttpException
import com.paragon.shared.red.paragonErrorMessage
import kotlinx.coroutines.launch
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.paragon.app.data.auth.TokenStore
import com.paragon.app.data.theme.ThemeStore
import com.paragon.app.ui.common.SelectorPildoras
import com.paragon.app.ui.feed.FeedScreen
import com.paragon.app.ui.navigation.SeccionClub
import com.paragon.app.ui.sesiones.SesionesScreen
import com.paragon.app.ui.social.SocialScreen
import androidx.compose.material.icons.automirrored.filled.CompareArrows
import com.paragon.app.ui.theme.Accent
import com.paragon.app.ui.theme.Background
import com.paragon.app.ui.theme.Foreground
import com.paragon.shared.i18n.T
import com.paragon.shared.i18n.Textos

/**
 * Pestaña Club (22 dic 2026, docs/PLAN-VITRINA.md): todo lo que se hace con
 * otros en un sitio. Junta lo que estaba repartido entre Comunidad (muro y
 * sesiones) y Ligas (ligas, amigos y clan). Con "Ocultar funciones sociales"
 * la pestaña entera desaparece.
 */
@Composable
fun ClubScreen(
    tokenStore: TokenStore,
    themeStore: ThemeStore,
    miHandle: String,
    database: com.paragon.app.data.local.ParagonDatabase,
    inicial: SeccionClub,
    /** null: el comparador sin nadie elegido. */
    onComparar: (String?) -> Unit,
    onAbrirSesion: (String) -> Unit,
    onAbrirPerfil: (String) -> Unit,
) {
    var seccion by rememberSaveable(inicial) { mutableStateOf(inicial) }
    val contexto = com.paragon.shared.contextoPlataforma()
    val scope = rememberCoroutineScope()
    var avisoQr by remember { mutableStateOf<String?>(null) }
    Column(Modifier.fillMaxSize().background(Background)) {
        com.paragon.app.ui.common.CabeceraNativa(titulo = Textos.t(T.nav_club)) {
            IconButton(onClick = { onComparar(null) }) {
                Icon(Icons.AutoMirrored.Filled.CompareArrows, contentDescription = Textos.t(T.nav_comparar), tint = Foreground)
            }
            // Lector de QR (diseño v2): un perfil te envía la solicitud de amistad; una sesión se abre.
            IconButton(onClick = {
                escanearQr(contexto) { texto ->
                    when (val destino = interpretarQr(texto)) {
                        is DestinoQr.Sesion -> onAbrirSesion(destino.id)
                        is DestinoQr.Perfil -> scope.launch {
                            avisoQr = try {
                                val r = ApiClient.amigosApi(tokenStore).enviar(destino.handle)
                                if (r.amigos) Textos.t(T.amigos_ya_sois, destino.handle) else Textos.t(T.amigos_enviada, destino.handle)
                            } catch (e: HttpException) {
                                e.paragonErrorMessage() ?: Textos.t(T.error_conexion)
                            } catch (e: CancellationException) {
                                throw e
                            } catch (e: Exception) {
                                Textos.t(T.error_conexion)
                            }
                        }
                        null -> avisoQr = Textos.t(T.qr_no_valido)
                    }
                }
            }) {
                Icon(Icons.Default.QrCodeScanner, contentDescription = Textos.t(T.qr_escanear), tint = Foreground)
            }
        }
        avisoQr?.let { Text(it, color = Accent, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp)) }
        SelectorPildoras(
            opciones = SeccionClub.entries.map {
                Textos.t(
                    when (it) {
                        SeccionClub.MURO -> T.comunidad_muro
                        SeccionClub.SESIONES -> T.nav_sesiones
                        SeccionClub.LIGAS -> T.social_tab_ligas
                        SeccionClub.AMIGOS -> T.social_tab_amigos
                        SeccionClub.CLAN -> T.social_tab_clan
                    },
                )
            },
            seleccion = seccion.ordinal,
            onCambio = { seccion = SeccionClub.entries[it] },
            modifier = Modifier.padding(vertical = 8.dp),
        )
        Box(Modifier.weight(1f)) {
            when (seccion) {
                SeccionClub.MURO -> FeedScreen(tokenStore, themeStore, onCompareClick = onComparar, onAbrirPerfil = onAbrirPerfil, conTitulo = false)
                SeccionClub.SESIONES -> SesionesScreen(tokenStore = tokenStore, onBack = {}, onAbrir = onAbrirSesion, embebida = true)
                else -> SocialScreen(
                    tokenStore, themeStore,
                    seccion = seccion,
                    myHandle = miHandle,
                    database = database,
                    onCompareClick = onComparar,
                    onAbrirPerfil = onAbrirPerfil,
                )
            }
        }
    }
}
