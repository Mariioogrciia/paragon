import Shared
import SwiftUI
import UIKit

/// La puerta (entrar, elegir nombre, vincular la primera cuenta) es de Compose;
/// con la sesión lista, las pestañas son de SwiftUI (docs/PLAN-VITRINA.md).
struct ContentView: View {
    private let estado = Estado.comun

    var body: some View {
        ZStack {
            if estado.cuenta == nil {
                Puerta().ignoresSafeArea()
            } else {
                Pestanas()
            }
            if let platino = estado.celebrando {
                Celebracion(platino: platino)
                    .transition(.opacity)
                    .zIndex(1)
            }
        }
        .animation(.easeInOut(duration: 0.3), value: estado.celebrando?.id)
        // La celebración, la vitrina y el Modo Enfoque son siempre negros: la hora, en blanco.
        .preferredColorScheme(estado.celebrando != nil || estado.pantallaNegra ? .dark : estado.esquema)
        .tint(Color.acento)
    }
}

private struct Puerta: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> UIViewController {
        MainViewControllerKt.MainViewController()
    }

    func updateUIViewController(_ uiViewController: UIViewController, context: Context) {}
}

struct Pestanas: View {
    @Bindable private var estado = Estado.comun

    var body: some View {
        TabView(selection: $estado.pestana) {
            pila(.hoy) { HoyView() }
                .tabItem { Label(t(T.shared.nav_hoy), systemImage: "house") }
                .tag(Pestana.hoy)
            pila(.juegos) { JuegosView() }
                .tabItem { Label(t(T.shared.nav_juegos), systemImage: "square.grid.2x2") }
                .tag(Pestana.juegos)
            if !estado.sinSocial {
                PantallaCompose(ruta: Nativo.shared.rutaClub, raiz: true)
                    .ignoresSafeArea()
                    // Un apartado abierto desde un aviso va encima: la pestaña conserva el suyo.
                    .fullScreenCover(item: $estado.club) { ruta in
                        PantallaCompose(ruta: ruta.id) { estado.club = nil }.ignoresSafeArea()
                    }
                    .tabItem { Label(t(T.shared.nav_club), systemImage: "person.3") }
                    .tag(Pestana.club)
            }
            pila(.tu) { TuView() }
                .tabItem { Label(t(T.shared.nav_tu), systemImage: "person.crop.circle") }
                .tag(Pestana.tu)
        }
        .sensoryFeedback(.selection, trigger: estado.pestana)
        .task { await buscarPlatino() }
    }

    private func pila<Contenido: View>(_ p: Pestana, @ViewBuilder _ raiz: () -> Contenido) -> some View {
        NavigationStack(path: $estado.rutas[p.rawValue]) {
            raiz().navigationDestination(for: Pantalla.self) { pantalla in
                switch pantalla {
                case let .compose(ruta): Empujada(ruta: ruta)
                case let .vitrina(juego): VitrinaView(inicial: juego)
                }
            }
        }
    }

    /// El platino de esta semana que aún no se ha celebrado.
    private func buscarPlatino() async {
        guard let platino = try? await Nativo.shared.platinoPendiente() else { return }
        estado.celebrando = platino
    }
}

/// Una pantalla de Compose en la pila de SwiftUI. Trae su propia cabecera.
private struct Empujada: View {
    let ruta: String
    @Environment(\.dismiss) private var cerrar

    private var esEnfoque: Bool { ruta.hasPrefix("focus") }

    var body: some View {
        PantallaCompose(ruta: ruta) { cerrar() }
            .ignoresSafeArea()
            .toolbar(.hidden, for: .navigationBar)
            .toolbar(esEnfoque ? .hidden : .automatic, for: .tabBar)
            .onAppear { if esEnfoque { Estado.comun.pantallaNegra = true } }
            .onDisappear { if esEnfoque { Estado.comun.pantallaNegra = false } }
    }
}

struct PantallaCompose: UIViewControllerRepresentable {
    let ruta: String
    var raiz = false
    var alSalir: () -> Void = {}

    func makeUIViewController(context: Context) -> UIViewController {
        Nativo.shared.pantalla(ruta: ruta, raiz: raiz, alSalir: alSalir)
    }

    func updateUIViewController(_ uiViewController: UIViewController, context: Context) {}
}
