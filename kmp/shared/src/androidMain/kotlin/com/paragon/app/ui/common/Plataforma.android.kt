package com.paragon.app.ui.common

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import androidx.activity.compose.BackHandler
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat
import coil3.request.ImageRequest
import coil3.request.allowHardware

actual fun ImageRequest.Builder.conPixelesLegibles(): ImageRequest.Builder = allowHardware(false)

@Composable
actual fun ManejadorAtras(onBack: () -> Unit) = BackHandler(onBack = onBack)

@Composable
actual fun IconosDeSistemaClaros() {
    val vista = LocalView.current
    DisposableEffect(vista) {
        val ventana = vista.context.actividad()?.window
        val control = ventana?.let { WindowCompat.getInsetsController(it, vista) }
        val antes = control?.isAppearanceLightStatusBars
        control?.isAppearanceLightStatusBars = false
        onDispose { if (antes != null) control.isAppearanceLightStatusBars = antes }
    }
}

private tailrec fun Context.actividad(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.actividad()
    else -> null
}
