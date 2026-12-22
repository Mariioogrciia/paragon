import { NextResponse } from "next/server";
import { getMobileUserId } from "@/lib/mobileAuth";
import { errorMovil } from "@/lib/mensajesApi";
import { getHiddenGems, getTrendingGames } from "@/lib/discover";
import { juegoDeComunidad, juegoDeIgdb } from "@/lib/descubrirMovil";
import { destacadosRecientes, IgdbNotConfiguredError, novedades } from "@/lib/igdb/client";
import { getWishlistIgdbIds } from "@/lib/manualGames";

/**
 * «Qué jugar» en la app (22 dic 2026): lo mismo que /descubrir en la web.
 * Cada lista falla por separado: sin IGDB siguen saliendo las de la comunidad.
 */
export async function GET(req: Request) {
  const userId = await getMobileUserId(req);
  if (!userId) return errorMovil(req, "No autenticado", 401);

  const sinRomper = (nombre: string) => (error: unknown) => {
    if (!(error instanceof IgdbNotConfiguredError)) console.error(`[mobile-descubrir-${nombre}]`, error);
    return [];
  };
  const [destacados, tendencias, lanzamientos, joyas, deseados] = await Promise.all([
    destacadosRecientes(6).catch(sinRomper("destacados")),
    getTrendingGames().catch(sinRomper("tendencias")),
    novedades(12).catch(sinRomper("lanzamientos")),
    getHiddenGems().catch(sinRomper("joyas")),
    getWishlistIgdbIds(userId).catch(sinRomper("deseados")),
  ]);

  return NextResponse.json({
    destacados: destacados.map(juegoDeIgdb),
    tendencias: tendencias.map(juegoDeComunidad),
    lanzamientos: lanzamientos.map(juegoDeIgdb),
    joyas: joyas.map(juegoDeComunidad),
    deseados,
  });
}
