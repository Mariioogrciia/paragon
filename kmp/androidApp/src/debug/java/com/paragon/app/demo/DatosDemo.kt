package com.paragon.app.demo

/**
 * Respuestas de ejemplo del modo demo (ver ModoDemo.kt). Datos inventados
 * pero con la forma exacta de la API real; carátulas del CDN público de
 * Steam para que las tarjetas se vean como en uso de verdad.
 */
object DatosDemo {
    /** Ver la celebración de un platino al abrir (ModoDemo.kt lo enciende). */
    var celebrar = false

    private fun portada(appId: Int) = "https://cdn.cloudflare.steamstatic.com/steam/apps/$appId/library_600x900.jpg"

    private data class J(val id: String, val plat: String, val titulo: String, val app: Int, val pct: Int, val def: Int, val gan: Int, val horas: Int?)

    private val juegos = listOf(
        J("psn-elden", "psn", "Elden Ring", 1245620, 92, 42, 39, 214),
        J("steam-1145360", "steam", "Hades", 1145360, 100, 49, 49, 96),
        J("psn-gow", "psn", "God of War Ragnarök", 1593500, 81, 36, 29, 61),
        J("steam-367520", "steam", "Hollow Knight", 367520, 74, 63, 47, 58),
        J("xbox-bg3", "xbox", "Baldur's Gate 3", 1086940, 38, 54, 21, 120),
        J("steam-504230", "steam", "Celeste", 504230, 100, 32, 32, 41),
        J("psn-spidey", "psn", "Marvel's Spider-Man 2", 1817070, 95, 42, 40, 37),
        J("steam-814380", "steam", "Sekiro: Shadows Die Twice", 814380, 12, 34, 4, 9),
        J("epic-cyber", "epic", "Cyberpunk 2077", 1091500, 55, 57, 31, null),
        J("steam-413150", "steam", "Stardew Valley", 413150, 0, 40, 0, 0),
    )

    private fun tarjeta(j: J) =
        """{"id":"${j.id}","title":"${j.titulo}","coverUrl":"${portada(j.app)}","earnedTrophies":${j.gan},"totalTrophies":${j.def},"percent":${j.pct}}"""

    private fun biblioteca(j: J, i: Int) =
        """{"id":"${j.id}","platform":"${j.plat}","title":"${j.titulo}","deviceLabel":"PS5","iconUrl":"${portada(j.app)}","progressPercent":${j.pct},"definedTotal":${j.def},"earnedTotal":${j.gan},"defined":{"bronze":${j.def - 9},"silver":6,"gold":2,"platinum":1},"earned":{"bronze":${maxOf(0, j.gan - 7)},"silver":${minOf(5, j.gan)},"gold":${if (j.gan > 20) 2 else 0},"platinum":${if (j.pct == 100) 1 else 0}},"isWishlist":false,"isPinned":${i == 0},"lastPlayedAt":"2026-10-0${1 + i % 3}T20:00:00.000Z","playtimeMinutes":${j.horas?.times(60) ?: "null"}}"""

    private val trofeos = listOf(
        Triple("Elden Lord", "platinum", 6.1), Triple("Señor de la llama", "gold", 11.4), Triple("Maestro de las artes marciales", "gold", 18.4),
        Triple("Leyenda del Ceniciento", "silver", 24.0), Triple("Primera Sangre", "bronze", 88.2), Triple("Arma legendaria", "silver", 31.7),
        Triple("Hechizo legendario", "bronze", 29.9), Triple("Cenizas legendarias", "bronze", 35.2),
    )

    /** Un mes de trofeos (Ritmo, perfil de otra persona); `escala` para que el tuyo y el suyo no sean iguales. */
    private fun mes(escala: Double = 1.0): String {
        val dias = (1..8).joinToString(",") { d -> """{"dia":"2026-11-0$d","total":${((d * 7 % 11) * escala).toInt()}}""" }
        val porJuego = juegos.take(3).mapIndexed { i, j -> """{"gameId":"${j.id}","juego":"${j.titulo}","iconUrl":"${portada(j.app)}","total":${((12 - i * 4) * escala).toInt()}}""" }.joinToString(",")
        val lista = trofeos.take(4).mapIndexed { i, (n, g, r) -> """{"gameId":"${juegos[i].id}","juego":"${juegos[i].titulo}","trophyId":"t$i","nombre":"$n","detalle":"","grade":"$g","iconUrl":null,"earnedAt":"2026-11-0${7 - i}T20:00:00.000Z","rarityPercent":$r}""" }.joinToString(",")
        return """{"mes":"2026-11","total":${(42 * escala).toInt()},"porDia":[$dias],"porJuego":[$porJuego],"trofeos":[$lista]}"""
    }

    private fun perfil(handle: String): String {
        val yo = handle == "lagrena"
        val nombre = when (handle) { "nerea" -> "Nerea"; "iker" -> "Iker"; else -> "La Greña" }
        val meses = (1..11).joinToString(",") { m -> """{"mes":"2026-${m.toString().padStart(2, '0')}","total":${(m * 37) % 140 + 20},"platinos":${m % 3}}""" }
        val ultimos = trofeos.take(4).mapIndexed { i, (n, g, r) -> """{"gameId":"${juegos[i].id}","juego":"${juegos[i].titulo}","trophyId":"t$i","nombre":"$n","detalle":"","grade":"$g","iconUrl":null,"earnedAt":"2026-11-0${7 - i}T20:00:00.000Z","rarityPercent":$r}""" }.joinToString(",")
        val recientes = juegos.take(5).joinToString(",") { """{"id":"${it.id}","title":"${it.titulo}","coverUrl":"${portada(it.app)}","percent":${it.pct}}""" }
        return """{"userId":"u-$handle","name":"$nombre","handle":"$handle","image":null,"level":51,"platinos":112,"trofeos":5120,"juegos":240,"oros":402,"platas":1180,"bronces":3426,"completadoMedio":71,"horas":3480,
            "accounts":[{"platform":"psn","username":"${handle}_ps"},{"platform":"steam","username":"$nombre"}],"recentGames":[$recientes],
            "amistad":"${if (yo) "yo" else "amigos"}","racha":{"actual":12,"mejor":40,"diasActivos":210},"esteAnio":980,"mejorMes":{"mes":"marzo de 2026","total":160},
            "porMes":[$meses],"clan":{"tag":"ALBA","name":"Cazadores del Alba","logoUrl":null},"ultimosTrofeos":[$ultimos],
            "seguir":{"sigo":${!yo},"seguidores":12,"siguiendo":4},"apoyo":${handle == "nerea"},"estado":"A por los 150 platinos","titulo":"Cazadora de leyendas"}"""
    }

    private fun sesion(i: Int): String {
        val j = juegos[i]
        return """{"id":"s$i","trofeo":"${trofeos[2 + i].first}","trofeoInfo":{"trophyId":"t${2 + i}","iconUrl":null,"grade":"${trofeos[2 + i].second}","detail":"Gana 10 partidas online."},"descripcion":"Cooperativo tranquilo, con micro.","fechaHora":"2026-11-${(9 + i).toString().padStart(2, '0')}T20:00:00.000Z","plazasTotales":4,"ocupadas":${2 + i},"libres":${2 - i},"cancelada":false,
            "juego":{"id":"${j.id}","titulo":"${j.titulo}","iconUrl":"${portada(j.app)}","platform":"${j.plat}","deviceLabel":"PS5"},
            "anfitrion":{"userId":"u2","handle":"nerea","name":"Nerea","image":null},"participantes":[{"userId":"u3","handle":"iker","name":"Iker","image":null}],"soyAnfitrion":false,"estoyApuntado":${i == 0}}"""
    }

    private fun sesiones() = """{"sesiones":[${sesion(0)},${sesion(1)}],"juegos":[${juegos.filter { it.pct < 100 }.take(4).joinToString(",") { """{"id":"${it.id}","titulo":"${it.titulo}","platform":"${it.plat}","deviceLabel":"PS5","progreso":${it.pct}}""" }}]}"""

    /** «A un paso del platino» del panel (lib/platinables.ts): lo más cerca y lo que juegas ahora. */
    /** «Reanuda tus cazas» (12 nov 2026): tres juegos elegidos para platinar. */
    private fun cazasDemo(): String {
        fun fila(j: J, dias: Int?, horas: Int?) =
            """{"id":"${j.id}","title":"${j.titulo}","coverUrl":"${portada(j.app)}","percent":${j.pct},"faltan":${j.def - j.gan},"tienePlatino":${j.plat == "psn"},"sinEmpezar":${j.gan == 0},"diasDesdeJugado":${dias ?: "null"},"horasRestantes":${horas ?: "null"}}"""
        return "[" + listOf(fila(juegos[6], 2, 3), fila(juegos[0], 0, 12), fila(juegos[3], 30, 21)).joinToString(",") + "]"
    }

    private fun platinablesDemo(): String {
        fun fila(j: J, dias: Int?, horas: Int?, extra: String = "") =
            """{"id":"${j.id}","title":"${j.titulo}","coverUrl":"${portada(j.app)}","percent":${j.pct},"faltan":${j.def - j.gan},"tienePlatino":${j.plat == "psn"},"sinEmpezar":${j.gan == 0},"diasDesdeJugado":${dias ?: "null"},"horasRestantes":${horas ?: "null"},"dispositivos":["${if (j.plat == "psn") "PS5" else if (j.plat == "xbox") "XBOX SERIES" else "PC"}"]$extra}"""
        val cerca = listOf(
            fila(juegos[6], 2, 3, ""","perdibles":1,"amigos":[{"nombre":"Nerea","percent":88}],"caza":true"""),
            fila(juegos[0], 0, 12, ""","masRaroPendiente":0.8,"instalado":true,"caza":true"""),
            fila(juegos[2], 9, 8, ""","suscripcion":"ps_plus""""),
            fila(juegos[3], 30, 21),
            fila(juegos[8], 120, null),
        )
        val jugando = listOf(fila(juegos[0], 0, 12, ""","instalado":true"""), fila(juegos[6], 2, 3), fila(juegos[4], 4, 60))
        val faciles = listOf(fila(juegos[9], null, 6, ""","rarezaPlatino":41.2"""))
        val dobles = """[{"id":"psn-hades-ps5","titulo":"Hades","coverUrl":"${portada(1145360)}","consola":"PS5","platinadoEn":"PC","laTienes":null}]"""
        return """{"cerca":[${cerca.joinToString(",")}],"jugando":[${jugando.joinToString(",")}],"faciles":[${faciles.joinToString(",")}],"dobles":$dobles,"sugerenciaRetirar":{"dispositivo":"PS3","anios":3,"juegos":22}}"""
    }

    private const val RETIRADOS = """{"consolas":[{"dispositivo":"PS5","juegos":64,"retirado":false},{"dispositivo":"PS4","juegos":118,"retirado":false},{"dispositivo":"PC","juegos":40,"retirado":false},{"dispositivo":"PS3","juegos":22,"retirado":true},{"dispositivo":"PSVITA","juegos":9,"retirado":false}],"juegos":[{"id":"epic-cyber","titulo":"Cyberpunk 2077","iconUrl":null}]}"""

    /** Juegos de Descubrir: `extra` son los campos propios de cada lista. */
    private fun descubrir(id: Int, titulo: String, app: Int, fecha: String? = null, precision: String = "tbd", extra: String = "") =
        """{"igdbId":$id,"title":"$titulo","coverUrl":"${portada(app)}","genres":["Aventura","RPG"],"platforms":["PS5","PC","Xbox Series X|S"],"releaseDate":${fecha?.let { "\"$it\"" } ?: "null"},"releasePrecision":"$precision"$extra}"""

    private fun descubrirTodo(): String {
        val destacados = listOf(descubrir(1, "Clair Obscur: Expedition 33", 1903340, "2026-12-04T00:00:00.000Z", "day"), descubrir(2, "Hollow Knight: Silksong", 1030300, "2026-11-20T00:00:00.000Z", "day"), descubrir(3, "Kingdom Come: Deliverance II", 1771300, "2026-12-11T00:00:00.000Z", "day"))
        val tendencias = juegos.take(6).mapIndexed { i, j -> descubrir(10 + i, j.titulo, j.app, extra = ""","jugadores":${14 - i * 2 - i / 5 * 3}""") }
        val lanzamientos = listOf(descubrir(20, "Death Stranding 2", 1850570, "2027-01-15T00:00:00.000Z", "day"), descubrir(21, "Hades II", 1145350, "2027-02-01T00:00:00.000Z", "month"), descubrir(22, "Black Myth: Wukong", 2358720, "2027-04-01T00:00:00.000Z", "quarter"), descubrir(23, "Palworld", 1623730, "2027-01-01T00:00:00.000Z", "year"), descubrir(24, "Lies of P", 1627720))
        val joyas = juegos.drop(3).take(5).mapIndexed { i, j -> descubrir(30 + i, j.titulo, j.app, extra = ""","nota":${4.9 - i * 0.1}""") }
        return """{"destacados":[${destacados.joinToString(",")}],"tendencias":[${tendencias.joinToString(",")}],"lanzamientos":[${lanzamientos.joinToString(",")}],"joyas":[${joyas.joinToString(",")}],"deseados":[21]}"""
    }

    private fun noticia(id: Int, titulo: String, app: Int?, dia: Int, juego: String? = null) =
        """{"id":"n$id","title":"$titulo","url":"https://www.eurogamer.es/ejemplo-$id","fecha":"2026-12-${dia.toString().padStart(2, '0')}T10:30:00.000Z","resumen":"Texto de ejemplo: aquí va la entradilla de la noticia, con lo justo para saber si te interesa abrirla.","imagen":${app?.let { "\"https://cdn.cloudflare.steamstatic.com/steam/apps/$it/header.jpg\"" } ?: "null"},"juego":${juego?.let { "\"$it\"" } ?: "null"}}"""

    private fun partido(id: Int, juego: String, liga: String, a: String, b: String, pa: Int, pb: Int, fecha: String, directo: Boolean = false) =
        """{"id":"$id","juego":"$juego","liga":"$liga","torneo":null,"fecha":"$fecha","formato":"BO3","directo":${if (directo) "\"https://www.twitch.tv/valorant\"" else "null"},"local":{"nombre":"$a","siglas":null,"escudo":null,"puntos":$pa},"visitante":{"nombre":"$b","siglas":null,"escudo":null,"puntos":$pb}}"""

    fun respuesta(metodo: String, ruta: String): String? {
        if (metodo != "GET") return when {
            ruta.endsWith("/react") -> """{"reacted":true}"""
            ruta.endsWith("/view") -> """{"isNew":false}"""
            ruta == "api/mobile/platino-por-compartir" -> """{"success":true}"""
            ruta == "api/mobile/wishlist" -> """{"success":true}"""
            ruta.endsWith("/pin") -> """{"pinned":true}"""
            ruta.endsWith("/reserve") -> """{"reservado":true}"""
            ruta.endsWith("/resync") -> """{"nuevos":0}"""
            ruta == "api/mobile/appearance" -> null // POST: sin respuesta, se queda lo elegido en el teléfono
            ruta == "api/mobile/preguntar" -> """{"ok":true,"texto":"Con unas 6 horas, Hollow Knight es tu mejor apuesta: llevas el 74 % y los trofeos que faltan son de exploración. Si prefieres algo más corto, a Marvel's Spider-Man 2 solo le quedan 2 trofeos."}"""
            ruta.endsWith("/seguir") -> """{"sigo":${metodo == "POST"},"seguidores":${if (metodo == "POST") 13 else 12},"siguiendo":4}"""
            ruta.endsWith("/coleccionables") -> """{"nombres":["Grillo del bosque de Jogaku","Grillo del templo de Akashima","Grillo del río Kamiagata","Grillo de la cueva de Otsuna"],"marcados":[0,1,2],"total":4}"""
            ruta == "api/mobile/avisos/canales" -> """{"telegram":{"vinculado":true,"enlace":null},"correoSemanal":true}"""
            ruta == "api/mobile/retirados" -> RETIRADOS
            else -> """{"ok":true}"""
        }
        return when {
            // 8 nov 2026: lo que faltaba para recorrer todas las pantallas en el emulador (kmp/capturas).
            ruta == "api/mobile/stats/month" -> mes()
            ruta.startsWith("api/mobile/users/") && ruta.endsWith("/month") -> """{"mes":"2026-11","ellos":${mes()},"yo":${mes(0.7)}}"""
            ruta.startsWith("api/mobile/users/") && ruta.count { it == '/' } == 3 -> perfil(ruta.substringAfterLast('/'))
            ruta == "api/mobile/sessions" -> sesiones()
            ruta.startsWith("api/mobile/sessions/") -> sesion(0)
            ruta == "api/mobile/avisos" -> """{"avisos":[
                {"id":"v1","titulo":"🏆 ¡Platino!","texto":"Has conseguido el platino de **Hades**.","ruta":"/juego/steam-1145360","leido":false,"createdAt":"2026-11-07T21:10:00.000Z"},
                {"id":"v2","titulo":"Nerea te ha adelantado","texto":"Te ha pasado en la liga mensual por 25 puntos.","ruta":"/ligas","leido":false,"createdAt":"2026-11-07T18:00:00.000Z"},
                {"id":"v3","titulo":"Sesión mañana a las 21:00","texto":"Elden Ring · Cooperativo: te esperan 3 personas.","ruta":"/sesiones","leido":true,"createdAt":"2026-11-06T12:00:00.000Z"}
              ],"noLeidos":2}"""
            ruta == "api/mobile/avisos/preferencias" -> """{"categorias":[{"clave":"trofeos","activa":true},{"clave":"perdibles","activa":true},{"clave":"lanzamientos","activa":false},{"clave":"precios","activa":true},{"clave":"ligas","activa":true},{"clave":"social","activa":true},{"clave":"amigos","activa":true},{"clave":"resumen","activa":true}],"discord":{"vinculado":true,"activo":true}}"""
            ruta == "api/mobile/avisos/canales" -> """{"telegram":{"vinculado":false,"enlace":"https://t.me/ParagonBot?start=demo"},"correoSemanal":true}"""
            ruta == "api/mobile/evento" -> """{"mes":"2026-11","categoria":"aventura","diasRestantes":22,"ranking":[
                {"handle":"nerea","nombre":"Nerea","imagen":null,"puntos":640,"trofeos":21,"platinos":2,"soyYo":false},
                {"handle":"lagrena","nombre":"La Greña","imagen":null,"puntos":455,"trofeos":18,"platinos":1,"soyYo":true},
                {"handle":"iker","nombre":"Iker","imagen":null,"puntos":180,"trofeos":12,"platinos":0,"soyYo":false}
              ],"anterior":{"mes":"2026-10","categoria":"rpg","podio":[{"handle":"iker","nombre":"Iker","imagen":null,"puntos":910,"trofeos":40,"platinos":3,"soyYo":false}]}}"""
            ruta == "api/mobile/preguntar" -> """{"activo":true}"""
            ruta == "api/mobile/retirados" -> RETIRADOS
            ruta.endsWith("/coleccionables") -> """{"nombres":["Grillo del bosque de Jogaku","Grillo del templo de Akashima","Grillo del río Kamiagata","Grillo de la cueva de Otsuna"],"marcados":[0,2],"comunidad":[]}"""
            ruta == "api/mobile/panel" ->
                """{"profile":{"handle":"lagrena","name":"La Greña","level":42,"psnId":"lagrena_69","image":null},"stats":{"platinums":87,"trophies":4312,"games":214,"completionRate":68,"gold":341,"silver":812,"bronze":3072},"racha":{"actual":6,"mejor":23}}"""
            ruta == "api/mobile/panel/highlights" ->
                """{"nearPlatinum":[${juegos.filter { it.pct in 80..99 }.joinToString(",") { tarjeta(it) }}],"recent":[${juegos.take(5).joinToString(",") { tarjeta(it) }}],"nextTrophies":[""" +
                    trofeos.drop(1).take(4).mapIndexed { i, (n, g, r) -> """{"gameId":"psn-elden","gameTitle":"Elden Ring","trophyId":"t$i","trophyName":"$n","detail":"Derrota a un enemigo poderoso.","rarityPercent":$r,"gameProgress":92,"iconUrl":null,"grade":"$g"}""" }.joinToString(",") + "]," +
                    "\"platinables\":" + platinablesDemo() + "," +
                    "\"cazas\":" + cazasDemo() + ",\"maxCazas\":8," +
                    "\"latestTrophies\":[" + trofeos.take(5).mapIndexed { i, (n, g, r) -> """{"gameId":"${juegos[i].id}","gameTitle":"${juegos[i].titulo}","gameIconUrl":"${portada(juegos[i].app)}","trophyId":"t$i","trophyName":"$n","iconUrl":null,"grade":"$g","earnedAt":"2026-10-0${5 - i}T20:00:00.000Z","rarityPercent":$r}""" }.joinToString(",") + "]}"
            ruta == "api/mobile/descubrir" -> descubrirTodo()
            ruta.startsWith("api/mobile/descubrir/") ->
                """{"juego":${descubrir(1, "Clair Obscur: Expedition 33", 1903340, "2026-12-04T00:00:00.000Z", "day", ""","pegi":"18","resumen":"Texto de ejemplo: guía a los miembros de la Expedición 33 en su misión para destruir a la Peintresse y que no vuelva a pintar la muerte.","developer":"Sandfall Interactive","publisher":"Kepler Interactive"""")}}"""
            ruta == "api/mobile/noticias" -> """{"propias":[${noticia(1, "Elden Ring recibe un parche con cambios en los jefes finales", 1245620, 21, "Elden Ring")},${noticia(2, "Baldur's Gate 3 suma dos subclases nuevas", 1086940, 19, "Baldur's Gate 3")}],"ultimas":[${noticia(3, "Los juegos más esperados del primer trimestre", 1903340, 22)},${noticia(4, "Hades II sale de acceso anticipado", 1145350, 21)},${noticia(5, "Una noticia sin imagen para ver cómo queda", null, 20)},${noticia(6, "Palworld anuncia su mayor actualización", 1623730, 18)}]}"""
            ruta == "api/mobile/esports" -> """{"directo":[${partido(1, "VALORANT", "VCT EMEA", "KOI", "Fnatic", 1, 0, "2026-12-22T18:00:00.000Z", true)}],"proximos":[${partido(2, "League of Legends", "LEC", "G2 Esports", "Movistar KOI", 0, 0, "2026-12-23T17:00:00.000Z")},${partido(3, "Counter-Strike", "ESL Pro League", "Natus Vincere", "FaZe Clan", 0, 0, "2026-12-23T20:30:00.000Z")}],"resultados":[${partido(4, "VALORANT", "VCT EMEA", "Team Heretics", "Team Liquid", 2, 1, "2026-12-21T18:00:00.000Z")}]}"""
            // El platino de esta semana: enciende la celebración al abrir la app
            // si existe files/demo_celebracion (si no, taparía cada captura).
            ruta == "api/mobile/platino-por-compartir" ->
                if (celebrar) """{"pendiente":{"gameId":"steam-504230","titulo":"Celeste","coverUrl":"${portada(504230)}","earnedTotal":32,"definedTotal":32}}""" else """{"pendiente":null}"""
            ruta == "api/mobile/library" -> """{"games":[${juegos.mapIndexed { i, j -> biblioteca(j, i) }.joinToString(",")}]}"""
            ruta.startsWith("api/mobile/games/") && ruta.count { it == '/' } == 3 -> {
                val j = juegos.firstOrNull { ruta.endsWith(it.id) } ?: juegos[0]
                val lista = trofeos.mapIndexed { i, (n, g, r) ->
                    val ganado = i % 3 != 1
                    """{"id":"t$i","name":"$n","detail":"${if (i == 4) "Encuentra los 16 grillos cantores." else "Consigue algo memorable en ${j.titulo}."}","grade":"$g","earned":$ganado,"earnedAt":${if (ganado) "\"2026-0${1 + i}-1${i}T18:30:00.000Z\"" else "null"},"rarityPercent":$r,"iconUrl":null,"isMissable":${i == 7},"coleccionables":${if (i == 4) 16 else null},"manualProgress":${if (i == 4) "{\"current\":2,\"target\":16}" else "null"}}"""
                }.joinToString(",")
                val plan = if (j.pct == 100) "null" else """{"actual":"perdibles","faltan":3,"fases":[{"fase":"perdibles","total":1,"conseguidos":0,"pendientes":["t7"]},{"fase":"historia","total":3,"conseguidos":2,"pendientes":["t1"]},{"fase":"coleccionables","total":2,"conseguidos":1,"pendientes":["t4"]},{"fase":"limpieza","total":2,"conseguidos":2,"pendientes":[]}]}"""
                val rapidos = """[{"handle":"nerea","nombre":"Nerea","avatarUrl":null,"platform":"psn","duracionMs":${9L * 86_400_000 + 4L * 3_600_000}},{"handle":"iker","nombre":"Iker","avatarUrl":null,"platform":"psn","duracionMs":${14L * 86_400_000}},{"handle":"lagrena","nombre":"La Greña","avatarUrl":null,"platform":"psn","duracionMs":${21L * 86_400_000 + 7L * 3_600_000}}]"""
                """{"game":{"id":"${j.id}","platform":"${j.plat}","title":"${j.titulo}","iconUrl":"${portada(j.app)}","progressPercent":${j.pct},"definedTotal":${j.def},"earnedTotal":${j.gan},"isPinned":false,"notes":null,"playtimeMinutes":${j.horas?.times(60) ?: "null"},"trophies":[$lista]},"plan":$plan,"rapidos":$rapidos,"marcas":{"instalado":true,"ocultoPerfil":false,"fechaObjetivo":"2026-11-30"}}"""
            }
            // Comparar 1 a 1 (repaso de pantallas, 9 nov 2026: sin esto salía «No existe ese usuario»).
            ruta.startsWith("api/mobile/compare/") ->
                """{"resultado":"pierdo","me":{"name":"La Greña","avatarUrl":null,"level":42,"platinos":87,"trofeos":4312,"juegos":214},"them":{"name":"Nerea","avatarUrl":null,"level":51,"platinos":112,"trofeos":5120,"juegos":240},"sharedGames":[""" +
                    juegos.take(5).mapIndexed { i, j -> """{"id":"${j.id}","title":"${j.titulo}","iconUrl":"${portada(j.app)}","myPercent":${j.pct},"theirPercent":${listOf(100, 64, 88, 100, 35)[i]},"myHours":${j.horas ?: "null"},"theirHours":${listOf(120, 40, 66, 52, 18)[i]}}""" }.joinToString(",") + "]}"
            // Estadísticas dentro del juego (Steam, 9 nov 2026).
            ruta.startsWith("api/mobile/games/") && ruta.endsWith("/estadisticas") ->
                if (!ruta.contains("steam-")) """{"estadisticas":[]}"""
                else """{"estadisticas":[{"id":"runs","nombre":"Partidas","valor":214,"formato":"numero","texto":"214"},{"id":"escapes","nombre":"Huidas","valor":38,"formato":"numero","texto":"38"},{"id":"kills","nombre":"Enemigos derrotados","valor":18342,"formato":"numero","texto":"18.342"},{"id":"time_played","nombre":"Tiempo en el Inframundo","valor":345600,"formato":"tiempo","texto":"96 h"},{"id":"deaths","nombre":"Muertes","valor":176,"formato":"numero","texto":"176"},{"id":"best_time","nombre":"Mejor huida","valor":1122,"formato":"tiempo","texto":"19 min"},{"id":"boons","nombre":"Bendiciones elegidas","valor":2410,"formato":"numero","texto":"2410"},{"id":"heat","nombre":"Calor máximo","valor":32,"formato":"numero","texto":"32"}]}"""
            // Precios y "Platinos de oferta" (8 oct 2026), con datos reales de ese día.
            ruta.startsWith("api/mobile/games/") && ruta.endsWith("/precios") ->
                """{"precios":{"steamAppId":"1245620","precio":{"final":35.99,"inicial":59.99,"descuento":40},"ofertas":[{"tienda":"GreenManGaming","precio":31.49,"precioOriginal":59.99,"ahorro":48,"url":"https://www.cheapshark.com"}],"minimoHistoricoUsd":23.99,"alerta":null}}"""
            ruta == "api/mobile/price-alerts" ->
                """{"alertas":[{"steamAppId":"814380","gameId":"steam-814380","titulo":"Sekiro: Shadows Die Twice","precioObjetivo":25.0,"precio":{"final":23.99,"inicial":59.99,"descuento":60},"avisadoAt":"2026-10-07T10:00:00.000Z"},{"steamAppId":"1145360","gameId":"steam-1145360","titulo":"Hades","precioObjetivo":8.0,"precio":{"final":24.5,"inicial":24.5,"descuento":0},"avisadoAt":null}]}"""
            ruta == "api/mobile/platinos-oferta" ->
                """{"ofertas":[""" + listOf(
                    Triple(1170880 to "The Last Campfire", 1.47 to 14.79, Triple(22, 25.0, 3)),
                    Triple(390290 to "Bulb Boy", 0.89 to 8.99, Triple(12, 10.3, 4)),
                    Triple(304430 to "INSIDE", 2.29 to 22.99, Triple(14, 14.0, 4)),
                    Triple(1013310 to "Yoku's Island Express", 1.99 to 19.99, Triple(31, 6.9, 5)),
                ).joinToString(",") { (juego, precio, dif) ->
                    val (app, titulo) = juego
                    val (logros, raro, nivel) = dif
                    val color = if (nivel <= 3) "#6a9c56" else if (nivel == 4) "#8fa347" else "#b8a53a"
                    """{"steamAppId":"$app","titulo":"$titulo","caratula":"https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/$app/header.jpg","precio":{"final":${precio.first},"inicial":${precio.second},"descuento":90},"precioUsd":${precio.first},"ahorro":90,"logros":$logros,"logroMasRaro":$raro,"dificultad":{"nivel":$nivel,"etiqueta":"","color":"$color"},"horas":null,"gameId":null,"url":"https://store.steampowered.com/app/$app/"}"""
                } + "]}"
            ruta == "api/mobile/milestone" ->"""{"hito":null,"proximo":{"numero":25,"faltan":11}}"""
            ruta == "api/mobile/racha" ->
                """{"actual":6,"mejor":23,"diasActivos":148,"dias":[${(0 until 35).joinToString(",") { """{"dia":"2026-09-${"%02d".format(1 + it % 30)}","trofeos":${listOf(0, 2, 5, 0, 1, 8, 3)[it % 7]}}""" }}]}"""
            ruta == "api/mobile/feed" ->
                """{"items":[
                  {"id":"a1","type":"platinum","rating":null,"review":null,"createdAt":"2026-10-04T09:00:00.000Z","user":{"id":"u2","handle":"nerea","name":"Nerea","image":null},"game":{"id":"steam-1145360","title":"Hades","iconUrl":"${portada(1145360)}","deviceLabel":"PC"},"reactions":12,"reacted":true,"miReaccion":"fuego","comments":[{"activityId":"a1","body":"¡Enhorabuena! Ese Heat 32 es una locura","userName":"Iker","createdAt":"2026-10-04T09:30:00.000Z"}],"views":31},
                  {"id":"a2","type":"review","rating":9,"review":"La mejor campaña que he jugado este año. El tramo final te deja sin aliento.","createdAt":"2026-10-03T21:00:00.000Z","user":{"id":"u3","handle":"iker","name":"Iker","image":null},"game":{"id":"psn-gow","title":"God of War Ragnarök","iconUrl":"${portada(1593500)}","deviceLabel":"PS5"},"reactions":4,"reacted":false,"miReaccion":null,"comments":[],"views":18},
                  {"id":"a3","type":"status","rating":null,"review":"Esta semana voy a por el platino de Sekiro. Deseadme suerte con el Monje Corrupto.","createdAt":"2026-10-02T18:00:00.000Z","user":{"id":"u1","handle":"lagrena","name":"La Greña","image":null},"game":null,"reactions":7,"reacted":false,"miReaccion":null,"comments":[],"views":25}
                ]}"""
            ruta == "api/mobile/social" ->
                """{"amigos":[
                  {"userId":"u2","name":"Nerea","handle":"nerea","avatarUrl":null,"trophyLevel":51,"platinos":112,"trofeos":5120,"juegos":240,"completadoMedio":71,"accounts":[{"platform":"psn","username":"nerea_ps"},{"platform":"steam","username":"Nerea"}]},
                  {"userId":"u3","name":"Iker","handle":"iker","avatarUrl":null,"trophyLevel":33,"platinos":54,"trofeos":2981,"juegos":163,"completadoMedio":59,"accounts":[{"platform":"xbox","username":"IkerGT"}]}
                ],"liga":[
                  {"userId":"u2","handle":"nerea","name":"Nerea","image":null,"points":1840},
                  {"userId":"u1","handle":"lagrena","name":"La Greña","image":null,"points":1615},
                  {"userId":"u3","handle":"iker","name":"Iker","image":null,"points":990}
                ]}"""
            ruta == "api/mobile/leagues" -> """{"leagues":[{"id":"l1","name":"Los de siempre","ownerId":"u1","memberCount":4,"endsAt":"2026-12-31T23:59:59.000Z"},{"id":"l2","name":"Para el finde","ownerId":"u2","memberCount":3,"endsAt":null}]}"""
            ruta == "api/mobile/leagues/invites" -> """{"invites":[{"id":"l3","name":"Otra liga","ownerId":"u3","ownerName":"Iker"}]}"""
            ruta == "api/mobile/clans" -> """{"clans":[{"id":"c1","name":"Cazadores del Alba","tag":"ALBA","description":"Platinos al amanecer.","memberCount":12,"emblema":"emblema:1:hexagono:llama:1:9"},{"id":"c2","name":"Fontaneros","tag":"FONT","description":"De Mario y poco más.","memberCount":5,"emblema":"emblema:1:circulo:mando:0:9"}],"myClan":{"tag":"ALBA","name":"Cazadores del Alba","role":"owner","emblema":"emblema:1:hexagono:llama:1:9"}}"""
            ruta == "api/mobile/clans/invites" -> """{"invites":[]}"""
            ruta == "api/mobile/clans/ALBA" -> """{"clan":{"id":"c1","tag":"ALBA","name":"Cazadores del Alba","description":"Platinos al amanecer.","emblema":"emblema:1:hexagono:llama:1:9"},"score":18450,"amIMember":true,"amIOwner":true,"miRango":"owner","puedoEditar":true,"puedoInvitar":true,"leaderboard":[{"userId":"u2","role":"veterano","handle":"nerea","name":"Nerea","image":null,"score":9200,"trofeos":5120},{"userId":"u1","role":"owner","handle":"lagrena","name":"La Greña","image":null,"score":9250,"trofeos":4312}],"activity":[],"invitables":[]}"""
            ruta == "api/mobile/achievements" -> """{"badges":[{"id":"b1","name":"Primer platino","description":"Tu primer platino en Paragon.","earnedAt":"2026-01-12T10:00:00.000Z"},{"id":"b2","name":"Racha de 7","description":"Siete días seguidos con trofeos.","earnedAt":"2026-03-02T10:00:00.000Z"}],"trophyCase":[{"kind":"liga","rank":1,"titulo":"Liga Mensual · septiembre de 2026","earnedAt":"2026-10-01T00:00:00.000Z"}]}"""
            ruta == "api/mobile/diet" -> """{"dieta":null}"""
            ruta == "api/mobile/stats" ->
                """{"paragonScore":{"total":18420,"porPlataforma":[{"platform":"psn","puntos":11200,"trofeos":2900},{"platform":"steam","puntos":5100,"trofeos":1100},{"platform":"xbox","puntos":2120,"trofeos":312}]},
                   "trophyDna":{"ejes":[{"key":"rareza","label":"Rareza","valor":72,"trofeos":310},{"key":"completismo","label":"Completismo","valor":81,"trofeos":2900},{"key":"variedad","label":"Variedad","valor":55,"trofeos":800},{"key":"constancia","label":"Constancia","valor":64,"trofeos":1500},{"key":"velocidad","label":"Velocidad","valor":47,"trofeos":600}],"arquetipo":"Completista"},
                   "estiloDeCaza":{"nombre":"Francotirador","descripcion":"Pocos juegos, pero te los agotas de verdad."},
                   "rachas":{"actual":6,"mejor":23,"diasActivos":148},"historico":{"conFecha":4100,"esteAnio":612,"mejorMes":{"mes":"marzo de 2026","total":143}},
                   "financiero":{"totalGastado":1240.5,"totalHoras":2210.0,"costeHoraMedio":0.56,"juegosConDatos":38},
                   "eficiencia":{"ritmoMedioPct":18,"juegosConDatos":21},"backlog":{"juegosContados":9,"horasHistoriaRestantes":84.5,"horasPlatinoRestantes":231.0},
                   "horasTotales":3120,
                   "hitos":{"primerTrofeo":{"gameId":"psn-elden","tituloJuego":"Uncharted 2","nombre":"Primer tesoro","iconUrl":null,"grade":"bronze","fecha":"2011-02-14T18:00:00.000Z"},"primerPlatino":{"gameId":"psn-x","titulo":"Uncharted 2","iconUrl":null,"fecha":"2011-05-02T18:00:00.000Z"},"trofeoMasRaro":{"gameId":"steam-1145360","tituloJuego":"Hades","nombre":"Es hora de cambiar","iconUrl":null,"rarityPercent":0.8,"fecha":"2025-11-03T18:00:00.000Z"},"platinoAnejo":{"gameId":"psn-elden","titulo":"Elden Ring","iconUrl":null,"dias":540,"desde":"2024-03-01T00:00:00.000Z","hasta":"2025-08-23T00:00:00.000Z"},"rachaMasLarga":{"dias":23,"desde":"2026-02-01T00:00:00.000Z","hasta":"2026-02-23T00:00:00.000Z"},"platinosHitos":[{"numero":50,"gameId":"steam-504230","titulo":"Celeste","iconUrl":"${portada(504230)}","fecha":"2024-06-10T18:00:00.000Z"}]},
                   "periodos":{"semana":{"total":19,"anterior":12,"barras":[2,0,5,3,0,6,3]},"anio":{"anio":2026,"total":1204,"anterior":1020,"barras":[90,110,140,80,120,100,160,150,148,106,0,0]},"siempre":{"total":4200,"barras":[{"anio":2022,"total":610},{"anio":2023,"total":980},{"anio":2024,"total":700},{"anio":2025,"total":706},{"anio":2026,"total":1204}]},"horaFavorita":23}}"""
            ruta == "api/mobile/accounts" ->
                """{"oauth":[{"provider":"google","linked":true,"configured":true},{"provider":"discord","linked":false,"configured":true}],"platforms":[{"platform":"psn","linked":true,"username":"lagrena_69","level":412,"declared":false,"appLinkable":true},{"platform":"steam","linked":true,"username":"LaGreña","level":null,"declared":false,"appLinkable":true},{"platform":"xbox","linked":false,"username":null,"level":null,"declared":false,"appLinkable":true},{"platform":"epic","linked":false,"username":null,"level":null,"declared":true,"appLinkable":false}]}"""
            ruta == "api/mobile/appearance" -> null // sin cuenta: se queda la apariencia del teléfono
            ruta == "api/mobile/collections" -> """{"collections":[{"id":"k1","name":"Soulslike","gameIds":["psn-elden","steam-814380","steam-367520"]},{"id":"k2","name":"Para el verano","gameIds":["steam-413150"]}]}"""
            else -> null
        }
    }
}
