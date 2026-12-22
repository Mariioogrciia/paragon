package com.paragon.app.ui.panel

import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.systemBars
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material3.TextButton
import com.paragon.app.data.SettingsRepository
import com.paragon.app.ui.settings.LinkedAccountsScreen
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import com.paragon.shared.recursos.Res
import com.paragon.shared.recursos.ic_discord
import com.paragon.shared.recursos.ic_google
import org.jetbrains.compose.resources.DrawableResource
import org.jetbrains.compose.resources.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.paragon.shared.i18n.T
import com.paragon.shared.i18n.Textos
import com.paragon.app.data.ChooseHandleResult
import com.paragon.app.data.PanelRepository
import com.paragon.app.data.PanelResult
import com.paragon.app.data.auth.TokenStore
import com.paragon.app.data.theme.ThemeStore
import com.paragon.app.ui.main.MainScreen
import com.paragon.app.ui.theme.Accent
import com.paragon.app.ui.theme.textoSobre
import com.paragon.app.ui.theme.Background
import com.paragon.app.ui.theme.Border
import com.paragon.app.ui.theme.Bronze
import com.paragon.app.ui.theme.Danger
import com.paragon.app.ui.theme.Foreground
import com.paragon.app.ui.theme.Gold
import com.paragon.app.ui.theme.Muted
import com.paragon.app.ui.theme.Platinum
import com.paragon.app.ui.theme.Silver
import com.paragon.app.ui.theme.Surface as SurfaceColor
import kotlinx.coroutines.launch

import com.paragon.app.ui.theme.MarcaGoogle
import com.paragon.app.ui.theme.MarcaDiscord
import com.paragon.app.ui.theme.radio
import com.paragon.app.ui.theme.OnAccent

/**
 * Puerta de entrada real antes de `MainScreen` (el NavHost + BottomBar de
 * Gemini, en ui/main): decide entre "pide login", "cargando" y "no hay
 * red", contra /api/mobile/panel de verdad. Separado del NavHost a
 * propósito — esto solo necesita saber SI hay sesión, no qué pantalla se ve
 * dentro.
 *
 * `current.profile`/`current.stats` (perfil + stats reales) bajan a
 * MainScreen → PanelScreen.
 */
@Composable
fun AppRoot(
    tokenStore: TokenStore,
    themeStore: ThemeStore,
    database: com.paragon.app.data.local.ParagonDatabase,
    refreshKey: Int = 0,
    onLoginRequested: (provider: String) -> Unit = {},
    /** Cerrar sesión: lo propio de cada plataforma (cachés, push, reiniciar la app). */
    onLogout: () -> Unit = {},
    /** Lo que va con la sesión lista en vez de `MainScreen`: en iPhone, las pestañas de SwiftUI. */
    dentro: (@Composable (PanelResult.Ok) -> Unit)? = null,
) {
    val panelDao = remember(database) { database.panelDao() }
    val repository = remember(tokenStore, panelDao) { PanelRepository(tokenStore, panelDao) }
    var result by remember { mutableStateOf<PanelResult?>(null) }
    val retryCounter = remember { mutableIntStateOf(0) }

    LaunchedEffect(refreshKey, retryCounter.value) {
        result = null
        result = repository.getPanel()
    }

    when (val current = result) {
        null -> LoadingGate()
        is PanelResult.NeedsLogin -> LoginGate(onLogin = onLoginRequested)
        is PanelResult.NeedsOnboarding -> OnboardingGate(
            repository = repository,
            onDone = { retryCounter.value += 1 },
        )
        is PanelResult.Error -> ErrorGate(
            message = current.message,
            onRetry = { retryCounter.value += 1 },
        )
        is PanelResult.Ok -> {
            // Segundo paso del alta (el equivalente nativo de /bienvenida en
            // la web): sin ningún juego todavía, el panel sale vacío y sin
            // pista de qué hacer. Se enseña la pantalla de cuentas vinculadas
            // antes, una vez — "Saltar" se recuerda en este móvil. Con caché
            // offline no: sin red no se puede vincular nada.
            val contexto = com.paragon.shared.contextoPlataforma()
            val prefs = remember { com.paragon.shared.ajustesLocales(contexto, PREFS_ONBOARDING) }
            var saltado by remember { mutableStateOf(prefs.getBoolean(CLAVE_VINCULAR_SALTADO, false)) }
            if (current.stats.games == 0 && !current.fromCache && !saltado) {
                VincularCuentaGate(
                    tokenStore = tokenStore,
                    onListo = { retryCounter.value += 1 },
                    onSaltar = {
                        prefs.putBoolean(CLAVE_VINCULAR_SALTADO, true)
                        saltado = true
                    },
                )
            } else if (dentro != null) {
                dentro(current)
            } else {
                MainScreen(tokenStore, themeStore, current.profile, current.stats, current.racha, current.fromCache, database, onLogout)
            }
        }
    }
}

private const val PREFS_ONBOARDING = "paragon_onboarding"
private const val CLAVE_VINCULAR_SALTADO = "vincular_saltado"

/**
 * "Último paso: vincula tu cuenta" — reutiliza LinkedAccountsScreen tal
 * cual (la misma que Ajustes → Cuentas vinculadas) con una cabecera que
 * explica el paso y dos salidas: recargar el panel ya con la cuenta, o
 * saltarlo.
 */
@Composable
private fun VincularCuentaGate(tokenStore: TokenStore, onListo: () -> Unit, onSaltar: () -> Unit) {
    val settingsRepository = remember(tokenStore) { SettingsRepository(tokenStore) }
    Column(modifier = Modifier.fillMaxSize().background(Background).statusBarsPadding()) {
        Column(modifier = Modifier.fillMaxWidth().padding(horizontal = 24.dp, vertical = 16.dp)) {
            Text(
                text = Textos.t(T.alta_ultimo_paso),
                color = Foreground,
                fontSize = 22.sp,
                fontWeight = FontWeight.Bold,
            )
            Text(
                text = Textos.t(T.alta_ultimo_paso_sub),
                color = Muted,
                fontSize = 13.sp,
                modifier = Modifier.padding(top = 6.dp),
            )
            Row(modifier = Modifier.padding(top = 14.dp)) {
                Button(
                    onClick = onListo,
                    colors = ButtonDefaults.buttonColors(containerColor = Accent),
                ) {
                    Text(Textos.t(T.alta_ya_vinculado))
                }
                Spacer(modifier = Modifier.width(12.dp))
                TextButton(onClick = onSaltar) {
                    Text(Textos.t(T.alta_saltar), color = Muted)
                }
            }
        }
        Box(modifier = Modifier.weight(1f)) {
            LinkedAccountsScreen(repository = settingsRepository, onBack = onSaltar)
        }
    }
}

@Composable
private fun LoadingGate() {
    Box(
        modifier = Modifier.fillMaxSize().background(Background),
        contentAlignment = Alignment.Center,
    ) {
        CircularProgressIndicator(color = Accent)
    }
}


/**
 * Un botón por proveedor — cada uno abre la Custom Tab directa a
 * /movil/entrar/{provider} (ver ese route en el proyecto Next.js), que va
 * derecho a la pantalla real de Google/Discord sin pasar por ninguna
 * página web de Paragon de por medio. Mismo diseño de tarjeta con icono de
 * marca que los botones de src/app/entrar/page.tsx (la web) — logos reales
 * como vector drawable (`ic_google`/`ic_discord`, mismos paths SVG),
 * no un icono genérico.
 */
/**
 * Antes era texto suelto flotando en el centro de una pantalla vacía — se
 * añade la misma idea que el panel oscuro de `src/app/entrar/page.tsx` (la
 * web): degradado de acento, la marca en una insignia propia, y una fila de
 * cifras de trofeo puramente decorativas (mismos números/colores que la
 * web) para que la primera pantalla que ve alguien ya transmita de qué va
 * la app, no solo dos botones.
 */
@Composable
private fun LoginGate(onLogin: (provider: String) -> Unit) {
    // Diseño v3 (9 nov 2026, propuesta A elegida): un muro inclinado de
    // carátulas reales que se desliza despacio (MuroCaratulas.kt) y, abajo,
    // la marca, el titular y los botones en la zona del pulgar.
    val titular = Textos.t(T.login_titular)
    // "Todos tus trofeos. / Un solo sitio." → la segunda frase en el color de acento.
    // En textos.json van separadas por un salto de línea; antes se buscaba ". " y
    // nunca se encontraba, así que todo salía del mismo color (capturas del 9 nov).
    val corte = (titular.indexOf('\n').takeIf { it > 0 } ?: titular.indexOf(". ").takeIf { it > 0 }?.plus(1))?.plus(1)
    Box(Modifier.fillMaxSize().background(Background)) {
        MuroCaratulas(Modifier.fillMaxWidth().fillMaxHeight(0.74f))
        Box(
            Modifier.fillMaxSize().background(
                Brush.verticalGradient(
                    0f to Background.copy(alpha = 0.15f),
                    0.4f to Background.copy(alpha = 0.6f),
                    0.66f to Background,
                ),
            ),
        )
        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .windowInsetsPadding(WindowInsets.systemBars)
                .padding(horizontal = 24.dp),
        ) {
            com.paragon.app.ui.common.ParagonMark(modifier = Modifier.size(48.dp))
            Text(
                text = buildAnnotatedString {
                    if (corte == null) {
                        append(titular)
                    } else {
                        append(titular.substring(0, corte).trimEnd())
                        append("\n")
                        withStyle(SpanStyle(color = Accent)) { append(titular.substring(corte)) }
                    }
                },
                color = Foreground,
                fontSize = 36.sp,
                lineHeight = 39.sp,
                fontWeight = FontWeight.ExtraBold,
                letterSpacing = (-0.5).sp,
                modifier = Modifier.padding(top = 16.dp),
            )
            Text(
                text = Textos.t(T.login_subtitulo),
                color = Muted,
                fontSize = 15.sp,
                lineHeight = 22.sp,
                modifier = Modifier.padding(top = 12.dp, bottom = 24.dp),
            )
            ProviderButton(
                label = Textos.t(T.login_google),
                iconRes = Res.drawable.ic_google,
                fondo = Color.White,
                texto = textoSobre(Color.White),
                onClick = { onLogin("google") },
            )
            Spacer(Modifier.height(10.dp))
            ProviderButton(
                label = Textos.t(T.login_discord),
                iconRes = Res.drawable.ic_discord,
                fondo = MarcaDiscord,
                texto = Color.White,
                tintarIcono = true,
                onClick = { onLogin("discord") },
            )
            Text(
                text = Textos.t(T.login_sin_contrasenas),
                color = Muted,
                fontSize = 12.sp,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth().padding(top = 16.dp, bottom = 16.dp),
            )
        }
    }
}

/**
 * Paso 1 del alta (ver POST /api/mobile/profile/handle): sin esto, un login
 * nuevo por Google/Discord se quedaba mirando "El servidor respondió con un
 * error (409)" con un botón "Reintentar" que repite la misma petición para
 * siempre — el 409 es real y esperado (perfil sin `handle` todavía), no un
 * fallo de red, y nunca se arregla solo.
 */
@Composable
private fun OnboardingGate(repository: PanelRepository, onDone: () -> Unit) {
    var handle by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var loading by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    fun submit() {
        if (loading) return
        error = null
        loading = true
        scope.launch {
            when (val res = repository.chooseHandle(handle.trim().lowercase())) {
                is ChooseHandleResult.Ok -> onDone()
                is ChooseHandleResult.Error -> {
                    error = res.message
                    loading = false
                }
            }
        }
    }

    Box(
        modifier = Modifier.fillMaxSize().background(Background).padding(24.dp),
        contentAlignment = Alignment.Center,
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text(
                text = Textos.t(T.alta_handle),
                color = Foreground,
                fontSize = 24.sp,
                fontWeight = FontWeight.Bold,
                textAlign = TextAlign.Center,
            )
            Text(
                text = Textos.t(T.alta_handle_sub),
                color = Muted,
                fontSize = 13.sp,
                textAlign = TextAlign.Center,
                modifier = Modifier.padding(top = 8.dp, bottom = 24.dp),
            )

            Surface(
                shape = RoundedCornerShape(radio(14)),
                color = SurfaceColor,
                border = BorderStroke(1.dp, if (error != null) Danger else Border),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(start = 16.dp)) {
                    Text(text = "@", color = Muted, fontSize = 15.sp, fontWeight = FontWeight.Bold)
                    TextField(
                        value = handle,
                        onValueChange = { handle = it.filter { c -> c.isLetterOrDigit() || c == '_' }.take(20) },
                        placeholder = { Text("mario_gg", color = Muted) },
                        singleLine = true,
                        enabled = !loading,
                        colors = TextFieldDefaults.colors(
                            focusedContainerColor = Color.Transparent,
                            unfocusedContainerColor = Color.Transparent,
                            focusedIndicatorColor = Color.Transparent,
                            unfocusedIndicatorColor = Color.Transparent,
                            focusedTextColor = Foreground,
                            unfocusedTextColor = Foreground,
                        ),
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }

            if (error != null) {
                Text(
                    text = error ?: "",
                    color = Danger,
                    fontSize = 12.sp,
                    modifier = Modifier.padding(top = 8.dp),
                )
            }

            Button(
                onClick = { submit() },
                enabled = handle.trim().length >= 3 && !loading,
                colors = ButtonDefaults.buttonColors(containerColor = Accent),
                modifier = Modifier.fillMaxWidth().padding(top = 20.dp),
            ) {
                if (loading) {
                    CircularProgressIndicator(color = OnAccent, modifier = Modifier.size(18.dp))
                } else {
                    Text(Textos.t(T.comun_continuar))
                }
            }

            Text(
                text = Textos.t(T.alta_handle_reglas),
                color = Muted,
                fontSize = 11.sp,
                textAlign = TextAlign.Center,
                modifier = Modifier.padding(top = 16.dp),
            )
        }
    }
}

/** Botón de "Continuar con…": a lo ancho, 54 dp, con el color de la marca (Google en blanco, Discord en su morado). */
@Composable
private fun ProviderButton(
    label: String,
    iconRes: DrawableResource,
    fondo: Color,
    texto: Color,
    tintarIcono: Boolean = false,
    onClick: () -> Unit,
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(radio(16)),
        color = fondo,
        modifier = Modifier.fillMaxWidth().height(54.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxSize().padding(horizontal = 18.dp),
            horizontalArrangement = androidx.compose.foundation.layout.Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(
                painter = painterResource(iconRes),
                contentDescription = null,
                // Google lleva sus 4 colores; Discord, en blanco sobre su morado.
                tint = if (tintarIcono) texto else Color.Unspecified,
                modifier = Modifier.size(20.dp),
            )
            Spacer(Modifier.width(10.dp))
            Text(text = label, color = texto, fontSize = 16.sp, fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
private fun ErrorGate(message: String, onRetry: () -> Unit) {
    Box(
        modifier = Modifier.fillMaxSize().background(Background).padding(24.dp),
        contentAlignment = Alignment.Center,
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(text = message, color = Foreground, fontSize = 14.sp)
            Button(
                onClick = onRetry,
                modifier = Modifier.padding(top = 16.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Accent),
            ) {
                Text(Textos.t(T.comun_reintentar))
            }
        }
    }
}
