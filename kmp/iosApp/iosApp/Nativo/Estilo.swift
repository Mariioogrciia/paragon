import Shared
import SwiftUI
import UIKit

// Los colores del tema elegido (los mismos que en Compose), para claro y oscuro.
extension Color {
    static var fondo: Color { delTema { $0.fondo } }
    static var tarjeta: Color { delTema { $0.tarjeta } }
    static var tarjeta2: Color { delTema { $0.tarjeta2 } }
    static var borde: Color { delTema { $0.borde } }
    static var tinta: Color { delTema { $0.tinta } }
    static var apagado: Color { delTema { $0.apagado } }
    static var acento: Color { delTema { $0.acento } }
    static var sobreAcento: Color { delTema { $0.sobreAcento } }
    static var peligro: Color { delTema { $0.peligro } }
    /// El de un platino, y el negro de la vitrina y la celebración.
    static let platino = Color(red: 0.75, green: 0.89, blue: 0.95)
    static let negro = Color(red: 0.02, green: 0.027, blue: 0.043)

    private static func delTema(_ cual: (ColoresNativos) -> Int32) -> Color {
        let claro = UIColor(argb: cual(Estado.comun.claros))
        let oscuro = UIColor(argb: cual(Estado.comun.oscuros))
        return Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? oscuro : claro })
    }

    init(argb: Int32) { self.init(uiColor: UIColor(argb: argb)) }

    /// Este color con una parte de otro, en claro y en oscuro.
    func con(_ otro: Color, _ parte: CGFloat) -> Color {
        let a = UIColor(self), b = UIColor(otro)
        return Color(uiColor: UIColor { a.resolvedColor(with: $0).mezclado(b.resolvedColor(with: $0), parte) })
    }
}

extension UIColor {
    convenience init(argb: Int32) {
        let n = UInt32(bitPattern: argb)
        self.init(
            red: CGFloat(n >> 16 & 0xFF) / 255, green: CGFloat(n >> 8 & 0xFF) / 255,
            blue: CGFloat(n & 0xFF) / 255, alpha: CGFloat(n >> 24 & 0xFF) / 255
        )
    }

    fileprivate func mezclado(_ otro: UIColor, _ t: CGFloat) -> UIColor {
        var a = (CGFloat(0), CGFloat(0), CGFloat(0)), b = a
        getRed(&a.0, green: &a.1, blue: &a.2, alpha: nil)
        otro.getRed(&b.0, green: &b.1, blue: &b.2, alpha: nil)
        return UIColor(red: a.0 + (b.0 - a.0) * t, green: a.1 + (b.1 - a.1) * t, blue: a.2 + (b.2 - a.2) * t, alpha: 1)
    }

    /// Si encima se lee mejor el negro que el blanco.
    var esClaro: Bool {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0
        getRed(&r, green: &g, blue: &b, alpha: nil)
        return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.6
    }
}

/// Se encoge un poco al tocarlo: todo lo que se pulsa responde.
struct Pulsable: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) private var quieto

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .contentShape(Rectangle())
            .scaleEffect(configuration.isPressed && !quieto ? 0.97 : 1)
            .opacity(configuration.isPressed ? 0.75 : 1)
            .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
    }
}

/// Botón ancho. Con `fondo`, relleno de ese color; sin él, de cristal.
struct BotonGrande: View {
    let texto: String
    let icono: String
    var fondo: Color?
    var letra: Color?
    let accion: () -> Void

    var body: some View {
        Button(action: accion) { EtiquetaGrande(texto: texto, icono: icono, fondo: fondo, letra: letra) }
            .buttonStyle(Pulsable())
    }
}

/// El dibujo del botón, aparte para usarlo también con `ShareLink`.
struct EtiquetaGrande: View {
    let texto: String
    let icono: String
    var fondo: Color?
    var letra: Color?

    var body: some View {
        let forma = RoundedRectangle(cornerRadius: 18, style: .continuous)
        let etiqueta = Label(texto, systemImage: icono)
            .font(.headline)
            .lineLimit(1)
            .minimumScaleFactor(0.8)
            .frame(maxWidth: .infinity, minHeight: 54)
            .padding(.horizontal, 12)
        if let fondo {
            etiqueta
                .foregroundStyle(letra ?? (UIColor(fondo).esClaro ? .black : .white))
                .background(fondo, in: forma)
        } else {
            etiqueta.foregroundStyle(letra ?? .tinta).cristal(forma)
        }
    }
}

extension View {
    /// Liquid Glass en iOS 26; antes, el material translúcido de siempre.
    @ViewBuilder
    func cristal<Forma: Shape>(_ forma: Forma) -> some View {
        // Con un Xcode anterior al 26 esa función no existe ni para nombrarla.
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            glassEffect(.regular.interactive(), in: forma)
        } else {
            background(.ultraThinMaterial, in: forma)
        }
        #else
        background(.ultraThinMaterial, in: forma)
        #endif
    }
}

struct TituloSeccion: View {
    let texto: String

    var body: some View {
        Text(texto)
            .font(.title2.bold())
            .foregroundStyle(Color.tinta)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 20)
            .accessibilityAddTraits(.isHeader)
    }
}

/// No se ha podido leer: se dice y se deja reintentar.
struct SinDatos: View {
    var texto = t(T.shared.error_conexion)
    let reintentar: () -> Void

    var body: some View {
        ContentUnavailableView {
            Label(texto, systemImage: "wifi.slash")
        } actions: {
            Button(t(T.shared.comun_reintentar), action: reintentar).buttonStyle(.borderedProminent)
        }
    }
}

struct Barra: View {
    let percent: Int32
    var color: Color = .acento

    var body: some View {
        Capsule().fill(Color.tinta.opacity(0.16))
            .frame(height: 6)
            .overlay(alignment: .leading) {
                GeometryReader { g in
                    Capsule().fill(color).frame(width: g.size.width * CGFloat(min(max(percent, 0), 100)) / 100)
                }
            }
            .accessibilityHidden(true)
    }
}
