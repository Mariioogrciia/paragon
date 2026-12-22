import { unstable_cache } from "next/cache";
import { NextResponse } from "next/server";
import { getMobileUserId } from "@/lib/mobileAuth";
import { errorMovil } from "@/lib/mensajesApi";
import { noticiaMovil, noticiaValida } from "@/lib/descubrirMovil";
import { getLibrary, getProfileByUserId } from "@/lib/profiles";
import { getGamingNews, noticiasDeTuBiblioteca } from "@/lib/rss";

/**
 * El feed es igual para todo el mundo: una lectura cada 10 minutos, no una
 * por persona. Vacío es que ha fallado, y un fallo no se guarda (por eso se
 * lanza): si no, un corte de un segundo dejaría a todos sin noticias.
 */
const feed = unstable_cache(
  async () => {
    const noticias = await getGamingNews(40);
    if (noticias.length === 0) throw new Error("El feed de noticias ha venido vacío");
    return noticias;
  },
  ["mobile-noticias"],
  { revalidate: 600 },
);

/** Noticias en la app (22 dic 2026): las de tus juegos y las últimas, como /noticias en la web. */
export async function GET(req: Request) {
  const userId = await getMobileUserId(req);
  if (!userId) return errorMovil(req, "No autenticado", 401);

  const [noticias, titulos] = await Promise.all([
    feed().catch((error) => {
      console.error("[mobile-noticias]", error);
      return [];
    }),
    getProfileByUserId(userId)
      .then(async (perfil) => (perfil ? (await getLibrary(perfil)).games.map((g) => g.title) : []))
      .catch((error): string[] => {
        console.error("[mobile-noticias-biblioteca]", error);
        return [];
      }),
  ]);
  const validas = noticias.filter(noticiaValida);
  const propias = noticiasDeTuBiblioteca(validas, titulos).slice(0, 8);
  const yaSalen = new Set(propias.map((n) => n.id));

  return NextResponse.json({
    propias: propias.map(noticiaMovil),
    ultimas: validas.filter((n) => !yaSalen.has(n.id)).slice(0, 20).map(noticiaMovil),
  });
}
