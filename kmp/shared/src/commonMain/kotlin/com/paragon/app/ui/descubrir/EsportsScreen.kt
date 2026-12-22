package com.paragon.app.ui.descubrir

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.paragon.app.data.DescubrirRepository
import com.paragon.app.data.auth.TokenStore
import com.paragon.app.data.isoAMillis
import com.paragon.app.ui.common.SelectorPildoras
import com.paragon.app.ui.common.premiumClickable
import com.paragon.app.ui.common.urlImagenSegura
import com.paragon.app.ui.theme.Border
import com.paragon.app.ui.theme.Danger
import com.paragon.app.ui.theme.Foreground
import com.paragon.app.ui.theme.Muted
import com.paragon.app.ui.theme.Surface
import com.paragon.app.ui.theme.Surface2
import com.paragon.app.ui.theme.radio
import com.paragon.app.util.fechaConPatron
import com.paragon.shared.i18n.T
import com.paragon.shared.i18n.Textos
import com.paragon.shared.red.EquipoEsportsDto
import com.paragon.shared.red.PartidoEsportsDto

/** eSports (22 dic 2026): en directo, próximos y resultados, con filtro por juego. */
@Composable
fun EsportsScreen(tokenStore: TokenStore) {
    val repo = remember(tokenStore) { DescubrirRepository(tokenStore) }
    var juego by rememberSaveable { mutableStateOf<String?>(null) }
    ListaRemota(DescubrirRepository.ultimosPartidos, repo::esports) { d ->
        val todos = d.directo + d.proximos + d.resultados
        if (todos.isEmpty()) {
            item { Text(Textos.t(T.desc_vacio), color = Muted, fontSize = 16.sp, modifier = Modifier.padding(24.dp)) }
            return@ListaRemota
        }
        val juegos = todos.groupingBy { it.juego }.eachCount().entries.sortedByDescending { it.value }.map { it.key }
        // El juego elegido puede no traer partidos al refrescar: entonces, todos.
        val filtro = juego?.takeIf { it in juegos }
        if (juegos.size > 1) item(key = "juegos") {
            SelectorPildoras(
                opciones = listOf(Textos.t(T.biblio_todos)) + juegos,
                seleccion = juegos.indexOf(filtro) + 1,
                onCambio = { juego = juegos.getOrNull(it - 1) },
            )
        }
        fun ver(l: List<PartidoEsportsDto>) = if (filtro == null) l else l.filter { it.juego == filtro }
        grupo(Textos.t(T.esp_directo), "d", ver(d.directo), Momento.DIRECTO)
        grupo(Textos.t(T.esp_proximos), "p", ver(d.proximos), Momento.PROXIMO)
        grupo(Textos.t(T.esp_resultados), "r", ver(d.resultados), Momento.PASADO)
    }
}

private enum class Momento { DIRECTO, PROXIMO, PASADO }

private fun LazyListScope.grupo(titulo: String, clave: String, partidos: List<PartidoEsportsDto>, momento: Momento) {
    if (partidos.isEmpty()) return
    item(key = "titulo-$clave") { Titulo(titulo) }
    items(partidos, key = { clave + it.id }) { Partido(it, momento) }
}

@Composable
private fun Partido(p: PartidoEsportsDto, momento: Momento) {
    val enlaces = LocalUriHandler.current
    val directo = p.directo?.takeIf { momento == Momento.DIRECTO && it.startsWith("https://") }
    val forma = RoundedCornerShape(radio(18))
    Column(
        Modifier.padding(horizontal = 20.dp, vertical = 5.dp).fillMaxWidth()
            .then(if (directo != null) Modifier.premiumClickable { runCatching { enlaces.openUri(directo) } } else Modifier)
            .clip(forma).background(Surface).border(1.dp, if (momento == Momento.DIRECTO) Danger.copy(alpha = 0.5f) else Border, forma).padding(16.dp),
    ) {
        Text(listOf(p.juego, p.liga).joinToString(" · "), color = Muted, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Row(Modifier.fillMaxWidth().padding(top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            Equipo(p.local, Modifier.weight(1f))
            Column(Modifier.widthIn(min = 84.dp).padding(horizontal = 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                val millis = isoAMillis(p.fecha)
                if (momento == Momento.PROXIMO) {
                    Text(millis?.let { fechaConPatron(it, "HHmm") } ?: "", color = Foreground, fontSize = 22.sp, fontWeight = FontWeight.Bold)
                    Text(millis?.let { fechaConPatron(it, "EEEdMMM") } ?: "", color = Muted, fontSize = 14.sp, textAlign = TextAlign.Center)
                } else {
                    Text("${p.local.puntos} - ${p.visitante.puntos}", color = Foreground, fontSize = 26.sp, fontWeight = FontWeight.ExtraBold, maxLines = 1)
                    Text(p.formato, color = Muted, fontSize = 14.sp)
                }
            }
            Equipo(p.visitante, Modifier.weight(1f))
        }
        if (directo != null) Row(Modifier.fillMaxWidth().padding(top = 12.dp).heightIn(min = 24.dp), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Default.PlayArrow, contentDescription = null, tint = Danger, modifier = Modifier.size(20.dp))
            Text(Textos.t(T.esp_ver_directo), color = Danger, fontSize = 15.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 4.dp))
        }
    }
}

@Composable
private fun Equipo(e: EquipoEsportsDto, modifier: Modifier) {
    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(48.dp).clip(CircleShape).background(Surface2), contentAlignment = Alignment.Center) {
            // Sin escudo, las siglas: nunca un círculo vacío.
            if (e.escudo == null) Text((e.siglas ?: e.nombre).take(3).uppercase(), color = Muted, fontSize = 14.sp, fontWeight = FontWeight.Bold)
            else AsyncImage(model = urlImagenSegura(e.escudo), contentDescription = null, contentScale = ContentScale.Fit, modifier = Modifier.fillMaxSize().padding(9.dp))
        }
        Text(e.nombre, color = Foreground, fontSize = 15.sp, lineHeight = 18.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 6.dp))
    }
}
