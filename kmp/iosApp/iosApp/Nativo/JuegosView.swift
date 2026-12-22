import Shared
import SwiftUI

/// Juegos: los tuyos y, al lado, Descubrir, las noticias y los eSports.
struct JuegosView: View {
    @Bindable private var estado = Estado.comun

    var body: some View {
        Group {
            switch estado.apartado {
            case .mios: MisJuegos()
            case .jugar: DescubrirView()
            case .noticias: NoticiasView()
            case .esports: EsportsView()
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.fondo)
        .safeAreaInset(edge: .top, spacing: 0) {
            Picker(t(T.shared.nav_juegos), selection: $estado.apartado) {
                ForEach(ApartadoJuegos.allCases) { Text($0.titulo).tag($0) }
            }
            .pickerStyle(.segmented)
            .padding(.horizontal, 16)
            .padding(.vertical, 8)
            .background(.bar)
        }
        .sensoryFeedback(.selection, trigger: estado.apartado)
        .navigationTitle(t(T.shared.nav_juegos))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .topBarLeading) {
                Button { estado.empujar(.compose(Nativo.shared.rutaCarpetas)) } label: { Image(systemName: "folder") }
                    .accessibilityLabel(t(T.shared.nav_carpetas))
                Button { estado.empujar(.compose(Nativo.shared.rutaOfertas)) } label: { Image(systemName: "tag") }
                    .accessibilityLabel(t(T.shared.ofertas_titulo))
            }
        }
    }
}

private enum Orden: CaseIterable {
    case recientes, progreso, az, za

    var titulo: String {
        switch self {
        case .recientes: t(T.shared.biblio_orden_recientes)
        case .progreso: t(T.shared.biblio_orden_progreso)
        case .az: t(T.shared.biblio_orden_az)
        case .za: t(T.shared.biblio_orden_za)
        }
    }
}

private struct MisJuegos: View {
    @State private var datos: BibliotecaNativa?
    @State private var busqueda = ""
    @State private var filtro: Int32 = 0
    @State private var orden = Orden.recientes

    private var filtros: [(Int32, String)] {
        [
            (0, t(T.shared.biblio_todos)), (1, t(T.shared.biblio_jugando)), (2, t(T.shared.biblio_platinados)),
            (3, t(T.shared.biblio_falta_dlc)), (4, t(T.shared.biblio_abandonados)),
        ]
    }

    private var visibles: [JuegoNativo] {
        let q = busqueda.trimmingCharacters(in: .whitespaces)
        let ids = Set(Nativo.shared.idsConFiltro(filtro: filtro))
        let lista = (datos?.juegos ?? []).filter { ids.contains($0.id) && (q.isEmpty || $0.titulo.localizedStandardContains(q)) }
        switch orden {
        case .recientes: return lista.sorted { $0.jugado > $1.jugado }
        case .progreso: return lista.sorted { $0.percent > $1.percent }
        case .az: return lista.sorted { $0.titulo.localizedStandardCompare($1.titulo) == .orderedAscending }
        case .za: return lista.sorted { $0.titulo.localizedStandardCompare($1.titulo) == .orderedDescending }
        }
    }

    var body: some View {
        let lista = visibles
        ScrollView {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 104), spacing: 14, alignment: .top)], spacing: 20) {
                ForEach(lista, id: \.id) { TarjetaJuego(juego: $0) }
            }
            .padding(16)
        }
        .overlay {
            if datos == nil {
                ProgressView()
            } else if datos?.juegos.isEmpty == true {
                if datos?.error != nil { SinDatos { Task { await cargar() } } }
                else { ContentUnavailableView(t(T.shared.biblio_vacia), systemImage: "gamecontroller", description: Text(t(T.shared.biblio_vacia_sub))) }
            } else if lista.isEmpty {
                ContentUnavailableView(t(T.shared.biblio_nada_filtros), systemImage: "magnifyingglass", description: Text(t(T.shared.biblio_nada_filtros_sub)))
            }
        }
        .searchable(text: $busqueda, prompt: t(T.shared.comun_buscar))
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    Picker(t(T.shared.biblio_todos), selection: $filtro) {
                        ForEach(filtros, id: \.0) { Text($0.1).tag($0.0) }
                    }
                    Picker(t(T.shared.biblio_orden_progreso), selection: $orden) {
                        ForEach(Orden.allCases, id: \.self) { Text($0.titulo).tag($0) }
                    }
                } label: {
                    Image(systemName: filtro == 0 ? "line.3.horizontal.decrease.circle" : "line.3.horizontal.decrease.circle.fill")
                }
                .accessibilityLabel(filtros[Int(filtro)].1)
            }
        }
        .refreshable { await cargar() }
        .task { await cargar() }
    }

    private func cargar() async {
        guard let nuevos = try? await Nativo.shared.juegos(), !Task.isCancelled else { return }
        if nuevos.error != nil, datos?.juegos.isEmpty == false { return }
        datos = nuevos
    }
}
