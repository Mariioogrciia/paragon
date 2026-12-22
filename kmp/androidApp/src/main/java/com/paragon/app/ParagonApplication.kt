package com.paragon.app

import android.app.Application
import coil3.ImageLoader
import coil3.PlatformContext
import coil3.SingletonImageLoader
import coil3.request.crossfade
import com.paragon.app.util.Textos

/**
 * Ningún `AsyncImage` de la app pedía `crossfade` — cada carátula, avatar o
 * icono de trofeo aparecía con un "pop" brusco en vez de una transición
 * suave, porque nunca hubo un `ImageLoader` propio con un valor por
 * defecto: Coil usaba el suyo genérico. Un solo punto de configuración
 * para toda la app, en vez de repetir `.crossfade(true)` en cada
 * `ImageRequest` (o, peor, olvidarlo en alguno).
 */
class ParagonApplication : Application(), SingletonImageLoader.Factory {
    override fun onCreate() {
        super.onCreate()
        Textos.init(this)
        com.paragon.app.data.network.ApiAndroid.init(this)
        com.paragon.shared.configurarHapticos(com.paragon.app.util.HapticosAndroid(this))
        // Notificación fija de la sesión de Modo Enfoque (enfoque/NotificacionEnfoqueAndroid.kt).
        com.paragon.app.enfoque.NotificacionEnfoqueAndroid.instalar(this)
        // Modo demo (solo existe en la compilación de depuración, ver
        // src/debug/.../ModoDemo.kt): en producción la clase no está y no pasa nada.
        if (applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE != 0) {
            try {
                Class.forName("com.paragon.app.demo.ModoDemo").getMethod("instalar", android.content.Context::class.java).invoke(null, this)
            } catch (e: Exception) { }
        }
    }

    override fun newImageLoader(context: PlatformContext): ImageLoader {
        return ImageLoader.Builder(context)
            // http → https, sin esquema y rutas relativas (ver UrlImagenes.kt).
            .components { add(com.paragon.app.ui.common.UrlImagenesMapper) }
            .crossfade(true)
            .build()
    }
}
