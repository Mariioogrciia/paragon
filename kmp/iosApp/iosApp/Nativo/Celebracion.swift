import Shared
import SwiftUI
import UIKit

/// La celebración de un platino: a toda la pantalla y siempre en negro. El
/// trofeo cae girando, golpea (vibración, onda y confeti) y aparece el texto.
/// No se cierra sola. Con «Reducir movimiento», el trofeo ya está en su sitio.
struct Celebracion: View {
    let platino: PlatinoNativo
    @Environment(\.accessibilityReduceMotion) private var quieto
    @State private var color = Color.platino
    @State private var caido = false
    @State private var onda = false
    @State private var texto = false
    @State private var confeti = false
    @State private var imagen: Image?

    var body: some View {
        ZStack {
            Color.negro.ignoresSafeArea()
            Rayos(color: color, quieto: quieto).ignoresSafeArea()
            GeometryReader { g in
                Circle()
                    .stroke(color.opacity(onda ? 0 : 0.7), lineWidth: onda ? 1 : 4)
                    .frame(width: g.size.width * (onda ? 2.2 : 0.4))
                    .position(x: g.size.width / 2, y: g.size.height * 0.36)
                    .opacity(caido && !quieto ? 1 : 0)
            }
            VStack(spacing: 0) {
                GeometryReader { g in
                    Trofeo3D(brillo: color, impulso: 17, descripcion: t(T.shared.vit_trofeo_de, platino.titulo))
                        .scaleEffect(caido ? 1 : 0.35)
                        .offset(y: caido ? 0 : -g.size.height * 0.7)
                }
                letras
                    .opacity(texto ? 1 : 0)
                    .offset(y: texto ? 0 : 28)
            }
            .padding(.horizontal, 24)
            if confeti { Confeti().ignoresSafeArea().allowsHitTesting(false).accessibilityHidden(true) }
        }
        .environment(\.colorScheme, .dark)
        .accessibilityAddTraits(.isModal)
        .task { await celebrar() }
    }

    private var letras: some View {
        VStack(spacing: 6) {
            Text(t(T.shared.cel_platino)).font(.system(size: 54, weight: .black)).foregroundStyle(Color.platino)
                .lineLimit(1).minimumScaleFactor(0.6)
            Text(platino.titulo).font(.title2.bold()).foregroundStyle(.white).lineLimit(3)
            if let numero = platino.numero { Text(numero).foregroundStyle(.white.opacity(0.72)) }
            VStack(spacing: 10) {
                if let imagen {
                    ShareLink(item: imagen, preview: SharePreview(platino.titulo, image: imagen)) {
                        EtiquetaGrande(texto: t(T.shared.comun_compartir), icono: "square.and.arrow.up", fondo: color)
                    }
                    .buttonStyle(Pulsable())
                }
                BotonGrande(texto: t(T.shared.cel_ver_vitrina), icono: "trophy.fill", letra: .white) {
                    let juego = platino.id
                    cerrar()
                    Estado.comun.abrir(destino: DestinoNativo(pestana: 3, seccion: nil, ruta: nil, vitrina: true, juego: juego))
                }
            }
            .padding(.top, 18)
            Button(t(T.shared.cel_seguir)) { cerrar() }
                .font(.headline).foregroundStyle(.white.opacity(0.8))
                .frame(minHeight: 48)
                .buttonStyle(Pulsable())
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: 520)
    }

    private func celebrar() async {
        async let tono = Fotos.comun.tono(platino.portada, oscuro: true)
        if quieto {
            caido = true
        } else {
            withAnimation(.spring(duration: 0.7, bounce: 0.4)) { caido = true }
            try? await Task.sleep(for: .milliseconds(380))
        }
        HapticosKt.hapticos.trofeo(metal: "platino")
        if !quieto {
            confeti = true
            withAnimation(.easeOut(duration: 1.1)) { onda = true }
            try? await Task.sleep(for: .milliseconds(260))
        }
        withAnimation(quieto ? nil : .easeOut(duration: 0.42)) { texto = true }
        if let tono = await tono { withAnimation(.easeInOut) { color = tono } }
        imagen = await ImagenPlatino.crear(platino, color: color)
    }

    private func cerrar() {
        Nativo.shared.platinoCelebrado(juego: platino.id)
        Estado.comun.celebrando = nil
    }
}

/// Haces de luz del color del juego, girando despacio detrás del trofeo.
private struct Rayos: View {
    let color: Color
    let quieto: Bool

    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 30, paused: quieto)) { momento in
            let vuelta = momento.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 48) / 48 * 2 * .pi
            Canvas { c, tamano in
                let centro = CGPoint(x: tamano.width / 2, y: tamano.height * 0.36)
                let luz = GraphicsContext.Shading.radialGradient(
                    Gradient(colors: [color.opacity(0.34), color.opacity(0)]), center: centro, startRadius: 0, endRadius: tamano.width * 0.95
                )
                for i in 0 ..< 12 {
                    let a = vuelta + Double(i) * .pi / 6
                    var rayo = Path()
                    rayo.move(to: centro)
                    for lado in [a - 0.11, a + 0.11] {
                        rayo.addLine(to: CGPoint(x: centro.x + cos(lado) * tamano.height, y: centro.y + sin(lado) * tamano.height))
                    }
                    rayo.closeSubpath()
                    c.fill(rayo, with: luz)
                }
            }
        }
        .accessibilityHidden(true)
    }
}

private struct Confeti: UIViewRepresentable {
    func makeUIView(context: Context) -> Lienzo { Lienzo() }
    func updateUIView(_ vista: Lienzo, context: Context) {}

    final class Lienzo: UIView {
        override class var layerClass: AnyClass { CAEmitterLayer.self }
        private var lanzado = false

        override func layoutSubviews() {
            super.layoutSubviews()
            guard let capa = layer as? CAEmitterLayer, bounds.width > 0 else { return }
            capa.emitterPosition = CGPoint(x: bounds.midX, y: -12)
            capa.emitterSize = CGSize(width: bounds.width, height: 1)
            guard !lanzado else { return }
            lanzado = true
            capa.emitterShape = .line
            let papel = UIGraphicsImageRenderer(size: CGSize(width: 9, height: 14)).image { c in
                UIColor.white.setFill()
                c.fill(CGRect(x: 0, y: 0, width: 9, height: 14))
            }
            let colores: [UIColor] = [.white, UIColor(Color.platino), .systemYellow, .systemTeal, .systemPink]
            capa.emitterCells = colores.map { color in
                let trozo = CAEmitterCell()
                trozo.contents = papel.cgImage
                trozo.color = color.cgColor
                trozo.birthRate = 22
                trozo.lifetime = 6
                trozo.velocity = 260
                trozo.velocityRange = 120
                trozo.emissionLongitude = .pi / 2
                trozo.emissionRange = .pi / 5
                trozo.yAcceleration = 130
                trozo.spin = 3
                trozo.spinRange = 5
                trozo.scale = 0.7
                trozo.scaleRange = 0.35
                return trozo
            }
            capa.beginTime = CACurrentMediaTime()
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.4) { [weak capa] in capa?.birthRate = 0 }
        }
    }
}

/// La imagen que se comparte: la portada, el platino y tu nombre.
@MainActor
enum ImagenPlatino {
    static func crear(_ platino: PlatinoNativo, color: Color) async -> Image? {
        let portada = await Fotos.comun.foto(platino.portada)
        let dibujo = ImageRenderer(content: Tarjeta(platino: platino, portada: portada, color: color, handle: Estado.comun.cuenta?.handle ?? ""))
        dibujo.scale = 3
        return dibujo.uiImage.map(Image.init(uiImage:))
    }

    private struct Tarjeta: View {
        let platino: PlatinoNativo
        let portada: UIImage?
        let color: Color
        let handle: String

        var body: some View {
            ZStack(alignment: .bottomLeading) {
                Color.negro
                if let portada {
                    Image(uiImage: portada).resizable().scaledToFill().frame(width: 360, height: 450).clipped()
                }
                LinearGradient(colors: [.clear, Color.negro.opacity(0.95)], startPoint: .center, endPoint: .bottom)
                VStack(alignment: .leading, spacing: 6) {
                    Label(t(T.shared.comparte_badge_platino), systemImage: "trophy.fill").font(.headline).foregroundStyle(color)
                    Text(platino.titulo).font(.system(size: 30, weight: .heavy)).foregroundStyle(.white).lineLimit(3)
                    HStack {
                        Text("@\(handle)")
                        Spacer()
                        if platino.totales > 0 { Text("\(platino.conseguidos)/\(platino.totales)") }
                    }
                    .font(.subheadline).foregroundStyle(.white.opacity(0.8))
                    Text("paragontrophies.com").font(.footnote).foregroundStyle(.white.opacity(0.6))
                }
                .padding(22)
            }
            .frame(width: 360, height: 450)
        }
    }
}
