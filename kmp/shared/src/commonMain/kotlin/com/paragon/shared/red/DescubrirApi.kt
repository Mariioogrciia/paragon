package com.paragon.shared.red

import io.ktor.client.call.body
import io.ktor.client.request.get
import kotlinx.serialization.Serializable

/** Un juego de Descubrir. Ver src/lib/descubrirMovil.ts en el proyecto Next.js. */
@Serializable
data class JuegoDescubrirDto(
    val igdbId: Int,
    val title: String,
    val coverUrl: String? = null,
    val genres: List<String> = emptyList(),
    val platforms: List<String> = emptyList(),
    val releaseDate: String? = null,
    /** "day", "month", "quarter", "year" o "tbd": hasta dónde es fiable la fecha. */
    val releasePrecision: String = "tbd",
    val pegi: String? = null,
    /** Cazadores que lo han jugado este mes (solo en tendencias). */
    val jugadores: Int? = null,
    /** Nota media de la comunidad, sobre 5 (solo en joyas). */
    val nota: Double? = null,
    // Solo al pedir uno concreto.
    val resumen: String? = null,
    val developer: String? = null,
    val publisher: String? = null,
)

@Serializable
data class DescubrirResponse(
    val destacados: List<JuegoDescubrirDto> = emptyList(),
    val tendencias: List<JuegoDescubrirDto> = emptyList(),
    val lanzamientos: List<JuegoDescubrirDto> = emptyList(),
    val joyas: List<JuegoDescubrirDto> = emptyList(),
    val deseados: List<Int> = emptyList(),
)

@Serializable
data class JuegoDescubrirResponse(val juego: JuegoDescubrirDto? = null)

@Serializable
data class NoticiaDto(
    val id: String,
    val title: String,
    val url: String,
    val fecha: String,
    val resumen: String = "",
    val imagen: String? = null,
    /** El juego tuyo que nombra (solo en `propias`). */
    val juego: String? = null,
)

@Serializable
data class NoticiasResponse(val propias: List<NoticiaDto> = emptyList(), val ultimas: List<NoticiaDto> = emptyList())

@Serializable
data class EquipoEsportsDto(val nombre: String, val siglas: String? = null, val escudo: String? = null, val puntos: Int = 0)

@Serializable
data class PartidoEsportsDto(
    val id: String,
    val juego: String,
    val liga: String,
    val torneo: String? = null,
    val fecha: String,
    val formato: String = "",
    /** Enlace a la retransmisión, si la hay. */
    val directo: String? = null,
    val local: EquipoEsportsDto,
    val visitante: EquipoEsportsDto,
)

@Serializable
data class EsportsResponse(
    val directo: List<PartidoEsportsDto> = emptyList(),
    val proximos: List<PartidoEsportsDto> = emptyList(),
    val resultados: List<PartidoEsportsDto> = emptyList(),
)

/** Descubrir, noticias y eSports (22 dic 2026). Ver src/app/api/mobile/{descubrir,noticias,esports}. */
class DescubrirApi internal constructor(private val c: ClienteParagon) {
    suspend fun descubrir(): DescubrirResponse = c.http.get("api/mobile/descubrir").body()

    /** Un juego con su resumen; `juego` null si no se ha podido leer. */
    suspend fun juego(igdbId: Int): JuegoDescubrirResponse = c.http.get("api/mobile/descubrir/$igdbId").body()

    suspend fun noticias(): NoticiasResponse = c.http.get("api/mobile/noticias").body()

    suspend fun esports(): EsportsResponse = c.http.get("api/mobile/esports").body()
}
