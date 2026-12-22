import CoreImage.CIFilterBuiltins
import Shared
import SwiftUI

/// Tú: tu tarjeta con las cifras, la vitrina en 3D y, en grupos, tu progreso y
/// lo que ayuda a cazar. Los ajustes, arriba a la derecha.
struct TuView: View {
    private let estado = Estado.comun
    @State private var verCodigo = false

    var body: some View {
        List {
            if let yo = estado.cuenta {
                Section { tarjeta(yo) }.listRowBackground(Color.tarjeta)
                Section { vitrina(yo) }.listRowBackground(Color.tarjeta)
            }
            Section(t(T.shared.tu_progreso)) {
                fila(t(T.shared.nav_estadisticas), "chart.bar.fill", Nativo.shared.rutaEstadisticas)
                fila(t(T.shared.ritmo_titulo), "calendar", Nativo.shared.rutaMeses)
            }
            .listRowBackground(Color.tarjeta)
            Section(t(T.shared.tu_herramientas)) {
                fila(t(T.shared.nav_enfoque), "scope", Nativo.shared.rutaEnfoque(juego: nil))
                fila(t(T.shared.asistente_titulo), "sparkles", Nativo.shared.rutaPreguntar)
                fila(t(T.shared.nav_atascados_menu), "star.fill", Nativo.shared.rutaAtascados)
            }
            .listRowBackground(Color.tarjeta)
        }
        .scrollContentBackground(.hidden)
        .background(Color.fondo)
        .navigationTitle(t(T.shared.nav_tu))
        .refreshable { try? await Nativo.shared.refrescarSesion() }
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                Button { verCodigo = true } label: { Image(systemName: "qrcode") }
                    .accessibilityLabel(t(T.shared.qr_tu_codigo))
                Button { estado.empujar(.compose(Nativo.shared.rutaAjustes)) } label: { Image(systemName: "gearshape") }
                    .accessibilityLabel(t(T.shared.nav_ajustes))
            }
        }
        .sheet(isPresented: $verCodigo) { MiCodigo(handle: estado.cuenta?.handle ?? "") }
    }

    private func tarjeta(_ yo: SesionNativa) -> some View {
        Button { estado.empujar(.compose(Nativo.shared.rutaPerfil(handle: yo.handle))) } label: {
            VStack(alignment: .leading, spacing: 16) {
                HStack(spacing: 16) {
                    ZStack {
                        Color.tarjeta2
                        Text(yo.nombre.prefix(1).uppercased()).font(.title.bold()).foregroundStyle(Color.apagado)
                        if let foto = yo.foto { Caratula(url: foto) }
                    }
                    .frame(width: 70, height: 70)
                    .clipShape(.circle)
                    .padding(3)
                    .overlay { Circle().strokeBorder(Color.acento, lineWidth: 2.5) }
                    VStack(alignment: .leading, spacing: 2) {
                        Text(t(T.shared.comun_nivel_n, Int(yo.nivel))).font(.footnote.bold()).foregroundStyle(Color.acento)
                        Text(yo.nombre).font(.title2.bold()).foregroundStyle(Color.tinta).lineLimit(1)
                        Text("@\(yo.handle)").font(.subheadline).foregroundStyle(Color.apagado).lineLimit(1)
                    }
                }
                Divider()
                HStack {
                    cifra(yo.platinosTexto, t(T.shared.comun_platinos), .acento)
                    cifra(yo.trofeos, t(T.shared.comun_trofeos))
                    cifra(yo.juegos, t(T.shared.comun_juegos))
                    cifra("\(yo.racha)", t(T.shared.perfil_racha))
                }
                HStack {
                    Text(t(T.shared.perfil_ver_completo)).font(.subheadline.bold())
                    Spacer()
                    Image(systemName: "chevron.right").font(.footnote.bold()).accessibilityHidden(true)
                }
                .foregroundStyle(Color.acento)
            }
            .padding(.vertical, 8)
        }
        .buttonStyle(Pulsable())
    }

    private func cifra(_ valor: String, _ nombre: String, _ color: Color = .tinta) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(valor).font(.headline).foregroundStyle(color).monospacedDigit()
            Text(nombre).font(.caption).foregroundStyle(Color.apagado)
        }
        .lineLimit(1)
        .minimumScaleFactor(0.7)
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }

    private func vitrina(_ yo: SesionNativa) -> some View {
        Button { estado.empujar(.vitrina(nil)) } label: {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(t(T.shared.vit_titulo)).font(.title3.bold()).foregroundStyle(Color.tinta)
                    Text("\(yo.platinosTexto) \(t(T.shared.comun_platinos).lowercased())").font(.subheadline).foregroundStyle(Color.apagado)
                }
                Spacer()
                Trofeo3D(brillo: .acento, interactivo: false).frame(width: 104, height: 104)
            }
        }
        .buttonStyle(Pulsable())
    }

    private func fila(_ texto: String, _ icono: String, _ ruta: String) -> some View {
        NavigationLink(value: Pantalla.compose(ruta)) {
            Label { Text(texto).foregroundStyle(Color.tinta) } icon: { Image(systemName: icono).foregroundStyle(Color.acento) }
        }
    }
}

/// Tu código QR: quien lo escanea te envía la solicitud de amistad.
private struct MiCodigo: View {
    let handle: String

    private var codigo: UIImage? {
        let filtro = CIFilter.qrCodeGenerator()
        filtro.message = Data(Nativo.shared.enlacePerfil(handle: handle).utf8)
        filtro.correctionLevel = "M"
        guard let salida = filtro.outputImage?.transformed(by: CGAffineTransform(scaleX: 12, y: 12)),
              let cg = CIContext().createCGImage(salida, from: salida.extent)
        else { return nil }
        return UIImage(cgImage: cg)
    }

    var body: some View {
        VStack(spacing: 8) {
            Text(t(T.shared.qr_tu_codigo)).font(.title2.bold()).foregroundStyle(Color.tinta)
            Text(t(T.shared.qr_tu_codigo_sub)).font(.subheadline).foregroundStyle(Color.apagado).multilineTextAlignment(.center)
            if let codigo {
                Image(uiImage: codigo).interpolation(.none).resizable().scaledToFit()
                    .padding(18).frame(width: 240, height: 240)
                    .background(.white, in: .rect(cornerRadius: 24))
                    .padding(.vertical, 12)
                    .accessibilityLabel(t(T.shared.qr_tu_codigo))
            }
            Text("@\(handle)").font(.headline).foregroundStyle(Color.acento)
        }
        .padding(24)
        .presentationDetents([.medium])
        .presentationDragIndicator(.visible)
        .presentationBackground(Color.tarjeta)
    }
}
