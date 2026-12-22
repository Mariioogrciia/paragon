package com.paragon.app

import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.snapshots.Snapshot
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.window.ComposeUIViewController
import com.paragon.app.data.Carga
import com.paragon.app.data.DescubrirRepository
import com.paragon.app.data.GameDetailRepository
import com.paragon.app.data.GameDetailResult
import com.paragon.app.data.HighlightsResult
import com.paragon.app.data.LibraryFilter
import com.paragon.app.data.LibraryGame
import com.paragon.app.data.LibraryRepository
import com.paragon.app.data.LibraryResult
import com.paragon.app.data.PanelRepository
import com.paragon.app.data.PanelResult
import com.paragon.app.data.SesionResultado
import com.paragon.app.data.SesionesRepository
import com.paragon.app.data.TrophyGrade
import com.paragon.app.data.ahoraMillis
import com.paragon.app.data.filterByStatus
import com.paragon.app.data.haceDias
import com.paragon.app.data.isoAMillis
import com.paragon.app.data.local.ParagonDatabase
import com.paragon.app.data.network.ApiClient
import com.paragon.app.data.pendientesEnOrden
import com.paragon.app.ui.common.colorLegible
import com.paragon.app.ui.descubrir.textoFecha
import com.paragon.app.ui.main.Incrustada
import com.paragon.app.ui.main.MainScreen
import com.paragon.app.ui.navigation.Screen
import com.paragon.app.ui.navigation.rutaAppDeAviso
import com.paragon.app.ui.panel.cambiarCaza
import com.paragon.app.ui.theme.Accent
import com.paragon.app.ui.theme.Background
import com.paragon.app.ui.theme.Border
import com.paragon.app.ui.theme.Danger
import com.paragon.app.ui.theme.Foreground
import com.paragon.app.ui.theme.Muted
import com.paragon.app.ui.theme.OnAccent
import com.paragon.app.ui.theme.ParagonTheme
import com.paragon.app.ui.theme.Surface2
import com.paragon.app.ui.theme.SurfaceSolida
import com.paragon.app.data.theme.ThemeMode
import com.paragon.app.ui.theme.aplicarApariencia
import com.paragon.app.util.cifra
import com.paragon.app.util.fechaConPatron
import com.paragon.app.util.formatFechaLarga
import com.paragon.app.util.numeroLocal
import com.paragon.shared.BASE_URL
import com.paragon.shared.ContextoIOS
import com.paragon.shared.i18n.T
import com.paragon.shared.i18n.Texto
import com.paragon.shared.i18n.Textos
import com.paragon.shared.red.EsportsResponse
import com.paragon.shared.red.JuegoDescubrirDto
import com.paragon.shared.red.NoticiaDto
import com.paragon.shared.red.NoticiasResponse
import com.paragon.shared.red.DescubrirResponse
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import platform.UIKit.UIViewController

/*
 * El puente con SwiftUI (22 dic 2026, docs/PLAN-VITRINA.md). En iPhone las
 * pestañas, Hoy, Juegos, Tú, la celebración y la vitrina son de SwiftUI; los
 * datos, la sesión y los textos salen de aquí, los mismos que usa Android. Lo
 * que aún está en Compose se abre con `Nativo.pantalla(...)`.
 *
 * Todo lo que cruza son tipos simples y nada lanza: un fallo es `null` o un
 * texto de error, porque una excepción de Kotlin cierra la app de Swift.
 */

/** Lo que Kotlin le cuenta a la app de Swift. Siempre desde el hilo principal. */
interface EscuchaNativa {
    /** Con sesión lista; null al cerrarla (vuelve la puerta de entrada). */
    fun sesion(sesion: SesionNativa?)

    /** Ha cambiado el tema, el acento u «Ocultar funciones sociales». */
    fun apariencia()

    /** Abrir una pantalla: un aviso, un enlace de la web o un acceso rápido. */
    fun abrir(destino: DestinoNativo)
    fun celebrar(platino: PlatinoNativo)
}

data class SesionNativa(
    val handle: String,
    val nombre: String,
    val nivel: Int,
    val foto: String?,
    val platinos: Int,
    val platinosTexto: String,
    val trofeos: String,
    val juegos: String,
    val racha: Int,
    val sinConexion: Boolean,
)

/** `pestana`: 0 Hoy, 1 Juegos, 2 Club, 3 Tú. `ruta`: la pantalla de Compose que va encima, si la hay. */
data class DestinoNativo(val pestana: Int, val seccion: String?, val ruta: String?, val vitrina: Boolean = false, val juego: String? = null)

data class CazaNativa(
    val id: String,
    val titulo: String,
    val portada: String?,
    val percent: Int,
    val faltan: String,
    /** «Caza 1 de 3» o «Lo que tienes más cerca». */
    val rotulo: String,
)

data class TrofeoNativo(val id: String, val nombre: String, val detalle: String, val icono: String?)

data class JuegoNativo(
    val id: String,
    val titulo: String,
    val portada: String?,
    val percent: Int,
    val detalle: String,
    val platinado: Boolean,
    val plataforma: String,
    val jugado: String,
)

data class UltimoNativo(val juegoId: String, val trofeoId: String, val nombre: String, val juego: String, val icono: String?, val cuando: String, val grado: String)

data class SesionProximaNativa(val id: String, val trofeo: String, val detalle: String, val plazas: String)

data class HoyNativo(
    val error: String?,
    val cazas: List<CazaNativa>,
    /** false: no has elegido ninguna y `cazas` trae lo que tienes más cerca. */
    val elegidas: Boolean,
    val sinLeer: Int,
    val maxCazas: Int,
    val sesion: SesionProximaNativa?,
    /** Trofeos a mano de otros juegos; `cuando` lleva la rareza. */
    val siguientes: List<UltimoNativo>,
    val sigue: List<JuegoNativo>,
    val cerca: List<JuegoNativo>,
    val ultimos: List<UltimoNativo>,
)

data class BibliotecaNativa(val error: String?, val juegos: List<JuegoNativo>)

data class PlatinoNativo(
    val id: String,
    val titulo: String,
    val portada: String?,
    /** «Tu platino número 88», si se sabe. */
    val numero: String?,
    val conseguidos: Int,
    val totales: Int,
)

/** Los colores del tema en vigor (ARGB). */
data class ColoresNativos(
    val fondo: Int,
    val tarjeta: Int,
    val tarjeta2: Int,
    val borde: Int,
    val tinta: Int,
    val apagado: Int,
    val acento: Int,
    val sobreAcento: Int,
    val peligro: Int,
)

object Nativo {
    /** La pone la app de Swift al arrancar; lo que llegara antes se le entrega entonces. */
    var escucha: EscuchaNativa? = null
        set(valor) {
            field = valor
            if (valor != null) {
                sesionLista?.let { valor.sesion(aNativa(it)) }
                if (sesionLista != null) pendiente?.let { pendiente = null; abrirRutaWeb(it) }
            }
        }

    private var sesionLista: PanelResult.Ok? = null
    private var pendiente: String? = null

    private val tokenStore get() = AppIOS.tokenStore
    private val db by lazy { ParagonDatabase.getDatabase(ContextoIOS) }
    private val biblioteca by lazy { LibraryRepository(tokenStore, db.libraryDao(), ContextoIOS) }
    private val fichas by lazy { GameDetailRepository(tokenStore, db.gameDetailDao(), db.libraryDao()) }
    private val panel by lazy { PanelRepository(tokenStore, db.panelDao()) }
    private val descubrir by lazy { DescubrirRepository(tokenStore) }

    // --- Sesión y enlaces -------------------------------------------------

    internal fun entrar(sesion: PanelResult.Ok) {
        sesionLista = sesion
        escucha?.sesion(aNativa(sesion))
        pendiente?.let { pendiente = null; abrirRutaWeb(it) }
    }

    internal fun cerrarSesion() {
        sesionLista = null
        AppIOS.refresco++
        escucha?.sesion(null)
    }

    private fun aNativa(s: PanelResult.Ok) = SesionNativa(
        handle = s.profile.handle,
        nombre = s.profile.name,
        nivel = s.profile.level,
        foto = url(s.profile.image),
        platinos = s.stats.platinums,
        platinosTexto = cifra(s.stats.platinums),
        trofeos = cifra(s.stats.trophies),
        juegos = cifra(s.stats.games),
        racha = s.racha.actual,
        sinConexion = s.fromCache,
    )

    /** Cifras y perfil al día (tirar para actualizar). Si falla, se queda lo que hubiera. */
    suspend fun refrescarSesion() {
        val r = sinLanzar { panel.getPanel() } as? PanelResult.Ok ?: return
        if (sesionLista != null) entrar(r)
    }

    /** Una ruta de la web («/juego/…», «/ligas»): se abre en cuanto haya sesión y pantalla. */
    fun abrirRutaWeb(web: String) {
        val quien = escucha
        val sesion = sesionLista
        if (quien == null || sesion == null) {
            pendiente = web
            return
        }
        val ruta = rutaAppDeAviso(web, sesion.profile.handle) ?: return
        quien.abrir(destino(ruta))
    }

    internal fun destino(ruta: String): DestinoNativo {
        val base = ruta.substringBefore('?')
        val argumento = ruta.substringAfter('=', "").takeIf { it.isNotEmpty() }
        return when (base) {
            Screen.Dashboard.route -> DestinoNativo(0, null, null)
            "library" -> DestinoNativo(1, argumento, null)
            // Un apartado concreto del Club se abre encima: la pestaña conserva el suyo.
            "club" -> DestinoNativo(2, null, ruta.takeIf { argumento != null && argumento != "MURO" })
            Screen.Perfil.route -> DestinoNativo(3, null, null)
            "vitrina" -> DestinoNativo(3, null, null, vitrina = true, juego = argumento)
            else -> DestinoNativo(0, null, ruta)
        }
    }

    // --- Apariencia y textos ----------------------------------------------

    fun texto(texto: Texto, args: List<Any>): String = Textos.t(texto, *args.toTypedArray())

    /** true oscuro, false claro, null el del iPhone. */
    fun temaOscuro(): Boolean? = when (AppIOS.themeStore.mode) {
        ThemeMode.SISTEMA -> null
        ThemeMode.CLARO -> false
        else -> true
    }

    fun sinSocial(): Boolean = AppIOS.themeStore.zenMode

    /**
     * Los colores para claro u oscuro sin tocar los que usa Compose: se
     * calculan en una copia del estado que luego se tira.
     */
    fun colores(sistemaOscuro: Boolean): ColoresNativos {
        val copia = Snapshot.takeMutableSnapshot()
        try {
            return copia.enter {
                aplicarApariencia(AppIOS.themeStore, sistemaOscuro)
                ColoresNativos(
                    fondo = Background.toArgb(), tarjeta = SurfaceSolida.toArgb(), tarjeta2 = Surface2.copy(alpha = 1f).toArgb(),
                    borde = Border.toArgb(), tinta = Foreground.toArgb(), apagado = Muted.toArgb(),
                    acento = Accent.toArgb(), sobreAcento = OnAccent.toArgb(), peligro = Danger.toArgb(),
                )
            }
        } finally {
            copia.dispose()
        }
    }

    /** El color dominante de una portada, llevado a uno que se lea (ui/common/ColorJuego.kt). */
    fun tonoLegible(argb: Int, oscuro: Boolean): Int = colorLegible(Color(argb), oscuro).toArgb()

    fun enlacePerfil(handle: String): String = com.paragon.app.util.enlacePerfil(handle)

    // --- Hoy ---------------------------------------------------------------

    suspend fun hoy(): HoyNativo = sinLanzar {
        coroutineScope {
            val avisos = async { sinLanzar { ApiClient.avisosApi(tokenStore).avisos().noLeidos } ?: 0 }
            val anclado = async { sinLanzar { biblioteca.findPinnedGame() } }
            val proxima = async { sinLanzar { proximaSesion() } }
            when (val r = panel.getHighlights()) {
                is HighlightsResult.Error -> vacio(r.message, avisos.await())
                is HighlightsResult.Ok -> {
                    val objetivo = anclado.await()?.toGameProgress()?.takeIf { !it.terminado }
                        ?: r.nearPlatinum.firstOrNull { !it.terminado }
                    val cazas = if (r.cazas.isNotEmpty()) r.cazas.mapIndexed { i, c ->
                        CazaNativa(c.id, c.title, url(c.coverUrl), c.percent, faltan(c.faltan, c.tienePlatino), Textos.t(T.hoy_caza_de, i + 1, r.cazas.size))
                    } else listOfNotNull(objetivo?.let {
                        CazaNativa(it.id, it.title, url(it.coverUrl), it.percent, faltan((it.totalTrophies - it.earnedTrophies).coerceAtLeast(0), true), Textos.t(T.hoy_mas_cerca))
                    })
                    // Lo que ya sale arriba no se repite debajo.
                    val ids = cazas.map { it.id }.toSet()
                    val sigue = r.recent.filter { !it.terminado && it.percent < 100 && it.id !in ids }
                    HoyNativo(
                        error = null,
                        cazas = cazas,
                        elegidas = r.cazas.isNotEmpty(),
                        sinLeer = avisos.await(),
                        maxCazas = r.maxCazas,
                        sesion = proxima.await(),
                        siguientes = r.nextTrophies.filter { it.gameId !in ids }.take(2).map { t ->
                            UltimoNativo(t.gameId, t.trophyId, t.trophyName, t.gameTitle, null, t.rarityPercent?.let { "${numeroLocal(it, 1)} %" }.orEmpty(), "")
                        },
                        sigue = sigue.map { it.aNativo() },
                        cerca = r.nearPlatinum.filter { j -> !j.terminado && j.id !in ids && sigue.none { it.id == j.id } }.take(5).map { it.aNativo() },
                        ultimos = r.latestTrophies.map {
                            UltimoNativo(it.gameId, it.trophyId, it.trophyName, it.gameTitle, url(it.iconUrl), it.timeAgo, it.grade.orEmpty())
                        },
                    )
                }
            }
        }
    } ?: vacio(Textos.t(T.error_conexion), 0)

    private fun vacio(error: String, sinLeer: Int) = HoyNativo(error, emptyList(), false, sinLeer, 8, null, emptyList(), emptyList(), emptyList(), emptyList())

    private fun faltan(n: Int, platino: Boolean) = when {
        !platino -> Textos.t(T.hoy_faltan_cien, n)
        n == 1 -> Textos.t(T.hoy_falta_1_platino)
        else -> Textos.t(T.hoy_faltan_platino, n)
    }

    private fun com.paragon.app.data.GameProgress.aNativo() =
        JuegoNativo(id, title, url(coverUrl), percent, "$percent % · $earnedTrophies/$totalTrophies", platinado, "", "")

    private suspend fun proximaSesion(): SesionProximaNativa? {
        val r = SesionesRepository(tokenStore).listar() as? SesionResultado.Ok ?: return null
        val s = r.valor.sesiones.firstOrNull { (it.estoyApuntado || it.soyAnfitrion) && !it.cancelada } ?: return null
        val cuando = isoAMillis(s.fechaHora)?.let { fechaConPatron(it, "EEEdMMMHHmm") }
        return SesionProximaNativa(s.id, s.trofeo, listOfNotNull(s.juego.titulo, cuando).joinToString(" · "), "${s.ocupadas}/${s.plazasTotales}")
    }

    /** El trofeo que toca en ese juego (GameDetailRepository.pendientesEnOrden). */
    suspend fun trofeoAhora(juego: String): TrofeoNativo? = sinLanzar {
        val ficha = (fichas.getGameDetail(juego) as? GameDetailResult.Ok)?.detail
        ficha?.pendientesEnOrden()?.firstOrNull()?.let { t ->
            TrofeoNativo(t.id, t.name, t.detail.ifBlank { t.rarityPercent?.let { Textos.t(T.hoy_lo_tiene, numeroLocal(it, 1)) }.orEmpty() }, url(t.iconUrl))
        }
    }

    /** Añade o quita una caza. false: no se ha podido (sin red o ya están todas). */
    suspend fun cambiarCaza(juego: String, activa: Boolean): Boolean = sinLanzar { cambiarCaza(tokenStore, juego, activa) } ?: false

    /** Los juegos que se pueden cazar, los últimos jugados primero. */
    suspend fun cazables(): List<JuegoNativo> = sinLanzar {
        (biblioteca.getLibrary() as? LibraryResult.Ok)?.games.orEmpty()
            .filter { !it.isPlatinado && it.progressPercent < 100 && it.definedTotal > 0 }
            .sortedByDescending { it.lastPlayedAt ?: "" }
            .map { it.aNativo() }
    }.orEmpty()

    // --- Juegos ------------------------------------------------------------

    /** La biblioteca entera; con `idsConFiltro` se filtra sin volver a pedirla. */
    suspend fun juegos(): BibliotecaNativa = sinLanzar {
        when (val r = biblioteca.getLibrary()) {
            is LibraryResult.Error -> BibliotecaNativa(r.message, emptyList())
            is LibraryResult.Ok -> {
                todos = r.games
                BibliotecaNativa(null, r.games.map { it.aNativo() })
            }
        }
    } ?: BibliotecaNativa(Textos.t(T.error_conexion), emptyList())

    private var todos: List<LibraryGame> = emptyList()

    /** Los ids que pasan el filtro (0 todos, 1 jugando, 2 platinados, 3 solo falta el DLC, 4 abandonados), con la regla de Android. */
    fun idsConFiltro(filtro: Int): List<String> = todos.filterByStatus(
        when (filtro) {
            1 -> LibraryFilter.JUGANDO
            2 -> LibraryFilter.PLATINADOS
            3 -> LibraryFilter.PLATINADO_SIN_DLC
            4 -> LibraryFilter.ABANDONADOS
            else -> LibraryFilter.TODOS
        },
    ).map { it.id }

    private fun LibraryGame.aNativo() = JuegoNativo(
        id, title, url(coverUrl), progressPercent,
        if (definedTotal > 0) "$progressPercent % · $earnedTotal/$definedTotal" else "$progressPercent %",
        isPlatinado, platform, lastPlayedAt.orEmpty(),
    )

    // --- Descubrir, noticias y eSports ------------------------------------

    suspend fun descubrir(): DescubrirResponse? = datos { descubrir.descubrir() }
    suspend fun juegoDescubrir(igdbId: Int): JuegoDescubrirDto? = sinLanzar { descubrir.juego(igdbId) }
    suspend fun desear(juego: JuegoDescubrirDto): Boolean = sinLanzar { descubrir.desear(juego) } ?: false
    suspend fun noticias(): NoticiasResponse? = datos { descubrir.noticias() }
    suspend fun esports(): EsportsResponse? = datos { descubrir.esports() }

    fun fechaDe(juego: JuegoDescubrirDto): String = textoFecha(juego)

    fun notaDe(juego: JuegoDescubrirDto): String? = juego.nota?.let { numeroLocal(it, 1) }

    fun jugadoresDe(juego: JuegoDescubrirDto): String? = juego.jugadores?.let {
        if (it == 1) Textos.t(T.desc_jugador_1) else Textos.t(T.desc_jugadores_n, it)
    }

    fun medioDe(noticia: NoticiaDto): String = noticia.url.substringAfter("://").substringBefore('/').removePrefix("www.")

    fun cuandoFue(iso: String): String {
        val millis = isoAMillis(iso) ?: return ""
        val dias = ((ahoraMillis() - millis) / 86_400_000L).toInt()
        return if (dias < 1) fechaConPatron(millis, "HHmm") else haceDias(dias)
    }

    fun hora(iso: String): String = isoAMillis(iso)?.let { fechaConPatron(it, "HHmm") }.orEmpty()
    fun dia(iso: String): String = isoAMillis(iso)?.let { fechaConPatron(it, "EEEdMMM") }.orEmpty()

    // --- Platinos ----------------------------------------------------------

    suspend fun platinos(): List<PlatinoNativo>? = sinLanzar {
        (biblioteca.getLibrary() as? LibraryResult.Ok)?.games?.filter { it.isPlatinado }?.sortedByDescending { it.lastPlayedAt ?: "" }
            ?.map { PlatinoNativo(it.id, it.title, url(it.coverUrl), null, it.earnedTotal, it.definedTotal) }
    }

    /** «10 de enero de 2026 · Lo tiene el 6,1 %», o vacío. */
    suspend fun detallePlatino(juego: String): String = sinLanzar {
        val t = (fichas.getGameDetail(juego) as? GameDetailResult.Ok)?.detail?.trophies?.firstOrNull { it.grade == TrophyGrade.PLATINUM }
        listOfNotNull(
            t?.earnedAt?.let { formatFechaLarga(it) },
            t?.rarityPercent?.let { Textos.t(T.hoy_lo_tiene, numeroLocal(it, 1)) },
        ).joinToString(" · ")
    }.orEmpty()

    /** El platino de esta semana sin celebrar; null si no hay. */
    suspend fun platinoPendiente(): PlatinoNativo? = sinLanzar {
        ApiClient.milestoneApi(tokenStore).platinoPorCompartir().pendiente?.let { p ->
            val cuantos = sesionLista?.takeIf { !it.fromCache }?.stats?.platinums?.takeIf { it > 0 }
            PlatinoNativo(p.gameId, p.titulo, url(p.coverUrl), cuantos?.let { Textos.t(T.cel_numero, it) }, p.earnedTotal, p.definedTotal)
        }
    }

    /** Ya se ha celebrado: no vuelve a salir. */
    fun platinoCelebrado(juego: String) {
        MainScope().launch { sinLanzar { ApiClient.milestoneApi(tokenStore).platinoPreguntado(juego) } }
    }

    // --- Pantallas que siguen en Compose ----------------------------------

    fun rutaFicha(juego: String, trofeo: String?): String = Screen.GameDetail.routeFor(juego, trofeo)
    fun rutaEnfoque(juego: String?): String = Screen.Focus.routeFor(juego)
    fun rutaSesion(id: String): String = Screen.SessionDetail.routeFor(id)
    fun rutaPerfil(handle: String): String = Screen.Usuario.routeFor(handle)
    val rutaClub: String get() = Screen.Club.route
    val rutaAvisos: String get() = Screen.Avisos.route
    val rutaAjustes: String get() = Screen.Settings.route
    val rutaEstadisticas: String get() = Screen.Stats.route
    val rutaMeses: String get() = Screen.Ritmo.route
    val rutaPreguntar: String get() = Screen.Preguntar.route
    val rutaAtascados: String get() = Screen.StuckTrophies.route
    val rutaCarpetas: String get() = Screen.Collections.route
    val rutaOfertas: String get() = Screen.PlatinosOferta.route

    /** Una pantalla de Compose para empujar en la navegación de SwiftUI (`raiz`: es una pestaña). */
    fun pantalla(ruta: String, raiz: Boolean, alSalir: () -> Unit): UIViewController {
        AppIOS.configurar()
        return ComposeUIViewController {
            CargadorDeImagenes()
            val tema = AppIOS.themeStore
            ParagonTheme(themeStore = tema) {
                LaunchedEffect(tema.mode, tema.acento, tema.acentoLibre, tema.fondoLibre, tema.paletaJuego, tema.estilo, tema.zenMode, Textos.idioma) {
                    escucha?.apariencia()
                }
                val sesion = sesionLista ?: return@ParagonTheme
                MainScreen(
                    tokenStore = AppIOS.tokenStore,
                    themeStore = tema,
                    profile = sesion.profile,
                    stats = sesion.stats,
                    racha = sesion.racha,
                    panelFromCache = sesion.fromCache,
                    database = db,
                    onLogout = { cerrarSesion() },
                    incrustada = Incrustada(
                        ruta = ruta,
                        raiz = raiz,
                        alSalir = alSalir,
                        alCelebrar = { p -> escucha?.celebrar(PlatinoNativo(p.gameId, p.titulo, url(p.coverUrl), null, p.conseguidos ?: 0, p.totales ?: 0)) },
                    ),
                )
            }
        }
    }

    // --- Interno -----------------------------------------------------------

    /** Lo mismo que UrlImagenesMapper hace para Coil: https y rutas de la web completas. */
    fun url(imagen: String?): String? {
        val u = imagen?.trim().orEmpty()
        return when {
            u.isEmpty() -> null
            u.startsWith("http://") -> "https://" + u.removePrefix("http://")
            u.startsWith("//") -> "https:$u"
            u.startsWith("/") -> BASE_URL + u
            else -> u
        }
    }

    private suspend fun <D> datos(pedir: suspend () -> Carga<D>): D? = (sinLanzar { pedir() } as? Carga.Ok)?.datos

    private suspend fun <R> sinLanzar(bloque: suspend () -> R): R? = try {
        AppIOS.configurar()
        bloque()
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        null
    }
}
