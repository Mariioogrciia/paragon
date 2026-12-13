"use client";

import { useEffect, useMemo, useState } from "react";
import { Selector } from "@/components/ui/Selector";
import { useTranslations, useLocale } from "next-intl";
import { gradeLabel, TrophyTile, TrophyTypeIcon } from "@/components/TrophyIcon";
// @textos Biblioteca.TrophyIcon — `gradeLabel(grado, t)` lee "TrophyIcon.*" (scripts/textos-por-ruta.mts).
import { colorFor, formatoPorcentaje, rarity, relativeDate } from "@/lib/design";
import { clasificarTrofeo, type TrophyType } from "@/lib/trophyType";
import { trophyScore } from "@/lib/trophyScore";
import type { Platform, Trophy, TrophyGrade } from "@/lib/types";
import { TrophyGuideModal } from "./TrophyGuideModal";
import { TrophyTree } from "./TrophyTree";
import { TrophyTimeline } from "./TrophyTimeline";
import { ToggleChip } from "./ToggleChip";
import { SelectorVistaTrofeos, useVistaTrofeos } from "./VistasTrofeos";

/** Los filtros de tipo son justo `TrophyType` (ya calculado por trofeo con
 * `clasificarTrofeo`) más "perdible", que no es un tipo sino un aviso aparte
 * (`trophy.isMissable`, de PowerPyx — ver lib/powerpyx.ts) pero se pidió
 * como filtro igual: "Perdibles, Multijugador/Online, Coleccionables...". */
type Filtro = TrophyType | "perdible";

const FILTROS_DISPONIBLES: { valor: Filtro }[] = [
  { valor: "perdible" },
  { valor: "multijugador" },
  { valor: "coleccionable" },
  { valor: "completista" },
  { valor: "historia" },
  { valor: "habilidad" },
  { valor: "grindeo" },
  { valor: "secreto" },
];

/** Un trofeo pasa el filtro si coincide con AL MENOS UNO de los activos
 * (unión, no intersección) — "enséñame perdibles Y coleccionables" tiene más
 * sentido para un filtro rápido que exigir que sea las dos cosas a la vez,
 * cosas que además casi nunca coinciden. Sin filtros activos, pasan todos. */
function pasaFiltro(trophy: Trophy, activos: Set<Filtro>): boolean {
  if (activos.size === 0) return true;
  if (activos.has("perdible") && trophy.isMissable) return true;
  const tipo = clasificarTrofeo(trophy);
  return tipo !== null && activos.has(tipo);
}

/**
 * Todos los logros de un juego, en lista o en cuadrícula.
 *
 * La lista es la vista de trabajo: se lee de un vistazo qué queda y de qué
 * tipo es cada cosa. La cuadrícula es la vitrina: iconos grandes, para mirar
 * lo conseguido. Por eso la que manda por defecto sigue siendo la lista.
 */
const CLAVE_MOSTRAR_OCULTOS = "platinos:mostrar-ocultos";

export function TrophyList({
  trophies: trofeosOriginales,
  gameTitle,
  gameId,
  platform,
  esMio,
  showcaseTrophies,
}: {
  trophies: Trophy[];
  gameTitle: string;
  gameId?: string;
  /** Para el XP de Paragon Score de cada fila (lib/trophyScore.ts) — sin
   * esto no hay forma de saber si un trofeo sin `grade` es de Steam o de
   * Xbox, que se puntúan distinto. */
  platform?: Platform;
  esMio?: boolean;
  showcaseTrophies?: { gameId: string, trophyId: string }[];
}) {
  const t = useTranslations("Biblioteca");
  const [view, setView] = useVistaTrofeos();
  // "Cronología" es como "Árbol": su propia vista de solo lectura, sin los
  // filtros/orden de arriba (que son de la lista y la cuadrícula) — cuenta
  // la historia de ESTE juego en el orden real en que pasó, no algo que
  // reordenar más.
  const mostrarControlesDeLista = view === "lista" || view === "cuadricula";
  const [activeTrophy, setActiveTrophy] = useState<Trophy | null>(null);
  const [filtros, setFiltros] = useState<Set<Filtro>>(new Set());
  // Estado y DLC, como en la ficha de la app (7 oct 2026): "Todos / Me faltan
  // · N / Conseguidos" y, si el juego tiene DLC, un desplegable con el
  // progreso de cada grupo. Sustituyen al antiguo "Ocultar conseguidos".
  const [estado, setEstado] = useState<"todos" | "faltan" | "conseguidos">("todos");
  const [grupoElegido, setGrupoElegido] = useState<string>("");
  const [ordenCronologico, setOrdenCronologico] = useState(false);
  // "Mostrar ocultos": los trofeos ocultos tapan el nombre para no destripar
  // la trama, pero quien caza trofeos a menudo quiere verlos. Se aplica aquí,
  // una vez, marcándolos como no ocultos: así lista, cuadrícula, árbol,
  // cronología y la ficha del trofeo los enseñan sin tocar nada más. Se
  // recuerda en este navegador (preferencia de quien mira, no del perfil).
  const [mostrarOcultos, setMostrarOcultos] = useState(false);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage solo existe en el cliente: leerlo al montar evita el desajuste de hidratación.
      if (localStorage.getItem(CLAVE_MOSTRAR_OCULTOS) === "1") setMostrarOcultos(true);
    } catch {
      // Sin storage: se queda con los ocultos tapados, como siempre.
    }
  }, []);
  function alternarOcultos() {
    setMostrarOcultos((v) => {
      try {
        localStorage.setItem(CLAVE_MOSTRAR_OCULTOS, v ? "0" : "1");
      } catch {}
      return !v;
    });
  }
  const trophies = useMemo(
    () => (mostrarOcultos ? trofeosOriginales.map((t) => (t.hidden ? { ...t, hidden: false } : t)) : trofeosOriginales),
    [trofeosOriginales, mostrarOcultos],
  );
  const hayOcultos = trofeosOriginales.some((t) => t.hidden && !t.earned);

  // Qué filtros tienen algo que enseñar en ESTE juego — de nada sirve un
  // chip de "Multijugador" que, al pulsarlo, deja la lista vacía porque el
  // juego no tiene ninguno. Se recalcula solo si cambia la lista de trofeos
  // (no en cada render).
  const filtrosConDatos = useMemo(() => {
    const disponibles = new Set<Filtro>();
    for (const t of trophies) {
      if (t.isMissable) disponibles.add("perdible");
      const tipo = clasificarTrofeo(t);
      if (tipo) disponibles.add(tipo);
    }
    return disponibles;
  }, [trophies]);

  const trofeosFiltrados = useMemo(
    () =>
      trophies.filter(
        (t) =>
          pasaFiltro(t, filtros) &&
          (estado === "todos" || (estado === "faltan" ? !t.earned : t.earned)) &&
          (grupoElegido === "" || (t.groupId || "default") === grupoElegido),
      ),
    [trophies, filtros, estado, grupoElegido],
  );

  // Grupos del juego (base + DLC) con su progreso, para el desplegable.
  const gruposDelJuego = useMemo(() => {
    const m = new Map<string, { nombre: string; hechos: number; total: number }>();
    for (const tr of trophies) {
      const id = tr.groupId || "default";
      const g = m.get(id) ?? { nombre: tr.groupName || "", hechos: 0, total: 0 };
      g.total++;
      if (tr.earned) g.hechos++;
      m.set(id, g);
    }
    return [...m.entries()].sort(([a], [b]) => (a === "default" ? -1 : b === "default" ? 1 : a.localeCompare(b)));
  }, [trophies]);
  const faltan = trophies.filter((tr) => !tr.earned).length;

  function alternarFiltro(valor: Filtro) {
    setFiltros((prev) => {
      const next = new Set(prev);
      if (next.has(valor)) next.delete(valor);
      else next.add(valor);
      return next;
    });
  }

  const nombreJuegoBase = t("TrophyList.baseGame");
  const groups = new Map<string, { name: string; trophies: Trophy[] }>();
  for (const trofeo of trofeosFiltrados) {
    const gId = trofeo.groupId || "default";
    if (!groups.has(gId)) {
      groups.set(gId, {
        name: trofeo.groupName || (gId === "default" ? nombreJuegoBase : t("TrophyList.expansion")),
        trophies: [],
      });
    }
    groups.get(gId)!.trophies.push(trofeo);
  }

  // "Orden cronológico": por fecha de consecución dentro de cada grupo, para
  // ver cómo fue el progreso en el tiempo — los sin conseguir (sin
  // `earnedAt`) se quedan al final, en su orden de siempre, no se
  // intercalan con fecha inventada.
  if (ordenCronologico) {
    for (const g of groups.values()) {
      g.trophies.sort((a, b) => {
        if (!a.earnedAt && !b.earnedAt) return 0;
        if (!a.earnedAt) return 1;
        if (!b.earnedAt) return -1;
        return new Date(a.earnedAt).getTime() - new Date(b.earnedAt).getTime();
      });
    }
  }

  // Convert to array and put "default" first.
  //
  // Bug real encontrado de paso (no de esta sesión): este `groupList` se
  // calculaba pero nunca se usaba más abajo — el render seguía leyendo
  // `groups.values()` sin ordenar, así que "Juego Base" nunca salía
  // garantizado primero cuando había más de un grupo. Se arregla aquí
  // porque ya se estaba tocando este mismo bloque para el orden
  // cronológico, no por buscarlo a propósito.
  const groupList = Array.from(groups.values()).sort((a, b) => {
    if (a.name === nombreJuegoBase) return -1;
    if (b.name === nombreJuegoBase) return 1;
    return a.name.localeCompare(b.name);
  });

  // Antes los 8 chips de tipo, los 2 de vista (ocultar/orden) y los 3
  // botones de Lista/Cuadrícula/Árbol vivían todos en la misma franja —
  // hasta 13 controles seguidos en un juego con variedad real de
  // categorías (Elden Ring, GTA V...). Se separa en dos filas con
  // propósitos distintos: arriba QUÉ enseñar (categoría), abajo CÓMO
  // enseñarlo (orden/vista) — mismo número de controles, pero agrupados
  // por lo que hacen, no amontonados.
  const hayFiltrosDeTipo = FILTROS_DISPONIBLES.some((f) => filtrosConDatos.has(f.valor));

  return (
    <div>
      {mostrarControlesDeLista && hayFiltrosDeTipo && (
        <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
          {FILTROS_DISPONIBLES.filter((f) => filtrosConDatos.has(f.valor)).map((f) => (
            <ToggleChip key={f.valor} active={filtros.has(f.valor)} onClick={() => alternarFiltro(f.valor)}>
              {t(`TrophyList.filtro.${f.valor}`)}
            </ToggleChip>
          ))}
          {filtros.size > 0 && (
            <button
              type="button"
              onClick={() => setFiltros(new Set())}
              className="rounded-full px-2.5 py-1 text-[0.6875rem] font-bold uppercase tracking-[0.03em] text-muted hover:text-foreground"
            >
              {t("TrophyList.clear")}
            </button>
          )}
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {mostrarControlesDeLista && (
          <div className="flex flex-wrap gap-1.5">
            {/* "Ocultar conseguidos" y "Orden cronológico" — deliberadamente
                en su propia fila, separados de los chips de categoría de
                arriba: no filtran por tipo de trofeo, uno filtra por estado
                (ya lo tienes o no) y el otro solo reordena, no esconde nada. */}
            {/* Estado: segmentado, como en la app. */}
            <div role="group" aria-label={t("TrophyList.estado")} className="flex rounded-full border border-border bg-surface p-0.5">
              {(["todos", "faltan", "conseguidos"] as const).map((e) => (
                <button
                  key={e}
                  type="button"
                  aria-pressed={estado === e}
                  onClick={() => setEstado(e)}
                  className={`rounded-full px-3 py-1 text-[0.6875rem] font-bold uppercase tracking-[0.03em] transition-colors ${
                    estado === e ? "bg-surface-2 text-foreground" : "text-muted hover:bg-surface-2/60 hover:text-foreground"
                  }`}
                >
                  {e === "todos" ? t("TrophyList.estadoTodos") : e === "faltan" ? t("TrophyList.estadoFaltan", { n: faltan }) : t("TrophyList.estadoConseguidos")}
                </button>
              ))}
            </div>
            {gruposDelJuego.length > 1 && (
              <Selector
                value={grupoElegido}
                onChange={setGrupoElegido}
                ariaLabel={t("TrophyList.dlc")}
                className="min-w-[12rem]"
                options={[
                  { value: "", label: t("TrophyList.todoDlc"), detalle: `${trophies.filter((x) => x.earned).length}/${trophies.length}` },
                  ...gruposDelJuego.map(([id, g]) => ({
                    value: id,
                    label: id === "default" ? nombreJuegoBase : g.nombre || t("TrophyList.expansion"),
                    detalle: `${g.hechos}/${g.total}`,
                  })),
                ]}
              />
            )}
            <ToggleChip active={ordenCronologico} onClick={() => setOrdenCronologico((v) => !v)}>
              {t("TrophyList.chronologicalOrder")}
            </ToggleChip>
            {hayOcultos && (
              <ToggleChip active={mostrarOcultos} onClick={alternarOcultos}>
                {t("TrophyList.showHidden")}
              </ToggleChip>
            )}
          </div>
        )}

        <SelectorVistaTrofeos vista={view} onChange={setView} className="ml-auto" />
      </div>

      {view === "arbol" ? (
        <div className="rounded-[20px] bg-[#0a0d14] border border-[#1f2937] shadow-lg mb-8 overflow-hidden">
          <TrophyTree trophies={trophies} platform={platform} onTrophyClick={setActiveTrophy} />
        </div>
      ) : view === "cronologia" ? (
        <div className="mb-8">
          <TrophyTimeline trophies={trophies} />
        </div>
      ) : (
        <div className="space-y-8">
          {groupList.map((g) => (
            <div key={g.name} className="space-y-3">
              {(groups.size > 1 || view === "lista") && (
                <h3 className="flex items-baseline gap-3 border-b-2 border-[var(--border)] px-1 pb-2 font-heading text-lg font-bold uppercase tracking-wide">
                  <span className="min-w-0 flex-1 truncate">{g.name}</span>
                  <span className="carreras-cifra shrink-0 text-sm text-muted">
                    {g.trophies.filter((x) => x.earned).length}/{g.trophies.length}
                  </span>
                </h3>
              )}
              {view === "lista" ? (
                <ul className="guia-lista">
                  {g.trophies.map((t) => (
                    <FilaLista key={t.id} trophy={t} platform={platform} onClick={() => setActiveTrophy(t)} />
                  ))}
                </ul>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(80px,1fr))] gap-2 sm:gap-3">
                  {g.trophies.map((t) => (
                    <TarjetaCuadricula key={t.id} trophy={t} platform={platform} onClick={() => setActiveTrophy(t)} />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {activeTrophy && (
        <TrophyGuideModal 
          gameTitle={gameTitle} 
          gameId={gameId}
          trophy={activeTrophy} 
          esMio={esMio}
          isPinned={showcaseTrophies?.some(t => t.gameId === gameId && t.trophyId === activeTrophy.id)}
          onClose={() => setActiveTrophy(null)} 
        />
      )}
    </div>
  );
}

/** Fila de la vista Lista. `juego`: en listas de varios juegos (el desglose del mes), de cuál es. */
export function FilaLista({
  trophy,
  platform,
  juego,
  atenuarHechos = true,
  onClick,
}: {
  trophy: Trophy;
  platform?: Platform;
  juego?: string;
  /** En la guía de un juego lo conseguido se apaga; en una lista de solo conseguidos (el mes) se vería todo apagado. */
  atenuarHechos?: boolean;
  onClick: () => void;
}) {
  const idioma = useLocale();
  const t = useTranslations("Biblioteca");
  const oculto = trophy.hidden && !trophy.earned;
  const tipo = clasificarTrofeo(trophy);
  const puntos = platform
    ? trophyScore({ platform, grade: trophy.grade, xp: trophy.xp, rarityPercent: trophy.rarityPercent })
    : null;

  return (
    <li
      onClick={onClick}
      className="guia-fila grid cursor-pointer grid-cols-[22px_40px_1fr] items-start gap-3 px-2 py-3.5 sm:grid-cols-[22px_44px_1fr_150px] sm:gap-4 sm:px-3"
      data-hecho={trophy.earned || undefined}
      data-sin-atenuar={atenuarHechos ? undefined : true}
    >
      {/* La casilla de la guía: marcada si ya lo tienes. */}
      <span className="guia-casilla mt-3" aria-hidden="true">
        {trophy.earned && (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 6 9 17l-5-5" />
          </svg>
        )}
      </span>
      <TrophyPhoto trophy={trophy} size={44} />

      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-1.5 text-[0.9375rem] font-semibold">
          <span className="guia-nombre">{oculto ? t("TrophyList.hiddenTrophy") : trophy.name}</span>
          {tipo && (
            <span className="flex items-center justify-center text-muted">
              <TrophyTypeIcon tipo={tipo} />
            </span>
          )}
        </p>
        {juego && <p className="truncate text-[0.6875rem] font-bold uppercase tracking-[0.06em] text-muted">{juego}</p>}
        {/* El NOMBRE de un trofeo oculto se tapa (a veces desvela trama), pero
            la descripción de qué hacer sí se enseña, igual que en la guía. */}
        {trophy.detail && <p className="mt-1 text-[0.8125rem] leading-relaxed text-muted">{trophy.detail}</p>}
        {trophy.isMissable && (
          <p className="guia-perdible mt-2 sm:hidden" title={t("TrophyList.missableHint")}>{t("TrophyList.missable")}</p>
        )}
      </div>

      {/* Margen de la guía: perdible, metal, puntos y fecha. */}
      <span className="guia-margen hidden sm:block">
        {trophy.isMissable && (
          <span className="guia-perdible mb-1.5 block" title={t("TrophyList.missableHint")}>{t("TrophyList.missable")}</span>
        )}
        <span className="block text-[0.6875rem] font-bold uppercase tracking-[0.1em]" style={{ color: colorFor(trophy.grade) }}>
          {gradeLabel(trophy.grade, t)}
        </span>
        {puntos !== null && <span className="block text-[0.6875rem] text-muted">{t("TrophyList.points", { points: puntos })}</span>}
        <span className="mt-1 block text-[0.6875rem] text-muted">{trophy.earnedAt ? relativeDate(trophy.earnedAt, idioma) : "—"}</span>
      </span>
    </li>
  );
}

/** Tarjeta de la vista Cuadrícula. `juego`: igual que en `FilaLista`. */
export function TarjetaCuadricula({ trophy, platform, juego, onClick }: { trophy: Trophy; platform?: Platform; juego?: string; onClick: () => void }) {
  const t = useTranslations("Biblioteca");
  const idioma = useLocale();
  const oculto = trophy.hidden && !trophy.earned;
  const r = trophy.rarityPercent !== undefined ? rarity(trophy.rarityPercent, idioma) : null;
  const tipo = clasificarTrofeo(trophy);
  const puntos = platform
    ? trophyScore({ platform, grade: trophy.grade, xp: trophy.xp, rarityPercent: trophy.rarityPercent })
    : null;

  return (
    <div
      onClick={onClick}
      className="relative flex flex-col items-center rounded-[14px] p-4 text-center cursor-pointer hover:scale-[1.02] transition-transform hover:bg-white/5"
      style={{
        border: "1px solid var(--border)",
        background: "var(--surface)",
        opacity: trophy.earned ? 1 : 0.42,
      }}
    >
      {tipo && (
        <span
          className="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full text-muted"
          style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}
        >
          <TrophyTypeIcon tipo={tipo} size={13} />
        </span>
      )}
      {trophy.isMissable && (
        <span
          className="absolute left-2.5 top-2.5 flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[0.6875rem] font-bold uppercase tracking-[0.03em]"
          style={{ background: "rgba(226, 181, 62, 0.14)", color: "#e2b53e", border: "1px solid rgba(226, 181, 62, 0.3)" }}
          title={t("TrophyList.missableHint")}
        >
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 6 9 17l-5-5" />
          </svg>
          {t("TrophyList.missable")}
        </span>
      )}

      <TrophyPhoto trophy={trophy} size={64} />

      <p className="mt-3 line-clamp-2 text-[0.8125rem] font-semibold">
        {oculto ? t("TrophyList.hiddenTrophy") : trophy.name}
      </p>

      <span
        className="mt-1.5 text-[0.6875rem] font-bold uppercase tracking-[0.1em]"
        style={{ color: colorFor(trophy.grade) }}
      >
        {gradeLabel(trophy.grade, t)}
      </span>
      {puntos !== null && <span className="text-[0.6875rem] text-muted">{t("TrophyList.points", { points: puntos })}</span>}
      {juego && <span className="mt-1 w-full truncate text-[0.6875rem] text-muted">{juego}</span>}

      {r && (
        <span
          className="mt-2 rounded-full px-2 py-0.5 text-[0.6875rem] font-bold"
          style={{ background: r.bg, color: r.fg }}
        >
          {formatoPorcentaje(trophy.rarityPercent!, idioma)}
        </span>
      )}
    </div>
  );
}

/**
 * La foto real del logro (la que da PSN/Steam) siempre que exista — el
 * cuadrado de color por metal (`TrophyTile`) es el respaldo para cuando de
 * verdad no hay icono, no la primera opción. Exportada porque también la
 * necesitan `u/[handle]/[gameId]/page.tsx` ("Próximos pasos") y
 * `RecentTrophies.tsx` ("Últimos trofeos" del perfil): las dos enseñaban el
 * cuadrado de color a secas incluso cuando el trofeo sí tenía foto.
 *
 * El tipo acepta cualquier objeto con `iconUrl`/`grade` (no exige un
 * `Trophy` completo con id/nombre/earned...) porque `ultimosTrofeos()`
 * (lib/history.ts) no trae la fila entera de un `Trophy`, solo lo que hace
 * falta para pintarlo.
 */
export function TrophyPhoto({
  trophy,
  size,
}: {
  trophy: { iconUrl?: string | null; grade?: TrophyGrade | null };
  size: number;
}) {
  // Una URL que ya no existe (pasó con iconos de Steam, 30 sept 2026) pintaba
  // la imagen rota del navegador; mejor el icono del metal.
  const [rota, setRota] = useState(false);
  if (!trophy.iconUrl || rota) return <TrophyTile grade={trophy.grade ?? undefined} size={size} />;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      loading="lazy"
      decoding="async"
      src={trophy.iconUrl}
      onError={() => setRota(true)}
      alt=""
      className="shrink-0 object-cover"
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.27) }}
    />
  );
}
