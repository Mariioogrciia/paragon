package com.paragon.app.ui.descubrir

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.outlined.BookmarkAdd
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.paragon.app.data.DescubrirRepository
import com.paragon.app.data.auth.TokenStore
import com.paragon.app.data.isoAMillis
import com.paragon.app.ui.common.colorDeJuego
import com.paragon.app.ui.common.premiumClickable
import com.paragon.app.ui.common.urlImagenSegura
import com.paragon.app.ui.panel.BotonVitrina
import com.paragon.app.ui.theme.Accent
import com.paragon.app.ui.theme.Danger
import com.paragon.app.ui.theme.Foreground
import com.paragon.app.ui.theme.Muted
import com.paragon.app.ui.theme.Surface2
import com.paragon.app.ui.theme.SurfaceSolida
import com.paragon.app.ui.theme.radio
import com.paragon.app.util.fechaConPatron
import com.paragon.app.util.numeroLocal
import com.paragon.shared.i18n.T
import com.paragon.shared.i18n.Texto
import com.paragon.shared.i18n.Textos
import com.paragon.shared.red.JuegoDescubrirDto
import kotlinx.coroutines.launch

/** «Descubrir» (22 dic 2026): lo mismo que /descubrir en la web, en pantallas de la app. */
@Composable
fun DescubrirScreen(tokenStore: TokenStore) {
    val repo = remember(tokenStore) { DescubrirRepository(tokenStore) }
    var abierto by remember { mutableStateOf<JuegoDescubrirDto?>(null) }
    // Los que se han añadido ahora, además de los que ya venían marcados.
    var nuevos by remember { mutableStateOf(emptySet<Int>()) }
    var deseados by remember { mutableStateOf(DescubrirRepository.ultimoDescubrir?.deseados.orEmpty().toSet()) }

    ListaRemota(
        guardado = DescubrirRepository.ultimoDescubrir,
        pedir = { repo.descubrir().also { r -> (r as? com.paragon.app.data.Carga.Ok)?.let { deseados = it.datos.deseados.toSet() } } },
    ) { d ->
        if (listOf(d.destacados, d.tendencias, d.lanzamientos, d.joyas).all { it.isEmpty() }) {
            item { Text(Textos.t(T.desc_vacio), color = Muted, fontSize = 16.sp, modifier = Modifier.padding(24.dp)) }
        }
        if (d.destacados.isNotEmpty()) item(key = "destacados") { Destacados(d.destacados) { abierto = it } }
        tira(T.desc_tendencias, d.tendencias, ::textoJugadores) { abierto = it }
        tira(T.desc_novedades, d.lanzamientos, ::textoFecha) { abierto = it }
        tira(T.desc_joyas, d.joyas, { j -> j.nota?.let { "★ " + numeroLocal(it, 1) } }) { abierto = it }
    }

    abierto?.let { juego ->
        HojaJuego(
            juego = juego,
            deseado = juego.igdbId in deseados || juego.igdbId in nuevos,
            repo = repo,
            onDeseado = { nuevos = nuevos + juego.igdbId },
            onCerrar = { abierto = null },
        )
    }
}

private fun textoJugadores(j: JuegoDescubrirDto): String? = j.jugadores?.let {
    if (it == 1) Textos.t(T.desc_jugador_1) else Textos.t(T.desc_jugadores_n, it)
}

/** Solo lo que se sabe de verdad: día, mes, trimestre o año. Nunca un día inventado. */
internal fun textoFecha(j: JuegoDescubrirDto): String {
    val iso = j.releaseDate ?: return Textos.t(T.desc_sin_fecha)
    val anio = iso.take(4)
    val mes = iso.drop(5).take(2).toIntOrNull() ?: return anio
    // A mediodía UTC: medianoche caería en el día anterior al oeste de Greenwich.
    val millis = isoAMillis(iso.take(10) + "T12:00:00.000Z") ?: return anio
    return when (j.releasePrecision) {
        "day" -> fechaConPatron(millis, "dMMMyyyy")
        "month" -> fechaConPatron(millis, "MMMyyyy")
        "quarter" -> Textos.t(T.desc_trimestre, (mes - 1) / 3 + 1, anio)
        "year" -> anio
        else -> Textos.t(T.desc_sin_fecha)
    }
}

private fun LazyListScope.tira(titulo: Texto, juegos: List<JuegoDescubrirDto>, linea: (JuegoDescubrirDto) -> String?, onAbrir: (JuegoDescubrirDto) -> Unit) {
    if (juegos.isEmpty()) return
    item(key = "titulo-${Textos.t(titulo)}") { Titulo(Textos.t(titulo)) }
    item(key = "tira-${Textos.t(titulo)}") {
        LazyRow(horizontalArrangement = Arrangement.spacedBy(12.dp), contentPadding = PaddingValues(horizontal = 20.dp)) {
            items(juegos, key = { it.igdbId }) { j ->
                Column(Modifier.width(132.dp).premiumClickable { onAbrir(j) }) {
                    Portada(j.coverUrl, Modifier.fillMaxWidth().aspectRatio(0.75f))
                    linea(j)?.let { Text(it, color = Muted, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 8.dp)) }
                    Text(j.title, color = Foreground, fontSize = 15.sp, lineHeight = 19.sp, fontWeight = FontWeight.SemiBold, minLines = 2, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 2.dp))
                }
            }
        }
    }
}

@Composable
private fun Portada(url: String?, modifier: Modifier) {
    Box(modifier.clip(RoundedCornerShape(radio(14))).background(Surface2)) {
        AsyncImage(model = urlImagenSegura(url), contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
    }
}

@Composable
private fun Destacados(juegos: List<JuegoDescubrirDto>, onAbrir: (JuegoDescubrirDto) -> Unit) {
    val pagina = rememberPagerState { juegos.size }
    HorizontalPager(pagina, contentPadding = PaddingValues(horizontal = 20.dp), pageSpacing = 12.dp) { i ->
        val j = juegos[i]
        val color = colorDeJuego(j.coverUrl)
        Box(
            Modifier.fillMaxWidth().height(340.dp).premiumClickable { onAbrir(j) }
                .clip(RoundedCornerShape(radio(24))).background(Surface2),
        ) {
            // La portada de IGDB es vertical y pequeña (264 px): llena la tarjeta y se apoya en el velo.
            AsyncImage(model = urlImagenSegura(j.coverUrl), contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
            Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0.35f to Color.Transparent, 1f to Color.Black.copy(alpha = 0.88f))))
            Column(Modifier.align(Alignment.BottomStart).padding(20.dp)) {
                Box(Modifier.width(34.dp).height(4.dp).clip(RoundedCornerShape(50)).background(color))
                Text(j.title, color = Color.White, fontSize = 26.sp, lineHeight = 30.sp, fontWeight = FontWeight.ExtraBold, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 10.dp))
                Text(
                    listOfNotNull(textoFecha(j), j.platforms.take(3).joinToString(", ").takeIf { it.isNotEmpty() }).joinToString(" · "),
                    color = Color.White.copy(alpha = 0.82f), fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 4.dp),
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun HojaJuego(juego: JuegoDescubrirDto, deseado: Boolean, repo: DescubrirRepository, onDeseado: () -> Unit, onCerrar: () -> Unit) {
    var completo by remember(juego.igdbId) { mutableStateOf(juego) }
    var enviando by remember { mutableStateOf(false) }
    var fallo by remember { mutableStateOf(false) }
    val ambito = rememberCoroutineScope()
    LaunchedEffect(juego.igdbId) { repo.juego(juego.igdbId)?.let { completo = it } }
    val color = colorDeJuego(juego.coverUrl)
    ModalBottomSheet(onDismissRequest = onCerrar, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = SurfaceSolida) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).navigationBarsPadding().padding(horizontal = 20.dp).padding(bottom = 20.dp)) {
            Row(verticalAlignment = Alignment.Bottom) {
                Portada(juego.coverUrl, Modifier.width(112.dp).aspectRatio(0.75f))
                Column(Modifier.weight(1f).padding(start = 16.dp)) {
                    Text(juego.title, color = Foreground, fontSize = 24.sp, lineHeight = 28.sp, fontWeight = FontWeight.ExtraBold)
                    // La lista de la comunidad no trae la fecha: llega con el juego completo.
                    if (completo.releaseDate != null) Text(textoFecha(completo), color = color, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 4.dp))
                    completo.developer?.let { Text(it, color = Muted, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis) }
                }
            }
            BotonVitrina(
                Textos.t(if (deseado) T.desc_deseado else T.desc_desear),
                if (deseado) Icons.Default.Bookmark else Icons.Outlined.BookmarkAdd,
                Modifier.fillMaxWidth().padding(top = 18.dp),
                fondo = if (deseado) null else color,
            ) {
                if (deseado || enviando) return@BotonVitrina
                enviando = true
                fallo = false
                ambito.launch {
                    if (repo.desear(completo)) onDeseado() else fallo = true
                    enviando = false
                }
            }
            if (fallo) Text(Textos.t(T.error_conexion), color = Danger, fontSize = 14.sp, modifier = Modifier.padding(top = 8.dp))
            val datos = listOfNotNull(
                completo.platforms.joinToString(", ").takeIf { it.isNotEmpty() },
                completo.genres.joinToString(", ").takeIf { it.isNotEmpty() },
                completo.pegi?.let { if (it.startsWith("PEGI")) it else "PEGI $it" },
            )
            if (datos.isNotEmpty()) Text(datos.joinToString("\n"), color = Muted, fontSize = 15.sp, lineHeight = 22.sp, modifier = Modifier.padding(top = 16.dp))
            completo.resumen?.takeIf { it.isNotBlank() }?.let { Text(it, color = Foreground, fontSize = 16.sp, lineHeight = 23.sp, modifier = Modifier.padding(top = 14.dp)) }
        }
    }
}
