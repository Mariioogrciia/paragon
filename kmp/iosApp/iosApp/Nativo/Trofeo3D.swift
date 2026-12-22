import SceneKit
import SwiftUI
import UIKit

/// El trofeo en 3D, que se gira con el dedo. La copa es el mismo perfil que en
/// Android (ui/vitrina/MallaTrofeo.kt): si cambia uno, cambia el otro.
struct Trofeo3D: UIViewRepresentable {
    /// La luz de alrededor: el color del juego.
    var brillo: Color
    var interactivo = true
    /// Velocidad de salida, en radianes por segundo; luego se queda en un giro lento.
    var impulso: Double = 0
    var descripcion: String?

    func makeCoordinator() -> Giro { Giro() }

    func makeUIView(context: Context) -> SCNView {
        let vista = SCNView()
        vista.backgroundColor = .clear
        vista.antialiasingMode = .multisampling4X
        vista.scene = SCNScene()
        vista.isUserInteractionEnabled = interactivo
        let giro = context.coordinator
        giro.quieto = context.environment.accessibilityReduceMotion
        giro.velocidad = giro.quieto ? 0 : max(impulso, Giro.crucero)

        let copa = SCNNode(geometry: Self.copa)
        copa.eulerAngles.x = 0.14
        vista.scene?.rootNode.addChildNode(copa)
        giro.nodo = copa

        let camara = SCNNode()
        camara.camera = SCNCamera()
        camara.camera?.fieldOfView = 30
        camara.camera?.wantsHDR = true
        camara.position = SCNVector3(0, -0.12, 5.4)
        vista.scene?.rootNode.addChildNode(camara)

        for (x, y, fuerza) in [(Float(-3), Float(4), CGFloat(900)), (4, 1, 350)] {
            let luz = SCNNode()
            luz.light = SCNLight()
            luz.light?.type = .directional
            luz.light?.intensity = fuerza
            luz.position = SCNVector3(x, y, 4)
            luz.look(at: SCNVector3Zero)
            vista.scene?.rootNode.addChildNode(luz)
        }
        if interactivo {
            vista.addGestureRecognizer(UIPanGestureRecognizer(target: giro, action: #selector(Giro.arrastrar)))
            vista.isAccessibilityElement = true
            vista.accessibilityTraits = .image
        } else {
            vista.accessibilityElementsHidden = true
        }
        vista.delegate = giro
        // Si nada se mueve no hace falta redibujar: el arrastre lo pide él.
        vista.rendersContinuously = !giro.quieto
        vista.isPlaying = !giro.quieto
        return vista
    }

    func updateUIView(_ vista: SCNView, context: Context) {
        vista.accessibilityLabel = descripcion
        let color = UIColor(brillo).resolvedColor(with: vista.traitCollection)
        guard context.coordinator.color != color else { return }
        context.coordinator.color = color
        vista.scene?.lightingEnvironment.contents = Self.entorno(color)
        vista.scene?.lightingEnvironment.intensity = 1.5
    }

    static func dismantleUIView(_ vista: SCNView, coordinator: Giro) {
        vista.isPlaying = false
        vista.delegate = nil
    }

    // MARK: - Movimiento

    /// SceneKit llama a `renderer` desde su hilo y el dedo, desde el principal: van con candado.
    final class Giro: NSObject, SCNSceneRendererDelegate {
        static let crucero = 0.55
        weak var nodo: SCNNode?
        var color: UIColor?
        var quieto = false
        var velocidad = 0.0
        private var angulo = 0.0
        private var ultimo: TimeInterval?
        private var tocando = false
        private let candado = NSLock()

        func renderer(_ renderer: SCNSceneRenderer, updateAtTime ahora: TimeInterval) {
            candado.lock()
            defer { candado.unlock() }
            let dt = min(ahora - (ultimo ?? ahora), 0.05)
            ultimo = ahora
            guard !tocando, !quieto else { return }
            // El impulso se va perdiendo hasta el giro lento, en el sentido que llevara.
            let meta = velocidad < 0 ? -Self.crucero : Self.crucero
            velocidad += (meta - velocidad) * (1 - exp(-1.6 * dt))
            angulo += velocidad * dt
            nodo?.eulerAngles.y = Float(angulo)
        }

        @objc func arrastrar(_ gesto: UIPanGestureRecognizer) {
            let paso = Double(gesto.translation(in: gesto.view).x) * 0.012
            gesto.setTranslation(.zero, in: gesto.view)
            candado.lock()
            defer { candado.unlock() }
            angulo += paso
            nodo?.eulerAngles.y = Float(angulo)
            switch gesto.state {
            case .began: tocando = true
            case .ended, .cancelled, .failed:
                tocando = false
                velocidad = min(max(Double(gesto.velocity(in: gesto.view).x) * 0.012, -22), 22)
            default: break
            }
        }
    }

    // MARK: - La copa

    /// Radio y altura, de abajo arriba por fuera y, desde el borde, hacia abajo por dentro.
    private static let perfil: [(Float, Float)] = [
        (0, -1.25),
        (0.60, -1.25), (0.60, -1.04), (0.54, -0.99), (0.36, -0.95), (0.36, -0.86),
        (0.20, -0.76), (0.12, -0.58), (0.11, -0.40), (0.20, -0.31), (0.20, -0.25), (0.12, -0.17),
        (0.30, -0.06), (0.50, 0.12), (0.63, 0.38), (0.69, 0.68), (0.72, 0.94), (0.77, 0.98), (0.77, 1.0),
        (0.68, 1.0), (0.62, 0.62), (0.44, 0.24), (0, 0.10),
    ]

    private static let copa: SCNGeometry = {
        var puntos: [SCNVector3] = []
        var normales: [SCNVector3] = []
        // Cada cara, plana y con su normal: las facetas de la gema de la marca.
        func cara(_ a: SCNVector3, _ b: SCNVector3, _ c: SCNVector3, _ d: SCNVector3, _ n: SCNVector3) {
            puntos += [a, b, c, a, c, d]
            normales += Array(repeating: n, count: 6)
        }

        let gajos = 24
        for (abajo, arriba) in zip(perfil, perfil.dropFirst()) {
            let (r0, y0) = abajo, (r1, y1) = arriba
            let largo = hypotf(r1 - r0, y1 - y0)
            let nr = (y1 - y0) / largo, ny = -(r1 - r0) / largo
            for j in 0 ..< gajos {
                let a = 2 * Float.pi * Float(j) / Float(gajos), b = 2 * Float.pi * Float(j + 1) / Float(gajos)
                let m = (a + b) / 2
                cara(
                    SCNVector3(r0 * cosf(a), y0, r0 * sinf(a)), SCNVector3(r1 * cosf(a), y1, r1 * sinf(a)),
                    SCNVector3(r1 * cosf(b), y1, r1 * sinf(b)), SCNVector3(r0 * cosf(b), y0, r0 * sinf(b)),
                    SCNVector3(nr * cosf(m), ny, nr * sinf(m))
                )
            }
        }

        // Las asas: un tubo a lo largo de una curva de Bézier en el plano Z = 0.
        let px: [Float] = [0.70, 1.38, 1.16, 0.46], py: [Float] = [0.80, 0.98, 0.10, 0.10]
        func bezier(_ p: [Float], _ t: Float) -> Float {
            let u = 1 - t
            let a = u * u * u * p[0], b = 3 * u * u * t * p[1]
            let c = 3 * u * t * t * p[2], d = t * t * t * p[3]
            return a + b + c + d
        }
        func derivada(_ p: [Float], _ t: Float) -> Float {
            let u = 1 - t
            let a = 3 * u * u * (p[1] - p[0]), b = 6 * u * t * (p[2] - p[1])
            return a + b + 3 * t * t * (p[3] - p[2])
        }
        func normal(_ t: Float, _ f: Float, _ lado: Float) -> SCNVector3 {
            let dx = derivada(px, t), dy = derivada(py, t), l = hypotf(dx, dy)
            return SCNVector3(dy / l * cosf(f) * lado, -dx / l * cosf(f), sinf(f))
        }
        func punto(_ t: Float, _ f: Float, _ lado: Float) -> SCNVector3 {
            let n = normal(t, f, lado), grosor: Float = 0.062
            return SCNVector3(bezier(px, t) * lado + n.x * grosor, bezier(py, t) + n.y * grosor, n.z * grosor)
        }
        let tramos = 12, lados = 8
        for lado in [Float(1), -1] {
            for i in 0 ..< tramos {
                let t0 = Float(i) / Float(tramos), t1 = Float(i + 1) / Float(tramos)
                for j in 0 ..< lados {
                    let f0 = 2 * Float.pi * Float(j) / Float(lados), f1 = 2 * Float.pi * Float(j + 1) / Float(lados)
                    cara(
                        punto(t0, f0, lado), punto(t1, f0, lado), punto(t1, f1, lado), punto(t0, f1, lado),
                        normal((t0 + t1) / 2, (f0 + f1) / 2, lado)
                    )
                }
            }
        }

        let geometria = SCNGeometry(
            sources: [SCNGeometrySource(vertices: puntos), SCNGeometrySource(normals: normales)],
            elements: [SCNGeometryElement(indices: (0 ..< Int32(puntos.count)).map { $0 }, primitiveType: .triangles)]
        )
        let metal = SCNMaterial()
        metal.lightingModel = .physicallyBased
        metal.diffuse.contents = UIColor(red: 0.80, green: 0.90, blue: 0.95, alpha: 1)
        metal.metalness.contents = 1.0
        metal.roughness.contents = 0.24
        metal.isDoubleSided = true
        geometria.materials = [metal]
        return geometria
    }()

    /// Lo que refleja el metal: techo claro, el color del juego a media altura y suelo oscuro.
    private static func entorno(_ color: UIColor) -> UIImage {
        let lado = CGSize(width: 256, height: 128)
        return UIGraphicsImageRenderer(size: lado).image { c in
            let tonos = [UIColor(white: 1, alpha: 1), color, UIColor(white: 0.10, alpha: 1), UIColor(white: 0.03, alpha: 1)]
            let g = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: tonos.map(\.cgColor) as CFArray, locations: [0, 0.45, 0.62, 1])
            if let g { c.cgContext.drawLinearGradient(g, start: .zero, end: CGPoint(x: 0, y: lado.height), options: []) }
            // Dos focos: los destellos que recorren la copa al girar.
            UIColor(white: 1, alpha: 0.95).setFill()
            c.fill(CGRect(x: 40, y: 14, width: 16, height: 66))
            c.fill(CGRect(x: 168, y: 24, width: 10, height: 50))
        }
    }
}
