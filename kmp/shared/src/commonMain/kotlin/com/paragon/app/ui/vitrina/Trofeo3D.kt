package com.paragon.app.ui.vitrina

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.util.VelocityTracker
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import com.paragon.app.util.animacionesReducidas
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/** Vuelta lenta con la que el trofeo gira solo, en radianes por segundo. */
private const val GIRO_SOLO = 0.55f
private const val INCLINACION = 0.24f

/**
 * Hacia dónde mira el trofeo y con qué velocidad gira. `impulso` arranca el
 * giro rápido de la celebración, que se va frenando hasta el normal.
 */
@Stable
class GiroTrofeo(impulso: Float = 0f) {
    internal var giro by mutableFloatStateOf(0.5f)
    internal var inclinacion by mutableFloatStateOf(INCLINACION)
    internal var velocidad = impulso
    internal var arrastrando by mutableStateOf(false)
}

/**
 * El trofeo de platino en 3D, pintado en el momento (MallaTrofeo). Con
 * `interactivo` se gira con el dedo y conserva el impulso al soltarlo. Con
 * "quitar animaciones" se queda quieto, pero se puede girar igual.
 *
 * `brillo`: el color del juego, que se refleja en el contorno del metal.
 */
@Composable
fun Trofeo3D(
    modifier: Modifier = Modifier,
    brillo: Color = METAL_CLARO,
    interactivo: Boolean = true,
    estado: GiroTrofeo = remember { GiroTrofeo() },
    descripcion: String? = null,
) {
    val quieto = animacionesReducidas()
    val pintor = remember { PintorTrofeo() }

    LaunchedEffect(estado, quieto) {
        var antes = 0L
        while (true) {
            withFrameNanos { ahora ->
                val dt = if (antes == 0L) 0f else ((ahora - antes) / 1e9f).coerceAtMost(0.05f)
                antes = ahora
                if (!estado.arrastrando) {
                    // El impulso se frena solo hasta quedarse en el giro normal.
                    val meta = if (quieto) 0f else GIRO_SOLO
                    estado.velocidad = meta + (estado.velocidad - meta) * exp(-1.7f * dt)
                    if (abs(estado.velocidad) > 0.001f) estado.giro += estado.velocidad * dt
                    val vuelta = INCLINACION - estado.inclinacion
                    if (abs(vuelta) > 0.0005f) estado.inclinacion += vuelta * (1f - exp(-3f * dt))
                }
            }
        }
    }

    val gesto = if (!interactivo) Modifier else Modifier.pointerInput(estado) {
        val rastreador = VelocityTracker()
        detectDragGestures(
            onDragStart = { estado.arrastrando = true; rastreador.resetTracking() },
            onDragEnd = {
                estado.velocidad = (rastreador.calculateVelocity().x / size.width * 3.2f).coerceIn(-18f, 18f)
                estado.arrastrando = false
            },
            onDragCancel = { estado.arrastrando = false },
        ) { cambio, delta ->
            cambio.consume()
            rastreador.addPosition(cambio.uptimeMillis, cambio.position)
            estado.giro += delta.x / size.width * 3.2f
            estado.inclinacion = (estado.inclinacion + delta.y / size.height * 1.6f).coerceIn(-0.35f, 1.1f)
        }
    }
    Canvas(
        modifier.then(gesto).then(if (descripcion != null) Modifier.semantics { contentDescription = descripcion } else Modifier),
    ) { with(pintor) { pintar(estado.giro, estado.inclinacion, brillo) } }
}

private val METAL_OSCURO = Color(0xFF16222E)
private val METAL_MEDIO = Color(0xFF6F97AD)
private val METAL_CLARO = Color(0xFFCDEBF8)

/** Guarda los arrays entre fotogramas: pintar no reserva memoria por cara. */
private class PintorTrofeo {
    private val malla = crearMallaTrofeo()
    private val px = FloatArray(malla.caras * 4)
    private val py = FloatArray(malla.caras * 4)
    private val fondo = FloatArray(malla.caras)
    private val tono = Array(malla.caras) { Color.Transparent }
    private val visibles = ArrayList<Int>(malla.caras)
    private val trazo = Path()
    private val borde = Stroke(width = 1.2f)

    fun DrawScope.pintar(giro: Float, inclinacion: Float, brillo: Color) {
        val cg = cos(giro); val sg = sin(giro)
        val ci = cos(inclinacion); val si = sin(inclinacion)
        val camara = 6.2f
        val escala = min(size.width / 2.5f, size.height / 2.75f) * camara
        val cx = size.width / 2f
        val cy = size.height / 2f
        visibles.clear()

        for (c in 0 until malla.caras) {
            // Normal girada: primero alrededor del eje, luego la inclinación.
            val ox = malla.normales[c * 3]; val oy = malla.normales[c * 3 + 1]; val oz = malla.normales[c * 3 + 2]
            val nx = ox * cg + oz * sg
            val tz = -ox * sg + oz * cg
            val ny = oy * ci - tz * si
            val nz = oy * si + tz * ci

            var sx = 0f; var sy = 0f; var sz = 0f
            for (k in 0 until 4) {
                val i = c * 12 + k * 3
                val vx = malla.vertices[i]; val vy = malla.vertices[i + 1] + 0.125f; val vz = malla.vertices[i + 2]
                val x = vx * cg + vz * sg
                val z0 = -vx * sg + vz * cg
                val y = vy * ci - z0 * si
                val z = vy * si + z0 * ci
                val f = escala / (camara - z)
                px[c * 4 + k] = cx + x * f
                py[c * 4 + k] = cy - y * f
                sx += x; sy += y; sz += z
            }
            // Las caras que miran hacia atrás no se ven: ni se ordenan ni se pintan.
            if (-nx * sx / 4f - ny * sy / 4f + nz * (camara - sz / 4f) <= 0f) continue
            fondo[c] = sz
            tono[c] = color(nx, ny, nz, brillo)
            visibles.add(c)
        }
        // De lejos a cerca: lo de delante tapa lo de detrás.
        visibles.sortBy { fondo[it] }
        for (c in visibles) {
            trazo.rewind()
            trazo.moveTo(px[c * 4], py[c * 4])
            for (k in 1 until 4) trazo.lineTo(px[c * 4 + k], py[c * 4 + k])
            trazo.close()
            drawPath(trazo, tono[c])
            // Un borde del mismo color cierra la rendija que deja el suavizado entre caras.
            drawPath(trazo, tono[c], style = borde)
        }
    }

    /** Metal pulido: luz principal, el «horizonte» que refleja cualquier cromado, destello y contorno. */
    private fun color(nx: Float, ny: Float, nz: Float, brillo: Color): Color {
        val luz = max(0f, nx * -0.46f + ny * 0.62f + nz * 0.63f)
        // Reflejo del entorno según hacia dónde rebota la vista.
        val reflejoY = 2f * nz * ny
        val reflejoX = 2f * nz * nx
        val horizonte = 0.5f + 0.5f * sin(reflejoY * 4.2f + reflejoX * 1.8f)
        val t = (0.12f + 0.5f * luz + 0.38f * horizonte).coerceIn(0f, 1f)
        val metal = if (t < 0.5f) lerp(METAL_OSCURO, METAL_MEDIO, t * 2f) else lerp(METAL_MEDIO, METAL_CLARO, t * 2f - 1f)
        // Destello: luz y vista a medias (0, 0, 1).
        val hx = -0.46f; val hy = 0.62f; val hz = 1.63f
        val h = sqrt(hx * hx + hy * hy + hz * hz)
        val destello = max(0f, (nx * hx + ny * hy + nz * hz) / h).pow(42)
        val contorno = (1f - nz.coerceIn(0f, 1f)).pow(2.4f)
        return lerp(lerp(metal, brillo, contorno * 0.55f), Color.White, destello * 0.9f)
    }
}
