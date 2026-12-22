package com.paragon.app.data

import com.paragon.app.data.auth.TokenStore
import com.paragon.app.data.network.ApiClient
import com.paragon.shared.i18n.T
import com.paragon.shared.i18n.Textos
import com.paragon.shared.red.DescubrirResponse
import com.paragon.shared.red.EsportsResponse
import com.paragon.shared.red.HttpException
import com.paragon.shared.red.JuegoDescubrirDto
import com.paragon.shared.red.NoticiasResponse
import com.paragon.shared.red.paragonErrorMessage
import com.paragon.shared.red.AddWishlistRequest
import kotlinx.coroutines.CancellationException

sealed class Carga<out D> {
    data class Ok<D>(val datos: D) : Carga<D>()
    data class Error(val mensaje: String) : Carga<Nothing>()
}

/**
 * Descubrir, noticias y eSports. Lo último que llegó se guarda mientras la app
 * está abierta: al volver a la pestaña se ve al momento y se refresca detrás.
 */
class DescubrirRepository(private val tokenStore: TokenStore) {
    private val api get() = ApiClient.descubrirApi(tokenStore)

    suspend fun descubrir(): Carga<DescubrirResponse> = pedir { api.descubrir().also { ultimoDescubrir = it } }
    suspend fun noticias(): Carga<NoticiasResponse> = pedir { api.noticias().also { ultimasNoticias = it } }
    suspend fun esports(): Carga<EsportsResponse> = pedir { api.esports().also { ultimosPartidos = it } }

    /** null si no se ha podido leer: la hoja se queda con lo que ya traía la lista. */
    suspend fun juego(igdbId: Int): JuegoDescubrirDto? = (pedir { api.juego(igdbId).juego } as? Carga.Ok)?.datos

    suspend fun desear(juego: JuegoDescubrirDto): Boolean = pedir {
        ApiClient.wishlistApi(tokenStore).addToWishlist(
            AddWishlistRequest(
                igdbId = juego.igdbId,
                title = juego.title,
                coverUrl = juego.coverUrl,
                pegi = juego.pegi,
                genres = juego.genres,
                developer = juego.developer,
                publisher = juego.publisher,
                deviceLabel = Textos.t(T.comun_deseados),
            ),
        )
    } is Carga.Ok

    private suspend fun <D> pedir(bloque: suspend () -> D): Carga<D> = try {
        Carga.Ok(bloque())
    } catch (e: CancellationException) {
        throw e
    } catch (e: HttpException) {
        Carga.Error(e.paragonErrorMessage() ?: Textos.t(T.error_conexion))
    } catch (e: Exception) {
        Carga.Error(Textos.t(T.error_conexion))
    }

    companion object {
        var ultimoDescubrir: DescubrirResponse? = null
            private set
        var ultimasNoticias: NoticiasResponse? = null
            private set
        var ultimosPartidos: EsportsResponse? = null
            private set
    }
}
