"use client";

/* eslint-disable @next/next/no-img-element */
import { TiltCard } from "./TiltCard";
import { coverGradient, relativeDate } from "@/lib/design";
import { gameProgress } from "@/lib/stats";
import { ACHIEVEMENT_LABEL, type Game } from "@/lib/types";
import { StatusBadge } from "./StatusBadge";
import { Pegi } from "@/components/Pegi";
import { useTranslations, useLocale } from "next-intl";
import { MarcaDeclarado } from "@/components/MarcaDeclarado";
import { esDeclarada } from "@/lib/declarado";

/**
 * Tarjeta de juego con carátula grande, a la manera de la biblioteca de la
 * maqueta. Si PSN no da icono (pasa con algunos juegos viejos), cae en un
 * degradado propio del juego en vez de un cuadrado gris: se sigue pudiendo
 * distinguir un juego de otro de un vistazo.
 *
 * El aviso de "Objetivo actual" (`game.isPinned`) es solo un badge pasivo,
 * a propósito: toda la tarjeta es un `<Link>` (`TiltCard`), así que un
 * control interactivo anidado aquí dentro (probado y descartado) navega a
 * la ficha del juego al pulsarlo en vez de anclar/desanclar, aunque se le
 * llame a `preventDefault`/`stopPropagation` en su propio `onClick` — el
 * mismo motivo por el que `RatingStars` NO vive aquí dentro, sino como
 * overlay hermano desde `LibraryGrid`. `PinGameButton` (el botón real de
 * anclar) sigue ese mismo patrón, no este componente.
 * `hidePinBadge` lo pasa `LibraryGrid` cuando ya está pintando el botón
 * interactivo por encima (tu propia biblioteca), para no duplicar el aviso.
 */
export function GameCard({
  game,
  href,
  hidePinBadge = false,
}: {
  game: Game;
  href: string;
  hidePinBadge?: boolean;
}) {
  const idioma = useLocale();
  const t = useTranslations("Biblioteca.GameCard");
  const progress = gameProgress(game);
  const played = relativeDate(game.lastPlayedAt, idioma);

  // Sin casos especiales por título: `game.iconUrl` ya es el dato real
  // (de PSN/Steam para juegos vinculados, de IGDB para los añadidos a mano).
  // Hubo aquí un hardcode que forzaba una URL de Wikipedia para "Grand Theft
  // Auto V"/"VI" por su título exacto — tapaba un iconUrl de GTA VI mal
  // guardado en la base (la portada de GTA V emparejada por error, ya
  // corregido), pero de paso SOBRESCRIBÍA la carátula real y correcta de
  // GTA V que ya traía PSN, con una imagen externa no controlada. El sitio
  // correcto para arreglar un dato mal guardado es el dato, no un `if` por
  // título en el componente que lo pinta.
  const iconUrl = game.iconUrl;

  return (
    <TiltCard
      href={href}
      className={`group block rounded-[18px] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_0_30px_rgba(255,255,255,0.15)] ${
        progress.platinumEarned || progress.percent === 100 ? "holo-card" : ""
      }`}
      style={{ border: "1px solid var(--border)", background: "var(--surface)" }}
    >
      <div
        className="relative flex aspect-video items-end overflow-hidden rounded-t-[17px] p-3.5"
        style={{ background: coverGradient(game.id) }}
      >
        {/*
          Las carátulas llegan con proporciones distintas: las de PSN son
          cuadradas y las de Steam panorámicas. `object-contain` evita
          recortar, pero ajusta cada una a su propio límite (alto si es
          cuadrada, ancho si es panorámica), así que las cuadradas acaban
          llenando toda la tarjeta y las panorámicas quedan más pequeñas con
          bandas: parece que unas tienen más zoom que otras. Con `cover` el
          marco se llena entero siempre, al mismo tamaño, recortando lo que
          sobre por los lados (cuadradas) o arriba/abajo (panorámicas).
        */}
        {iconUrl && (
          <img
            loading="lazy"
            decoding="async"
            src={iconUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}

        {/* Gradiente para asegurar legibilidad del texto sin importar la carátula */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 to-transparent" />

        {/* Esquina libre (arriba-izq. la ocupa RatingStars desde
            LibraryGrid, arriba-der. StatusBadge, abajo-der. Pegi). */}
        {game.isPinned && !hidePinBadge && (
          <span
            className="absolute bottom-3 left-3 flex items-center gap-1 rounded-full px-2 py-1 text-[0.6875rem] font-bold uppercase tracking-[0.03em]"
            style={{ background: "rgba(226, 181, 62, 0.85)", color: "#0b0d10" }}
            title={t("objetivoActualTitle")}
          >
            <svg width="10" height="10" viewBox="0 0 24 24" fill="#0b0d10" stroke="#0b0d10" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 17v5" />
              <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
            </svg>
            {t("objetivoActual")}
          </span>
        )}

        {/* Siempre visible: el hardcode de GTA V/VI escondía el título
            porque el logo de Wikipedia ya lo llevaba dibujado dentro de la
            imagen — la carátula real (de PSN, Steam o IGDB) es artwork, sin
            texto, así que ocultarlo dejaría la tarjeta sin nombre. */}
        <span
          className="font-heading relative text-lg font-bold leading-tight text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
          style={{ textShadow: "0 2px 14px rgba(0, 0, 0, 0.8)" }}
        >
          {game.title}
        </span>

        <span className="absolute right-3 top-3" style={{ backdropFilter: "blur(6px)" }}>
          <StatusBadge status={progress.status} />
        </span>

        {/* Abajo a la derecha, fuera del camino del título y del badge de
            estado. Solo aparece en los juegos que tienen clasificación: el
            cron la va rellenando desde IGDB, así que al principio faltará en
            muchos. */}
        {game.pegi && (
          <span className="absolute bottom-3 right-3">
            <Pegi edad={game.pegi} />
          </span>
        )}
      </div>

      <div className="p-4">
        <div className="flex items-center justify-between text-xs text-muted">
          <span>
            {game.deviceLabel}
            {esDeclarada(game.platform) && <MarcaDeclarado />}
            {played && ` · ${played}`}
          </span>
          <span>
            {progress.earned}/{progress.total}
          </span>
        </div>

        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2">
          <div
            className="h-full rounded-full"
            style={{
              width: `${progress.percent}%`,
              background: progress.platinumEarned
                ? "linear-gradient(90deg, #7fbcd8, #dff0f8)"
                : "var(--accent-grad-h)",
            }}
          />
        </div>

        <div className="mt-2.5 flex items-center gap-2.5">
          <span className="font-heading text-[0.9375rem] font-bold" style={{ color: "var(--accent-text)" }}>
            {progress.percent}%
          </span>
          {game.rating != null && (
            <span className="flex items-center gap-0.5 ml-auto mr-1">
              {[1, 2, 3, 4, 5].map((s) => (
                <svg
                  key={s}
                  width="11"
                  height="11"
                  viewBox="0 0 24 24"
                  fill={s <= game.rating! ? "#f59e0b" : "none"}
                  stroke={s <= game.rating! ? "#f59e0b" : "var(--muted)"}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                </svg>
              ))}
            </span>
          )}
          <span className={`flex items-center gap-1.5 text-muted ${game.rating != null ? "" : "ml-auto"}`}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M7 4h10v5a5 5 0 0 1-10 0V4Z"
                fill="currentColor"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <path
                d="M7 5H4v1.5A3.5 3.5 0 0 0 7.5 10M17 5h3v1.5A3.5 3.5 0 0 1 16.5 10"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <path d="M12 14v3m-3.5 3h7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <span className="text-[0.6875rem] font-bold uppercase tracking-[0.06em]">
              {progress.earned} {ACHIEVEMENT_LABEL[game.platform].many}
            </span>
          </span>
        </div>
      </div>
    </TiltCard>
  );
}
