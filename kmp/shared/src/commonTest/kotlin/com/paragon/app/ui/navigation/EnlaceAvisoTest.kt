package com.paragon.app.ui.navigation

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class EnlaceAvisoTest {
    @Test
    fun juegosYSesiones() {
        assertEquals("game/psn:NPWR1_00", rutaAppDeAviso("/juego/psn%3ANPWR1_00", "yo"))
        assertEquals("session/s1", rutaAppDeAviso("/sesiones/s1", "yo"))
        assertEquals(Screen.Sessions.route, rutaAppDeAviso("/sesiones", "yo"))
    }

    @Test
    fun elPlatinoPropioAbreTuFichaYElDeOtroLaSuya() {
        assertEquals("game/steam:10", rutaAppDeAviso("/u/Yo/steam:10", "yo"))
        assertEquals("game/steam:10?de=ana", rutaAppDeAviso("/u/ana/steam:10", "yo"))
        assertEquals("user/ana", rutaAppDeAviso("/u/@ana", "yo"))
    }

    @Test
    fun loSocialVaASuApartadoDelClub() {
        assertEquals("club?seccion=AMIGOS", rutaAppDeAviso("/amigos", null))
        assertEquals("club?seccion=LIGAS", rutaAppDeAviso("/ligas/abc", null))
        assertEquals("club?seccion=CLAN", rutaAppDeAviso("https://www.paragontrophies.com/clanes/pgn?x=1", null))
    }

    @Test
    fun cuentaQueNoSePuedeLeerVaACuentasVinculadas() {
        assertEquals(Screen.LinkedAccounts.route, rutaAppDeAviso("/vincular?plataforma=steam", "yo"))
        assertEquals(Screen.LinkedAccounts.route, rutaAppDeAviso("/ajustes/plataformas", "yo"))
        assertEquals(Screen.Apariencia.route, rutaAppDeAviso("/ajustes/apariencia", "yo"))
        assertEquals(Screen.Settings.route, rutaAppDeAviso("/ajustes", "yo"))
        assertEquals(Screen.Preguntar.route, rutaAppDeAviso("/preguntar", "yo"))
    }

    @Test
    fun enlacesDeLaWebYAccesosDirectos() {
        assertEquals("focus", rutaAppDeAviso("https://www.paragontrophies.com/enfoque", "yo"))
        assertEquals("compare?handle=ana", rutaAppDeAviso("/comparar/@ana", "yo"))
        assertEquals(Screen.Library.routeFor(), rutaAppDeAviso("/biblioteca", "yo"))
        assertEquals(Screen.Stats.route, rutaAppDeAviso("/estadisticas", "yo"))
        assertEquals(Screen.PreferenciasAvisos.route, rutaAppDeAviso("/ajustes/avisos", "yo"))
    }

    @Test
    fun loDeDescubrirVaALaPestanaJuegos() {
        assertEquals("library?seccion=JUGAR", rutaAppDeAviso("/descubrir", "yo"))
        assertEquals("library?seccion=NOTICIAS", rutaAppDeAviso("https://www.paragontrophies.com/noticias", "yo"))
        assertEquals("library?seccion=ESPORTS", rutaAppDeAviso("/esports", "yo"))
        assertEquals("vitrina", rutaAppDeAviso("/vitrina", "yo"))
    }

    @Test
    fun sinPantallaEquivalenteSeQuedaEnInicio() {
        assertNull(rutaAppDeAviso("/", "yo"))
        assertNull(rutaAppDeAviso("/temporada", "yo"))
        assertNull(rutaAppDeAviso("", "yo"))
    }
}
