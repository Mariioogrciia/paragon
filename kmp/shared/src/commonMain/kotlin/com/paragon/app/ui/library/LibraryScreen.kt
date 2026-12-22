package com.paragon.app.ui.library

import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.LocalOffer
import com.paragon.app.ui.common.premiumClickable
import androidx.compose.animation.AnimatedVisibilityScope
import androidx.compose.animation.ExperimentalSharedTransitionApi
import androidx.compose.animation.SharedTransitionScope
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.navigation.NavController
import androidx.compose.material.icons.Icons
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import com.paragon.app.data.LibraryFilter
import com.paragon.app.data.LibraryRepository
import com.paragon.app.data.LibraryResult
import com.paragon.app.data.auth.TokenStore
import com.paragon.app.data.filterByStatus
import com.paragon.app.ui.navigation.Screen
import com.paragon.app.ui.panel.HeroGameCard
import com.paragon.app.ui.theme.*
import com.paragon.app.data.theme.ThemeStore
import com.paragon.app.util.rememberShakeListener
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.GridView
import androidx.compose.material.icons.filled.Casino
import androidx.compose.material.icons.filled.Search
import com.paragon.shared.i18n.T
import com.paragon.shared.i18n.Textos


private val FILTERS get() = listOf(
    LibraryFilter.TODOS to Textos.t(T.biblio_todos),
    LibraryFilter.JUGANDO to Textos.t(T.biblio_jugando),
    LibraryFilter.PLATINADOS to Textos.t(T.biblio_platinados),
    LibraryFilter.PLATINADO_SIN_DLC to Textos.t(T.biblio_falta_dlc),
    LibraryFilter.COMPLETADOS to Textos.t(T.biblio_completados),
    LibraryFilter.ABANDONADOS to Textos.t(T.biblio_abandonados),
    LibraryFilter.BACKLOG to Textos.t(T.biblio_pila),
)

/** Biblioteca real contra GET /api/mobile/library (LibraryRepository). */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalSharedTransitionApi::class)
@Composable
fun LibraryScreen(
    navController: NavController,
    tokenStore: TokenStore,
    themeStore: ThemeStore,
    sharedTransitionScope: SharedTransitionScope? = null,
    animatedVisibilityScope: AnimatedVisibilityScope? = null,
) {
    val context = com.paragon.shared.contextoPlataforma()
    val db = remember(context) { com.paragon.app.data.local.ParagonDatabase.getDatabase(context) }
    val repository = remember(tokenStore, db) { LibraryRepository(tokenStore, db.libraryDao(), context) }
    var result by remember { mutableStateOf<LibraryResult?>(null) }
    var selectedFilter by rememberSaveable { mutableIntStateOf(0) }
    var sortOption by remember { mutableIntStateOf(0) } // 0: Progreso, 1: Título A-Z, 2: Título Z-A
    val sortLabels = listOf(Textos.t(T.biblio_orden_progreso), Textos.t(T.biblio_orden_az), Textos.t(T.biblio_orden_za))
    val retryCounter = remember { mutableIntStateOf(0) }
    val haptic = LocalHapticFeedback.current

    var isInitialLoading by remember { mutableStateOf(true) }
    var isRefreshing by remember { mutableStateOf(false) }
    var showRoulette by remember { mutableStateOf(false) }
    // Búsqueda dentro de la pantalla (rediseño del 5 oct 2026): antes era la
    // lupa de la barra de arriba, que ya no sale en Biblioteca.
    var busqueda by rememberSaveable { mutableStateOf("") }

    LaunchedEffect(retryCounter.value) {
        if (result == null) isInitialLoading = true
        result = repository.getLibrary()
        isInitialLoading = false
        isRefreshing = false
    }

    // "Agitar para jugar": juegos al 0% (backlog sin empezar) — el mismo
    // gesto no tiene sentido con la ruleta ya abierta, de ahí `!showRoulette`
    // en `enabled` en vez de comprobarlo solo dentro del callback.
    val backlogGames = (result as? LibraryResult.Ok)?.games?.filter { it.progressPercent == 0 } ?: emptyList()
    rememberShakeListener(enabled = backlogGames.isNotEmpty() && !showRoulette) {
        showRoulette = true
    }

    Box(modifier = Modifier.fillMaxSize()) {
    PullToRefreshBox(
        isRefreshing = isRefreshing,
        onRefresh = {
            haptic.performHapticFeedback(HapticFeedbackType.LongPress)
            isRefreshing = true
            retryCounter.value += 1
        },
        modifier = Modifier.fillMaxSize(),
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(Background)
        ) {
        // Cabecera (maqueta "2 · Biblioteca"): título con tus cifras y la
        // ruleta; el buscador; los filtros como pastillas; orden y vista.
        val todos = (result as? LibraryResult.Ok)?.games.orEmpty()
        Column(modifier = Modifier.padding(start = 24.dp, end = 24.dp, top = 8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                // El título lo pone la pestaña Juegos (ui/juegos); aquí, tus cifras.
                Text(
                    if (todos.isEmpty()) "" else Textos.t(T.biblio_resumen, todos.size, todos.count { it.isPlatinado }),
                    color = Muted,
                    fontSize = 14.sp,
                    modifier = Modifier.weight(1f),
                )
                BotonBiblioteca(Icons.Default.Folder, Textos.t(T.nav_carpetas)) { navController.navigate(Screen.Collections.route) }
                Spacer(Modifier.width(4.dp))
                BotonBiblioteca(Icons.Default.LocalOffer, Textos.t(T.ofertas_titulo)) { navController.navigate(Screen.PlatinosOferta.route) }
                if (backlogGames.isNotEmpty()) {
                    Spacer(Modifier.width(4.dp))
                    BotonBiblioteca(Icons.Default.Casino, Textos.t(T.biblio_ruleta)) { showRoulette = true }
                }
            }

            if ((result as? LibraryResult.Ok)?.fromCache == true) {
                Text(
                    text = Textos.t(T.comun_sin_conexion_copia),
                    color = Muted,
                    fontSize = 11.sp,
                    modifier = Modifier.padding(top = 4.dp),
                )
            }

            Spacer(modifier = Modifier.height(8.dp))
            BuscadorBiblioteca(busqueda, { busqueda = it })
        }

        androidx.compose.foundation.lazy.LazyRow(
            contentPadding = PaddingValues(horizontal = 24.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.padding(top = 12.dp),
        ) {
            items(FILTERS.size) { index ->
                val (filtro, titulo) = FILTERS[index]
                PastillaFiltro(
                    texto = titulo,
                    activa = selectedFilter == index,
                    cuantos = if (selectedFilter == index) todos.filterByStatus(filtro).size else null,
                ) {
                    haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    selectedFilter = index
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth().padding(start = 24.dp, end = 24.dp, top = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            // Orden: el selector común de la app (common/Selector.kt), en su forma compacta.
            com.paragon.app.ui.common.Selector(
                valor = sortOption.toString(),
                opciones = sortLabels.mapIndexed { i, etiqueta -> com.paragon.app.ui.common.OpcionSelector(i.toString(), etiqueta) },
                onElegir = { sortOption = it.toInt() },
                compacto = true,
            )
            Row(
                modifier = Modifier
                    .border(1.dp, Border, RoundedCornerShape(radio(10)))
                    .padding(2.dp),
            ) {
                listOf(0 to Icons.Default.GridView, 1 to Icons.AutoMirrored.Filled.List).forEach { (layout, icon) ->
                    val selected = themeStore.libraryLayout == layout
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(radio(8)))
                            .background(if (selected) Accent else Color.Transparent)
                            .clickable { themeStore.setLibraryLayout(layout) }
                            .padding(8.dp),
                    ) {
                        Icon(
                            icon,
                            contentDescription = if (layout == 0) Textos.t(T.biblio_vista_cuadricula) else Textos.t(T.biblio_vista_enfoque),
                            tint = if (selected) OnAccent else Muted,
                            modifier = Modifier.size(20.dp),
                        )
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(16.dp))

        when (val current = result) {
            null -> {
                if (isInitialLoading) {
                    com.paragon.app.ui.common.EsqueletoLista()
                }
            }
            is LibraryResult.Error -> Box(
                modifier = Modifier.fillMaxSize().padding(24.dp),
                contentAlignment = Alignment.Center,
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(text = current.message, color = Foreground, fontSize = 14.sp)
                    Button(
                        onClick = { retryCounter.value += 1 },
                        modifier = Modifier.padding(top = 16.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Accent),
                    ) {
                        Text(Textos.t(T.comun_reintentar))
                    }
                }
            }
            is LibraryResult.Ok -> {
                // Aplicar filtros, búsqueda y ordenación — memoizado: antes
                // se recalculaba en CADA recomposición (p. ej. al escribir
                // en el buscador letra a letra, o por el chip de racha de
                // la cabecera), volviendo a filtrar/ordenar la biblioteca
                // entera sin que nada relevante hubiera cambiado.
                val games = remember(current.games, selectedFilter, busqueda, sortOption) {
                    current.games
                        .filterByStatus(FILTERS[selectedFilter].first)
                        .filter { if (busqueda.isBlank()) true else it.title.contains(busqueda.trim(), ignoreCase = true) }
                        .let { list ->
                            when (sortOption) {
                                0 -> list.sortedByDescending { it.progressPercent }
                                1 -> list.sortedBy { it.title }
                                2 -> list.sortedByDescending { it.title }
                                else -> list
                            }
                        }
                }

                if (games.isEmpty()) {
                    // Mismo componente que Carpetas/Amigos/Ligas/Comunidad
                    // (ui/common/EmptyState.kt) — antes esta pantalla se
                    // quedaba fuera con un `Text` suelto sin icono ni
                    // contexto, pese a ser una de las 5 pestañas
                    // principales. Copia distinta según si el hueco es "no
                    // tienes nada" o "nada con este filtro/búsqueda".
                    val hayFiltroActivo = busqueda.isNotBlank() || selectedFilter != 0
                    com.paragon.app.ui.common.EmptyState(
                        icon = if (hayFiltroActivo) Icons.Default.Search else Icons.AutoMirrored.Filled.List,
                        title = if (hayFiltroActivo) Textos.t(T.biblio_nada_filtros) else Textos.t(T.biblio_vacia),
                        description = if (hayFiltroActivo) {
                            Textos.t(T.biblio_nada_filtros_sub)
                        } else {
                            Textos.t(T.biblio_vacia_sub)
                        },
                    )
                } else {
                    val isList = themeStore.libraryLayout == 1
                    LazyVerticalGrid(
                        columns = GridCells.Fixed(if (isList) 1 else 2),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp),
                        modifier = Modifier.fillMaxSize().padding(horizontal = 24.dp),
                        contentPadding = PaddingValues(bottom = 32.dp + com.paragon.app.ui.common.huecoBarra())
                    ) {
                        items(games, key = { it.id }) { game ->
                            if (isList) {
                                HeroGameCard(
                                    game = game.toGameProgress(),
                                    onClick = { navController.navigate(Screen.GameDetail.routeFor(game.id)) }
                                )
                            } else {
                                TarjetaBiblioteca(
                                    game = game,
                                    onClick = { navController.navigate(Screen.GameDetail.routeFor(game.id)) },
                                    sharedTransitionScope = sharedTransitionScope,
                                    animatedVisibilityScope = animatedVisibilityScope,
                                )
                            }
                        }
                    }
                }
            }
        }
        }
    }

        if (showRoulette && backlogGames.isNotEmpty()) {
            ShakeRouletteOverlay(
                candidates = backlogGames,
                onDismiss = { showRoulette = false },
                onOpenGame = { gameId ->
                    showRoulette = false
                    navController.navigate(Screen.GameDetail.routeFor(gameId))
                },
            )
        }
    }
}

@Composable
private fun BotonBiblioteca(icono: androidx.compose.ui.graphics.vector.ImageVector, descripcion: String, onClick: () -> Unit) {
    Box(
        Modifier.size(48.dp).premiumClickable(onClick = onClick).padding(3.dp).clip(CircleShape)
            .background(com.paragon.app.ui.theme.Surface).border(1.dp, Border, CircleShape),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icono, contentDescription = descripcion, tint = Foreground, modifier = Modifier.size(20.dp))
    }
}
