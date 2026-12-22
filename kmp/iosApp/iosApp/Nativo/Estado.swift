import Observation
import Shared
import SwiftUI

enum Pestana: Int {
    case hoy, juegos, club, tu
}

enum Pantalla: Hashable {
    /// Una ruta de la app de Compose («game/…», «stats»).
    case compose(String)
    case vitrina(String?)
}

enum ApartadoJuegos: String, CaseIterable, Identifiable {
    case mios = "MIOS"
    case jugar = "JUGAR"
    case noticias = "NOTICIAS"
    case esports = "ESPORTS"

    var id: Self { self }

    var titulo: String {
        switch self {
        case .mios: t(T.shared.juegos_mios)
        case .jugar: t(T.shared.juegos_descubrir)
        case .noticias: t(T.shared.desc_noticias)
        case .esports: t(T.shared.desc_esports)
        }
    }
}

struct RutaClub: Identifiable {
    let id: String
}

/// Lo que comparten las pantallas. Kotlin avisa aquí (`EscuchaNativa`), siempre
/// desde el hilo principal: la sesión, el tema y qué pantalla hay que abrir.
@Observable
final class Estado: NSObject, EscuchaNativa {
    static let comun = Estado()

    var cuenta: SesionNativa?
    var pestana = Pestana.hoy
    var rutas: [[Pantalla]] = [[], [], [], []]
    var apartado = ApartadoJuegos.mios
    var club: RutaClub?
    var celebrando: PlatinoNativo?
    var pantallaNegra = false
    /// Lo último leído: al volver a un apartado sale al momento, mientras se refresca.
    var descubrir: DescubrirResponse?
    var noticias: NoticiasResponse?
    var esports: EsportsResponse?
    private(set) var sinSocial = false
    private(set) var esquema: ColorScheme?
    private(set) var claros = Nativo.shared.colores(sistemaOscuro: false)
    private(set) var oscuros = Nativo.shared.colores(sistemaOscuro: true)
    /// Sube con cada cambio de tema o de idioma: `t()` la lee para repintar los textos.
    private(set) var version = 0

    func empujar(_ pantalla: Pantalla) { rutas[pestana.rawValue].append(pantalla) }

    // MARK: - EscuchaNativa

    func sesion(sesion: SesionNativa?) {
        if sesion == nil {
            rutas = [[], [], [], []]
            pestana = .hoy
            club = nil
            celebrando = nil
            pantallaNegra = false
            descubrir = nil
            noticias = nil
        }
        cuenta = sesion
        apariencia()
    }

    func apariencia() {
        claros = Nativo.shared.colores(sistemaOscuro: false)
        oscuros = Nativo.shared.colores(sistemaOscuro: true)
        esquema = Nativo.shared.temaOscuro().map { $0.boolValue ? .dark : .light }
        sinSocial = Nativo.shared.sinSocial()
        if sinSocial, pestana == .club { pestana = .tu }
        version += 1
    }

    func abrir(destino: DestinoNativo) {
        let nueva = Pestana(rawValue: Int(destino.pestana)) ?? .hoy
        if nueva == .club {
            guard !sinSocial else { return }
            pestana = .club
            club = destino.ruta.map(RutaClub.init(id:))
            return
        }
        pestana = nueva
        if let seccion = destino.seccion.flatMap(ApartadoJuegos.init(rawValue:)) { apartado = seccion }
        if destino.vitrina {
            rutas[nueva.rawValue] = [.vitrina(destino.juego)]
        } else {
            rutas[nueva.rawValue] = destino.ruta.map { [.compose($0)] } ?? []
        }
    }

    func celebrar(platino: PlatinoNativo) { celebrando = platino }
}

/// Un texto de la app en su idioma (kmp/i18n/textos.json), con los huecos {0}, {1}…
func t(_ texto: Texto, _ args: Any...) -> String {
    _ = Estado.comun.version
    return Nativo.shared.texto(texto: texto, args: args)
}
