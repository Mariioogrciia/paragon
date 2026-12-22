package com.paragon.app.ui.juegos

import androidx.compose.animation.AnimatedVisibilityScope
import androidx.compose.animation.SharedTransitionScope
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.navigation.NavController
import com.paragon.app.data.auth.TokenStore
import com.paragon.app.data.theme.ThemeStore
import com.paragon.app.ui.common.CabeceraNativa
import com.paragon.app.ui.common.SelectorPildoras
import com.paragon.app.ui.descubrir.DescubrirScreen
import com.paragon.app.ui.descubrir.EsportsScreen
import com.paragon.app.ui.descubrir.NoticiasScreen
import com.paragon.app.ui.library.LibraryScreen
import com.paragon.app.ui.navigation.SeccionJuegos
import com.paragon.app.ui.theme.Background
import com.paragon.shared.i18n.T
import com.paragon.shared.i18n.Textos

/**
 * Pestaña Juegos (22 dic 2026, docs/PLAN-VITRINA.md): los tuyos y los que
 * podrías jugar. Qué jugar, noticias y eSports solo estaban en la web.
 */
@Composable
fun JuegosScreen(
    navController: NavController,
    tokenStore: TokenStore,
    themeStore: ThemeStore,
    inicial: SeccionJuegos,
    sharedTransitionScope: SharedTransitionScope? = null,
    animatedVisibilityScope: AnimatedVisibilityScope? = null,
) {
    var seccion by rememberSaveable(inicial) { mutableStateOf(inicial) }
    Column(Modifier.fillMaxSize().background(Background)) {
        CabeceraNativa(titulo = Textos.t(T.nav_juegos))
        SelectorPildoras(
            opciones = SeccionJuegos.entries.map {
                Textos.t(
                    when (it) {
                        SeccionJuegos.MIOS -> T.juegos_mios
                        SeccionJuegos.JUGAR -> T.juegos_descubrir
                        SeccionJuegos.NOTICIAS -> T.desc_noticias
                        SeccionJuegos.ESPORTS -> T.desc_esports
                    },
                )
            },
            seleccion = seccion.ordinal,
            onCambio = { seccion = SeccionJuegos.entries[it] },
            modifier = Modifier.padding(vertical = 8.dp),
        )
        Box(Modifier.weight(1f)) {
            when (seccion) {
                SeccionJuegos.MIOS -> LibraryScreen(
                    navController = navController,
                    tokenStore = tokenStore,
                    themeStore = themeStore,
                    sharedTransitionScope = sharedTransitionScope,
                    animatedVisibilityScope = animatedVisibilityScope,
                )
                SeccionJuegos.JUGAR -> DescubrirScreen(tokenStore)
                SeccionJuegos.NOTICIAS -> NoticiasScreen(tokenStore)
                SeccionJuegos.ESPORTS -> EsportsScreen(tokenStore)
            }
        }
    }
}
