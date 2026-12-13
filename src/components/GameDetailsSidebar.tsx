/**
 * Panel "Detalles" de la ficha de juego (`/juego/[id]`) — desarrollador,
 * editor, fecha de lanzamiento, plataformas, géneros, temas, modos de juego
 * y enlaces oficiales. Todo viene de IGDB (`getGameDetails`), así que
 * cualquier campo puede faltar según lo que tenga catalogado ese juego
 * concreto — cada fila se oculta sola si no hay dato, no se rellena con
 * nada inventado.
 */
import { enlaceAfiliado, relTienda } from "@/lib/afiliados";
import { SiteIcon } from "@/components/SiteIcon";
import { getLocale, getTranslations } from "next-intl/server";
import { nombreGenero, plataformasOrdenadas } from "@/lib/generosPlataformas";

interface Props {
  developer?: string;
  publisher?: string;
  releaseLabel?: string;
  platforms: string[];
  genres: string[];
  themes: string[];
  gameModes: string[];
  websites: { label: string; url: string }[];
  franchises?: string[];
}

function Fila({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[0.6875rem] font-bold uppercase tracking-widest text-muted">{label}</p>
      <div className="mt-1 text-sm font-semibold">{children}</div>
    </div>
  );
}

function Chips({ items }: { items: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <span
          key={item}
          className="rounded-md bg-surface-2 px-2 py-0.5 text-xs font-semibold"
          style={{ border: "1px solid var(--border)" }}
        >
          {item}
        </span>
      ))}
    </div>
  );
}

export async function GameDetailsSidebar({ developer, publisher, releaseLabel, platforms, genres, themes, gameModes, websites, franchises }: Props) {
  const hayAlgo =
    developer || publisher || releaseLabel || platforms.length > 0 || genres.length > 0 || themes.length > 0 || gameModes.length > 0 || websites.length > 0 || (franchises && franchises.length > 0);
  if (!hayAlgo) return null;

  const [t, idioma] = await Promise.all([getTranslations("Biblioteca.GameDetailsSidebar"), getLocale()]);
  // IGDB los da en inglés y con abreviaturas mezcladas (auditoría 13 dic 2026).
  const traducir = (lista: string[]) => lista.map((x) => nombreGenero(x, idioma));

  return (
    <aside
      className="space-y-4 rounded-2xl p-5"
      style={{ border: "1px solid var(--border)", background: "var(--surface)" }}
    >
      <h2 className="font-heading text-lg font-bold uppercase tracking-wide">{t("title")}</h2>

      {developer && <Fila label={t("developer")}>{developer}</Fila>}
      {publisher && publisher !== developer && <Fila label={t("publisher")}>{publisher}</Fila>}
      {releaseLabel && <Fila label={t("releaseDate")}>{releaseLabel}</Fila>}
      {platforms.length > 0 && (
        <Fila label={t("platforms")}>
          <Chips items={plataformasOrdenadas(platforms)} />
        </Fila>
      )}
      {genres.length > 0 && (
        <Fila label={t("genres")}>
          <Chips items={traducir(genres)} />
        </Fila>
      )}
      {themes.length > 0 && (
        <Fila label={t("themes")}>
          <Chips items={traducir(themes)} />
        </Fila>
      )}
      {gameModes.length > 0 && (
        <Fila label={t("gameModes")}>
          <Chips items={traducir(gameModes)} />
        </Fila>
      )}
      {franchises && franchises.length > 0 && (
        <Fila label={t("franchises")}>
          <Chips items={franchises} />
        </Fila>
      )}
      {websites.length > 0 && (
        <Fila label={t("websites")}>
          <div className="flex flex-wrap gap-2">
            {websites.map((w) => {
              const enlace = enlaceAfiliado(w.url);
              return (
              <a
                key={w.url}
                href={enlace.url}
                target="_blank"
                rel={relTienda(enlace.afiliado)}
                title={w.label}
                aria-label={w.label}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-2 text-muted transition-colors hover:text-accent"
                style={{ border: "1px solid var(--border)" }}
              >
                <SiteIcon label={w.label} />
              </a>
              );
            })}
          </div>
        </Fila>
      )}
    </aside>
  );
}
