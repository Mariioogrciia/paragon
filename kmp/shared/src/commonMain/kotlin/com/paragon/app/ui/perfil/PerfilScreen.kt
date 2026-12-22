package com.paragon.app.ui.perfil

import androidx.compose.foundation.Image
import androidx.compose.material.icons.filled.QrCode2
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import com.paragon.app.util.enlacePerfil
import io.github.alexzhirkevich.qrose.rememberQrCodePainter
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.CenterFocusStrong
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.paragon.app.data.GlobalStats
import com.paragon.app.data.RachaGlobal
import com.paragon.app.data.UserProfile
import com.paragon.app.ui.common.AvatarPersona
import com.paragon.app.ui.common.premiumClickable
import com.paragon.app.ui.navigation.Screen
import com.paragon.app.ui.theme.Accent
import com.paragon.app.ui.theme.AccentSoft
import com.paragon.app.ui.theme.Background
import com.paragon.app.ui.theme.Border
import com.paragon.app.ui.theme.Foreground
import com.paragon.app.ui.theme.Muted
import com.paragon.app.ui.theme.Surface
import com.paragon.app.ui.theme.Surface2
import com.paragon.app.ui.theme.radio
import com.paragon.app.util.cifra
import com.paragon.shared.i18n.T
import com.paragon.shared.i18n.Textos

/**
 * Pestaña Tú (22 dic 2026, docs/PLAN-VITRINA.md): tu tarjeta con las cifras,
 * la vitrina de platinos en 3D y, en grupos, tu progreso y lo que ayuda a
 * cazar. Lo que es con otros está en Club; carpetas y ofertas, en Juegos.
 * Ajustes, arriba a la derecha. Solo colores del tema, nada fijo.
 */
@Composable
fun PerfilScreen(
    profile: UserProfile,
    stats: GlobalStats,
    racha: RachaGlobal,
    onNavigate: (String) -> Unit,
) {
    var verQr by remember { mutableStateOf(false) }
    if (verQr) HojaMiQr(handle = profile.handle, onDismiss = { verQr = false })
    Column(
        Modifier.fillMaxSize().background(Background).verticalScroll(rememberScrollState()).padding(bottom = 32.dp + com.paragon.app.ui.common.huecoBarra()),
    ) {
        Row(Modifier.fillMaxWidth().padding(start = 24.dp, end = 16.dp, top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(Textos.t(T.nav_tu), color = Foreground, fontSize = 32.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
            // Tu código QR (diseño v2): quien lo escanee te envía la solicitud de amistad.
            IconButton(
                onClick = { verQr = true },
                modifier = Modifier.padding(end = 8.dp).size(44.dp).clip(RoundedCornerShape(50)).background(Surface).border(1.dp, Border, RoundedCornerShape(50)),
            ) { Icon(Icons.Default.QrCode2, contentDescription = Textos.t(T.qr_tu_codigo), tint = Foreground) }
            IconButton(
                onClick = { onNavigate(Screen.Settings.route) },
                modifier = Modifier.size(44.dp).clip(RoundedCornerShape(50)).background(Surface).border(1.dp, Border, RoundedCornerShape(50)),
            ) { Icon(Icons.Default.Settings, contentDescription = Textos.t(T.nav_ajustes), tint = Foreground) }
        }

        // La tarjeta: lo primero que se mira, con las cifras por delante de las etiquetas.
        Column(
            Modifier.padding(horizontal = 24.dp, vertical = 16.dp)
                .fillMaxWidth()
                .shadow(16.dp, RoundedCornerShape(radio(24)), ambientColor = Accent.copy(alpha = 0.25f), spotColor = Accent.copy(alpha = 0.25f))
                .clip(RoundedCornerShape(radio(24)))
                .background(Surface)
                .border(1.dp, Accent.copy(alpha = 0.35f), RoundedCornerShape(radio(24)))
                // Tocar la tarjeta abre tu perfil completo (9 oct 2026), el mismo que ven los demás.
                .premiumClickable { onNavigate(Screen.Usuario.routeFor(profile.handle)) }
                .padding(20.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(76.dp).clip(RoundedCornerShape(50)).background(Accent).padding(3.dp)) {
                    AvatarPersona(profile.image, profile.name, size = 70.dp)
                }
                Spacer(Modifier.width(16.dp))
                Column(Modifier.weight(1f)) {
                    Text(Textos.t(T.comun_nivel_n, profile.level).uppercase(), color = Accent, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
                    Text(profile.name, color = Foreground, fontSize = 22.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text("@${profile.handle}", color = Muted, fontSize = 13.sp, maxLines = 1)
                }
            }
            HorizontalDivider(color = Border, modifier = Modifier.padding(vertical = 16.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Cifra(cifra(stats.platinums), Textos.t(T.comun_platinos), destacada = true, modifier = Modifier.weight(1f))
                Cifra(cifra(stats.trophies), Textos.t(T.comun_trofeos), modifier = Modifier.weight(1f))
                Cifra(cifra(stats.games), Textos.t(T.comun_juegos), modifier = Modifier.weight(1f))
                Cifra(cifra(racha.actual), Textos.t(T.perfil_racha), modifier = Modifier.weight(1f))
            }
            Row(Modifier.fillMaxWidth().padding(top = 14.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(Textos.t(T.perfil_ver_completo), color = Accent, fontSize = 13.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null, tint = Accent, modifier = Modifier.size(18.dp))
            }
        }

        EntradaVitrina(stats.platinums) { onNavigate(Screen.Vitrina.routeFor()) }

        Grupo(Textos.t(T.tu_progreso)) {
            Fila(Icons.Default.BarChart, Textos.t(T.nav_estadisticas)) { onNavigate(Screen.Stats.route) }
            Fila(Icons.Default.CalendarMonth, Textos.t(T.ritmo_titulo), ultima = true) { onNavigate(Screen.Ritmo.route) }
        }
        Grupo(Textos.t(T.tu_herramientas)) {
            Fila(Icons.Default.CenterFocusStrong, Textos.t(T.nav_enfoque)) { onNavigate(Screen.Focus.routeFor()) }
            Fila(Icons.Default.AutoAwesome, Textos.t(T.asistente_titulo)) { onNavigate(Screen.Preguntar.route) }
            Fila(Icons.Default.Star, Textos.t(T.nav_atascados_menu), ultima = true) { onNavigate(Screen.StuckTrophies.route) }
        }
    }
}

/** La puerta a la vitrina 3D: el trofeo girando, no un icono más de la lista. */
@Composable
private fun EntradaVitrina(platinos: Int, onClick: () -> Unit) {
    val forma = RoundedCornerShape(radio(24))
    Row(
        Modifier.padding(horizontal = 24.dp).fillMaxWidth().premiumClickable(onClick = onClick).clip(forma)
            .background(androidx.compose.ui.graphics.Brush.horizontalGradient(listOf(AccentSoft, Surface))).padding(start = 20.dp, end = 16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f).padding(vertical = 20.dp)) {
            Text(Textos.t(T.vit_titulo), color = Foreground, fontSize = 20.sp, fontWeight = FontWeight.Bold)
            Text("${cifra(platinos)} ${Textos.t(T.comun_platinos).lowercase()}", color = Muted, fontSize = 14.sp, modifier = Modifier.padding(top = 2.dp))
        }
        com.paragon.app.ui.vitrina.Trofeo3D(modifier = Modifier.size(104.dp), interactivo = false)
    }
}

@Composable
private fun Cifra(valor: String, etiqueta: String, modifier: Modifier = Modifier, destacada: Boolean = false) {
    Column(modifier) {
        Text(valor, color = if (destacada) Accent else Foreground, fontSize = 18.sp, fontWeight = FontWeight.Bold, maxLines = 1)
        Text(etiqueta, color = Muted, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
private fun Grupo(titulo: String, filas: @Composable () -> Unit) {
    Text(
        titulo.uppercase(),
        color = Muted,
        fontSize = 12.sp,
        fontWeight = FontWeight.Bold,
        letterSpacing = 1.sp,
        modifier = Modifier.padding(start = 24.dp, end = 24.dp, top = 16.dp, bottom = 8.dp),
    )
    Column(Modifier.padding(horizontal = 24.dp).fillMaxWidth().clip(RoundedCornerShape(radio(20))).background(Surface)) { filas() }
}

@Composable
private fun Fila(icono: ImageVector, texto: String, ultima: Boolean = false, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().height(52.dp).premiumClickable(onClick = onClick).padding(horizontal = 16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(32.dp).clip(RoundedCornerShape(radio(8))).background(AccentSoft), contentAlignment = Alignment.Center) {
            Icon(icono, contentDescription = null, tint = Accent, modifier = Modifier.size(18.dp))
        }
        Spacer(Modifier.width(12.dp))
        Text(texto, color = Foreground, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
        Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null, tint = Muted, modifier = Modifier.size(20.dp))
    }
    if (!ultima) HorizontalDivider(color = Surface2, modifier = Modifier.padding(start = 60.dp))
}

/** Hoja con tu código QR en grande (el mismo que en Amigos). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun HojaMiQr(handle: String, onDismiss: () -> Unit) {
    ModalBottomSheet(onDismissRequest = onDismiss, containerColor = com.paragon.app.ui.theme.SurfaceSolida) {
        Column(
            Modifier.fillMaxWidth().padding(horizontal = 24.dp).padding(bottom = 32.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(Textos.t(T.qr_tu_codigo), color = Foreground, fontSize = 20.sp, fontWeight = FontWeight.Bold)
            Text(Textos.t(T.qr_tu_codigo_sub), color = Muted, fontSize = 14.sp, modifier = Modifier.padding(top = 4.dp, bottom = 20.dp))
            Box(Modifier.size(240.dp).clip(RoundedCornerShape(radio(24))).background(Color.White).padding(18.dp)) {
                Image(
                    painter = rememberQrCodePainter(enlacePerfil(handle)),
                    contentDescription = Textos.t(T.qr_tu_codigo),
                    modifier = Modifier.fillMaxSize(),
                )
            }
            Text("@$handle", color = Accent, fontSize = 16.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 16.dp))
        }
    }
}
