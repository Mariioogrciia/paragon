package com.paragon.app.ui.panel

import androidx.compose.runtime.setValue
import androidx.compose.runtime.getValue
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.paragon.app.data.GameProgress
import com.paragon.app.ui.common.premiumClickable
import com.paragon.app.ui.theme.Accent
import com.paragon.app.ui.theme.Background
import com.paragon.app.ui.theme.Border
import com.paragon.app.ui.theme.Foreground
import com.paragon.app.ui.theme.Muted
import com.paragon.app.ui.theme.Surface
import com.paragon.app.ui.theme.Surface2
import com.paragon.app.ui.theme.radio
import com.paragon.shared.i18n.T
import com.paragon.shared.i18n.Textos

/*
 * Piezas del Inicio rediseñado (5 oct 2026, maqueta aprobada "1 · Inicio").
 * Solo colores y radios del tema: Accent/Surface/Border... cambian con
 * Apariencia (modo, acento, estilo), así que nada de hex fijos aquí.
 */

private val METAL = mapOf("platinum" to "🏆", "gold" to "🥇", "silver" to "🥈", "bronze" to "🥉")

/** Título de sección con un enlace opcional a la derecha ("Ver todas"). */
@Composable
fun TituloSeccion(texto: String, accion: String? = null, onAccion: (() -> Unit)? = null) {
    Row(Modifier.fillMaxWidth().padding(start = 24.dp, end = 24.dp, top = 24.dp, bottom = 8.dp), verticalAlignment = Alignment.Bottom) {
        Text(texto, color = Foreground, fontSize = 20.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
        if (accion != null && onAccion != null) {
            Text(accion, color = Accent, fontSize = 14.sp, fontWeight = FontWeight.Bold, modifier = Modifier.premiumClickable(onClick = onAccion).padding(4.dp))
        }
    }
}

/**
 * "Sigue jugando" de Inicio (diseño v2): carátula grande con la plataforma
 * arriba y, abajo, título, barra y lo que falta. La carátula vuela a la Ficha
 * al abrirla (misma clave de transición que la Biblioteca).
 */
@OptIn(androidx.compose.animation.ExperimentalSharedTransitionApi::class)
@Composable
fun TarjetaSigueJugando(
    game: GameProgress,
    onClick: () -> Unit,
    sharedTransitionScope: androidx.compose.animation.SharedTransitionScope? = null,
    animatedVisibilityScope: androidx.compose.animation.AnimatedVisibilityScope? = null,
) {
    val faltan = (game.totalTrophies - game.earnedTrophies).coerceAtLeast(0)
    Box(
        Modifier.width(232.dp).height(296.dp).clip(RoundedCornerShape(radio(22))).background(Surface2)
            .premiumClickable(onClick = onClick),
    ) {
        val portada = Modifier.fillMaxSize().let { base ->
            if (sharedTransitionScope != null && animatedVisibilityScope != null) {
                with(sharedTransitionScope) {
                    base.sharedElement(rememberSharedContentState(key = "game-cover-${game.id}"), animatedVisibilityScope = animatedVisibilityScope)
                }
            } else base
        }
        GameCover(coverUrl = game.coverUrl, title = game.title, modifier = portada)
        Column(
            Modifier.align(Alignment.BottomStart).fillMaxWidth().background(Background.copy(alpha = 0.86f)).padding(horizontal = 16.dp, vertical = 14.dp),
        ) {
            Text(game.title, color = Foreground, fontSize = 16.sp, fontWeight = FontWeight.Bold, maxLines = 2, overflow = TextOverflow.Ellipsis, lineHeight = 19.sp)
            Box(Modifier.padding(top = 8.dp).fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)).background(Border)) {
                Box(Modifier.fillMaxWidth(game.percent.coerceIn(0, 100) / 100f).height(6.dp).background(Accent))
            }
            Text(
                when {
                    faltan == 0 -> "${game.percent}%"
                    game.platinado -> Textos.t(T.inicio_platinado_dlc, faltan)
                    else -> Textos.t(T.biblio_pct_restantes, game.percent, faltan)
                },
                color = Muted,
                fontSize = 12.sp,
                maxLines = 1,
                modifier = Modifier.padding(top = 6.dp),
            )
        }
    }
}
