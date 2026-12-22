package com.paragon.app.ui.vitrina

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * El trofeo en 3D de la vitrina (22 dic 2026), sin librerías ni ficheros de
 * modelo: una copa de revolución (un perfil girado alrededor del eje) y dos
 * asas (un tubo a lo largo de una curva). Las caras son planas a propósito,
 * como las facetas de la gema de la marca.
 *
 * Coordenadas: Y hacia arriba, el eje en X = Z = 0, alto de -1,25 a 1.
 * Cada cara son 4 vértices seguidos y una normal hacia fuera.
 */
internal class MallaTrofeo(val vertices: FloatArray, val normales: FloatArray) {
    val caras: Int get() = normales.size / 3
}

private const val GAJOS = 24
private const val TRAMOS_ASA = 12
private const val LADOS_ASA = 8
private const val GROSOR_ASA = 0.062f

/** Radio y altura, de abajo arriba por fuera y, desde el borde, hacia abajo por dentro. */
private val PERFIL = floatArrayOf(
    0f, -1.25f,
    0.60f, -1.25f, 0.60f, -1.04f, 0.54f, -0.99f, 0.36f, -0.95f, 0.36f, -0.86f,
    0.20f, -0.76f, 0.12f, -0.58f, 0.11f, -0.40f, 0.20f, -0.31f, 0.20f, -0.25f, 0.12f, -0.17f,
    0.30f, -0.06f, 0.50f, 0.12f, 0.63f, 0.38f, 0.69f, 0.68f, 0.72f, 0.94f, 0.77f, 0.98f, 0.77f, 1.0f,
    0.68f, 1.0f, 0.62f, 0.62f, 0.44f, 0.24f, 0f, 0.10f,
)

internal fun crearMallaTrofeo(): MallaTrofeo {
    val v = ArrayList<Float>(16_000)
    val n = ArrayList<Float>(4_000)

    val anillos = PERFIL.size / 2
    for (k in 0 until anillos - 1) {
        val r0 = PERFIL[k * 2]; val y0 = PERFIL[k * 2 + 1]
        val r1 = PERFIL[k * 2 + 2]; val y1 = PERFIL[k * 2 + 3]
        val largo = sqrt((r1 - r0) * (r1 - r0) + (y1 - y0) * (y1 - y0))
        // Perpendicular al perfil: hacia fuera subiendo, hacia el eje bajando.
        val nr = (y1 - y0) / largo
        val ny = -(r1 - r0) / largo
        for (j in 0 until GAJOS) {
            val a = 2f * PI.toFloat() * j / GAJOS
            val b = 2f * PI.toFloat() * (j + 1) / GAJOS
            val m = (a + b) / 2f
            v += listOf(r0 * cos(a), y0, r0 * sin(a), r1 * cos(a), y1, r1 * sin(a), r1 * cos(b), y1, r1 * sin(b), r0 * cos(b), y0, r0 * sin(b))
            n += listOf(nr * cos(m), ny, nr * sin(m))
        }
    }
    for (lado in intArrayOf(1, -1)) asa(lado.toFloat(), v, n)
    return MallaTrofeo(v.toFloatArray(), n.toFloatArray())
}

/** Un asa: tubo que sigue una curva de Bézier en el plano Z = 0. `lado` 1 derecha, -1 izquierda. */
private fun asa(lado: Float, v: MutableList<Float>, n: MutableList<Float>) {
    val px = floatArrayOf(0.70f, 1.38f, 1.16f, 0.46f)
    val py = floatArrayOf(0.80f, 0.98f, 0.10f, 0.10f)
    fun bezier(p: FloatArray, t: Float): Float {
        val u = 1f - t
        return u * u * u * p[0] + 3f * u * u * t * p[1] + 3f * u * t * t * p[2] + t * t * t * p[3]
    }
    fun derivada(p: FloatArray, t: Float): Float {
        val u = 1f - t
        return 3f * u * u * (p[1] - p[0]) + 6f * u * t * (p[2] - p[1]) + 3f * t * t * (p[3] - p[2])
    }
    // El punto del tubo en el tramo t y el ángulo f de su sección, y su normal.
    fun punto(t: Float, f: Float, normal: Boolean): FloatArray {
        val dx = derivada(px, t); val dy = derivada(py, t)
        val l = sqrt(dx * dx + dy * dy)
        val nx = dy / l * cos(f); val ny = -dx / l * cos(f); val nz = sin(f)
        return if (normal) floatArrayOf(nx * lado, ny, nz)
        else floatArrayOf((bezier(px, t) + nx * GROSOR_ASA) * lado, bezier(py, t) + ny * GROSOR_ASA, nz * GROSOR_ASA)
    }
    for (i in 0 until TRAMOS_ASA) {
        val t0 = i / TRAMOS_ASA.toFloat()
        val t1 = (i + 1) / TRAMOS_ASA.toFloat()
        for (j in 0 until LADOS_ASA) {
            val f0 = 2f * PI.toFloat() * j / LADOS_ASA
            val f1 = 2f * PI.toFloat() * (j + 1) / LADOS_ASA
            for (p in listOf(punto(t0, f0, false), punto(t1, f0, false), punto(t1, f1, false), punto(t0, f1, false))) v += p.toList()
            n += punto((t0 + t1) / 2f, (f0 + f1) / 2f, true).toList()
        }
    }
}
