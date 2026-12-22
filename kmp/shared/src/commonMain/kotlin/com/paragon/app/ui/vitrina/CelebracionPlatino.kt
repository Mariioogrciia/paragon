package com.paragon.app.ui.vitrina

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.paragon.app.ui.common.ManejadorAtras
import com.paragon.app.ui.common.colorLegible
import com.paragon.app.ui.common.rememberCoverAuraColor
import com.paragon.app.ui.panel.BotonVitrina
import com.paragon.app.ui.panel.ConfettiOverlay
import com.paragon.app.util.animacionesReducidas
import com.paragon.shared.hapticos
import com.paragon.shared.i18n.T
import com.paragon.shared.i18n.Textos
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/** Lo que hace falta para celebrar un platino. `numero`: cuántos llevas con este, si se sabe. */
data class PlatinoCelebrado(
    val gameId: String,
    val titulo: String,
    val coverUrl: String?,
    val numero: Int?,
    val conseguidos: Int? = null,
    val totales: Int? = null,
)

private val NEGRO = Color(0xFF05070B)
private val PLATINO = Color(0xFFBFE3F3)

/**
 * La celebración de un platino (22 dic 2026, docs/PLAN-VITRINA.md): a toda la
 * pantalla y siempre en oscuro, sea cual sea el tema. El trofeo cae girando,
 * golpea (vibración, onda y confeti) y entonces aparece el texto. No se
 * cierra sola: cuesta decenas de horas llegar aquí.
 *
 * Con "quitar animaciones", el trofeo ya está en su sitio y no hay confeti.
 */
@Composable
fun CelebracionPlatino(
    platino: PlatinoCelebrado,
    onCompartir: () -> Unit,
    onVitrina: () -> Unit,
    onCerrar: () -> Unit,
) {
    ManejadorAtras(onCerrar)
    com.paragon.app.ui.common.IconosDeSistemaClaros()
    val quieto = animacionesReducidas()
    val color = rememberCoverAuraColor(platino.coverUrl)?.let { colorLegible(it, oscuro = true) } ?: PLATINO
    val giro = remember(platino.gameId) { GiroTrofeo(impulso = if (quieto) 0f else 17f) }
    val fondo = remember { Animatable(0f) }
    val caida = remember { Animatable(if (quieto) 1f else 0f) }
    val onda = remember { Animatable(0f) }
    val texto = remember { Animatable(0f) }
    var confeti by remember { mutableStateOf(false) }

    LaunchedEffect(platino.gameId) {
        launch { fondo.animateTo(1f, tween(320)) }
        if (!quieto) {
            launch { caida.animateTo(1f, spring(dampingRatio = 0.55f, stiffness = Spring.StiffnessMediumLow)) }
            delay(380)
        }
        hapticos.trofeo("platino")
        if (!quieto) {
            confeti = true
            launch { onda.animateTo(1f, tween(1100)) }
            delay(260)
        }
        texto.animateTo(1f, tween(420))
    }

    Box(
        Modifier.fillMaxSize().graphicsLayer { alpha = fondo.value }.background(NEGRO)
            // Que los toques no lleguen a la pantalla de debajo.
            .clickable(remember { MutableInteractionSource() }, indication = null) {}
            .semantics { liveRegion = LiveRegionMode.Polite },
    ) {
        Rayos(color, quieto)
        Canvas(Modifier.fillMaxSize()) {
            val p = onda.value
            if (p > 0f && p < 1f) {
                drawCircle(color.copy(alpha = (1f - p) * 0.7f), radius = size.width * (0.2f + p * 0.9f), center = Offset(size.width / 2f, size.height * 0.36f), style = Stroke(width = 10f * (1f - p) + 1f))
            }
        }
        Column(
            Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().padding(horizontal = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Trofeo3D(
                Modifier.weight(1f).fillMaxWidth().widthIn(max = 520.dp).padding(top = 24.dp).graphicsLayer {
                    val e = 0.35f + 0.65f * caida.value
                    scaleX = e
                    scaleY = e
                    translationY = (caida.value - 1f) * size.height * 0.7f
                },
                brillo = color,
                estado = giro,
                descripcion = Textos.t(T.vit_trofeo_de, platino.titulo),
            )
            Column(
                Modifier.fillMaxWidth().widthIn(max = 520.dp).graphicsLayer {
                    alpha = texto.value
                    translationY = (1f - texto.value) * 28.dp.toPx()
                },
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(Textos.t(T.cel_platino), color = PLATINO, fontSize = 54.sp, lineHeight = 56.sp, letterSpacing = (-1.5).sp, fontWeight = FontWeight.Black, textAlign = TextAlign.Center)
                Text(
                    platino.titulo,
                    color = Color.White,
                    fontSize = 22.sp,
                    lineHeight = 27.sp,
                    fontWeight = FontWeight.Bold,
                    textAlign = TextAlign.Center,
                    maxLines = 3,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(top = 4.dp),
                )
                platino.numero?.let {
                    Text(Textos.t(T.cel_numero, it), color = Color.White.copy(alpha = 0.72f), fontSize = 16.sp, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 6.dp))
                }
                Spacer(Modifier.height(24.dp))
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    BotonVitrina(Textos.t(T.comun_compartir), Icons.Default.Share, Modifier.fillMaxWidth(), fondo = color, onClick = onCompartir)
                    BotonVitrina(Textos.t(T.cel_ver_vitrina), Icons.Default.EmojiEvents, Modifier.fillMaxWidth(), fondo = lerp(NEGRO, Color.White, 0.14f), onClick = onVitrina)
                }
                TextButton(onClick = onCerrar, modifier = Modifier.padding(vertical = 6.dp).height(48.dp)) {
                    Text(Textos.t(T.cel_seguir), color = Color.White.copy(alpha = 0.8f), fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                }
            }
        }
        if (confeti) ConfettiOverlay()
    }
}

/** Haces de luz del color del juego, girando despacio detrás del trofeo. */
@Composable
private fun Rayos(color: Color, quieto: Boolean) {
    val vuelta = if (quieto) 0f else rememberInfiniteTransition(label = "rayos").animateFloat(
        initialValue = 0f,
        targetValue = (2 * PI).toFloat(),
        animationSpec = infiniteRepeatable(tween(48_000, easing = LinearEasing), RepeatMode.Restart),
        label = "rayos",
    ).value
    val cuna = remember { Path() }
    Canvas(Modifier.fillMaxSize()) {
        val centro = Offset(size.width / 2f, size.height * 0.36f)
        val lejos = size.height
        val luz = Brush.radialGradient(listOf(color.copy(alpha = 0.34f), Color.Transparent), center = centro, radius = size.width * 0.95f)
        repeat(12) { i ->
            val a = vuelta + i * (PI / 6).toFloat()
            cuna.rewind()
            cuna.moveTo(centro.x, centro.y)
            cuna.lineTo(centro.x + cos(a - 0.11f) * lejos, centro.y + sin(a - 0.11f) * lejos)
            cuna.lineTo(centro.x + cos(a + 0.11f) * lejos, centro.y + sin(a + 0.11f) * lejos)
            cuna.close()
            drawPath(cuna, luz)
        }
        drawCircle(Brush.radialGradient(listOf(color.copy(alpha = 0.42f), Color.Transparent), center = centro, radius = size.width * 0.72f), radius = size.width * 0.72f, center = centro)
    }
}
