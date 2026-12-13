/* eslint-disable @next/next/no-img-element -- imágenes de CDNs externos (PSN, Steam, Xbox, IGDB...), como en el resto de la web: next/image gastaría la cuota de optimización del plan Hobby */
import Link from "@/components/Enlace";
import { getLocale, getTranslations } from "next-intl/server";
import type { CosteHora, ResumenFinanciero } from "@/lib/backlog";

/** Euros con el formato del idioma: «446,00 €» en español, no «446.00€» (auditoría 13 dic 2026). */
function euros(n: number, locale: string): string {
  return n.toLocaleString(locale, { style: "currency", currency: "EUR" });
}

function Fila({ g, t, locale }: { g: CosteHora; t: Awaited<ReturnType<typeof getTranslations>>; locale: string }) {
  return (
    <Link
      href={`/juego/${g.gameId}`}
      className="flex items-center gap-3 rounded-xl p-3 transition-colors hover:bg-surface-2"
      style={{ border: "1px solid var(--border)", background: "var(--surface)" }}
    >
      {g.iconUrl && <img loading="lazy" decoding="async" src={g.iconUrl} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold" title={g.titulo}>{g.titulo}</p>
        <p className="text-xs text-muted">{t("CostePorHora.hoursPlayed", { price: euros(g.precio, locale), hours: Math.round(g.horas).toLocaleString(locale) })}</p>
      </div>
      <p className="shrink-0 text-right font-heading text-base font-bold">{t("CostePorHora.perHour", { value: euros(g.costeHora, locale) })}</p>
    </Link>
  );
}

/**
 * Coste por hora — solo tiene sentido con al menos un par de juegos con
 * precio y horas puestos a mano (ver `costePorHora()` en lib/backlog.ts).
 * Enseña los mejores y los peores, no la lista entera: es una curiosidad,
 * no una tabla que consultar a fondo.
 */
export async function CostePorHora({ juegos, resumen }: { juegos: CosteHora[]; resumen: ResumenFinanciero }) {
  if (juegos.length === 0) return null;

  const [t, locale] = await Promise.all([getTranslations("Biblioteca"), getLocale()]);
  const mejores = juegos.slice(0, 3);
  const peores = juegos.length > 3 ? [...juegos].reverse().slice(0, 3) : [];

  return (
    <div>
      {/* El panel de conjunto — cuánto has metido en total y qué €/hora te
          ha salido de media, no solo el mejor/peor caso suelto de abajo. */}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl p-4" style={{ border: "1px solid var(--border)", background: "var(--surface)" }}>
          <p className="text-[0.6875rem] font-bold uppercase tracking-widest text-muted">{t("CostePorHora.invested")}</p>
          <p className="font-heading text-2xl font-bold">{euros(resumen.totalGastado, locale)}</p>
        </div>
        <div className="rounded-xl p-4" style={{ border: "1px solid var(--border)", background: "var(--surface)" }}>
          <p className="text-[0.6875rem] font-bold uppercase tracking-widest text-muted">{t("CostePorHora.hoursGained")}</p>
          <p className="font-heading text-2xl font-bold">{Math.round(resumen.totalHoras).toLocaleString(locale)} h</p>
        </div>
        <div className="rounded-xl p-4" style={{ border: "1px solid var(--border)", background: "var(--surface)" }}>
          <p className="text-[0.6875rem] font-bold uppercase tracking-widest text-muted">{t("CostePorHora.averagePerHour")}</p>
          <p className="font-heading text-2xl font-bold">{resumen.costeHoraMedio != null ? euros(resumen.costeHoraMedio, locale) : "—"}</p>
        </div>
      </div>
      <p className="mb-4 text-xs text-muted">
        {t("CostePorHora.dataCoverage", { count: resumen.juegosConDatos })}
      </p>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
      <div>
        <h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-muted">{t("CostePorHora.bestValue")}</h3>
        <div className="flex flex-col gap-2">
          {mejores.map((g) => <Fila key={g.gameId} g={g} t={t} locale={locale} />)}
        </div>
      </div>
      {peores.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-muted">{t("CostePorHora.worstValue")}</h3>
          <div className="flex flex-col gap-2">
            {peores.map((g) => <Fila key={g.gameId} g={g} t={t} locale={locale} />)}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
