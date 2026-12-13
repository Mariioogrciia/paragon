import Link from "@/components/Enlace";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { BackButton } from "@/components/BackButton";
import { CollectionProgress } from "@/components/CollectionProgress";
import { LibraryGrid } from "@/components/LibraryGrid";
import { ProfileTabsNav } from "@/components/ProfileTabsNav";
import { TrophyCountRow } from "@/components/TrophyCounts";
import { listCollections } from "@/lib/collections";
import { getLibrary, getProfileByHandle } from "@/lib/profiles";
import { ocultosDelPerfil } from "@/lib/retirados";
import { summarise } from "@/lib/stats";
import type { GameStatus, SortKey } from "@/lib/stats";
import type { Game } from "@/lib/types";

// Copiada tal cual de `/u/[handle]` al mudar aquí la biblioteca: el panel
// enlaza con `?estado=a-punto` y `?estado=abandonado`, y esos enlaces ahora
// apuntan a esta ruta.
const ESTADOS_VALIDOS = [
  "platinado",
  "completado",
  "en-curso",
  "sin-empezar",
  "deseados",
  "a-punto",
  "abandonado",
];

const ORDENES_VALIDOS = ["reciente", "progreso", "titulo", "pendientes", "asequible", "horas"];

/**
 * Lo que la rejilla no usa no viaja al navegador (auditoría 13 dic 2026: la
 * biblioteca metía 405 KB de datos en el HTML). Las reseñas enteras, el XP
 * por plataforma o el id de IGDB no se pintan ni filtran aquí.
 */
function paraLaRejilla(g: Game): Game {
  const copia = { ...g };
  delete copia.review;
  delete copia.reviewDate;
  delete copia.steamTrophyXp;
  delete copia.xboxTrophyXp;
  delete copia.epicTrophyXp;
  delete copia.igdbId;
  delete copia.service;
  delete copia.playtimeRecentMinutes;
  return copia;
}

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  return { title: `Biblioteca de @${handle} · Paragon` };
}

/**
 * La biblioteca, en su propia ruta.
 *
 * Antes era una pestaña dentro de `/u/[handle]`, y como `SectionTabs`
 * renderiza todas las pestañas en el servidor (las oculta, no las
 * desmonta), `LibraryGrid` —que es de cliente— recibía los juegos enteros
 * en CADA visita al perfil aunque nadie mirara la biblioteca: 291 juegos,
 * 1.030 KB de HTML por visita. Aquí solo se paga ese precio si de verdad
 * vienes a ver la biblioteca.
 */
export default async function BibliotecaPage({
  params,
  searchParams,
}: {
  params: Promise<{ handle: string }>;
  searchParams: Promise<{ estado?: string; orden?: string }>;
}) {
  const t = await getTranslations("Biblioteca");
  const { handle } = await params;
  const { estado, orden } = await searchParams;
  const initialStatus = ESTADOS_VALIDOS.includes(estado ?? "")
    ? (estado as GameStatus)
    : undefined;
  // `?orden=horas`: a dónde lleva "Ver todas" de Horas por juego en
  // Estadísticas (PlaytimeBarChart.tsx) — mismo mecanismo que `?estado=`.
  const initialSort = ORDENES_VALIDOS.includes(orden ?? "") ? (orden as SortKey) : undefined;

  const profile = await getProfileByHandle(handle);
  if (!profile) notFound();

  const session = await auth();
  const esMio = session?.user?.id === profile.userId;

  const { games: todos } = await getLibrary(profile);
  // Los que su dueño ocultó de su perfil público (lib/retirados.ts) no se
  // ven en la biblioteca de otra persona (8 nov 2026).
  const ocultos = esMio ? new Set<string>() : await ocultosDelPerfil(profile.userId);
  const games = ocultos.size > 0 ? todos.filter((g) => !ocultos.has(g.id)) : todos;
  // Las carpetas son de quien mira, no de quien se mira — mismo criterio
  // que en la ficha de un juego.
  const carpetas = await listCollections(profile.userId);
  const stats = summarise(games);

  return (
    <div>
      <BackButton fallbackHref={`/u/${handle}`} />
      <p className="mb-1 text-xs font-bold uppercase tracking-widest text-muted">
        <Link href={`/u/${handle}`} className="hover:underline">
          @{handle}
        </Link>{" "}
        / {t("BibliotecaPage.breadcrumb")}
      </p>
      <h1 className="mb-6 font-heading text-3xl font-bold uppercase tracking-wide">{t("BibliotecaPage.title")}</h1>

      <ProfileTabsNav handle={handle} juegos={stats.juegos} esMio={esMio} />

      <div className="space-y-9">
        <CollectionProgress collections={carpetas} games={games} handle={handle} />
        <TrophyCountRow counts={stats.counts} tieneMetales={stats.tieneMetales} logrosSinMetal={stats.logrosSinMetal} />
        <section>
          <div className="mb-4 flex flex-wrap items-center gap-3.5">
            <h2 className="font-heading text-2xl font-bold">{t("BibliotecaPage.gamesHeading")}</h2>
            <span className="text-[0.8125rem] text-muted">
              {/* Mismo número que la pestaña (sin deseados); los deseados, aparte. */}
              {t("BibliotecaPage.gamesCount", { count: stats.juegos })}
              {games.length > stats.juegos && ` · ${t("BibliotecaPage.wishlistCount", { count: games.length - stats.juegos })}`}
            </span>
          </div>

          <LibraryGrid
            games={games.map(paraLaRejilla)}
            handle={handle}
            collections={carpetas}
            esMio={esMio}
            initialStatus={initialStatus}
            initialSort={initialSort}
          />
        </section>
      </div>
    </div>
  );
}
