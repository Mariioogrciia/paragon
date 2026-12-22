import Shared
import SwiftUI

/// Tus platinos, uno a uno: el trofeo se gira con el dedo, con la luz del color
/// de su juego. Abajo, las portadas para pasar de uno a otro. Siempre en negro.
struct VitrinaView: View {
    let inicial: String?
    private let estado = Estado.comun
    @State private var platinos: [PlatinoNativo]?
    @State private var fallo = false
    @State private var elegido: String?
    @State private var detalles: [String: String] = [:]
    @State private var color = Color.platino
    @State private var imagen: Image?

    private var actual: PlatinoNativo? {
        platinos?.first { $0.id == elegido } ?? platinos?.first
    }

    var body: some View {
        ZStack {
            Color.negro.ignoresSafeArea()
            Caratula(url: actual?.portada)
                .blur(radius: 48)
                .opacity(0.34)
                .ignoresSafeArea()
            LinearGradient(colors: [Color.negro.opacity(0.5), .clear, Color.negro], startPoint: .top, endPoint: .bottom).ignoresSafeArea()
            RadialGradient(colors: [color.opacity(0.26), .clear], center: .center, startRadius: 0, endRadius: 340).ignoresSafeArea()
            contenido
        }
        .environment(\.colorScheme, .dark)
        .navigationTitle(t(T.shared.vit_titulo))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(.hidden, for: .tabBar)
        .toolbar {
            if let imagen, let actual {
                ToolbarItem(placement: .topBarTrailing) {
                    ShareLink(item: imagen, preview: SharePreview(actual.titulo, image: imagen))
                }
            }
        }
        .sensoryFeedback(.selection, trigger: elegido) { antes, _ in antes != nil }
        .onAppear { estado.pantallaNegra = true }
        .onDisappear { estado.pantallaNegra = false }
        .task { if platinos == nil { await cargar() } }
        .task(id: actual?.id) { await completar() }
    }

    @ViewBuilder
    private var contenido: some View {
        if let actual, let platinos {
            VStack(spacing: 6) {
                Text(t(T.shared.vit_n_de, (platinos.firstIndex { $0.id == actual.id } ?? 0) + 1, platinos.count))
                    .font(.subheadline).foregroundStyle(.white.opacity(0.7))
                Trofeo3D(brillo: color, impulso: 7, descripcion: t(T.shared.vit_trofeo_de, actual.titulo))
                    .id(actual.id)
                    .padding(.horizontal, 24)
                Text(t(T.shared.vit_girar)).font(.footnote).foregroundStyle(.white.opacity(0.6))
                Text(actual.titulo).font(.title.weight(.heavy)).foregroundStyle(.white).lineLimit(2).minimumScaleFactor(0.8)
                    .padding(.horizontal, 24).padding(.top, 6)
                // Con un espacio mientras llega: que al salir la fecha no salte todo.
                Text(detalles[actual.id] ?? " ").font(.subheadline).foregroundStyle(.white.opacity(0.7)).padding(.horizontal, 24)
                BotonGrande(texto: t(T.shared.vit_ver_juego), icono: "gamecontroller.fill", letra: .white) {
                    estado.empujar(.compose(Nativo.shared.rutaFicha(juego: actual.id, trofeo: nil)))
                }
                .padding(.horizontal, 60)
                .padding(.top, 10)
                portadas(platinos, actual)
            }
            .multilineTextAlignment(.center)
        } else if fallo {
            SinDatos { Task { await cargar() } }
        } else if platinos == nil {
            ProgressView()
        } else {
            VStack(spacing: 10) {
                Trofeo3D(brillo: .platino, interactivo: false).frame(height: 220).opacity(0.45)
                Text(t(T.shared.vit_vacia)).font(.title2.bold()).foregroundStyle(.white)
                Text(t(T.shared.vit_vacia_sub)).foregroundStyle(.white.opacity(0.7))
            }
            .multilineTextAlignment(.center)
            .padding(.horizontal, 32)
        }
    }

    private func portadas(_ lista: [PlatinoNativo], _ actual: PlatinoNativo) -> some View {
        ScrollViewReader { lector in
            ScrollView(.horizontal) {
                LazyHStack(spacing: 10) {
                    ForEach(lista, id: \.id) { p in
                        let activa = p.id == actual.id
                        let forma = RoundedRectangle(cornerRadius: 12, style: .continuous)
                        Button { elegido = p.id } label: {
                            Caratula(url: p.portada)
                                .frame(width: 58, height: 76)
                                .clipShape(forma)
                                .overlay { if activa { forma.strokeBorder(color, lineWidth: 2.5) } }
                                .opacity(activa ? 1 : 0.6)
                        }
                        .buttonStyle(Pulsable())
                        .accessibilityLabel(p.titulo)
                        .accessibilityAddTraits(activa ? .isSelected : [])
                        .id(p.id)
                    }
                }
                .padding(.horizontal, 20)
            }
            .scrollIndicators(.hidden)
            .frame(height: 80)
            .padding(.vertical, 12)
            .onAppear { lector.scrollTo(actual.id, anchor: .center) }
            .onChange(of: actual.id) { _, nuevo in withAnimation { lector.scrollTo(nuevo, anchor: .center) } }
        }
    }

    private func cargar() async {
        fallo = false
        guard let lista = try? await Nativo.shared.platinos() else {
            fallo = !Task.isCancelled
            return
        }
        elegido = elegido ?? inicial
        platinos = lista
    }

    private func completar() async {
        guard let p = actual else { return }
        imagen = nil
        let tono = await Fotos.comun.tono(p.portada, oscuro: true) ?? .platino
        guard !Task.isCancelled else { return }
        withAnimation(.easeInOut(duration: 0.4)) { color = tono }
        if detalles[p.id] == nil, let d = try? await Nativo.shared.detallePlatino(juego: p.id), !d.isEmpty { detalles[p.id] = d }
        let nueva = await ImagenPlatino.crear(p, color: tono)
        if !Task.isCancelled { imagen = nueva }
    }
}
