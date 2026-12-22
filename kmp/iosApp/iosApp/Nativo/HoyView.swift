import Shared
import SwiftUI

/// Hoy: el juego que cazas llena la pantalla con su portada y su color; debajo,
/// el trofeo que toca ahora y el botón para ir a por él.
struct HoyView: View {
    private let estado = Estado.comun
    @State private var datos: HoyNativo?
    @State private var pagina: String?
    /// Clave: el juego. nil dentro: ya se ha mirado y no hay ninguno pendiente.
    @State private var trofeos: [String: TrofeoNativo?] = [:]
    @State private var eligiendo = false

    private var cazas: [CazaNativa] { datos?.cazas ?? [] }

    var body: some View {
        GeometryReader { hueco in
            let alto = (hueco.size.height + hueco.safeAreaInsets.top) * 0.62
            ScrollView {
                VStack(spacing: 28) {
                    arriba(alto: alto)
                    if let datos { debajo(datos) }
                }
                .padding(.bottom, 32)
            }
            .ignoresSafeArea(edges: .top)
        }
        .background(Color.fondo)
        .refreshable {
            await cargar()
            try? await Nativo.shared.refrescarSesion()
        }
        // Se repite al volver de otra pantalla: un trofeo nuevo o un aviso leído se notan aquí.
        .task { await cargar() }
        .task(id: pagina) { await buscarTrofeo() }
        .sensoryFeedback(.selection, trigger: pagina) { antes, _ in antes != nil }
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { botones }
        .sheet(isPresented: $eligiendo, onDismiss: { Task { await cargar() } }) {
            ElegirCazas(elegidas: Set((datos?.elegidas ?? false) ? cazas.map(\.id) : []))
        }
    }

    @ToolbarContentBuilder
    private var botones: some ToolbarContent {
        let racha = Int(estado.cuenta?.racha ?? 0)
        let sinLeer = Int(datos?.sinLeer ?? 0)
        ToolbarItem(placement: .topBarLeading) {
            Button { estado.empujar(.compose(Nativo.shared.rutaEstadisticas)) } label: {
                Label("\(racha)", systemImage: "flame.fill").labelStyle(.titleAndIcon).font(.headline)
            }
            .accessibilityLabel(racha > 0 ? t(T.shared.main_racha, racha) : t(T.shared.main_sin_racha))
        }
        ToolbarItemGroup(placement: .topBarTrailing) {
            Button { eligiendo = true } label: { Image(systemName: "plus") }
                .accessibilityLabel(t(T.shared.hoy_elegir_cazas))
            Button { estado.empujar(.compose(Nativo.shared.rutaAvisos)) } label: {
                Image(systemName: sinLeer > 0 ? "bell.badge.fill" : "bell")
            }
            .accessibilityLabel(sinLeer > 0 ? t(T.shared.avisos_sin_leer, sinLeer) : t(T.shared.avisos_titulo))
        }
    }

    // MARK: - La vitrina

    @ViewBuilder
    private func arriba(alto: CGFloat) -> some View {
        if !cazas.isEmpty {
            ScrollView(.horizontal) {
                HStack(alignment: .top, spacing: 0) {
                    ForEach(Array(cazas.enumerated()), id: \.element.id) { i, caza in
                        PaginaCaza(caza: caza, trofeo: trofeos[caza.id], alto: alto, cuantas: cazas.count, indice: i)
                            .containerRelativeFrame(.horizontal)
                    }
                }
                .scrollTargetLayout()
            }
            .scrollTargetBehavior(.paging)
            .scrollPosition(id: $pagina)
            .scrollIndicators(.hidden)
        } else if datos == nil {
            ProgressView().frame(maxWidth: .infinity).frame(height: alto)
        } else if datos?.error != nil {
            SinDatos { Task { await cargar() } }.frame(height: alto)
        } else {
            VStack(spacing: 12) {
                Trofeo3D(brillo: .acento, interactivo: false).frame(height: alto * 0.5)
                Text(t(T.shared.hoy_sin_caza)).font(.title.bold()).foregroundStyle(Color.tinta)
                Text(t(T.shared.hoy_sin_caza_sub)).foregroundStyle(Color.apagado)
                BotonGrande(texto: t(T.shared.hoy_elegir_cazas), icono: "plus", fondo: .acento, letra: .sobreAcento) { eligiendo = true }
                    .padding(.top, 8)
            }
            .multilineTextAlignment(.center)
            .padding(.horizontal, 24)
            .padding(.top, 96)
        }
    }

    // MARK: - Lo de debajo

    @ViewBuilder
    private func debajo(_ d: HoyNativo) -> some View {
        if estado.cuenta?.sinConexion == true {
            Text(t(T.shared.comun_sin_conexion_copia)).font(.footnote).foregroundStyle(Color.apagado).padding(.horizontal, 20)
        }
        VStack(spacing: 12) {
            TituloSeccion(texto: t(T.shared.inicio_para_hoy))
            VStack(spacing: 0) {
                if let s = d.sesion {
                    FilaHoy(icono: "person.2.fill", titulo: s.trofeo, detalle: s.detalle, valor: s.plazas) {
                        estado.empujar(.compose(Nativo.shared.rutaSesion(id: s.id)))
                    }
                    Divider().padding(.leading, 64)
                }
                ForEach(d.siguientes, id: \.trofeoId) { s in
                    FilaHoy(icono: "star.fill", titulo: s.nombre, detalle: s.juego, valor: s.cuando) {
                        estado.empujar(.compose(Nativo.shared.rutaFicha(juego: s.juegoId, trofeo: s.trofeoId)))
                    }
                    Divider().padding(.leading, 64)
                }
                FilaHoy(icono: "lock.fill", titulo: t(T.shared.nav_atascados_menu), detalle: "", valor: "") {
                    estado.empujar(.compose(Nativo.shared.rutaAtascados))
                }
            }
            .background(Color.tarjeta, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
            .padding(.horizontal, 20)
        }
        tira(t(T.shared.inicio_sigue_jugando), d.sigue)
        tira(t(T.shared.hoy_mas_cerca), d.cerca)
        if !d.ultimos.isEmpty {
            VStack(spacing: 12) {
                TituloSeccion(texto: t(T.shared.panel_ultimos_trofeos))
                ForEach(d.ultimos, id: \.trofeoId) { u in
                    Button { estado.empujar(.compose(Nativo.shared.rutaFicha(juego: u.juegoId, trofeo: u.trofeoId))) } label: {
                        HStack(spacing: 14) {
                            Caratula(url: u.icono).frame(width: 48, height: 48).clipShape(.rect(cornerRadius: 12))
                            VStack(alignment: .leading, spacing: 2) {
                                Text(u.nombre).font(.headline).foregroundStyle(Color.tinta).lineLimit(1)
                                Text(u.juego).font(.subheadline).foregroundStyle(Color.apagado).lineLimit(1)
                            }
                            Spacer(minLength: 8)
                            Text(u.cuando).font(.footnote).foregroundStyle(Color.apagado)
                        }
                        .padding(.horizontal, 20)
                    }
                    .buttonStyle(Pulsable())
                }
            }
        }
    }

    @ViewBuilder
    private func tira(_ titulo: String, _ juegos: [JuegoNativo]) -> some View {
        if !juegos.isEmpty {
            VStack(spacing: 12) {
                TituloSeccion(texto: titulo)
                ScrollView(.horizontal) {
                    LazyHStack(alignment: .top, spacing: 14) {
                        ForEach(juegos, id: \.id) { j in TarjetaJuego(juego: j).frame(width: 132) }
                    }
                    .padding(.horizontal, 20)
                }
                .scrollIndicators(.hidden)
            }
        }
    }

    // MARK: - Datos

    private func cargar() async {
        guard let nuevos = try? await Nativo.shared.hoy(), !Task.isCancelled else { return }
        // Un fallo no borra lo que ya se estaba viendo.
        if nuevos.error != nil, datos != nil, datos?.error == nil { return }
        datos = nuevos
        trofeos = [:]
        if !cazas.contains(where: { $0.id == pagina }) { pagina = cazas.first?.id }
        await buscarTrofeo()
    }

    private func buscarTrofeo() async {
        guard let id = pagina, trofeos[id] == nil else { return }
        let t = try? await Nativo.shared.trofeoAhora(juego: id)
        guard !Task.isCancelled else { return }
        trofeos.updateValue(t, forKey: id)
    }
}

private struct PaginaCaza: View {
    let caza: CazaNativa
    let trofeo: TrofeoNativo??
    let alto: CGFloat
    let cuantas: Int
    let indice: Int
    private let estado = Estado.comun
    @Environment(\.colorScheme) private var tema
    @State private var tono: Color?

    private var color: Color { tono ?? .acento }
    private var tinte: Color { Color.fondo.con(color, 0.13) }

    private func abrir(_ trofeo: String? = nil) {
        estado.empujar(.compose(Nativo.shared.rutaFicha(juego: caza.id, trofeo: trofeo)))
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            Button { abrir() } label: { portada }.buttonStyle(Pulsable())
            ahora.padding(.horizontal, 20)
            HStack(spacing: 10) {
                BotonGrande(texto: t(T.shared.hoy_cazar), icono: "scope", fondo: color) {
                    estado.empujar(.compose(Nativo.shared.rutaEnfoque(juego: caza.id)))
                }
                BotonGrande(texto: t(T.shared.hoy_guia), icono: "book") { abrir((trofeo ?? nil)?.id) }
                    .frame(maxWidth: 140)
            }
            .padding(.horizontal, 20)
            .padding(.bottom, 8)
        }
        .background(LinearGradient(stops: [.init(color: tinte, location: 0.7), .init(color: .fondo, location: 1)], startPoint: .top, endPoint: .bottom))
        .task(id: "\(caza.portada ?? "")\(tema)") { tono = await Fotos.comun.tono(caza.portada, oscuro: tema == .dark) }
    }

    private var portada: some View {
        Caratula(url: caza.portada)
            .frame(height: alto)
            .overlay {
                // Arriba, para que se lean la hora y los botones; abajo, para el título.
                LinearGradient(stops: [
                    .init(color: Color.fondo.opacity(0.6), location: 0),
                    .init(color: Color.fondo.opacity(0), location: 0.2),
                    .init(color: tinte.opacity(0.05), location: 0.45),
                    .init(color: tinte.opacity(0.72), location: 0.72),
                    .init(color: tinte, location: 1),
                ], startPoint: .top, endPoint: .bottom)
            }
            .overlay(alignment: .bottomLeading) {
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Text(caza.rotulo).font(.subheadline.bold()).foregroundStyle(color)
                        Spacer()
                        if cuantas > 1 { puntos }
                    }
                    Text(caza.titulo)
                        .font(.system(.largeTitle, weight: .heavy))
                        .foregroundStyle(Color.tinta)
                        .lineLimit(3)
                        .minimumScaleFactor(0.8)
                        .multilineTextAlignment(.leading)
                    HStack {
                        Text(caza.faltan).foregroundStyle(Color.tinta)
                        Spacer()
                        Text("\(caza.percent) %").bold().foregroundStyle(color)
                    }
                    Barra(percent: caza.percent, color: color)
                }
                .padding(.horizontal, 20)
            }
    }

    private var puntos: some View {
        HStack(spacing: 5) {
            ForEach(0 ..< cuantas, id: \.self) { i in
                Capsule().fill(i == indice ? color : Color.tinta.opacity(0.35)).frame(width: i == indice ? 18 : 6, height: 6)
            }
        }
        .accessibilityHidden(true)
    }

    private var ahora: some View {
        Button { abrir((trofeo ?? nil)?.id) } label: {
            HStack(spacing: 14) {
                ZStack {
                    Color.tarjeta2
                    Image(systemName: "trophy.fill").foregroundStyle(Color.apagado)
                    if let icono = (trofeo ?? nil)?.icono { Caratula(url: icono) }
                }
                .frame(width: 60, height: 60)
                .clipShape(.rect(cornerRadius: 14))
                VStack(alignment: .leading, spacing: 2) {
                    switch trofeo {
                    case .none:
                        Text(verbatim: "—————————————").font(.headline).redacted(reason: .placeholder)
                    case .some(.none):
                        Text(t(T.shared.vit_ver_juego)).font(.headline).foregroundStyle(Color.tinta)
                    case let .some(.some(ahora)):
                        Text(t(T.shared.hoy_ahora_toca)).font(.footnote.bold()).foregroundStyle(color)
                        Text(ahora.nombre).font(.headline).foregroundStyle(Color.tinta).lineLimit(2)
                        if !ahora.detalle.isEmpty { Text(ahora.detalle).font(.subheadline).foregroundStyle(Color.apagado).lineLimit(2) }
                    }
                }
                .multilineTextAlignment(.leading)
                Spacer(minLength: 0)
            }
            .frame(minHeight: 78)
        }
        .buttonStyle(Pulsable())
    }
}

private struct FilaHoy: View {
    let icono: String
    let titulo: String
    let detalle: String
    let valor: String
    let accion: () -> Void

    var body: some View {
        Button(action: accion) {
            HStack(spacing: 14) {
                Image(systemName: icono).foregroundStyle(Color.acento).frame(width: 34, height: 34)
                    .background(Color.acento.opacity(0.14), in: .rect(cornerRadius: 10))
                VStack(alignment: .leading, spacing: 2) {
                    Text(titulo).font(.headline).foregroundStyle(Color.tinta).lineLimit(1)
                    if !detalle.isEmpty { Text(detalle).font(.subheadline).foregroundStyle(Color.apagado).lineLimit(1) }
                }
                Spacer(minLength: 8)
                Text(valor).font(.subheadline).foregroundStyle(Color.apagado)
                Image(systemName: "chevron.right").font(.footnote.bold()).foregroundStyle(Color.apagado).accessibilityHidden(true)
            }
            .padding(.horizontal, 16)
            .frame(minHeight: 60)
        }
        .buttonStyle(Pulsable())
    }
}

/// Un juego con su portada y su progreso; al tocarlo, su ficha.
struct TarjetaJuego: View {
    let juego: JuegoNativo

    var body: some View {
        Button { Estado.comun.empujar(.compose(Nativo.shared.rutaFicha(juego: juego.id, trofeo: nil))) } label: {
            VStack(alignment: .leading, spacing: 6) {
                Caratula(url: juego.portada)
                    .aspectRatio(0.75, contentMode: .fit)
                    .clipShape(.rect(cornerRadius: 14))
                    .overlay(alignment: .topTrailing) {
                        if juego.platinado {
                            Image(systemName: "trophy.fill").font(.footnote).foregroundStyle(Color.negro).padding(7)
                                .background(Color.platino, in: .circle).padding(6)
                        }
                    }
                Barra(percent: juego.percent, color: juego.platinado ? .platino : .acento)
                Text(juego.titulo).font(.subheadline.weight(.semibold)).foregroundStyle(Color.tinta)
                    .lineLimit(2, reservesSpace: true).multilineTextAlignment(.leading)
                Text(juego.detalle).font(.caption).foregroundStyle(Color.apagado).lineLimit(1)
            }
        }
        .buttonStyle(Pulsable())
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(juego.titulo), \(juego.detalle)")
        .accessibilityAddTraits(.isButton)
    }
}

/// «Mis cazas»: se marca y se desmarca sin salir de la lista.
private struct ElegirCazas: View {
    @State var elegidas: Set<String>
    @Environment(\.dismiss) private var cerrar
    @State private var juegos: [JuegoNativo]?
    @State private var busqueda = ""
    @State private var fallo: String?
    @State private var enviando: Set<String> = []

    private var visibles: [JuegoNativo] {
        let q = busqueda.trimmingCharacters(in: .whitespaces)
        return (juegos ?? []).filter { q.isEmpty || $0.titulo.localizedStandardContains(q) }
    }

    var body: some View {
        NavigationStack {
            List {
                if let fallo { Text(fallo).foregroundStyle(Color.peligro).listRowBackground(Color.tarjeta) }
                ForEach(visibles, id: \.id) { j in
                    let puesta = elegidas.contains(j.id)
                    Button { cambiar(j.id, a: !puesta) } label: {
                        HStack(spacing: 12) {
                            Caratula(url: j.portada).frame(width: 44, height: 56).clipShape(.rect(cornerRadius: 8))
                            VStack(alignment: .leading) {
                                Text(j.titulo).font(.headline).foregroundStyle(Color.tinta).lineLimit(2)
                                Text(j.detalle).font(.subheadline).foregroundStyle(Color.apagado)
                            }
                            Spacer()
                            Image(systemName: puesta ? "checkmark.circle.fill" : "plus.circle")
                                .font(.title2).foregroundStyle(puesta ? Color.acento : Color.apagado)
                                .contentTransition(.symbolEffect(.replace))
                        }
                    }
                    .disabled(enviando.contains(j.id))
                    .accessibilityAddTraits(puesta ? .isSelected : [])
                    .listRowBackground(Color.tarjeta)
                }
            }
            .scrollContentBackground(.hidden)
            .background(Color.fondo)
            .overlay {
                if juegos == nil { ProgressView() }
                else if visibles.isEmpty { ContentUnavailableView(t(T.shared.cazas_sin_resultados), systemImage: "magnifyingglass") }
            }
            .searchable(text: $busqueda, placement: .navigationBarDrawer(displayMode: .always))
            .navigationTitle(t(T.shared.hoy_elegir_cazas))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button(t(T.shared.cazas_hecho)) { cerrar() } } }
            .sensoryFeedback(.selection, trigger: elegidas)
        }
        .task { juegos = (try? await Nativo.shared.cazables()) ?? [] }
    }

    private func cambiar(_ id: String, a puesta: Bool) {
        if puesta, elegidas.count >= 8 {
            fallo = t(T.shared.caza_llena)
            return
        }
        fallo = nil
        enviando.insert(id)
        if puesta { elegidas.insert(id) } else { elegidas.remove(id) }
        Task {
            let bien = (try? await Nativo.shared.cambiarCaza(juego: id, activa: puesta))?.boolValue ?? false
            enviando.remove(id)
            guard !bien else { return }
            if puesta { elegidas.remove(id) } else { elegidas.insert(id) }
            fallo = t(T.shared.error_conexion)
        }
    }
}
