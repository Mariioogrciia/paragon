import { NextResponse } from "next/server";
import { getMobileUserId } from "@/lib/mobileAuth";
import { errorMovil } from "@/lib/mensajesApi";
import { juegoDeIgdb } from "@/lib/descubrirMovil";
import { getGame } from "@/lib/igdb/client";

/**
 * Un juego de Descubrir al tocarlo en la app: lo que no cabe en la lista
 * (de qué va, quién lo hace). `juego: null` si IGDB no lo tiene o no responde.
 */
export async function GET(req: Request, { params }: { params: Promise<{ igdbId: string }> }) {
  const userId = await getMobileUserId(req);
  if (!userId) return errorMovil(req, "No autenticado", 401);
  // Va dentro de la consulta a IGDB: solo un entero positivo.
  const { igdbId } = await params;
  if (!/^[1-9]\d{0,9}$/.test(igdbId)) return errorMovil(req, "Elige un juego de los resultados.", 400);

  const juego = await getGame(Number(igdbId)).catch((error) => {
    console.error("[mobile-descubrir-juego]", error);
    return null;
  });
  return NextResponse.json({
    juego: juego && {
      ...juegoDeIgdb(juego),
      resumen: juego.summary ?? null,
      developer: juego.developer ?? null,
      publisher: juego.publisher ?? null,
    },
  });
}
