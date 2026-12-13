import { type Game, type Trophy } from "@/lib/types";
import { gradeLabel, TrophyIcon } from "./TrophyIcon";
import { TrophyPhoto } from "@/components/TrophyList";
import { colorFor, formatoPorcentaje, rarity } from "@/lib/design";
import { TiltCard } from "@/components/TiltCard";
import { getLocale, getTranslations } from "next-intl/server";

export async function ShowcaseTrophies({
  items,
  handle
}: {
  items: { game: Game; trophy: Trophy }[];
  handle: string;
}) {
  if (items.length === 0) return null;

  const t = await getTranslations("Perfil");
  const idioma = await getLocale();

  return (
    <section className="mt-8 mb-4">
      <h2 className="font-heading text-xl font-bold uppercase tracking-wide text-[rgb(var(--accent-rgb))] mb-4 flex items-center gap-2">
        <TrophyIcon grade="platinum" size={24} />
        {t("ShowcaseTrophies.heading")}
      </h2>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {items.map(({ game, trophy }) => {
          const r = trophy.rarityPercent !== undefined ? rarity(trophy.rarityPercent, idioma) : null;
          
          return (
            <TiltCard 
              key={`${game.id}-${trophy.id}`} 
              href={`/u/${handle}/${game.id}`}
              className={`relative rounded-xl border border-border bg-surface p-4 transition-all hover:shadow-2xl hover:border-[rgb(var(--accent-rgb)/0.5)] group block ${trophy.grade === 'platinum' || trophy.grade === 'gold' ? 'holo-card' : ''}`}
              innerClassName="overflow-hidden rounded-xl"
            >
              <div className="relative z-10 flex flex-col h-full">
                <div className="mb-3 flex items-start gap-3">
                  {/* La foto real del logro, no un icono genérico por metal
                      — antes esto era solo una marca de agua translúcida del
                      color del metal, sin enseñar el trofeo en sí. */}
                  <TrophyPhoto trophy={trophy} size={56} />
                  <div className="min-w-0">
                    <span className="text-[0.6875rem] font-bold uppercase tracking-widest" style={{ color: colorFor(trophy.grade ?? "bronze") }}>
                      {gradeLabel(trophy.grade ?? "bronze")}
                    </span>
                    <h3 className="font-bold text-lg leading-tight mt-1 mb-1 group-hover:text-white transition-colors line-clamp-2">
                      {trophy.name}
                    </h3>
                    <p className="text-xs text-muted font-medium line-clamp-1">
                      {game.title}
                    </p>
                  </div>
                </div>
                
                <div className="mt-auto pt-4 flex items-center justify-between">
                  {r && (
                    <span 
                      className="inline-block rounded px-2 py-1 text-[0.6875rem] font-bold uppercase tracking-wider"
                      style={{ background: r.bg, color: r.fg }}
                    >
                      {r.label} · {formatoPorcentaje(trophy.rarityPercent!, idioma)}
                    </span>
                  )}
                  {trophy.earnedAt && (
                    <span className="text-[0.6875rem] text-muted font-medium ml-auto">
                      {new Date(trophy.earnedAt).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </div>
            </TiltCard>
          );
        })}
      </div>
    </section>
  );
}
