package com.paragon.app.ui.main

import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.GridView
import androidx.compose.material.icons.outlined.Groups
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.filled.GridView
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.core.tween
import androidx.savedstate.read

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.ExperimentalSharedTransitionApi
import androidx.compose.animation.SharedTransitionLayout
import androidx.compose.animation.slideInVertically
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.geometry.Offset
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import kotlinx.coroutines.launch
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.foundation.layout.Column
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavDestination.Companion.hierarchy
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.paragon.app.data.GlobalStats
import com.paragon.app.data.PanelRepository
import com.paragon.app.data.RachaGlobal
import com.paragon.app.data.SettingsRepository
import com.paragon.app.data.UserProfile
import com.paragon.app.data.auth.TokenStore
import com.paragon.app.ui.collections.CollectionsScreen
import com.paragon.app.ui.compare.CompareScreen
import com.paragon.app.ui.stuck.StuckTrophiesScreen
import com.paragon.app.ui.focus.FocusScreen
import com.paragon.app.ui.game.GameDetailScreen
import com.paragon.app.ui.navigation.Screen
import com.paragon.app.ui.navigation.SeccionClub
import com.paragon.app.ui.navigation.SeccionJuegos
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import com.paragon.app.ui.panel.PanelScreen
import com.paragon.app.ui.panel.RachaSheet
import com.paragon.app.ui.settings.SettingsScreen
import com.paragon.app.ui.settings.LinkedAccountsScreen
import com.paragon.app.ui.stats.StatsScreen
import com.paragon.app.ui.theme.Accent
import com.paragon.app.ui.theme.Background
import com.paragon.app.ui.theme.Border
import com.paragon.app.ui.theme.Foreground
import com.paragon.app.ui.theme.Muted
import com.paragon.shared.i18n.T
import com.paragon.shared.i18n.Textos

import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.NavigationRailItemDefaults
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.asPaddingValues
import com.paragon.app.ui.common.cristal
import dev.chrisbanes.haze.hazeSource
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height

/**
 * Las cuatro pestañas (22 dic 2026, docs/PLAN-VITRINA.md): Hoy, Juegos, Club
 * y Tú. `ruta` es a dónde se navega; `screen.route`, el patrón que la reconoce.
 * `icon` relleno para la pestaña activa e `iconoInactivo` de contorno.
 */
sealed class BottomNavItem(val screen: Screen, val ruta: String, val icon: ImageVector, val iconoInactivo: ImageVector) {
    object Hoy : BottomNavItem(Screen.Dashboard, Screen.Dashboard.route, Icons.Filled.Home, Icons.Outlined.Home)
    object Juegos : BottomNavItem(Screen.Library, Screen.Library.routeFor(), Icons.Filled.GridView, Icons.Outlined.GridView)
    object Club : BottomNavItem(Screen.Club, Screen.Club.routeFor(), Icons.Filled.Groups, Icons.Outlined.Groups)
    object Tu : BottomNavItem(Screen.Perfil, Screen.Perfil.route, Icons.Filled.Person, Icons.Outlined.Person)
}

/**
 * Una pantalla con su hueco para la barra de estado. Las que pintan debajo de
 * ella (la Vitrina, la ficha, el Modo Enfoque) usan `composable` a secas y se
 * ocupan solas: antes el hueco lo ponía el Scaffold para todas y ninguna
 * portada podía llegar arriba del todo.
 */
private fun androidx.navigation.NavGraphBuilder.pantalla(
    nav: androidx.navigation.NavController,
    ruta: String,
    argumentos: List<androidx.navigation.NamedNavArgument> = emptyList(),
    contenido: @Composable androidx.compose.animation.AnimatedContentScope.(androidx.navigation.NavBackStackEntry) -> Unit,
) = composable(ruta, arguments = argumentos) { entrada ->
    val ambito = this
    // Una vez por visita: si se leyera siempre, cambiaría mientras la pantalla se va.
    val nombreAtras = remember(entrada.id) { atras(nav) }
    androidx.compose.runtime.CompositionLocalProvider(com.paragon.app.ui.common.LocalAtras provides nombreAtras) {
        Box(Modifier.fillMaxSize().background(Background).windowInsetsPadding(WindowInsets.statusBars)) { ambito.contenido(entrada) }
    }
}

/**
 * Para abrir UNA pantalla de la app dentro de la navegación de otro (22 dic
 * 2026): en iPhone las pestañas son de SwiftUI y las pantallas que siguen en
 * Compose se empujan con su NavigationStack. Sin barra, sin escuchar avisos y,
 * al volver desde la primera, se avisa a quien la abrió.
 */
class Incrustada(
    val ruta: String,
    /** Es la raíz de una pestaña (Club): no hay a dónde volver. */
    val raiz: Boolean,
    val alSalir: () -> Unit,
    val alCelebrar: (com.paragon.app.ui.vitrina.PlatinoCelebrado) -> Unit,
)

/** Debajo de la pantalla incrustada: vacía, solo para que haya algo a lo que volver. */
private const val RUTA_FONDO = "fondo"

@OptIn(ExperimentalSharedTransitionApi::class)
@Composable
fun MainScreen(
    tokenStore: TokenStore,
    themeStore: com.paragon.app.data.theme.ThemeStore,
    profile: UserProfile,
    stats: GlobalStats,
    racha: RachaGlobal,
    panelFromCache: Boolean = false,
    database: com.paragon.app.data.local.ParagonDatabase,
    onLogout: () -> Unit,
    incrustada: Incrustada? = null,
) {
    val navController = rememberNavController()
    val enLaPrimera = { incrustada != null && !incrustada.raiz && navController.previousBackStackEntry?.destination?.route == RUTA_FONDO }
    val volver: () -> Unit = { if (enLaPrimera()) incrustada?.alSalir?.invoke() else navController.popBackStack() }
    val currentRoute = navController.currentBackStackEntryAsState().value?.destination?.route
    val haptic = LocalHapticFeedback.current
    val coroutineScope = rememberCoroutineScope()
    var bottomBarVisible by rememberSaveable { mutableStateOf(true) }
    var showRachaSheet by remember { mutableStateOf(false) }

    val nestedScrollConnection = remember {
        object : NestedScrollConnection {
            override fun onPreScroll(available: Offset, source: NestedScrollSource): Offset {
                if (available.y < -15f) { // Scrolling down
                    bottomBarVisible = false
                } else if (available.y > 15f) { // Scrolling up
                    bottomBarVisible = true
                }
                return Offset.Zero
            }
        }
    }

    // "Ocultar funciones sociales": fuera el Club entero.
    val items = listOfNotNull(
        BottomNavItem.Hoy,
        BottomNavItem.Juegos,
        BottomNavItem.Club.takeIf { !themeStore.zenMode },
        BottomNavItem.Tu,
    )
    // A pantalla completa de verdad: la barra de pestañas estorba.
    val sinBarra = incrustada != null || currentRoute == Screen.Focus.route || currentRoute == Screen.Vitrina.route

    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val anchoAmplio = maxWidth >= 600.dp
    val navBackStackEntryActual by navController.currentBackStackEntryAsState()
    fun irA(item: BottomNavItem) {
        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
        // `saveState`/`restoreState` (quitados a propósito): esos dos son
        // justo lo que hacía que tocar una pestaña resucitara la pantalla que
        // hubiera quedado a medias ahí la última vez (p. ej. Ajustes, abierto
        // desde el menú de Inicio), en vez de llevar siempre a la raíz de esa
        // pestaña — que es lo que se pidió de verdad.
        navController.navigate(item.ruta) {
            popUpTo(navController.graph.findStartDestination().id)
            launchSingleTop = true
        }
    }
    fun estaEn(item: BottomNavItem) =
        navBackStackEntryActual?.destination?.hierarchy?.any { it.route == item.screen.route } == true

    // Tocar una notificación: su pantalla (ver EnlaceAviso.kt). Las pestañas,
    // como al tocarlas en la barra; el resto, encima de lo que hubiera.
    // Lo mismo sirve para la bandeja de avisos (AvisosScreen).
    fun abrirRutaDeAviso(web: String) {
        val ruta = com.paragon.app.ui.navigation.rutaAppDeAviso(web, profile.handle) ?: return
        if (esPestana(ruta)) {
            navController.navigate(ruta) {
                popUpTo(navController.graph.findStartDestination().id)
                launchSingleTop = true
            }
        } else {
            navController.navigate(ruta)
        }
    }
    val avisoPendiente = com.paragon.app.ui.navigation.EnlaceAviso.pendiente
    androidx.compose.runtime.LaunchedEffect(avisoPendiente) {
        // Incrustada: los avisos los reparte la plataforma, que es quien tiene las pestañas.
        if (incrustada != null) return@LaunchedEffect
        val web = avisoPendiente ?: return@LaunchedEffect
        com.paragon.app.ui.navigation.EnlaceAviso.pendiente = null
        abrirRutaDeAviso(web)
    }

    // La celebración de un platino (22 dic 2026, ui/vitrina): la abre el Modo
    // Enfoque al descubrirlo en el momento o, al abrir la app, el platino de
    // esta semana por el que no se ha preguntado (ver
    // src/lib/compartirPlatino.ts). Cerrarla de cualquier forma lo da por
    // preguntado y no vuelve a salir.
    var celebrando by remember { mutableStateOf<com.paragon.app.ui.vitrina.PlatinoCelebrado?>(null) }
    var compartiendo by remember { mutableStateOf<com.paragon.app.ui.vitrina.PlatinoCelebrado?>(null) }
    val alcanceCompartir = rememberCoroutineScope()
    androidx.compose.runtime.LaunchedEffect(Unit) {
        if (incrustada != null) return@LaunchedEffect
        val p = try {
            com.paragon.app.data.network.ApiClient.milestoneApi(tokenStore).platinoPorCompartir().pendiente
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (_: Exception) {
            null
        } ?: return@LaunchedEffect
        celebrando = com.paragon.app.ui.vitrina.PlatinoCelebrado(
            gameId = p.gameId,
            titulo = p.titulo,
            coverUrl = p.coverUrl,
            numero = stats.platinums.takeIf { it > 0 && !panelFromCache },
            conseguidos = p.earnedTotal.takeIf { p.definedTotal > 0 },
            totales = p.definedTotal.takeIf { it > 0 },
        )
    }
    fun cerrarCelebracion() {
        val p = celebrando ?: return
        celebrando = null
        alcanceCompartir.launch {
            runCatching { com.paragon.app.data.network.ApiClient.milestoneApi(tokenStore).platinoPreguntado(p.gameId) }
        }
    }

    // Barra de abajo como Instagram (7 oct 2026): cápsula flotante de cristal
    // que desenfoca lo que pasa por detrás (Haze). El contenido llega hasta
    // abajo del todo y cada lista deja `huecoBarra()` al final.
    val hazeState = dev.chrisbanes.haze.rememberHazeState()
    val gestos = WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()
    val hueco = if (anchoAmplio || sinBarra) gestos else ALTO_BARRA + 16.dp + gestos
    Scaffold(
        contentWindowInsets = WindowInsets(0, 0, 0, 0),
    ) { innerPadding ->
        Box(Modifier.fillMaxSize()) {
        Row(
            modifier = Modifier
                .hazeSource(hazeState)
                .padding(innerPadding)
                .consumeWindowInsets(innerPadding)
                // El teclado empuja el contenido en vez de tapar el campo
                // que se está escribiendo (comentarios, notas, búsqueda...).
                .imePadding(),
        ) {
        if (anchoAmplio && !sinBarra) {
            NavigationRail(
                containerColor = Background,
                contentColor = Foreground,
                modifier = Modifier.windowInsetsPadding(WindowInsets.navigationBars.only(WindowInsetsSides.Start)),
            ) {
                Spacer(Modifier.height(8.dp))
                items.forEach { item ->
                    NavigationRailItem(
                        icon = { Icon(item.icon, contentDescription = null, modifier = Modifier.size(24.dp)) },
                        // En el rail sí caben las etiquetas (en la barra de abajo no).
                        label = { Text(item.screen.title, maxLines = 1) },
                        selected = estaEn(item),
                        onClick = { irA(item) },
                        colors = NavigationRailItemDefaults.colors(
                            selectedIconColor = Accent,
                            unselectedIconColor = Muted,
                            selectedTextColor = Accent,
                            unselectedTextColor = Muted,
                            indicatorColor = com.paragon.app.ui.theme.AccentSoft,
                        ),
                    )
                }
            }
        }
        Box(
            modifier = Modifier.weight(1f).fillMaxHeight(),
            contentAlignment = Alignment.TopCenter,
        ) {
        // SharedTransitionLayout envuelve TODO el NavHost (no solo Biblioteca/
        // Ficha) porque la Ficha de juego se abre también desde el Panel,
        // Comunidad, Ligas y Carpetas — todas necesitan compartir el mismo
        // SharedTransitionScope para que la carátula pueda "volar" cuando SÍ
        // hay una tarjeta de origen con la misma clave (Biblioteca), y
        // simplemente no anime cuando no la hay (resto de orígenes).
        androidx.compose.runtime.CompositionLocalProvider(
            com.paragon.app.ui.common.LocalHuecoBarra provides hueco,
            com.paragon.app.ui.navigation.LocalAbrirJuegoDe provides { h: String, g: String -> navController.navigate(Screen.GameDetail.routeFor(g, de = h)) },
            com.paragon.app.ui.navigation.LocalAbrirPerfil provides { h: String -> navController.navigate(Screen.Usuario.routeFor(h)) },
        ) {
        SharedTransitionLayout {
        NavHost(
            navController = navController,
            startDestination = when {
                incrustada == null -> Screen.Dashboard.route
                incrustada.raiz -> incrustada.ruta
                else -> RUTA_FONDO
            },
            // Una columna de lectura cómoda en tablet: el diseño es de móvil y
            // estirado a 1200 dp las tarjetas y listas se vuelven ilegibles.
            modifier = Modifier.widthIn(max = 840.dp).fillMaxSize(),
            // Transiciones nativas (diseño v2): entre pestañas, fundido corto; al
            // abrir una pantalla, entra desde la derecha y la de debajo se
            // desplaza un poco a la izquierda, como en iPhone; al volver, al revés.
            enterTransition = {
                // La primera incrustada ya entra con la animación de quien la abre.
                if (initialState.destination.route == RUTA_FONDO) androidx.compose.animation.EnterTransition.None
                else if (esPestana(targetState.destination.route)) fadeIn(tween(180))
                else slideInHorizontally(tween(320)) { it } + fadeIn(tween(200))
            },
            exitTransition = {
                if (esPestana(targetState.destination.route)) fadeOut(tween(140))
                else slideOutHorizontally(tween(320)) { -it / 4 } + fadeOut(tween(320), targetAlpha = 0.6f)
            },
            popEnterTransition = {
                if (esPestana(initialState.destination.route) && esPestana(targetState.destination.route)) fadeIn(tween(180))
                else slideInHorizontally(tween(320)) { -it / 4 } + fadeIn(tween(320), initialAlpha = 0.6f)
            },
            popExitTransition = {
                if (esPestana(initialState.destination.route) && esPestana(targetState.destination.route)) fadeOut(tween(140))
                else slideOutHorizontally(tween(320)) { it }
            }
        ) {
            if (incrustada != null) composable(RUTA_FONDO) {
                var abierta by rememberSaveable { mutableStateOf(false) }
                Box(Modifier.fillMaxSize().background(Background))
                androidx.compose.runtime.LaunchedEffect(Unit) {
                    // La segunda vez que se llega aquí es que se ha vuelto con el gesto.
                    if (abierta) incrustada.alSalir() else navController.navigate(incrustada.ruta)
                    abierta = true
                }
            }
            composable(Screen.Dashboard.route) {
                PanelScreen(
                    navController = navController, 
                    tokenStore = tokenStore, 
                    themeStore = themeStore, 
                    globalStats = stats, 
                    fromCache = panelFromCache,
                    racha = racha,
                    onRacha = { showRachaSheet = true },
                    onBiblioteca = { irA(BottomNavItem.Juegos) },
                    onAvisos = { navController.navigate(Screen.Avisos.route) },
                    sharedTransitionScope = this@SharedTransitionLayout,
                    animatedVisibilityScope = this,
                ) 
            }
            pantalla(navController, Screen.Avisos.route) {
                com.paragon.app.ui.avisos.AvisosScreen(
                    tokenStore = tokenStore,
                    onBack = volver,
                    onAbrirRutaWeb = { web -> abrirRutaDeAviso(web) },
                    onAjustes = { navController.navigate(Screen.PreferenciasAvisos.route) },
                )
            }
            pantalla(navController, Screen.PreferenciasAvisos.route) {
                com.paragon.app.ui.avisos.PreferenciasAvisosScreen(
                    tokenStore = tokenStore,
                    onBack = volver,
                )
            }
            pantalla(
                navController,
                ruta = Screen.Library.route,
                argumentos = listOf(navArgument("seccion") { nullable = true; defaultValue = null }),
            ) { entrada ->
                val seccion = entrada.arguments?.read { getStringOrNull("seccion") }
                com.paragon.app.ui.juegos.JuegosScreen(
                    navController = navController,
                    tokenStore = tokenStore,
                    themeStore = themeStore,
                    inicial = SeccionJuegos.entries.firstOrNull { it.name == seccion } ?: SeccionJuegos.MIOS,
                    sharedTransitionScope = this@SharedTransitionLayout,
                    animatedVisibilityScope = this,
                )
            }
            composable(
                route = Screen.Vitrina.route,
                arguments = listOf(navArgument("juego") { nullable = true; defaultValue = null }),
            ) { entrada ->
                com.paragon.app.ui.vitrina.VitrinaPlatinosScreen(
                    tokenStore = tokenStore,
                    handle = profile.handle,
                    inicial = entrada.arguments?.read { getStringOrNull("juego") },
                    onBack = volver,
                    onAbrirJuego = { id -> navController.navigate(Screen.GameDetail.routeFor(id)) },
                )
            }
            pantalla(navController, Screen.Perfil.route) {
                com.paragon.app.ui.perfil.PerfilScreen(
                    profile = profile,
                    stats = stats,
                    racha = racha,
                    onNavigate = { ruta -> navController.navigate(ruta) },
                )
            }
            pantalla(navController, Screen.Stats.route) { StatsScreen(tokenStore, handle = profile.handle, database = database, onBack = volver) }
            pantalla(
                navController,
                ruta = Screen.Club.route,
                argumentos = listOf(navArgument("seccion") { nullable = true; defaultValue = null }),
            ) { entrada ->
                val seccion = entrada.arguments?.read { getStringOrNull("seccion") }
                com.paragon.app.ui.club.ClubScreen(
                    tokenStore = tokenStore,
                    themeStore = themeStore,
                    miHandle = profile.handle,
                    database = database,
                    inicial = SeccionClub.entries.firstOrNull { it.name == seccion } ?: SeccionClub.MURO,
                    onComparar = { handle -> navController.navigate(if (handle == null) "compare" else Screen.Compare.routeFor(handle)) },
                    onAbrirSesion = { id -> navController.navigate(Screen.SessionDetail.routeFor(id)) },
                    onAbrirPerfil = { handle -> navController.navigate(Screen.Usuario.routeFor(handle)) },
                )
            }

            composable(
                route = Screen.Focus.route,
                arguments = listOf(navArgument("juego") { nullable = true; defaultValue = null }),
            ) { entrada ->
                FocusScreen(
                    tokenStore,
                    juego = entrada.arguments?.read { getStringOrNull("juego") },
                    onBack = volver,
                    onPlatino = { if (incrustada != null) incrustada.alCelebrar(it) else celebrando = it },
                    onAbrirTrofeo = { g, t -> navController.navigate(Screen.GameDetail.routeFor(g, t)) },
                )
            }
            pantalla(
                navController,
                ruta = Screen.Compare.route,
                argumentos = listOf(navArgument("handle") { nullable = true; defaultValue = null })
            ) { backStackEntry ->
                val initialHandle = backStackEntry.arguments?.read { getStringOrNull("handle") }
                CompareScreen(tokenStore, initialHandle = initialHandle, onBack = volver)
            }
            pantalla(navController, Screen.Collections.route) {
                CollectionsScreen(navController, tokenStore, onBack = volver)
            }
            pantalla(navController, Screen.StuckTrophies.route) {
                StuckTrophiesScreen(
                    tokenStore = tokenStore,
                    dao = remember { database.stuckTrophyDao() },
                    onBack = volver,
                    onAbrirTrofeo = { g, t -> navController.navigate(Screen.GameDetail.routeFor(g, t)) },
                    onOrganizarSesion = { g, t -> navController.navigate(Screen.OrganizarSesion.routeFor(g, t)) },
                )
            }
            
            // Pantallas de Ajustes
            pantalla(navController, Screen.Settings.route) {
                SettingsScreen(
                    profile = profile,
                    repository = remember { SettingsRepository(tokenStore) },
                    themeStore = themeStore,
                    onBack = volver,
                    onNavigateToLinkedAccounts = { navController.navigate(Screen.LinkedAccounts.route) },
                    onNavigateToApariencia = { navController.navigate(Screen.Apariencia.route) },
                    onNavigateToAvisos = { navController.navigate(Screen.PreferenciasAvisos.route) },
                    onNavigateToRetirados = { navController.navigate(Screen.Retirados.route) },
                    onLogout = {
                        coroutineScope.launch {
                            // Común: el servidor desasocia el token de push (va en el
                            // cuerpo, por eso antes de borrar nada) y se borra la sesión.
                            PanelRepository(tokenStore).logout()
                            tokenStore.clear()
                            // Lo de cada plataforma: cachés, push, volver a empezar.
                            onLogout()
                        }
                    }
                )
            }
            pantalla(navController, Screen.Apariencia.route) {
                com.paragon.app.ui.settings.AparienciaScreen(
                    tokenStore = tokenStore,
                    themeStore = themeStore,
                    onBack = volver,
                )
            }
            pantalla(navController, Screen.LinkedAccounts.route) {
                LinkedAccountsScreen(
                    repository = remember { SettingsRepository(tokenStore) },
                    onBack = volver
                )
            }

            // Desglose del mes (como /ritmo en la web) — ver ui/trofeos.
            pantalla(navController, Screen.PlatinosOferta.route) {
                com.paragon.app.ui.precios.PlatinosOfertaScreen(
                    tokenStore = tokenStore,
                    onBack = volver,
                    onAbrirJuego = { g -> navController.navigate(Screen.GameDetail.routeFor(g)) },
                )
            }

            pantalla(navController, Screen.Retirados.route) {
                com.paragon.app.ui.settings.RetiradosScreen(tokenStore, onBack = volver)
            }

            pantalla(navController, Screen.Preguntar.route) {
                com.paragon.app.ui.asistente.PreguntarScreen(tokenStore, atras = com.paragon.app.ui.common.LocalAtras.current ?: Screen.Perfil.title, onBack = volver)
            }

            pantalla(navController, Screen.Ritmo.route) {
                com.paragon.app.ui.trofeos.RitmoScreen(
                    tokenStore = tokenStore,
                    onBack = volver,
                    onAbrirTrofeo = { g, t -> navController.navigate(Screen.GameDetail.routeFor(g, t)) },
                )
            }

            // Perfil completo de alguien (o el tuyo) — ver ui/perfil/PerfilUsuarioScreen.
            pantalla(
                navController,
                ruta = Screen.Usuario.route,
                argumentos = listOf(navArgument("handle") { type = NavType.StringType }),
            ) { backStackEntry ->
                val handle = backStackEntry.arguments?.read { getStringOrNull("handle") } ?: return@pantalla
                com.paragon.app.ui.perfil.PerfilUsuarioScreen(
                    handle = handle,
                    tokenStore = tokenStore,
                    database = database,
                    themeStore = themeStore,
                    atras = com.paragon.app.ui.common.LocalAtras.current ?: Screen.Perfil.title,
                    onBack = volver,
                    onComparar = { h -> navController.navigate(Screen.Compare.routeFor(h)) },
                )
            }

            // Sesiones de trofeos online (lista y ficha) — ver ui/sesiones.
            pantalla(navController, Screen.Sessions.route) {
                com.paragon.app.ui.sesiones.SesionesScreen(
                    tokenStore = tokenStore,
                    onBack = volver,
                    onAbrir = { id -> navController.navigate(Screen.SessionDetail.routeFor(id)) },
                )
            }
            pantalla(
                navController,
                ruta = Screen.OrganizarSesion.route,
                argumentos = listOf(
                    navArgument("juego") { nullable = true; defaultValue = null },
                    navArgument("trofeo") { nullable = true; defaultValue = null },
                ),
            ) { entrada ->
                com.paragon.app.ui.sesiones.SesionesScreen(
                    tokenStore = tokenStore,
                    onBack = volver,
                    onAbrir = { id -> navController.navigate(Screen.SessionDetail.routeFor(id)) },
                    organizarJuego = entrada.arguments?.read { getStringOrNull("juego") },
                    organizarTrofeo = entrada.arguments?.read { getStringOrNull("trofeo") },
                )
            }
            pantalla(
                navController,
                ruta = Screen.SessionDetail.route,
                argumentos = listOf(navArgument("sesionId") { type = NavType.StringType }),
            ) { backStackEntry ->
                val sesionId = backStackEntry.arguments?.read { getStringOrNull("sesionId") } ?: return@pantalla
                com.paragon.app.ui.sesiones.SesionDetalleScreen(
                    tokenStore = tokenStore,
                    sesionId = sesionId,
                    onBack = volver,
                    onAbrirTrofeo = { g, t -> navController.navigate(Screen.GameDetail.routeFor(g, t)) },
                )
            }

            // Ficha de Juego
            composable(
                route = Screen.GameDetail.route,
                arguments = listOf(
                    navArgument("gameId") { type = NavType.StringType },
                    navArgument("trofeo") { type = NavType.StringType; nullable = true; defaultValue = null },
                    navArgument("de") { type = NavType.StringType; nullable = true; defaultValue = null },
                ),
            ) { backStackEntry ->
                val gameId = backStackEntry.arguments?.read { getStringOrNull("gameId") } ?: return@composable
                GameDetailScreen(
                    gameId = gameId,
                    trofeoInicial = backStackEntry.arguments?.read { getStringOrNull("trofeo") },
                    de = backStackEntry.arguments?.read { getStringOrNull("de") },
                    tokenStore = tokenStore,
                    handle = profile.handle,
                    onBack = volver,
                    onModoEnfoque = { navController.navigate(Screen.Focus.routeFor(gameId)) },
                    sharedTransitionScope = this@SharedTransitionLayout,
                    animatedVisibilityScope = this,
                )
            }
        }
        }
        }
        }
        }
        androidx.compose.animation.AnimatedVisibility(
            visible = !anchoAmplio && !sinBarra,
            enter = fadeIn(tween(180)) + androidx.compose.animation.slideInVertically(tween(240)) { it / 2 },
            exit = fadeOut(tween(120)),
            modifier = Modifier.align(Alignment.BottomCenter),
        ) {
            BarraInferior(
                items = items,
                estaEn = { estaEn(it) },
                foto = profile.image,
                inicial = profile.name.take(1),
                hazeState = hazeState,
                onClick = { irA(it) },
            )
        }
        }
    }

    // Volver con el gesto desde la primera: sin esto se vería el fondo vacío antes de salir.
    if (navBackStackEntryActual != null && enLaPrimera()) com.paragon.app.ui.common.ManejadorAtras(volver)

    // Encima de todo, también de la barra de pestañas.
    celebrando?.let { p ->
        com.paragon.app.ui.vitrina.CelebracionPlatino(
            platino = p,
            onCompartir = { compartiendo = p },
            onVitrina = {
                cerrarCelebracion()
                navController.navigate(Screen.Vitrina.routeFor(p.gameId))
            },
            onCerrar = { cerrarCelebracion() },
        )
    }
    compartiendo?.let { p ->
        com.paragon.app.ui.share.ShareTrophyDialog(
            coverUrl = p.coverUrl ?: "",
            gameTitle = p.titulo,
            handle = profile.handle,
            earnedTrophies = p.conseguidos,
            totalTrophies = p.totales,
            onDismiss = { compartiendo = null },
        )
    }

    if (showRachaSheet) {
        RachaSheet(tokenStore = tokenStore, onDismiss = { showRachaSheet = false })
    }
    }
}

/** Alto de la cápsula de la barra de abajo (sin márgenes ni la barra de gestos). */
private val ALTO_BARRA = 68.dp

/**
 * La barra de abajo (7 oct 2026), como la de Instagram: una cápsula flotante
 * de cristal (desenfoca lo que pasa por detrás, con un tinte translúcido y un
 * filo de luz arriba) y UNA píldora que se desliza con muelle hasta la
 * pestaña activa. Sin efecto de pulsación: el "ripple" pintaba un recuadro
 * detrás del icono y, con el fundido de color de cada pestaña, daba sensación
 * de tirón al cambiar.
 */
@Composable
private fun BarraInferior(
    items: List<BottomNavItem>,
    estaEn: (BottomNavItem) -> Boolean,
    foto: String?,
    inicial: String,
    hazeState: dev.chrisbanes.haze.HazeState,
    onClick: (BottomNavItem) -> Unit,
    modifier: Modifier = Modifier,
) {
    val forma = RoundedCornerShape(50)
    val activo = items.indexOfFirst { estaEn(it) }
    val posicion by androidx.compose.animation.core.animateFloatAsState(
        targetValue = activo.coerceAtLeast(0).toFloat(),
        animationSpec = androidx.compose.animation.core.spring(dampingRatio = 0.78f, stiffness = 520f),
        label = "pildora",
    )
    val tinte = com.paragon.app.ui.theme.Surface2
    Box(
        modifier
            .fillMaxWidth()
            .windowInsetsPadding(WindowInsets.navigationBars)
            .padding(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 10.dp),
    ) {
        BoxWithConstraints(
            Modifier.fillMaxWidth().height(ALTO_BARRA)
                .shadow(20.dp, forma, ambientColor = Color.Black.copy(alpha = 0.45f), spotColor = Color.Black.copy(alpha = 0.45f))
                // Cristal líquido (haze-glass), como la barra de Instagram en
                // iOS 26: transparente, refracta el borde y brilla arriba; el
                // tinte justo para leer los iconos sobre cualquier fondo.
                // Desenfoque suave: lo de detrás se intuye (como en Instagram)
                // sin que se lean textos detrás de los iconos. Opaco con
                // "Reducir transparencia" o en contraste alto (ui/common/Cristal.kt).
                .cristal(hazeState, forma, tinte = tinte, alfaTinte = 0.4f, desenfoque = 10.dp)
                .clip(forma)
                .padding(6.dp),
        ) {
            val ancho = maxWidth / items.size
            if (activo >= 0) {
                Box(
                    Modifier
                        .offset(x = ancho * posicion)
                        .width(ancho)
                        .fillMaxHeight()
                        .clip(forma)
                        .background(Foreground.copy(alpha = 0.16f)),
                )
            }
            Row(Modifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically) {
                items.forEach { item ->
                    val esActiva = estaEn(item)
                    Box(
                        Modifier.weight(1f).fillMaxHeight()
                            .clip(forma)
                            .semantics { selected = esActiva; role = androidx.compose.ui.semantics.Role.Tab }
                            .clickable(
                                interactionSource = remember { androidx.compose.foundation.interaction.MutableInteractionSource() },
                                indication = null,
                            ) { onClick(item) },
                        contentAlignment = Alignment.Center,
                    ) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        if (item is BottomNavItem.Tu) {
                            // Tu foto, como en Instagram; con anillo del acento si es la pestaña activa.
                            Box(
                                Modifier.size(26.dp).clip(CircleShape)
                                    .border(if (esActiva) 2.dp else 1.dp, if (esActiva) Accent else Border, CircleShape)
                                    .padding(if (esActiva) 3.dp else 1.dp).clip(CircleShape).background(com.paragon.app.ui.theme.AccentSoft),
                                contentAlignment = Alignment.Center,
                            ) {
                                Text(inicial.uppercase(), color = Accent, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                com.paragon.app.ui.common.urlImagenSegura(foto)?.let { url ->
                                    coil3.compose.AsyncImage(
                                        model = url,
                                        contentDescription = null,
                                        contentScale = androidx.compose.ui.layout.ContentScale.Crop,
                                        modifier = Modifier.fillMaxSize(),
                                    )
                                }
                            }
                        } else {
                            Icon(
                                if (esActiva) item.icon else item.iconoInactivo,
                                contentDescription = null,
                                tint = if (esActiva) Foreground else Foreground.copy(alpha = 0.72f),
                                modifier = Modifier.size(26.dp),
                            )
                        }
                        // Con nombre (22 dic 2026): solo con el icono, «Club» y «Juegos» había que adivinarlos.
                        Text(
                            item.screen.title,
                            color = if (esActiva) Foreground else Foreground.copy(alpha = 0.72f),
                            fontSize = 12.sp,
                            lineHeight = 14.sp,
                            fontWeight = if (esActiva) FontWeight.Bold else FontWeight.Medium,
                            maxLines = 1,
                            modifier = Modifier.padding(top = 2.dp),
                        )
                        }
                    }
                }
            }
        }
    }
}

/** Las raíces de la barra de abajo: entre ellas se cambia con fundido, no empujando. */
private fun esPestana(ruta: String?): Boolean = pestana(ruta) != null

/** La pestaña de una ruta, con o sin argumentos («club?seccion=LIGAS» también es Club). */
private fun pestana(ruta: String?): Screen? {
    val base = ruta?.substringBefore('?') ?: return null
    return listOf(Screen.Dashboard, Screen.Library, Screen.Club, Screen.Perfil).firstOrNull { it.route.substringBefore('?') == base }
}

/** "‹ De dónde vienes": el nombre de la pestaña que hay debajo; «Volver» si es otra pantalla. */
private fun atras(nav: androidx.navigation.NavController): String =
    pestana(nav.previousBackStackEntry?.destination?.route)?.title ?: Textos.t(T.comun_volver)
