import Shared
import SwiftUI

// Los identifica Kotlin; SwiftUI los necesita así para las hojas y las listas.
extension JuegoDescubrirDto: @retroactive Identifiable {
    public var id: Int32 { igdbId }
}

extension NoticiaDto: @retroactive Identifiable {}

/// Una pantalla que se lee de la red: carga, fallo, nada que enseñar y tirar para actualizar.
private struct Remota<Contenido: View>: View {
    let hay: Bool
    let vacia: Bool
    let leer: () async -> Bool
    @ViewBuilder let contenido: Contenido
    @State private var fallo = false

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 28) { contenido }.padding(.vertical, 16)
        }
        .overlay {
            if !hay {
                if fallo { SinDatos { Task { await cargar() } } } else { ProgressView() }
            } else if vacia {
                ContentUnavailableView(t(T.shared.desc_vacio), systemImage: "sparkles")
            }
        }
        .refreshable { await cargar() }
        .task { await cargar() }
    }

    private func cargar() async {
        fallo = false
        let bien = await leer()
        if !Task.isCancelled { fallo = !bien }
    }
}

// MARK: - Descubrir

struct DescubrirView: View {
    private let estado = Estado.comun
    @State private var abierto: JuegoDescubrirDto?
    /// Los añadidos ahora, además de los que ya venían marcados.
    @State private var nuevos: Set<Int32> = []

    private var datos: DescubrirResponse? { estado.descubrir }

    var body: some View {
        Remota(hay: datos != nil, vacia: datos.map { $0.destacados.isEmpty && $0.tendencias.isEmpty && $0.lanzamientos.isEmpty && $0.joyas.isEmpty } ?? false) {
            guard let d = try? await Nativo.shared.descubrir() else { return false }
            estado.descubrir = d
            return true
        } contenido: {
            if let datos {
                if !datos.destacados.isEmpty { destacados(datos.destacados) }
                tira(t(T.shared.desc_tendencias), datos.tendencias) { Nativo.shared.jugadoresDe(juego: $0) }
                tira(t(T.shared.desc_novedades), datos.lanzamientos) { Nativo.shared.fechaDe(juego: $0) }
                tira(t(T.shared.desc_joyas), datos.joyas) { j in Nativo.shared.notaDe(juego: j).map { "★ \($0)" } }
            }
        }
        .sheet(item: $abierto) { j in
            FichaDescubrir(
                juego: j,
                deseado: nuevos.contains(j.igdbId) || (datos?.deseados.contains { $0.int32Value == j.igdbId } ?? false)
            ) { nuevos.insert(j.igdbId) }
        }
    }

    private func destacados(_ juegos: [JuegoDescubrirDto]) -> some View {
        ScrollView(.horizontal) {
            HStack(spacing: 12) {
                ForEach(juegos) { j in
                    Button { abierto = j } label: {
                        Caratula(url: Nativo.shared.url(imagen: j.coverUrl))
                            .frame(height: 340)
                            .overlay { LinearGradient(colors: [.clear, .black.opacity(0.88)], startPoint: .center, endPoint: .bottom) }
                            .overlay(alignment: .bottomLeading) {
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(j.title).font(.title.weight(.heavy)).lineLimit(2)
                                    Text(([Nativo.shared.fechaDe(juego: j)] + [j.platforms.prefix(3).joined(separator: ", ")].filter { !$0.isEmpty }).joined(separator: " · "))
                                        .font(.subheadline).opacity(0.82).lineLimit(1)
                                }
                                .multilineTextAlignment(.leading)
                                .foregroundStyle(.white)
                                .padding(20)
                            }
                            .clipShape(.rect(cornerRadius: 24, style: .continuous))
                    }
                    .buttonStyle(Pulsable())
                    .containerRelativeFrame(.horizontal) { ancho, _ in ancho - 40 }
                }
            }
            .scrollTargetLayout()
        }
        .contentMargins(.horizontal, 20, for: .scrollContent)
        .scrollTargetBehavior(.viewAligned)
        .scrollIndicators(.hidden)
    }

    @ViewBuilder
    private func tira(_ titulo: String, _ juegos: [JuegoDescubrirDto], linea: @escaping (JuegoDescubrirDto) -> String?) -> some View {
        if !juegos.isEmpty {
            VStack(spacing: 12) {
                TituloSeccion(texto: titulo)
                ScrollView(.horizontal) {
                    LazyHStack(alignment: .top, spacing: 12) {
                        ForEach(juegos) { j in
                            Button { abierto = j } label: {
                                VStack(alignment: .leading, spacing: 4) {
                                    Caratula(url: Nativo.shared.url(imagen: j.coverUrl))
                                        .aspectRatio(0.75, contentMode: .fit)
                                        .clipShape(.rect(cornerRadius: 14))
                                    if let texto = linea(j) { Text(texto).font(.footnote).foregroundStyle(Color.apagado).lineLimit(1) }
                                    Text(j.title).font(.subheadline.weight(.semibold)).foregroundStyle(Color.tinta)
                                        .lineLimit(2, reservesSpace: true).multilineTextAlignment(.leading)
                                }
                                .frame(width: 132)
                            }
                            .buttonStyle(Pulsable())
                        }
                    }
                    .padding(.horizontal, 20)
                }
                .scrollIndicators(.hidden)
            }
        }
    }
}

private struct FichaDescubrir: View {
    let juego: JuegoDescubrirDto
    @State var deseado: Bool
    let alDesear: () -> Void
    @Environment(\.colorScheme) private var tema
    @State private var completo: JuegoDescubrirDto?
    @State private var enviando = false
    @State private var fallo = false
    @State private var color = Color.acento

    private var j: JuegoDescubrirDto { completo ?? juego }

    private var datos: String {
        let pegi = j.pegi.map { $0.hasPrefix("PEGI") ? $0 : "PEGI \($0)" } ?? ""
        return [j.platforms.joined(separator: ", "), j.genres.joined(separator: ", "), pegi].filter { !$0.isEmpty }.joined(separator: "\n")
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack(alignment: .bottom, spacing: 16) {
                    Caratula(url: Nativo.shared.url(imagen: juego.coverUrl)).frame(width: 112, height: 149).clipShape(.rect(cornerRadius: 14))
                    VStack(alignment: .leading, spacing: 4) {
                        Text(juego.title).font(.title2.weight(.heavy)).foregroundStyle(Color.tinta)
                        // La lista de la comunidad no trae la fecha: llega con el juego completo.
                        if j.releaseDate != nil { Text(Nativo.shared.fechaDe(juego: j)).font(.subheadline.bold()).foregroundStyle(color) }
                        if let estudio = j.developer { Text(estudio).font(.subheadline).foregroundStyle(Color.apagado).lineLimit(1) }
                    }
                }
                BotonGrande(
                    texto: t(deseado ? T.shared.desc_deseado : T.shared.desc_desear),
                    icono: deseado ? "bookmark.fill" : "bookmark",
                    fondo: deseado ? nil : color
                ) { desear() }
                    .disabled(deseado || enviando)
                    .sensoryFeedback(.success, trigger: deseado)
                if fallo { Text(t(T.shared.error_conexion)).font(.subheadline).foregroundStyle(Color.peligro) }
                if !datos.isEmpty { Text(datos).font(.subheadline).foregroundStyle(Color.apagado).lineSpacing(4) }
                if let resumen = j.resumen, !resumen.isEmpty { Text(resumen).foregroundStyle(Color.tinta).lineSpacing(4) }
            }
            .padding(20)
            .padding(.top, 12)
        }
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
        .presentationBackground(Color.tarjeta)
        .task {
            if let tono = await Fotos.comun.tono(Nativo.shared.url(imagen: juego.coverUrl), oscuro: tema == .dark) { color = tono }
        }
        .task { completo = try? await Nativo.shared.juegoDescubrir(igdbId: juego.igdbId) }
    }

    private func desear() {
        enviando = true
        fallo = false
        Task {
            let bien = (try? await Nativo.shared.desear(juego: j))?.boolValue ?? false
            enviando = false
            fallo = !bien
            if bien {
                deseado = true
                alDesear()
            }
        }
    }
}

// MARK: - Noticias

struct NoticiasView: View {
    private let estado = Estado.comun
    @State private var abierta: NoticiaDto?

    private var datos: NoticiasResponse? { estado.noticias }

    var body: some View {
        Remota(hay: datos != nil, vacia: datos.map { $0.propias.isEmpty && $0.ultimas.isEmpty } ?? false) {
            guard let d = try? await Nativo.shared.noticias() else { return false }
            estado.noticias = d
            return true
        } contenido: {
            if let datos {
                if !datos.propias.isEmpty {
                    TituloSeccion(texto: t(T.shared.noti_tus_juegos))
                    ForEach(datos.propias) { fila($0) }
                }
                if let primera = datos.ultimas.first {
                    TituloSeccion(texto: t(T.shared.noti_ultimas))
                    // La primera, en grande: es lo que está pasando ahora.
                    Button { abierta = primera } label: {
                        VStack(alignment: .leading, spacing: 8) {
                            if let foto = primera.imagen {
                                Caratula(url: Nativo.shared.url(imagen: foto)).aspectRatio(16 / 9, contentMode: .fit).clipShape(.rect(cornerRadius: 18))
                            }
                            Text(primera.title).font(.title3.bold()).foregroundStyle(Color.tinta).multilineTextAlignment(.leading)
                            Pie(noticia: primera)
                        }
                        .padding(.horizontal, 20)
                    }
                    .buttonStyle(Pulsable())
                    ForEach(datos.ultimas.dropFirst()) { fila($0) }
                }
            }
        }
        .sheet(item: $abierta) { HojaNoticia(noticia: $0) }
    }

    private func fila(_ n: NoticiaDto) -> some View {
        Button { abierta = n } label: {
            HStack(spacing: 14) {
                VStack(alignment: .leading, spacing: 3) {
                    if let juego = n.juego { Text(juego).font(.footnote.bold()).foregroundStyle(Color.acento).lineLimit(1) }
                    Text(n.title).font(.headline).foregroundStyle(Color.tinta).lineLimit(3)
                    Pie(noticia: n)
                }
                .multilineTextAlignment(.leading)
                Spacer(minLength: 0)
                if let foto = n.imagen { Caratula(url: Nativo.shared.url(imagen: foto)).frame(width: 92, height: 72).clipShape(.rect(cornerRadius: 14)) }
            }
            .padding(.horizontal, 20)
        }
        .buttonStyle(Pulsable())
    }

    fileprivate struct Pie: View {
        let noticia: NoticiaDto

        var body: some View {
            Text("\(Nativo.shared.medioDe(noticia: noticia)) · \(Nativo.shared.cuandoFue(iso: noticia.fecha))")
                .font(.footnote).foregroundStyle(Color.apagado)
        }
    }
}

/// El resumen; el artículo entero se lee en su medio, en Safari.
private struct HojaNoticia: View {
    let noticia: NoticiaDto

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if let foto = noticia.imagen {
                    Caratula(url: Nativo.shared.url(imagen: foto)).aspectRatio(16 / 9, contentMode: .fit).clipShape(.rect(cornerRadius: 18))
                }
                Text(noticia.title).font(.title2.weight(.heavy)).foregroundStyle(Color.tinta)
                NoticiasView.Pie(noticia: noticia)
                if !noticia.resumen.isEmpty { Text(noticia.resumen).foregroundStyle(Color.tinta).lineSpacing(5) }
                if let enlace = URL(string: noticia.url) {
                    Link(destination: enlace) {
                        EtiquetaGrande(
                            texto: t(T.shared.noti_leer, Nativo.shared.medioDe(noticia: noticia)), icono: "safari",
                            fondo: .acento, letra: .sobreAcento
                        )
                    }
                    .buttonStyle(Pulsable())
                }
            }
            .padding(20)
            .padding(.top, 12)
        }
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
        .presentationBackground(Color.tarjeta)
    }
}

// MARK: - eSports

struct EsportsView: View {
    private enum Momento { case directo, proximo, pasado }

    private let estado = Estado.comun
    @State private var elegido: String?

    private var datos: EsportsResponse? { estado.esports }
    private var todos: [PartidoEsportsDto] { datos.map { $0.directo + $0.proximos + $0.resultados } ?? [] }

    /// Los juegos con más partidos, primero.
    private var juegos: [String] {
        Dictionary(grouping: todos, by: \.juego).sorted { ($0.value.count, $1.key) > ($1.value.count, $0.key) }.map(\.key)
    }

    var body: some View {
        // El elegido puede no traer partidos al refrescar: entonces, todos.
        let filtro = elegido.flatMap { juegos.contains($0) ? $0 : nil }
        Remota(hay: datos != nil, vacia: datos != nil && todos.isEmpty) {
            guard let d = try? await Nativo.shared.esports() else { return false }
            estado.esports = d
            return true
        } contenido: {
            if let datos {
                if juegos.count > 1 { selector(filtro) }
                grupo(t(T.shared.esp_directo), datos.directo, filtro, .directo)
                grupo(t(T.shared.esp_proximos), datos.proximos, filtro, .proximo)
                grupo(t(T.shared.esp_resultados), datos.resultados, filtro, .pasado)
            }
        }
    }

    private func selector(_ filtro: String?) -> some View {
        ScrollView(.horizontal) {
            HStack(spacing: 8) {
                ForEach([nil] + juegos.map(Optional.some), id: \.self) { j in
                    let puesto = j == filtro
                    Button { elegido = j } label: {
                        Text(j ?? t(T.shared.biblio_todos)).font(.subheadline.weight(.semibold))
                            .foregroundStyle(puesto ? Color.sobreAcento : Color.tinta)
                            .padding(.horizontal, 16).frame(minHeight: 44)
                            .background(puesto ? Color.acento : Color.tarjeta, in: .capsule)
                    }
                    .buttonStyle(Pulsable())
                    .accessibilityAddTraits(puesto ? .isSelected : [])
                }
            }
            .padding(.horizontal, 20)
        }
        .scrollIndicators(.hidden)
        .sensoryFeedback(.selection, trigger: elegido)
    }

    @ViewBuilder
    private func grupo(_ titulo: String, _ partidos: [PartidoEsportsDto], _ filtro: String?, _ momento: Momento) -> some View {
        let visibles = partidos.filter { filtro == nil || $0.juego == filtro }
        if !visibles.isEmpty {
            VStack(spacing: 10) {
                TituloSeccion(texto: titulo)
                ForEach(visibles, id: \.id) { p in
                    if momento == .directo, let d = p.directo, d.hasPrefix("https://"), let enlace = URL(string: d) {
                        Link(destination: enlace) { partido(p, momento, conEnlace: true) }.buttonStyle(Pulsable())
                    } else {
                        partido(p, momento, conEnlace: false)
                    }
                }
            }
        }
    }

    private func partido(_ p: PartidoEsportsDto, _ momento: Momento, conEnlace: Bool) -> some View {
        VStack(spacing: 12) {
            Text("\(p.juego) · \(p.liga)").font(.footnote).foregroundStyle(Color.apagado).lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
            HStack {
                equipo(p.local)
                VStack(spacing: 2) {
                    if momento == .proximo {
                        Text(Nativo.shared.hora(iso: p.fecha)).font(.title2.bold()).foregroundStyle(Color.tinta)
                        Text(Nativo.shared.dia(iso: p.fecha)).font(.footnote).foregroundStyle(Color.apagado)
                    } else {
                        Text("\(p.local.puntos) - \(p.visitante.puntos)").font(.title.weight(.heavy)).foregroundStyle(Color.tinta)
                        Text(p.formato).font(.footnote).foregroundStyle(Color.apagado)
                    }
                }
                .monospacedDigit()
                .frame(minWidth: 84)
                equipo(p.visitante)
            }
            if conEnlace { Label(t(T.shared.esp_ver_directo), systemImage: "play.fill").font(.subheadline.bold()).foregroundStyle(Color.peligro) }
        }
        .padding(16)
        .background(Color.tarjeta, in: .rect(cornerRadius: 20, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: 20, style: .continuous).strokeBorder(momento == .directo ? Color.peligro.opacity(0.5) : Color.borde)
        }
        .padding(.horizontal, 20)
        .accessibilityElement(children: .combine)
    }

    private func equipo(_ e: EquipoEsportsDto) -> some View {
        VStack(spacing: 6) {
            ZStack {
                Color.tarjeta2
                // Sin escudo, las siglas: nunca un círculo vacío.
                if let escudo = Nativo.shared.url(imagen: e.escudo) { Caratula(url: escudo, entera: true).padding(9) }
                else { Text((e.siglas ?? e.nombre).prefix(3).uppercased()).font(.footnote.bold()).foregroundStyle(Color.apagado) }
            }
            .frame(width: 48, height: 48)
            .clipShape(.circle)
            Text(e.nombre).font(.subheadline.weight(.semibold)).foregroundStyle(Color.tinta).lineLimit(2).multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
    }
}
