import Shared
import SwiftUI
import UIKit

/// Portadas e iconos: una descarga por dirección y, de cada portada, el color
/// de su juego (el dominante, llevado por Kotlin a uno que se lea).
@MainActor
final class Fotos {
    static let comun = Fotos()

    private let memoria: NSCache<NSString, UIImage> = {
        let c = NSCache<NSString, UIImage>()
        c.countLimit = 250
        return c
    }()
    private var tonos: [String: Int32] = [:]

    func yaLeida(_ url: String?) -> UIImage? {
        url.flatMap { memoria.object(forKey: $0 as NSString) }
    }

    func foto(_ url: String?) async -> UIImage? {
        guard let url, let direccion = URL(string: url) else { return nil }
        if let f = yaLeida(url) { return f }
        guard let (datos, respuesta) = try? await URLSession.shared.data(from: direccion),
              (respuesta as? HTTPURLResponse)?.statusCode == 200,
              let cruda = UIImage(data: datos)
        else { return nil }
        let lista = await cruda.byPreparingForDisplay() ?? cruda
        memoria.setObject(lista, forKey: url as NSString)
        return lista
    }

    /// nil sin portada: quien lo pide usa el acento.
    func tono(_ url: String?, oscuro: Bool) async -> Color? {
        guard let url else { return nil }
        if tonos[url] == nil, let f = await foto(url), let d = Self.dominante(f) { tonos[url] = d }
        return tonos[url].map { Color(argb: Nativo.shared.tonoLegible(argb: $0, oscuro: oscuro)) }
    }

    /// El tono que más pesa en la portada; lo gris y lo casi negro apenas cuentan.
    private static func dominante(_ imagen: UIImage) -> Int32? {
        let lado = 28
        guard let cg = imagen.cgImage else { return nil }
        var pixeles = [UInt8](repeating: 0, count: lado * lado * 4)
        let pintado = pixeles.withUnsafeMutableBytes { memoria -> Bool in
            guard let c = CGContext(
                data: memoria.baseAddress, width: lado, height: lado, bitsPerComponent: 8, bytesPerRow: lado * 4,
                space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
            ) else { return false }
            c.draw(cg, in: CGRect(x: 0, y: 0, width: lado, height: lado))
            return true
        }
        guard pintado else { return nil }

        var cajas = [(peso: Double, r: Double, g: Double, b: Double)](repeating: (0, 0, 0, 0), count: 12)
        for i in stride(from: 0, to: pixeles.count, by: 4) {
            let r = Double(pixeles[i]) / 255, g = Double(pixeles[i + 1]) / 255, b = Double(pixeles[i + 2]) / 255
            let mayor = max(r, g, b), menor = min(r, g, b), croma = mayor - menor
            var tono = 0.0
            if croma > 0 {
                if mayor == r { tono = ((g - b) / croma).truncatingRemainder(dividingBy: 6) }
                else if mayor == g { tono = (b - r) / croma + 2 }
                else { tono = (r - g) / croma + 4 }
                if tono < 0 { tono += 6 }
            }
            let peso = croma * croma + 0.002
            let caja = min(11, Int(tono * 2))
            cajas[caja].peso += peso
            cajas[caja].r += r * peso
            cajas[caja].g += g * peso
            cajas[caja].b += b * peso
        }
        guard let mejor = cajas.max(by: { $0.peso < $1.peso }), mejor.peso > 0 else { return nil }
        func canal(_ v: Double) -> UInt32 { UInt32(min(max(v / mejor.peso, 0), 1) * 255) }
        return Int32(bitPattern: 0xFF00_0000 | canal(mejor.r) << 16 | canal(mejor.g) << 8 | canal(mejor.b))
    }
}

/// Una imagen que llena su hueco. Mientras llega (o si no hay), el fondo de tarjeta.
struct Caratula: View {
    let url: String?
    var entera = false
    @State private var foto: UIImage?

    var body: some View {
        Color.tarjeta2.opacity(entera ? 0 : 1)
            .overlay {
                if let foto = foto ?? Fotos.comun.yaLeida(url) {
                    Image(uiImage: foto).resizable().aspectRatio(contentMode: entera ? .fit : .fill).transition(.opacity)
                }
            }
            .clipped()
            .accessibilityHidden(true)
            .task(id: url) {
                foto = Fotos.comun.yaLeida(url)
                guard foto == nil else { return }
                let nueva = await Fotos.comun.foto(url)
                withAnimation(.easeOut(duration: 0.2)) { foto = nueva }
            }
    }
}
