package com.paragon.app.ui.common

import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.paragon.app.ui.theme.Accent
import com.paragon.app.ui.theme.Border
import com.paragon.app.ui.theme.Foreground
import com.paragon.app.ui.theme.OnAccent
import com.paragon.app.ui.theme.Surface

/**
 * Apartados de una pestaña cuando son más de los que caben en un
 * `ControlSegmentado` (Club tiene cinco): pastillas que se deslizan, sin
 * cortar los nombres en ningún idioma. La elegida se trae sola a la vista.
 */
@Composable
fun SelectorPildoras(
    opciones: List<String>,
    seleccion: Int,
    onCambio: (Int) -> Unit,
    modifier: Modifier = Modifier,
) {
    val lista = rememberLazyListState()
    LaunchedEffect(seleccion) { lista.animateScrollToItem((seleccion - 1).coerceAtLeast(0)) }
    LazyRow(
        state = lista,
        modifier = modifier,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        contentPadding = PaddingValues(horizontal = 20.dp),
    ) {
        itemsIndexed(opciones) { i, texto ->
            val activa = i == seleccion
            val fondo by animateColorAsState(if (activa) Accent else Surface, label = "pildora")
            Box(
                Modifier.height(48.dp)
                    .semantics { selected = activa; role = Role.Tab }
                    .premiumClickable { if (!activa) onCambio(i) }
                    .padding(vertical = 5.dp)
                    .clip(CircleShape)
                    .background(fondo)
                    .border(1.dp, if (activa) Accent else Border, CircleShape)
                    .padding(horizontal = 16.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(texto, color = if (activa) OnAccent else Foreground, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
            }
        }
    }
}
