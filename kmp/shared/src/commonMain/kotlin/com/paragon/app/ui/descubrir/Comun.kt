package com.paragon.app.ui.descubrir

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.paragon.app.data.Carga
import com.paragon.app.ui.common.EsqueletoLista
import com.paragon.app.ui.common.huecoBarra
import com.paragon.app.ui.theme.Accent
import com.paragon.app.ui.theme.Foreground
import com.paragon.app.ui.theme.OnAccent
import com.paragon.shared.i18n.T
import com.paragon.shared.i18n.Textos

/**
 * Lo común de Descubrir, Noticias y eSports: enseña lo guardado al momento,
 * refresca detrás, deja tirar para actualizar y, si falla sin nada que
 * enseñar, lo dice con «Reintentar».
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun <D> ListaRemota(
    guardado: D?,
    pedir: suspend () -> Carga<D>,
    contenido: LazyListScope.(D) -> Unit,
) {
    var datos by remember { mutableStateOf(guardado) }
    var error by remember { mutableStateOf<String?>(null) }
    var refrescando by remember { mutableStateOf(false) }
    var intento by remember { mutableIntStateOf(0) }
    LaunchedEffect(intento) {
        when (val r = pedir()) {
            is Carga.Ok -> { datos = r.datos; error = null }
            is Carga.Error -> error = r.mensaje
        }
        refrescando = false
    }
    val actuales = datos
    PullToRefreshBox(isRefreshing = refrescando, onRefresh = { refrescando = true; intento++ }, modifier = Modifier.fillMaxSize()) {
        when {
            actuales != null -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(top = 8.dp, bottom = 32.dp + huecoBarra())) { contenido(actuales) }
            error != null -> Column(
                Modifier.fillMaxSize().padding(horizontal = 32.dp).padding(bottom = huecoBarra()),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                Text(error.orEmpty(), color = Foreground, fontSize = 16.sp, lineHeight = 22.sp, textAlign = TextAlign.Center)
                Button(onClick = { error = null; intento++ }, colors = ButtonDefaults.buttonColors(containerColor = Accent, contentColor = OnAccent), modifier = Modifier.padding(top = 16.dp)) {
                    Text(Textos.t(T.comun_reintentar), fontWeight = FontWeight.Bold)
                }
            }
            else -> Box(Modifier.fillMaxSize()) { EsqueletoLista() }
        }
    }
}

@Composable
internal fun Titulo(texto: String) {
    Text(texto, color = Foreground, fontSize = 22.sp, lineHeight = 26.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 20.dp).padding(top = 24.dp, bottom = 12.dp))
}
