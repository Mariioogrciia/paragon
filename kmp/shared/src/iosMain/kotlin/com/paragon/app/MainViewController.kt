package com.paragon.app

import kotlinx.coroutines.CancellationException

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import platform.AuthenticationServices.ASWebAuthenticationSession
import platform.AuthenticationServices.ASWebAuthenticationPresentationContextProvidingProtocol
import platform.AuthenticationServices.ASPresentationAnchor
import platform.Foundation.NSURL
import platform.darwin.NSObject
import androidx.compose.ui.window.ComposeUIViewController
import coil3.ImageLoader
import coil3.compose.setSingletonImageLoaderFactory
import coil3.network.ktor3.KtorNetworkFetcherFactory
import coil3.request.crossfade
import com.paragon.app.data.AparienciaRepository
import com.paragon.app.data.PushRepository
import com.paragon.app.data.local.ParagonDatabase
import com.paragon.app.data.network.ApiClient
import com.paragon.app.data.theme.crearThemeStoreIOS
import com.paragon.app.ui.panel.AppRoot
import com.paragon.app.ui.settings.aplicarIdiomaGuardado
import com.paragon.app.ui.theme.ParagonTheme
import com.paragon.shared.ContextoIOS
import com.paragon.shared.i18n.Textos
import com.paragon.shared.red.ClienteParagon
import com.paragon.shared.sesion.EnlaceSeguro
import com.paragon.shared.sesion.abrirLoginEnNavegador
import com.paragon.shared.sesion.crearTokenStore
import io.ktor.client.engine.darwin.Darwin
import io.ktor.http.Url
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch
import platform.UIKit.UIViewController

/** Coil en iOS: descarga por Ktor (Darwin) y fundido al aparecer, como en Android. */
@androidx.compose.runtime.Composable
internal fun CargadorDeImagenes() {
    setSingletonImageLoaderFactory { contexto ->
        ImageLoader.Builder(contexto)
            .components {
                add(com.paragon.app.ui.common.UrlImagenesMapper)
                add(KtorNetworkFetcherFactory())
            }
            .crossfade(true)
            .build()
    }
}

/** El estado de la app de iOS que vive fuera de Compose (lo usa también Swift). */
object AppIOS {
    val tokenStore by lazy { crearTokenStore(ContextoIOS) }
    val themeStore by lazy { crearThemeStoreIOS() }

    /** Sube con cada login o cierre de sesión: el panel se vuelve a pedir. */
    internal var refresco by mutableIntStateOf(0)

    private var configurada = false

    /** Las pone iOSApp.swift al arrancar (ver NativoIOS.kt). */
    var avisos: AvisosIOS? = null
    var widget: WidgetIOS? = null
    var racha: RachaIOS? = null
    var busqueda: BusquedaIOS? = null

    /** Token de APNs de este iPhone, ya con el prefijo `apns:` (ver lib/apns.ts en el servidor). */
    private var tokenPush: String? = null

    fun haySesion(): Boolean = tokenStore.token != null

    /**
     * Lo llama AppDelegate.swift cuando iOS entrega el token del dispositivo.
     * Va al mismo POST /api/mobile/push-token que Android; el prefijo le dice
     * al servidor que es de APNs y no de Firebase.
     */
    fun registrarTokenPush(hex: String) {
        configurar()
        tokenPush = "apns:$hex"
        enviarTokenPush()
    }

    /** Tocar una notificación (AppDelegate.swift): `url` es la ruta de la web del aviso. */
    fun abrirAviso(url: String) {
        if (url.isNotBlank()) Nativo.abrirRutaWeb(url)
    }

    private fun enviarTokenPush() {
        val token = tokenPush ?: return
        if (tokenStore.token == null) return
        MainScope().launch { PushRepository(tokenStore).registerToken(token) }
    }

    internal fun configurar() {
        if (configurada) return
        configurada = true
        com.paragon.app.data.RecordatorioRacha.alCargarPanel = { dias, hoyHecho ->
            racha?.programarRecordatorio(dias, hoyHecho, tituloRecordatorioRacha(), textoRecordatorioRacha(dias))
        }
        com.paragon.app.data.IndiceBusqueda.alCargarBiblioteca = { juegos ->
            val primeros = juegos.take(500)
            busqueda?.indexar(
                primeros.map { it.id },
                primeros.map { it.title },
                primeros.map { "${it.progressPercent}% · ${it.earnedTotal}/${it.definedTotal}" },
            )
        }
        aplicarIdiomaGuardado()
        ApiClient.configurar { tokenStore ->
            ClienteParagon(
                motor = Darwin.create(),
                token = { tokenStore.token },
                idioma = { Textos.idioma.codigo },
            )
        }
    }

    /**
     * La vuelta del login en Safari: `paragon://auth?c=<token cifrado>`. Lo
     * llama iOSApp.swift (onOpenURL). Un enlace que no venga de nuestro login
     * en curso no se descifra y se ignora (ver EnlaceSeguro).
     */
    fun recibirEnlace(url: String) {
        val enlace = try { Url(url) } catch (e: CancellationException) { throw e } catch (e: Exception) { return }
        // Universal Links (5 nov 2026): un enlace de la web abre su pantalla,
        // igual que tocar un aviso (EnlaceAviso → rutaAppDeAviso).
        if (enlace.protocol.name == "https" && (enlace.host == "www.paragontrophies.com" || enlace.host == "paragontrophies.com")) {
            Nativo.abrirRutaWeb(url)
            return
        }
        if (enlace.protocol.name != "paragon" || enlace.host != "auth") return
        val token = EnlaceSeguro.tokenDelEnlace(tokenStore, enlace.parameters["c"]) ?: return
        tokenStore.token = token
        refresco++
        // Recién logueado: pedir permiso de avisos (la primera vez sale el
        // diálogo de iOS) y asociar el token que ya hubiera a esta cuenta.
        avisos?.pedirPermiso()
        enviarTokenPush()
    }
}

/**
 * La puerta de la app: entrar, elegir nombre y vincular la primera cuenta. Con
 * la sesión lista avisa a Swift (`Nativo.escucha`), que pone las pestañas.
 * La monta ContentView.swift (`MainViewControllerKt.MainViewController()`).
 */
@Suppress("FunctionName", "unused")
fun MainViewController(): UIViewController {
    AppIOS.configurar()

    // Variable mutable para que no recolecte basura la sesión
    var authSession: ASWebAuthenticationSession? = null

    // Pre-declaramos el controller para poder usar su `window` en el delegate
    lateinit var controller: UIViewController

    controller = ComposeUIViewController {
        CargadorDeImagenes()
        val refresco = AppIOS.refresco
        ParagonTheme(themeStore = AppIOS.themeStore) {
            // Apariencia de la cuenta (la misma que en la web): al abrir y tras cada login.
            LaunchedEffect(refresco) {
                AparienciaRepository(AppIOS.tokenStore, AppIOS.themeStore).sincronizarDesdeCuenta()
            }
            AppRoot(
                tokenStore = AppIOS.tokenStore,
                themeStore = AppIOS.themeStore,
                database = ParagonDatabase.getDatabase(ContextoIOS),
                refreshKey = refresco,
                onLoginRequested = { provider ->
                    val urlString = EnlaceSeguro.urlLogin(AppIOS.tokenStore, provider)
                    val url = NSURL.URLWithString(urlString)!!
                    
                    authSession = ASWebAuthenticationSession(
                        uRL = url,
                        callbackURLScheme = "paragon",
                        completionHandler = { callbackUrl: NSURL?, error: platform.Foundation.NSError? ->
                            if (callbackUrl != null) {
                                AppIOS.recibirEnlace(callbackUrl.absoluteString!!)
                            }
                            authSession = null
                        }
                    )
                    
                    authSession?.presentationContextProvider = object : NSObject(), ASWebAuthenticationPresentationContextProvidingProtocol {
                        override fun presentationAnchorForWebAuthenticationSession(session: ASWebAuthenticationSession): ASPresentationAnchor {
                            return controller.view.window!!
                        }
                    }
                    
                    authSession?.start()
                },
                onLogout = { Nativo.cerrarSesion() },
                dentro = { sesion ->
                    LaunchedEffect(sesion) { Nativo.entrar(sesion) }
                    androidx.compose.foundation.layout.Box(
                        androidx.compose.ui.Modifier.fillMaxSize().background(com.paragon.app.ui.theme.Background),
                    )
                },
            )
        }
    }
    
    return controller
}
