"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "@/components/Enlace";
import { useTranslations } from "next-intl";
import { Selector } from "@/components/ui/Selector";
import { TiltCard } from "@/components/TiltCard";
import { coverGradient } from "@/lib/design";
import { toggleGameCollectionAction, syncHltbAction } from "@/app/actions";
import type { Collection } from "@/lib/collections";
import type { Game } from "@/lib/types";
import { ObjetivoFecha } from "@/components/ObjetivoFecha";

function faltan(game: Game): number {
  return Math.max(0, game.definedTotal - game.earnedTotal);
}

/** Historia y platino por separado (pedido explícito), no un solo número
 * combinado — en el plan de platinos importan los dos: la historia dice
 * "cuánto para ver el final", el platino "cuánto para el 100%". */
function formatHltb(game: Game, t: ReturnType<typeof useTranslations>) {
  if (!game.hltb) return null;
  const historia = game.hltb.main;
  const platino = game.hltb.completionist ?? game.hltb.mainExtra;
  if (historia == null && platino == null) return null;
  const partes = [];
  if (historia != null) partes.push(t("historyHours", { horas: historia }));
  if (platino != null) partes.push(t("platinumHours", { horas: platino }));
  return partes.join(" · ");
}

/**
 * Plan de platinos: cualquier carpeta puede hacer de plan, elegida a mano
 * (antes se adivinaba por el nombre — "Plan de platinos"/"Objetivos" — así
 * que una carpeta con otro nombre cualquiera no se enteraba de nada).
 *
 * Con "chicha" de verdad, no solo la lista ordenada de siempre: un resumen
 * (juegos, logros pendientes, progreso medio), el próximo objetivo
 * destacado (como "A un paso del platino" del panel, pero sobre esta
 * lista) y quitar del plan sin salir de la página.
 */
export function Planificador({
  collections,
  library,
  handle,
  objetivos: objetivosFecha = {},
  ritmo = null,
}: {
  collections: Collection[];
  library: Game[];
  handle: string;
  /** gameId → fecha objetivo (ISO de día). Ver lib/goals.ts. */
  objetivos?: Record<string, string>;
  /** Trofeos al día de los últimos 90 días. */
  ritmo?: number | null;
}) {
  const t = useTranslations("Analitica.planificador");
  const ORDENES = useMemo(
    () => [
      { value: "proximidad", label: t("ordenProximidad") },
      { value: "progreso", label: t("ordenProgreso") },
      { value: "horas", label: t("ordenHoras") },
      { value: "hltb", label: t("ordenHltb") },
    ],
    [t],
  );
  const jugables = useMemo(() => library.filter((g) => !g.isWishlist), [library]);

  const [collectionId, setCollectionId] = useState(() => {
    const porNombre = collections.find((c) => /plan|objetiv|platino/i.test(c.name));
    const conJuegos = collections.find((c) => c.gameIds.length > 0);
    return porNombre?.id ?? conJuegos?.id ?? collections[0]?.id ?? "";
  });
  const [sort, setSort] = useState<"proximidad" | "horas" | "progreso" | "hltb">("proximidad");

  const carpeta = collections.find((c) => c.id === collectionId);
  // Excluimos los juegos que ya están al 100% (platinados) para que no salgan como "siguiente"
  const objetivos = useMemo(
    () => (carpeta ? jugables.filter((g) => carpeta.gameIds.includes(g.id) && g.progressPercent < 100) : []),
    [carpeta, jugables],
  );

  // Petición diferida de HLTB — cada juego como mucho UNA vez por visita.
  // Bug real (auditoría, 25 sept 2026): el efecto dependía de un array nuevo
  // en cada render, y `syncHltbAction` hace `revalidatePath` → props nuevas
  // → render → otra tanda de llamadas. Con HLTB sin encontrar nada (ver el
  // comentario de `hayHltb` más abajo), `hltb` no se rellenaba nunca y el
  // bucle de server actions duraba mientras la página siguiera abierta.
  const hltbPedidos = useRef(new Set<string>());
  useEffect(() => {
    const faltanHltb = objetivos.filter((g) => !g.hltb && !hltbPedidos.current.has(g.id)).slice(0, 3);
    for (const g of faltanHltb) {
      hltbPedidos.current.add(g.id);
      syncHltbAction(g.id, g.title);
    }
  }, [objetivos]);

  // ¿Tiene ALGÚN juego un tiempo de HLTB real? La API de HowLongToBeat
  // cambió de verdad (7 sept 2026, ver lib/hltb.ts) — ahora mismo
  // `syncGameHltb` nunca encuentra nada, así que sin esto "Más rápido
  // (HLTB)" saldría siempre en el desplegable aunque ordenar por ahí no
  // cambiara nada (todos los juegos empatan a "sin dato"). Se oculta la
  // opción, no se borra: en cuanto algún juego tenga `hltb` de verdad
  // (arreglen la API, o alguien ya lo tenía guardado de antes), vuelve a
  // aparecer sola.
  const hayHltb = objetivos.some((g) => g.hltb?.completionist || g.hltb?.mainExtra || g.hltb?.main);
  const ordenesDisponibles = useMemo(
    () => (hayHltb ? ORDENES : ORDENES.filter((o) => o.value !== "hltb")),
    [hayHltb, ORDENES],
  );

  const ordered = useMemo(
    () =>
      [...objetivos].sort((a, b) => {
        if (sort === "hltb") {
          const aTime = a.hltb?.completionist || a.hltb?.mainExtra || a.hltb?.main || 99999;
          const bTime = b.hltb?.completionist || b.hltb?.mainExtra || b.hltb?.main || 99999;
          return aTime - bTime;
        }
        if (sort === "horas") return (b.playtimeMinutes ?? 0) - (a.playtimeMinutes ?? 0);
        if (sort === "progreso") return b.progressPercent - a.progressPercent;
        return faltan(a) - faltan(b);
      }),
    [objetivos, sort],
  );

  const totalFaltan = objetivos.reduce((n, g) => n + faltan(g), 0);
  const progresoMedio =
    objetivos.length > 0 ? Math.round(objetivos.reduce((n, g) => n + g.progressPercent, 0) / objetivos.length) : 0;

  if (collections.length === 0) {
    return (
      <section className="rounded-[18px] border border-border bg-surface p-5">
        <h2 className="font-heading text-xl font-bold uppercase tracking-wide">{t("titulo")}</h2>
        <p className="mt-2 text-sm text-muted">
          {t("sinCarpetas")}
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-[18px] border border-border bg-surface p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-xl font-bold uppercase tracking-wide">{t("titulo")}</h2>
          <p className="mt-1 text-sm text-muted">{t("subtitulo")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Selector
            value={collectionId}
            onChange={setCollectionId}
            options={collections.map((c) => ({ value: c.id, label: c.name, count: c.gameIds.length }))}
            className="w-52"
          />
          <Selector value={sort} onChange={(v) => setSort(v as typeof sort)} options={ordenesDisponibles} className="w-48" />
        </div>
      </div>

      {objetivos.length === 0 ? (
        <p className="text-sm text-muted">
          {t("carpetaVacia", { carpeta: carpeta?.name ?? "" })}
        </p>
      ) : (
        <>
          <div className="mb-5 grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-border p-3 text-center">
              <p className="font-heading text-2xl font-bold">{objetivos.length}</p>
              <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-muted">
                {t("juegosEnPlan", { count: objetivos.length })}
              </p>
            </div>
            <div className="rounded-xl border border-border p-3 text-center">
              <p className="font-heading text-2xl font-bold text-platinum">{totalFaltan}</p>
              <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-muted">{t("logrosPendientes")}</p>
            </div>
            <div className="rounded-xl border border-border p-3 text-center">
              <p className="font-heading text-2xl font-bold" style={{ color: "var(--accent-text)" }}>
                {progresoMedio}%
              </p>
              <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-muted">{t("progresoMedio")}</p>
            </div>
          </div>

          {/* El primero del orden elegido, destacado — mismo lenguaje que "A
              un paso del platino" del panel, pero sobre esta lista, no la
              biblioteca entera. */}
          <TiltCard
            href={`/u/${handle}/${ordered[0].id}`}
            className="group relative mb-4 block rounded-2xl transition-all duration-300 hover:shadow-[0_20px_50px_-15px_rgba(0,0,0,0.7)]"
            innerClassName="overflow-hidden rounded-2xl"
            style={{ border: "1px solid var(--border)" }}
          >
            <div className="relative flex items-center gap-4 overflow-hidden p-4" style={!ordered[0].iconUrl ? { background: coverGradient(ordered[0].id) } : undefined}>
              {ordered[0].iconUrl && (
                <div
                  className="absolute inset-[-15%] bg-cover bg-center opacity-40 blur-2xl"
                  style={{ backgroundImage: `url(${ordered[0].iconUrl})` }}
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-r from-background/90 via-background/60 to-transparent" />
              <div className="relative z-10 h-20 w-14 shrink-0 overflow-hidden rounded-lg bg-surface-2">
                {ordered[0].iconUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img loading="lazy" decoding="async" src={ordered[0].iconUrl} alt="" className="h-full w-full object-cover" />
                )}
              </div>
              <div className="relative z-10 min-w-0 flex-1">
                <p className="text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-accent">{t("siguiente")}</p>
                <p className="truncate text-lg font-bold text-foreground">{ordered[0].title}</p>
                <p className="text-xs text-muted">
                  {t("progresoFaltan", { pct: ordered[0].progressPercent, faltan: faltan(ordered[0]), hltb: formatHltb(ordered[0], t) ? `· ${formatHltb(ordered[0], t)}` : "" })}
                </p>
              </div>
            </div>
          </TiltCard>
          {/* Fuera de la tarjeta (que es un enlace entero) para que pulsar
              la fecha no navegue a la ficha. */}
          <div className="-mt-2 mb-4 px-1">
            <ObjetivoFecha gameId={ordered[0].id} fecha={objetivosFecha[ordered[0].id] ?? null} faltan={faltan(ordered[0])} ritmo={ritmo} />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {ordered.slice(1).map((game) => (
              <div key={game.id} className="flex flex-col gap-2 rounded-xl border border-border p-3">
                <div className="flex items-center gap-3">
                <Link href={`/u/${handle}/${game.id}`} className="flex min-w-0 flex-1 items-center gap-3 hover:opacity-90">
                  <div className="h-12 w-9 shrink-0 overflow-hidden rounded bg-surface-2">
                    {game.iconUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img loading="lazy" decoding="async" src={game.iconUrl} alt="" className="h-full w-full object-cover" />
                    )}
                  </div>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">{game.title}</span>
                    <span className="mt-1 block text-xs text-muted">
                      {t("progresoFaltan", { pct: game.progressPercent, faltan: faltan(game), hltb: formatHltb(game, t) ? `· ${formatHltb(game, t)}` : "" })}
                    </span>
                  </span>
                </Link>
                <form action={toggleGameCollectionAction}>
                  <input type="hidden" name="collectionId" value={collectionId} />
                  <input type="hidden" name="gameId" value={game.id} />
                  <button className="shrink-0 text-xs font-semibold text-muted transition-colors hover:text-danger">{t("quitar")}</button>
                </form>
                </div>
                <ObjetivoFecha gameId={game.id} fecha={objetivosFecha[game.id] ?? null} faltan={faltan(game)} ritmo={ritmo} />
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

