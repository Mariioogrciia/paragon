package com.paragon.app.ui.descubrir

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.OpenInNew
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.paragon.app.data.DescubrirRepository
import com.paragon.app.data.auth.TokenStore
import com.paragon.app.data.haceDias
import com.paragon.app.data.isoAMillis
import com.paragon.app.data.ahoraMillis
import com.paragon.app.ui.common.premiumClickable
import com.paragon.app.ui.common.urlImagenSegura
import com.paragon.app.ui.panel.BotonVitrina
import com.paragon.app.ui.theme.Accent
import com.paragon.app.ui.theme.Foreground
import com.paragon.app.ui.theme.Muted
import com.paragon.app.ui.theme.Surface2
import com.paragon.app.ui.theme.SurfaceSolida
import com.paragon.app.ui.theme.radio
import com.paragon.app.util.fechaConPatron
import com.paragon.shared.i18n.T
import com.paragon.shared.i18n.Textos
import com.paragon.shared.red.NoticiaDto

/** Noticias (22 dic 2026): primero las que nombran un juego tuyo. El artículo se lee en su web. */
@Composable
fun NoticiasScreen(tokenStore: TokenStore) {
    val repo = remember(tokenStore) { DescubrirRepository(tokenStore) }
    var abierta by remember { mutableStateOf<NoticiaDto?>(null) }
    ListaRemota(DescubrirRepository.ultimasNoticias, repo::noticias) { d ->
        if (d.propias.isEmpty() && d.ultimas.isEmpty()) {
            item { Text(Textos.t(T.desc_vacio), color = Muted, fontSize = 16.sp, modifier = Modifier.padding(24.dp)) }
        }
        if (d.propias.isNotEmpty()) {
            item(key = "propias") { Titulo(Textos.t(T.noti_tus_juegos)) }
            items(d.propias, key = { "p-" + it.id }) { FilaNoticia(it) { abierta = it } }
        }
        if (d.ultimas.isNotEmpty()) {
            item(key = "ultimas") { Titulo(Textos.t(T.noti_ultimas)) }
            // La primera, en grande: es lo que está pasando ahora.
            item(key = "portada") { NoticiaGrande(d.ultimas.first()) { abierta = d.ultimas.first() } }
            items(d.ultimas.drop(1), key = { "u-" + it.id }) { FilaNoticia(it) { abierta = it } }
        }
    }
    abierta?.let { HojaNoticia(it) { abierta = null } }
}

private fun cuando(iso: String): String {
    val millis = isoAMillis(iso) ?: return ""
    val dias = ((ahoraMillis() - millis) / 86_400_000L).toInt()
    return if (dias < 1) fechaConPatron(millis, "HHmm") else haceDias(dias)
}

/** «eurogamer.es»: el medio, que es de quien es la noticia. */
private fun medio(url: String): String = url.substringAfter("://").substringBefore('/').removePrefix("www.")

@Composable
private fun NoticiaGrande(n: NoticiaDto, onClick: () -> Unit) {
    Column(Modifier.fillMaxWidth().premiumClickable(onClick = onClick).padding(horizontal = 20.dp).padding(bottom = 12.dp)) {
        Imagen(n.imagen, Modifier.fillMaxWidth().aspectRatio(16f / 9f))
        Text(n.title, color = Foreground, fontSize = 20.sp, lineHeight = 25.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 12.dp))
        Text("${medio(n.url)} · ${cuando(n.fecha)}", color = Muted, fontSize = 14.sp, modifier = Modifier.padding(top = 4.dp))
    }
}

@Composable
private fun FilaNoticia(n: NoticiaDto, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().premiumClickable(onClick = onClick).padding(horizontal = 20.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f).padding(end = 14.dp)) {
            n.juego?.let { Text(it, color = Accent, fontSize = 14.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis) }
            Text(n.title, color = Foreground, fontSize = 16.sp, lineHeight = 21.sp, fontWeight = FontWeight.SemiBold, maxLines = 3, overflow = TextOverflow.Ellipsis)
            Text("${medio(n.url)} · ${cuando(n.fecha)}", color = Muted, fontSize = 14.sp, maxLines = 1, modifier = Modifier.padding(top = 3.dp))
        }
        if (n.imagen != null) Imagen(n.imagen, Modifier.size(92.dp, 72.dp))
    }
}

@Composable
private fun Imagen(url: String?, modifier: Modifier) {
    Box(modifier.clip(RoundedCornerShape(radio(14))).background(Surface2)) {
        AsyncImage(model = urlImagenSegura(url), contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun HojaNoticia(n: NoticiaDto, onCerrar: () -> Unit) {
    val enlaces = LocalUriHandler.current
    ModalBottomSheet(onDismissRequest = onCerrar, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = SurfaceSolida) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).navigationBarsPadding().padding(horizontal = 20.dp).padding(bottom = 20.dp)) {
            if (n.imagen != null) Imagen(n.imagen, Modifier.fillMaxWidth().aspectRatio(16f / 9f))
            Text(n.title, color = Foreground, fontSize = 24.sp, lineHeight = 29.sp, fontWeight = FontWeight.ExtraBold, modifier = Modifier.padding(top = 16.dp))
            Text("${medio(n.url)} · ${cuando(n.fecha)}", color = Muted, fontSize = 15.sp, modifier = Modifier.padding(top = 6.dp))
            if (n.resumen.isNotBlank()) Text(n.resumen, color = Foreground, fontSize = 17.sp, lineHeight = 25.sp, modifier = Modifier.padding(top = 14.dp))
            BotonVitrina(Textos.t(T.noti_leer, medio(n.url)), Icons.AutoMirrored.Filled.OpenInNew, Modifier.fillMaxWidth().padding(top = 20.dp), fondo = Accent) {
                runCatching { enlaces.openUri(n.url) }
            }
        }
    }
}
