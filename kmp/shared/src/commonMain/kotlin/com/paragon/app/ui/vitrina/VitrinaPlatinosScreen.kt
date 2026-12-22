package com.paragon.app.ui.vitrina

import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.SportsEsports
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.paragon.app.data.GameDetailRepository
import com.paragon.app.data.GameDetailResult
import com.paragon.app.data.LibraryGame
import com.paragon.app.data.LibraryRepository
import com.paragon.app.data.LibraryResult
import com.paragon.app.data.TrophyGrade
import com.paragon.app.data.auth.TokenStore
import com.paragon.app.data.local.ParagonDatabase
import com.paragon.app.ui.common.colorLegible
import com.paragon.app.ui.common.premiumClickable
import com.paragon.app.ui.common.rememberCoverAuraColor
import com.paragon.app.ui.common.urlImagenSegura
import com.paragon.app.ui.panel.BotonVitrina
import com.paragon.app.ui.share.ShareTrophyDialog
import com.paragon.app.ui.theme.radio
import com.paragon.app.util.formatFechaLarga
import com.paragon.app.util.numeroLocal
import com.paragon.shared.contextoPlataforma
import com.paragon.shared.i18n.T
import com.paragon.shared.i18n.Textos

private val NEGRO = Color(0xFF05070B)
private val PLATINO = Color(0xFFBFE3F3)
private val TENUE = Color(0xFFB4BECC)

/**
 * La vitrina de platinos (22 dic 2026, docs/PLAN-VITRINA.md): cada platino,
 * un trofeo en 3D que se gira con el dedo, con la luz del color de su juego.
 * Abajo, las portadas para pasar de uno a otro. Siempre en oscuro.
 *
 * Los platinos salen de la biblioteca (también sin conexión); la fecha y la
 * rareza, de la ficha del juego, que se pide al llegar a cada uno.
 */
@Composable
fun VitrinaPlatinosScreen(
    tokenStore: TokenStore,
    handle: String,
    /** El que sale delante al abrir; sin él, el primero. */
    inicial: String?,
    onBack: () -> Unit,
    onAbrirJuego: (String) -> Unit,
) {
    com.paragon.app.ui.common.IconosDeSistemaClaros()
    val contexto = contextoPlataforma()
    val db = remember(contexto) { ParagonDatabase.getDatabase(contexto) }
    val biblioteca = remember(tokenStore, db) { LibraryRepository(tokenStore, db.libraryDao(), contexto) }
    val fichas = remember(tokenStore, db) { GameDetailRepository(tokenStore, db.gameDetailDao(), db.libraryDao()) }
    var platinos by remember { mutableStateOf<List<LibraryGame>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var intento by remember { mutableIntStateOf(0) }
    var elegido by rememberSaveable(inicial) { mutableStateOf(inicial) }
    var compartiendo by remember { mutableStateOf(false) }
    // Fecha y rareza de cada platino, según se van viendo.
    val datos = remember { mutableStateMapOf<String, String>() }

    LaunchedEffect(intento) {
        error = null
        when (val r = biblioteca.getLibrary()) {
            is LibraryResult.Ok -> platinos = r.games.filter { it.isPlatinado }.sortedByDescending { it.lastPlayedAt ?: "" }
            is LibraryResult.Error -> error = r.message
        }
    }
    val lista = platinos.orEmpty()
    val indice = lista.indexOfFirst { it.id == elegido }.coerceAtLeast(0)
    val juego = lista.getOrNull(indice)
    LaunchedEffect(juego?.id) {
        val id = juego?.id ?: return@LaunchedEffect
        if (id in datos) return@LaunchedEffect
        val platino = (fichas.getGameDetail(id) as? GameDetailResult.Ok)?.detail?.trophies?.firstOrNull { it.grade == TrophyGrade.PLATINUM } ?: return@LaunchedEffect
        datos[id] = listOfNotNull(
            platino.earnedAt?.let { formatFechaLarga(it) },
            platino.rarityPercent?.let { Textos.t(T.hoy_lo_tiene, numeroLocal(it, 1)) },
        ).joinToString(" · ")
    }
    val color = rememberCoverAuraColor(juego?.coverUrl)?.let { colorLegible(it, oscuro = true) } ?: PLATINO

    Box(Modifier.fillMaxSize().background(NEGRO)) {
        Crossfade(juego?.coverUrl, animationSpec = tween(500), label = "fondo") { portada ->
            // El desenfoque necesita Android 12; antes, muy apagada se ve bien igual.
            AsyncImage(
                model = urlImagenSegura(portada),
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize().graphicsLayer { scaleX = 1.2f; scaleY = 1.2f }.blur(48.dp).alpha(0.34f),
            )
        }
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0f to NEGRO.copy(alpha = 0.5f), 0.35f to Color.Transparent, 0.75f to NEGRO.copy(alpha = 0.85f), 1f to NEGRO)))
        Box(Modifier.fillMaxSize().background(Brush.radialGradient(listOf(color.copy(alpha = 0.26f), Color.Transparent), radius = 900f)))

        Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding(), horizontalAlignment = Alignment.CenterHorizontally) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                BotonOscuro(Icons.AutoMirrored.Filled.ArrowBack, Textos.t(T.comun_atras), onBack)
                Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(Textos.t(T.vit_titulo), color = Color.White, fontSize = 17.sp, fontWeight = FontWeight.Bold)
                    if (lista.isNotEmpty()) Text(Textos.t(T.vit_n_de, indice + 1, lista.size), color = TENUE, fontSize = 14.sp)
                }
                if (juego != null) BotonOscuro(Icons.Default.Share, Textos.t(T.comun_compartir)) { compartiendo = true } else Box(Modifier.size(48.dp))
            }
            when {
                error != null && platinos == null -> Aviso(error!!, null, Textos.t(T.comun_reintentar)) { intento++ }
                platinos == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = PLATINO) }
                juego == null -> Aviso(Textos.t(T.vit_vacia), Textos.t(T.vit_vacia_sub), Textos.t(T.comun_volver), onBack)
                else -> {
                    Trofeo3D(
                        Modifier.weight(1f).fillMaxWidth().padding(horizontal = 24.dp),
                        brillo = color,
                        estado = remember(juego.id) { GiroTrofeo(impulso = 7f) },
                        descripcion = Textos.t(T.vit_trofeo_de, juego.title),
                    )
                    Text(Textos.t(T.vit_girar), color = TENUE, fontSize = 13.sp)
                    Text(
                        juego.title,
                        color = Color.White,
                        fontSize = 28.sp,
                        lineHeight = 32.sp,
                        fontWeight = FontWeight.ExtraBold,
                        textAlign = TextAlign.Center,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(horizontal = 24.dp).padding(top = 10.dp),
                    )
                    // Alto fijo: que al llegar la fecha no salte todo lo de debajo.
                    Text(datos[juego.id].orEmpty(), color = TENUE, fontSize = 15.sp, textAlign = TextAlign.Center, modifier = Modifier.heightIn(min = 26.dp).padding(horizontal = 24.dp).padding(top = 4.dp))
                    BotonVitrina(
                        Textos.t(T.vit_ver_juego),
                        Icons.Default.SportsEsports,
                        Modifier.padding(top = 14.dp),
                        fondo = lerp(NEGRO, Color.White, 0.14f),
                    ) { onAbrirJuego(juego.id) }
                    Portadas(lista, indice, color) { elegido = it }
                }
            }
        }
    }
    if (compartiendo && juego != null) {
        ShareTrophyDialog(
            coverUrl = juego.coverUrl,
            gameTitle = juego.title,
            handle = handle,
            earnedTrophies = juego.earnedTotal.takeIf { juego.definedTotal > 0 },
            totalTrophies = juego.definedTotal.takeIf { it > 0 },
            onDismiss = { compartiendo = false },
        )
    }
}

@Composable
private fun Portadas(lista: List<LibraryGame>, indice: Int, color: Color, onElegir: (String) -> Unit) {
    val estado = rememberLazyListState(initialFirstVisibleItemIndex = (indice - 2).coerceAtLeast(0))
    LaunchedEffect(indice) { estado.animateScrollToItem((indice - 2).coerceAtLeast(0)) }
    LazyRow(
        state = estado,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        contentPadding = PaddingValues(horizontal = 20.dp),
        modifier = Modifier.padding(top = 18.dp, bottom = 12.dp),
    ) {
        itemsIndexed(lista, key = { _, j -> j.id }) { i, j ->
            val activa = i == indice
            val forma = RoundedCornerShape(radio(12))
            Box(
                Modifier.width(58.dp).height(76.dp)
                    .semantics { selected = activa; contentDescription = j.title }
                    .premiumClickable { onElegir(j.id) }
                    .clip(forma)
                    .background(lerp(NEGRO, Color.White, 0.12f))
                    .then(if (activa) Modifier.border(2.5.dp, color, forma) else Modifier.alpha(0.6f)),
            ) {
                AsyncImage(model = urlImagenSegura(j.coverUrl), contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
            }
        }
    }
}

@Composable
private fun BotonOscuro(icono: androidx.compose.ui.graphics.vector.ImageVector, descripcion: String, onClick: () -> Unit) {
    Box(
        Modifier.size(48.dp).premiumClickable(onClick = onClick).padding(2.dp).clip(CircleShape).background(Color.White.copy(alpha = 0.12f)),
        contentAlignment = Alignment.Center,
    ) { Icon(icono, contentDescription = descripcion, tint = Color.White, modifier = Modifier.size(21.dp)) }
}

@Composable
private fun Aviso(titulo: String, texto: String?, boton: String, onClick: () -> Unit) {
    Column(Modifier.fillMaxSize().padding(horizontal = 32.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        if (texto != null) Trofeo3D(Modifier.size(200.dp).alpha(0.45f), interactivo = false)
        Text(titulo, color = Color.White, fontSize = 22.sp, lineHeight = 27.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 12.dp))
        texto?.let { Text(it, color = TENUE, fontSize = 16.sp, lineHeight = 22.sp, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 8.dp)) }
        Text(
            boton,
            color = NEGRO,
            fontSize = 17.sp,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(top = 24.dp).premiumClickable(onClick = onClick).clip(RoundedCornerShape(radio(16))).background(PLATINO).padding(horizontal = 28.dp, vertical = 15.dp),
        )
    }
}
