package com.paragon.app.ui.common

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import com.paragon.app.ui.theme.Accent
import com.paragon.app.ui.theme.isDarkTheme
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/**
 * El color de un juego para botones y barras (Vitrina, 22 dic 2026): el
 * dominante de su portada, llevado a una claridad que se lea sobre el fondo
 * del tema. El dominante tal cual sale a menudo casi negro o casi gris, y un
 * botón de ese color no se distingue del fondo.
 */
@Composable
fun colorDeJuego(coverUrl: String?): Color {
    val aura = rememberCoverAuraColor(coverUrl)
    val color by animateColorAsState(
        targetValue = aura?.let { colorLegible(it, isDarkTheme) } ?: Accent,
        animationSpec = tween(450),
        label = "colorJuego",
    )
    return color
}

/** El texto que va encima de un botón de ese color. */
fun textoSobre(color: Color): Color = if (color.luminance() > 0.36f) Color(0xFF0A0D13) else Color.White

/** Mismo tono, con claridad y saturación dentro de lo que se lee en cada tema. */
internal fun colorLegible(color: Color, oscuro: Boolean): Color {
    val mayor = max(color.red, max(color.green, color.blue))
    val menor = min(color.red, min(color.green, color.blue))
    val croma = mayor - menor
    val claridad = (mayor + menor) / 2f
    val saturacion = if (croma == 0f) 0f else croma / (1f - abs(2f * claridad - 1f)).coerceAtLeast(0.0001f)
    val tono = when {
        croma == 0f -> 0f
        mayor == color.red -> 60f * (((color.green - color.blue) / croma) % 6f)
        mayor == color.green -> 60f * ((color.blue - color.red) / croma + 2f)
        else -> 60f * ((color.red - color.green) / croma + 4f)
    }.let { if (it < 0f) it + 360f else it }
    return Color.hsl(
        hue = tono.coerceIn(0f, 360f),
        // Una portada gris se queda gris: inventarle un color sería mentir.
        saturation = if (saturacion < 0.12f) saturacion.coerceIn(0f, 1f) else saturacion.coerceIn(0.45f, 0.9f),
        lightness = if (oscuro) claridad.coerceIn(0.6f, 0.76f) else claridad.coerceIn(0.32f, 0.44f),
    )
}
