package com.paragon.app.util

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import com.paragon.shared.Hapticos

/**
 * La vibración de los trofeos en Android (22 dic 2026), con el mismo dibujo
 * que en el iPhone (HapticosIOS.swift): sube del bronce al platino. Antes solo
 * la tenía iOS. En un teléfono sin control de intensidad se queda en los
 * tiempos, sin subidas.
 */
class HapticosAndroid(context: Context) : Hapticos {
    private val vibrador: Vibrator? =
        if (Build.VERSION.SDK_INT >= 31) context.getSystemService(VibratorManager::class.java)?.defaultVibrator
        else @Suppress("DEPRECATION") (context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator)

    override fun trofeo(metal: String) {
        val v = vibrador?.takeIf { it.hasVibrator() } ?: return
        val (tiempos, fuerzas) = when (metal) {
            "bronce" -> longArrayOf(0, 25) to intArrayOf(0, 120)
            "plata" -> longArrayOf(0, 25, 85, 25) to intArrayOf(0, 180, 0, 120)
            "oro" -> longArrayOf(0, 25, 75, 25, 75, 30) to intArrayOf(0, 140, 0, 190, 0, 255)
            // Platino: zumbido que crece, tres golpes y una cola que se apaga.
            else -> longArrayOf(0, 120, 120, 120, 120, 40, 35, 60, 35, 60, 35, 60, 150, 150, 150) to
                intArrayOf(0, 40, 90, 150, 220, 0, 255, 0, 230, 0, 255, 0, 140, 80, 30)
        }
        try {
            if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createWaveform(tiempos, fuerzas, -1))
            else @Suppress("DEPRECATION") v.vibrate(tiempos.sum().coerceAtMost(600))
        } catch (_: Exception) {
            // Un vibrador que falla no puede estropear la celebración.
        }
    }

    /** Los toques normales ya los da Compose (LocalHapticFeedback), que respeta el ajuste del teléfono. */
    override fun toque() {}
}
