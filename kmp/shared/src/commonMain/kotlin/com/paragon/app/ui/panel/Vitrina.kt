package com.paragon.app.ui.panel

import androidx.compose.animation.AnimatedVisibilityScope
import androidx.compose.animation.ExperimentalSharedTransitionApi
import androidx.compose.animation.SharedTransitionScope
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.PagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CenterFocusStrong
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Whatshot
import androidx.compose.material.icons.outlined.MenuBook
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.paragon.app.util.animacionesReducidas
import com.paragon.app.ui.common.colorDeJuego
import com.paragon.app.ui.common.premiumClickable
import com.paragon.app.ui.common.textoSobre
import com.paragon.app.ui.common.urlImagenSegura
import com.paragon.app.ui.theme.Accent
import com.paragon.app.ui.theme.Background
import com.paragon.app.ui.theme.Border
import com.paragon.app.ui.theme.Danger
import com.paragon.app.ui.theme.Foreground
import com.paragon.app.ui.theme.Muted
import com.paragon.app.ui.theme.OnAccent
import com.paragon.app.ui.theme.Surface
import com.paragon.app.ui.theme.Surface2
import com.paragon.app.ui.theme.radio
import com.paragon.app.util.numeroLocal
import com.paragon.shared.i18n.T
import com.paragon.shared.i18n.Textos

/*
 * Inicio «Vitrina» (22 dic 2026, docs/PLAN-VITRINA.md): el juego que cazas
 * llena la pantalla con su portada y su color; debajo, el trofeo que toca
 * ahora y el botón para ir a por él. Se pasa de una caza a otra deslizando.
 */

/** Un juego en la vitrina, venga de «Mis cazas», del anclado o del más cercano. */
data class CazaVitrina(
    val id: String,
    val titulo: String,
    val coverUrl: String,
    val percent: Int,
    val faltan: Int,
    val tienePlatino: Boolean,
)

/** El trofeo a por el que ir ahora en ese juego. */
data class TrofeoAhora(
    val id: String,
    val nombre: String,
    val detalle: String,
    val iconUrl: String?,
    val rareza: Double?,
)

@OptIn(ExperimentalSharedTransitionApi::class)
@Composable
fun VitrinaCazas(
    cazas: List<CazaVitrina>,
    /** false: no has elegido ninguna y esto es lo que tienes más cerca. */
    elegidas: Boolean,
    pagina: PagerState,
    trofeos: Map<String, TrofeoAhora?>,
    altoPortada: Dp,
    /** Lo que se ha bajado la lista, para que la portada se quede un poco atrás. */
    desplazado: () -> Float,
    onAbrir: (String) -> Unit,
    onCazar: (String) -> Unit,
    onGuia: (gameId: String, trophyId: String) -> Unit,
    sharedTransitionScope: SharedTransitionScope? = null,
    animatedVisibilityScope: AnimatedVisibilityScope? = null,
) {
    val quieto = animacionesReducidas()
    HorizontalPager(state = pagina, key = { cazas.getOrNull(it)?.id ?: it }, verticalAlignment = Alignment.Top) { i ->
        val caza = cazas.getOrNull(i) ?: return@HorizontalPager
        val color = colorDeJuego(caza.coverUrl)
        // El velo de la portada acaba en este mismo tono: sin corte entre las dos.
        val tinte = lerp(Background, color, 0.13f)
        Column(Modifier.fillMaxWidth().background(Brush.verticalGradient(0f to tinte, 0.7f to tinte, 1f to Background))) {
            Box(
                Modifier.fillMaxWidth().height(altoPortada).clipToBounds()
                    .premiumClickable { onAbrir(caza.id) },
            ) {
                val base = Modifier.fillMaxSize().graphicsLayer {
                    if (!quieto) {
                        translationY = desplazado() * 0.35f
                        // Al deslizar, la portada va más despacio que el texto.
                        translationX = (pagina.currentPage - i + pagina.currentPageOffsetFraction) * size.width * 0.3f
                    }
                }
                val conVuelo = if (sharedTransitionScope != null && animatedVisibilityScope != null && i == pagina.currentPage) {
                    with(sharedTransitionScope) {
                        base.sharedElement(rememberSharedContentState(key = "game-cover-${caza.id}"), animatedVisibilityScope)
                    }
                } else base
                Box(Modifier.fillMaxSize().background(Surface2))
                AsyncImage(
                    model = urlImagenSegura(caza.coverUrl),
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    modifier = conVuelo,
                )
                // Arriba, para que se lean la hora y los botones; abajo, para el título.
                Box(
                    Modifier.fillMaxSize().background(
                        Brush.verticalGradient(
                            0f to Background.copy(alpha = 0.6f),
                            0.2f to Color.Transparent,
                            0.45f to Background.copy(alpha = 0.05f),
                            0.72f to tinte.copy(alpha = 0.72f),
                            1f to tinte,
                        ),
                    ),
                )
                Column(Modifier.align(Alignment.BottomStart).fillMaxWidth().padding(horizontal = 20.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            if (elegidas) Textos.t(T.hoy_caza_de, i + 1, cazas.size) else Textos.t(T.hoy_mas_cerca),
                            color = color,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.weight(1f),
                        )
                        if (cazas.size > 1) Puntos(cazas.size, pagina.currentPage, color)
                    }
                    Text(
                        caza.titulo,
                        color = Foreground,
                        fontSize = 36.sp,
                        lineHeight = 38.sp,
                        letterSpacing = (-0.5).sp,
                        fontWeight = FontWeight.ExtraBold,
                        maxLines = 3,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(top = 4.dp),
                    )
                    Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(textoFaltan(caza), color = Foreground, fontSize = 16.sp, modifier = Modifier.weight(1f))
                        Text("${caza.percent} %", color = color, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                    }
                    BarraProgreso(caza.percent, color, Modifier.padding(top = 8.dp))
                }
            }
            AhoraToca(
                trofeo = trofeos[caza.id],
                cargando = caza.id !in trofeos,
                color = color,
                onCazar = { onCazar(caza.id) },
                onGuia = { t -> onGuia(caza.id, t) },
                onAbrir = { onAbrir(caza.id) },
            )
        }
    }
}

private fun textoFaltan(caza: CazaVitrina): String = when {
    !caza.tienePlatino -> Textos.t(T.hoy_faltan_cien, caza.faltan)
    caza.faltan == 1 -> Textos.t(T.hoy_falta_1_platino)
    else -> Textos.t(T.hoy_faltan_platino, caza.faltan)
}

@Composable
private fun BarraProgreso(percent: Int, color: Color, modifier: Modifier = Modifier) {
    val lleno by animateFloatAsState(percent.coerceIn(0, 100) / 100f, tween(700), label = "progreso")
    Box(modifier.fillMaxWidth().height(6.dp).clip(CircleShape).background(Foreground.copy(alpha = 0.18f))) {
        Box(Modifier.fillMaxWidth(lleno).fillMaxHeight().clip(CircleShape).background(color))
    }
}

/** En qué caza estás. El número ya lo dice en texto: a TalkBack no le aporta nada más. */
@Composable
private fun Puntos(cuantos: Int, actual: Int, color: Color) {
    Row(Modifier.clearAndSetSemantics {}, horizontalArrangement = Arrangement.spacedBy(5.dp), verticalAlignment = Alignment.CenterVertically) {
        repeat(cuantos) { i ->
            val ancho by animateFloatAsState(if (i == actual) 18f else 6f, tween(220), label = "punto")
            Box(Modifier.width(ancho.dp).height(6.dp).clip(CircleShape).background(if (i == actual) color else Foreground.copy(alpha = 0.35f)))
        }
    }
}

@Composable
private fun AhoraToca(
    trofeo: TrofeoAhora?,
    cargando: Boolean,
    color: Color,
    onCazar: () -> Unit,
    onGuia: (String) -> Unit,
    onAbrir: () -> Unit,
) {
    Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp).padding(top = 20.dp, bottom = 12.dp)) {
        Row(Modifier.fillMaxWidth().heightIn(min = 78.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(60.dp).clip(RoundedCornerShape(radio(14))).background(Surface2),
                contentAlignment = Alignment.Center,
            ) {
                Icon(Icons.Default.EmojiEvents, contentDescription = null, tint = Muted, modifier = Modifier.size(26.dp))
                urlImagenSegura(trofeo?.iconUrl)?.let {
                    AsyncImage(model = it, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
                }
            }
            Column(Modifier.weight(1f).padding(start = 14.dp)) {
                when {
                    trofeo != null -> {
                        Text(Textos.t(T.hoy_ahora_toca), color = color, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                        Text(
                            trofeo.nombre,
                            color = Foreground,
                            fontSize = 18.sp,
                            lineHeight = 22.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                        val linea = trofeo.detalle.ifBlank { trofeo.rareza?.let { Textos.t(T.hoy_lo_tiene, numeroLocal(it, 1)) }.orEmpty() }
                        if (linea.isNotEmpty()) {
                            Text(linea, color = Muted, fontSize = 14.sp, lineHeight = 18.sp, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 2.dp))
                        }
                    }
                    cargando -> {
                        Box(Modifier.fillMaxWidth(0.75f).height(16.dp).clip(CircleShape).background(Surface2))
                        Box(Modifier.padding(top = 8.dp).fillMaxWidth(0.5f).height(12.dp).clip(CircleShape).background(Surface2))
                    }
                    else -> Text(Textos.t(T.vit_ver_juego), color = Foreground, fontSize = 18.sp, fontWeight = FontWeight.Bold, modifier = Modifier.premiumClickable(onClick = onAbrir).padding(vertical = 12.dp))
                }
            }
        }
        Row(Modifier.padding(top = 14.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            BotonVitrina(Textos.t(T.hoy_cazar), Icons.Default.CenterFocusStrong, Modifier.weight(1.6f), fondo = color, onClick = onCazar)
            BotonVitrina(Textos.t(T.hoy_guia), Icons.Outlined.MenuBook, Modifier.weight(1f), fondo = null) { trofeo?.let { onGuia(it.id) } ?: onAbrir() }
        }
    }
}

/** `fondo` null: botón secundario, con borde. */
@Composable
internal fun BotonVitrina(texto: String, icono: ImageVector, modifier: Modifier = Modifier, fondo: Color?, onClick: () -> Unit) {
    val forma = RoundedCornerShape(radio(16))
    val tinta = fondo?.let { textoSobre(it) } ?: Foreground
    Row(
        modifier.heightIn(min = 54.dp)
            .premiumClickable(onClick = onClick)
            .clip(forma)
            .then(if (fondo != null) Modifier.background(fondo) else Modifier.background(Surface).border(1.dp, Border, forma))
            .padding(horizontal = 16.dp, vertical = 14.dp),
        horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icono, contentDescription = null, tint = tinta, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(8.dp))
        Text(texto, color = tinta, fontSize = 17.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/** Racha, elegir cazas y campana, encima de la portada. */
@Composable
fun BotonesVitrina(
    racha: Int,
    noLeidos: Int,
    onRacha: () -> Unit,
    onElegir: () -> Unit,
    onAvisos: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Row(modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 16.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        Row(
            Modifier.height(48.dp).premiumClickable(onClick = onRacha).padding(vertical = 3.dp)
                .clip(CircleShape).background(Background.copy(alpha = 0.62f)).padding(horizontal = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(Icons.Default.Whatshot, contentDescription = if (racha > 0) Textos.t(T.main_racha, racha) else Textos.t(T.main_sin_racha), tint = Accent, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text("$racha", color = Foreground, fontSize = 16.sp, fontWeight = FontWeight.Bold)
        }
        Spacer(Modifier.weight(1f))
        BotonRedondo(Icons.Default.Add, Textos.t(T.hoy_elegir_cazas), onElegir)
        Spacer(Modifier.width(4.dp))
        Box {
            BotonRedondo(
                Icons.Default.Notifications,
                if (noLeidos > 0) Textos.t(T.avisos_sin_leer, noLeidos) else Textos.t(T.avisos_titulo),
                onAvisos,
            )
            if (noLeidos > 0) {
                Box(
                    Modifier.align(Alignment.TopEnd).offset(x = (-1).dp, y = 1.dp).heightIn(min = 18.dp).clip(CircleShape).background(Danger).padding(horizontal = 5.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(if (noLeidos > 9) "9+" else "$noLeidos", color = Color.White, fontSize = 11.sp, lineHeight = 18.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

@Composable
private fun BotonRedondo(icono: ImageVector, descripcion: String, onClick: () -> Unit) {
    Box(
        Modifier.size(48.dp).premiumClickable(onClick = onClick).padding(3.dp).clip(CircleShape).background(Background.copy(alpha = 0.62f)),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icono, contentDescription = descripcion, tint = Foreground, modifier = Modifier.size(21.dp))
    }
}

/** Sin nada a medias que enseñar: invita a elegir la primera caza. */
@Composable
fun VitrinaVacia(alto: Dp, onElegir: () -> Unit) {
    Column(
        Modifier.fillMaxWidth().height(alto)
            .background(Brush.verticalGradient(listOf(lerp(Background, Accent, 0.22f), Background)))
            .padding(horizontal = 32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        com.paragon.app.ui.common.ParagonMark(modifier = Modifier.size(72.dp))
        Text(
            Textos.t(T.hoy_sin_caza),
            color = Foreground,
            fontSize = 28.sp,
            lineHeight = 32.sp,
            fontWeight = FontWeight.ExtraBold,
            textAlign = TextAlign.Center,
            modifier = Modifier.padding(top = 20.dp),
        )
        Text(Textos.t(T.hoy_sin_caza_sub), color = Muted, fontSize = 16.sp, lineHeight = 22.sp, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 8.dp, bottom = 24.dp))
        Text(
            Textos.t(T.hoy_elegir_cazas),
            color = OnAccent,
            fontSize = 17.sp,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.premiumClickable(onClick = onElegir).clip(RoundedCornerShape(radio(16))).background(Accent).padding(horizontal = 28.dp, vertical = 16.dp),
        )
    }
}
