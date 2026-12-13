import { resumenInformeCsp } from "@/lib/csp";
import { registrar } from "@/lib/registro";
import { dentroDelLimite, ipDe } from "@/lib/rateLimit";

/**
 * Informes de la CSP en modo solo informar (lib/csp.ts). Se apuntan en
 * Admin → Registro como aviso, una vez por hora por cada (directiva,
 * origen bloqueado): un mismo fallo sale en cada visita de cada persona y
 * llenaría el registro.
 */
export async function POST(request: Request) {
  // Un informe de verdad ocupa menos de 2 KB; no se leen cuerpos grandes.
  if (Number(request.headers.get("content-length") ?? 0) > 16_384) return new Response(null, { status: 413 });
  // Antes de leer nada, y con la IP buena en Cloud Run (lib/rateLimit.ts): con
  // una IP inventada en cada envío se podía llenar el registro (auditoría 13
  // dic 2026). Al pasarse, 429, para que se note.
  if (!(await dentroDelLimite(`csp:${ipDe(request.headers)}`, 20, 600))) return new Response(null, { status: 429 });
  const cuerpo = await request.json().catch(() => null);
  const informe = resumenInformeCsp(cuerpo);
  if (informe) {
    const nuevo =
      (await dentroDelLimite(`csp:${informe.directiva}:${informe.bloqueado}`, 1, 3600)) &&
      // Y un techo para todos juntos: muchas IPs con orígenes distintos no
      // pueden apuntar más de 60 avisos de CSP por hora.
      (await dentroDelLimite("csp:total", 60, 3600));
    if (nuevo) await registrar("aviso", "cliente", `CSP bloquearía ${informe.bloqueado || "algo"} (${informe.directiva})`, informe);
  }
  return new Response(null, { status: 204 });
}
