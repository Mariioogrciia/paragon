@file:OptIn(ExperimentalTime::class)

package com.paragon.app.data

import com.paragon.shared.i18n.T
import com.paragon.shared.i18n.Textos
import kotlinx.coroutines.CancellationException

import kotlin.time.Clock
import kotlin.time.ExperimentalTime
import kotlin.time.Instant

// Fechas en común (Android e iOS), en lugar de System.currentTimeMillis y
// SimpleDateFormat. Las fechas de la API son ISO-8601 en UTC, como
// "2026-10-05T10:12:33.123Z" (Date.toISOString() del servidor).

internal fun ahoraMillis(): Long = Clock.System.now().toEpochMilliseconds()

/** Milisegundos de una fecha ISO-8601, o null si no se entiende. */
internal fun isoAMillis(iso: String?): Long? =
    if (iso.isNullOrBlank()) null else try {
        Instant.parse(iso).toEpochMilliseconds()
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        null
    }

/**
 * La fecha en el formato exacto del servidor (siempre 3 decimales y Z), para
 * poder comparar como texto con las que llegan de la API.
 */
internal fun millisAIso(millis: Long): String {
    val s = Instant.fromEpochMilliseconds(millis).toString() // "...:33Z" o "...:33.1Z"
    val sinZ = s.removeSuffix("Z")
    val punto = sinZ.indexOf('.')
    val decimales = if (punto < 0) "000" else sinZ.substring(punto + 1).padEnd(3, '0').take(3)
    val base = if (punto < 0) sinZ else sinZ.substring(0, punto)
    return "$base.${decimales}Z"
}

/**
 * «ahora mismo», «hace 5 min», «hace 3 h», «hace 5 d», «el mes pasado»,
 * «hace 2 meses», «hace 3 años»: el mismo criterio que `haceRato` y
 * `relativeDate` de la web (src/lib/design.ts, auditoría del 13 dic 2026).
 * Antes la app decía «hace 70d» donde la web decía «hace 2 meses».
 */
internal fun haceRato(iso: String?): String? {
    val millis = isoAMillis(iso) ?: return null
    val minutos = ((ahoraMillis() - millis) / 60_000).coerceAtLeast(0)
    return when {
        minutos < 1 -> Textos.t(T.tiempo_ahora)
        minutos < 60 -> Textos.t(T.tiempo_min, minutos)
        minutos < 60 * 24 -> Textos.t(T.tiempo_h, minutos / 60)
        else -> haceDias((minutos / (60 * 24)).toInt())
    }
}

/** Días → «hace 5 d», «el mes pasado», «hace 2 meses», «el año pasado», «hace 3 años». */
internal fun haceDias(dias: Int): String {
    return when {
        dias < 30 -> Textos.t(T.tiempo_d, dias)
        dias < 60 -> Textos.t(T.tiempo_mes_pasado)
        dias < 365 -> Textos.t(T.tiempo_meses, dias / 30)
        dias < 730 -> Textos.t(T.tiempo_anio_pasado)
        else -> Textos.t(T.tiempo_anios, dias / 365)
    }
}
