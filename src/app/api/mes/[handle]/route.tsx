/* eslint-disable @next/next/no-img-element -- Satori (ImageResponse) solo entiende <img>; next/image no existe ahí */
import { ImageResponse } from "next/og";
import { getProfileByHandle, resolveAvatarUrl } from "@/lib/profiles";
import { desgloseDelMes, esMesValido, trofeosDelMes } from "@/lib/history";
import { imagenSegura } from "@/lib/og/imagenSegura";
import { esIdioma, type Idioma } from "@/lib/idiomasTrofeo";
import { origenPublico } from "@/lib/site";

/**
 * Imagen compartible del mes (30 nov 2026): «Noviembre: 3 platinos, 87
 * trofeos, el más raro fue X», para Instagram o Discord. Mismo estilo que la
 * del Wrap anual (api/wrap/[handle]) y los mismos datos que /ritmo
 * (lib/history.ts). `?mes=YYYY-MM` (por defecto el actual) e `?idioma=`.
 *
 * Satori solo entiende flexbox. Corre en Node: la base va por postgres-js.
 */
const METAL = { platinum: "#9fd4ec", gold: "#e2b53e", silver: "#b9c2cc", bronze: "#c07b4a", otros: "#7d8bb5" } as const;

const TEXTOS: Record<Idioma, { meses: string[]; trofeos: string; platinos: (n: number) => string; masRaro: string; juegos: string; nada: string; de: string }> = {
  es: { meses: ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"], trofeos: "trofeos", platinos: (n) => (n === 1 ? "platino" : "platinos"), masRaro: "EL MÁS RARO", juegos: "TUS JUEGOS DEL MES", nada: "Este mes no ha caído ningún trofeo.", de: "de jugadores lo tiene" },
  en: { meses: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], trofeos: "trophies", platinos: (n) => (n === 1 ? "platinum" : "platinums"), masRaro: "RAREST", juegos: "GAMES OF THE MONTH", nada: "No trophies this month.", de: "of players have it" },
  de: { meses: ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"], trofeos: "Trophäen", platinos: (n) => (n === 1 ? "Platin" : "Platins"), masRaro: "DIE SELTENSTE", juegos: "SPIELE DES MONATS", nada: "Diesen Monat keine Trophäe.", de: "der Spieler haben sie" },
  fr: { meses: ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"], trofeos: "trophées", platinos: (n) => (n === 1 ? "platine" : "platines"), masRaro: "LE PLUS RARE", juegos: "JEUX DU MOIS", nada: "Aucun trophée ce mois-ci.", de: "des joueurs l'ont" },
  it: { meses: ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"], trofeos: "trofei", platinos: (n) => (n === 1 ? "platino" : "platini"), masRaro: "IL PIÙ RARO", juegos: "GIOCHI DEL MESE", nada: "Nessun trofeo questo mese.", de: "dei giocatori ce l'ha" },
  pt: { meses: ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"], trofeos: "troféus", platinos: (n) => (n === 1 ? "platina" : "platinas"), masRaro: "O MAIS RARO", juegos: "JOGOS DO MÊS", nada: "Nenhum troféu este mês.", de: "dos jogadores tem" },
};

function mesActual(): string {
  const hoy = new Date();
  return `${hoy.getUTCFullYear()}-${String(hoy.getUTCMonth() + 1).padStart(2, "0")}`;
}

const corto = (t: string, n: number) => (Array.from(t).length > n ? `${Array.from(t).slice(0, n - 1).join("")}…` : t);

export async function GET(request: Request, { params }: { params: Promise<{ handle: string }> }) {
  const dominio = new URL(origenPublico(request)).host;
  const { handle } = await params;
  const consulta = new URL(request.url).searchParams;
  const pedido = consulta.get("mes");
  const mes = pedido && esMesValido(pedido) ? pedido : mesActual();
  const idiomaPedido = consulta.get("idioma");
  const idioma: Idioma = esIdioma(idiomaPedido) ? idiomaPedido : "es";
  const tx = TEXTOS[idioma];
  const pct = (v: number) => new Intl.NumberFormat(idioma, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(v);

  const profile = await getProfileByHandle(handle);
  if (!profile) return new Response("No existe ese perfil.", { status: 404 });

  const [desglose, trofeos] = await Promise.all([desgloseDelMes(profile.userId, mes), trofeosDelMes(profile.userId, mes)]);
  const platinos = desglose.porGrado.find((g) => g.grade === "platinum")?.total ?? 0;
  const raro = trofeos
    .filter((t) => t.rarityPercent !== null && t.grade !== "platinum")
    .sort((a, b) => (a.rarityPercent ?? 100) - (b.rarityPercent ?? 100))[0];
  const top3 = desglose.porJuego.slice(0, 3);
  const [avatar, iconoRaro, ...portadas] = await Promise.all([
    imagenSegura(resolveAvatarUrl(profile) ?? null),
    imagenSegura(raro?.iconUrl ?? null),
    ...top3.map((j) => imagenSegura(j.iconUrl)),
  ]);
  const maxDia = Math.max(1, ...desglose.porDia.map((d) => d.total));
  const metales = (["platinum", "gold", "silver", "bronze"] as const)
    .map((k) => ({ k, n: desglose.porGrado.find((g) => g.grade === k)?.total ?? 0 }))
    .filter((m) => m.n > 0);
  const nombreMes = `${tx.meses[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`;
  const nombre = profile.displayName || `@${handle}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          padding: "52px 56px",
          background: "radial-gradient(900px 420px at 100% 0%, rgba(226,181,62,0.14), transparent 70%), linear-gradient(160deg, #141a24, #0b0f16)",
          fontFamily: "sans-serif",
          color: "#ffffff",
        }}
      >
        <div style={{ display: "flex", alignItems: "center" }}>
          {avatar && <img src={avatar} width={60} height={60} style={{ borderRadius: "50%", marginRight: "18px" }} alt="" />}
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 28, fontWeight: 700 }}>{corto(nombre, 32)}</div>
            <div style={{ display: "flex", fontSize: 17, color: "#8b93a7" }}>@{handle} · {nombreMes}</div>
          </div>
        </div>

        {desglose.total === 0 ? (
          <div style={{ display: "flex", flex: 1, alignItems: "center", fontSize: 34, color: "rgba(255,255,255,0.75)" }}>{tx.nada}</div>
        ) : (
          <div style={{ display: "flex", flex: 1, marginTop: "30px", gap: "40px" }}>
            <div style={{ display: "flex", flexDirection: "column", flex: 1.35 }}>
              <div style={{ display: "flex", alignItems: "flex-end", gap: "28px" }}>
                <div style={{ display: "flex", alignItems: "flex-end", gap: "12px" }}>
                  <div style={{ display: "flex", fontSize: 92, fontWeight: 700, lineHeight: 1 }}>{desglose.total}</div>
                  <div style={{ display: "flex", fontSize: 20, color: "rgba(255,255,255,0.7)", marginBottom: "10px" }}>{tx.trofeos}</div>
                </div>
                {platinos > 0 && (
                  <div style={{ display: "flex", alignItems: "flex-end", gap: "10px" }}>
                    <div style={{ display: "flex", fontSize: 60, fontWeight: 700, lineHeight: 1, color: METAL.platinum }}>{platinos}</div>
                    <div style={{ display: "flex", fontSize: 20, color: METAL.platinum, marginBottom: "6px" }}>{tx.platinos(platinos)}</div>
                  </div>
                )}
              </div>

              <div style={{ display: "flex", alignItems: "flex-end", gap: "3px", height: "120px", marginTop: "26px" }}>
                {desglose.porDia.map((d) => (
                  <div
                    key={d.dia}
                    style={{
                      display: "flex",
                      flex: 1,
                      height: `${d.total === 0 ? 2 : Math.max(6, (d.total / maxDia) * 100)}%`,
                      borderRadius: "4px 4px 0 0",
                      background: d.total === 0 ? "rgba(255,255,255,0.08)" : "rgba(159,212,236,0.6)",
                    }}
                  />
                ))}
              </div>

              {metales.length > 0 && (
                <div style={{ display: "flex", gap: "22px", marginTop: "16px", fontSize: 17, color: "rgba(255,255,255,0.85)" }}>
                  {metales.map(({ k, n }) => (
                    <div key={k} style={{ display: "flex", alignItems: "center", gap: "7px" }}>
                      <div style={{ display: "flex", width: "11px", height: "11px", borderRadius: "50%", background: METAL[k] }} />
                      {n}
                    </div>
                  ))}
                </div>
              )}

              {raro && (
                <div style={{ display: "flex", alignItems: "center", gap: "16px", marginTop: "22px" }}>
                  {iconoRaro ? (
                    <img src={iconoRaro} width={64} height={64} style={{ borderRadius: "12px", objectFit: "cover" }} alt="" />
                  ) : (
                    <div style={{ display: "flex", width: "64px", height: "64px", borderRadius: "12px", background: "linear-gradient(135deg, #2a3446, #151b26)" }} />
                  )}
                  <div style={{ display: "flex", flexDirection: "column" }}>
                    <div style={{ display: "flex", fontSize: 14, fontWeight: 700, letterSpacing: 2, color: "rgba(255,255,255,0.55)" }}>{tx.masRaro}</div>
                    <div style={{ display: "flex", fontSize: 22, fontWeight: 700, marginTop: "3px" }}>{corto(raro.nombre, 34)}</div>
                    <div style={{ display: "flex", fontSize: 16, color: "rgba(255,255,255,0.6)", marginTop: "2px" }}>
                      {pct(raro.rarityPercent ?? 0)} % {tx.de} · {corto(raro.juego, 26)}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
              <div style={{ display: "flex", fontSize: 15, fontWeight: 700, letterSpacing: 2, color: "rgba(255,255,255,0.55)" }}>{tx.juegos}</div>
              <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginTop: "18px" }}>
                {top3.map((j, i) => (
                  <div key={j.gameId} style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                    <div style={{ display: "flex", width: "22px", fontSize: 22, fontWeight: 700, color: "rgba(255,255,255,0.4)" }}>{i + 1}</div>
                    {portadas[i] ? (
                      <img src={portadas[i]!} width={80} height={80} style={{ borderRadius: "14px", objectFit: "cover" }} alt="" />
                    ) : (
                      <div style={{ display: "flex", width: "80px", height: "80px", borderRadius: "14px", background: "linear-gradient(135deg, #2a3446, #151b26)" }} />
                    )}
                    <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                      <div style={{ display: "flex", fontSize: 21, fontWeight: 700 }}>{corto(j.juego, 26)}</div>
                      <div style={{ display: "flex", fontSize: 17, color: "rgba(255,255,255,0.6)", marginTop: "4px" }}>
                        {j.total} {tx.trofeos}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <div style={{ display: "flex", marginTop: "20px", fontSize: 15, color: "#4b5468" }}>
          {dominio}/u/{handle}
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      // Generarla es caro en CPU: una hora en el navegador y un día en la CDN, como la del Wrap.
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" },
    },
  );
}
