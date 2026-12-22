import { NextResponse } from "next/server";
import { getMobileUserId } from "@/lib/mobileAuth";
import { errorMovil } from "@/lib/mensajesApi";
import { partidoMovil, partidoReal } from "@/lib/descubrirMovil";
import { getAllPandaScoreMatches } from "@/lib/pandascore";

/** Partidos de eSports en la app (22 dic 2026): los de /esports en la web. */
export async function GET(req: Request) {
  const userId = await getMobileUserId(req);
  if (!userId) return errorMovil(req, "No autenticado", 401);

  const { live, upcoming, past } = await getAllPandaScoreMatches().catch((error) => {
    console.error("[mobile-esports]", error);
    return { live: [], upcoming: [], past: [] };
  });
  return NextResponse.json({
    directo: live.filter(partidoReal).map(partidoMovil),
    proximos: upcoming.filter(partidoReal).slice(0, 30).map(partidoMovil),
    resultados: past.filter(partidoReal).slice(0, 20).map(partidoMovil),
  });
}
