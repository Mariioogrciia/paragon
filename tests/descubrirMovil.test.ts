import { describe, expect, it } from "vitest";
import { juegoDeComunidad, juegoDeIgdb, noticiaMovil, noticiaValida, partidoMovil, partidoReal } from "@/lib/descubrirMovil";

const partido = {
  id: "1",
  game: "VALORANT",
  league: "VCT EMEA",
  team1: { name: "KOI", logo: "https://cdn-api.pandascore.co/images/team/1.png", score: 1 },
  team2: { name: "Fnatic", acronym: "FNC", logo: "", score: 0 },
  date: "2026-12-22T18:00:00.000Z",
  status: "running" as const,
  streamUrl: null,
  format: "BO3",
};

describe("juegos de Descubrir para la app", () => {
  it("sin fecha fiable no manda ninguna, aunque IGDB traiga una de relleno", () => {
    const g = { igdbId: 1, title: "X", platforms: [], genres: [], releaseDate: "2028-12-31T00:00:00.000Z", releasePrecision: "tbd" as const };
    expect(juegoDeIgdb(g).releaseDate).toBeNull();
  });
  it("sin fecha, la precisión es «tbd»", () => {
    const g = { igdbId: 1, title: "X", platforms: [], genres: [], releasePrecision: "day" as const };
    expect(juegoDeIgdb(g)).toMatchObject({ releaseDate: null, releasePrecision: "tbd", coverUrl: null });
  });
  it("tendencias llevan jugadores y joyas llevan nota", () => {
    expect(juegoDeComunidad({ igdbId: 2, title: "Y", genres: ["RPG"], recientes: 4 })).toMatchObject({ jugadores: 4, nota: null });
    expect(juegoDeComunidad({ igdbId: 2, title: "Y", genres: [], notaMedia: 4.8 })).toMatchObject({ jugadores: null, nota: 4.8 });
  });
});

describe("noticias para la app", () => {
  const base = { id: "a", title: "T", link: "https://www.eurogamer.es/x", pubDate: "2026-12-22T10:00:00.000Z" };
  it("recorta el resumen y junta los espacios", () => {
    const n = noticiaMovil({ ...base, summary: `uno\n\n dos ${"x".repeat(400)}` });
    expect(n.resumen.startsWith("uno dos ")).toBe(true);
    expect(n.resumen.length).toBeLessThanOrEqual(281);
    expect(n.resumen.endsWith("…")).toBe(true);
  });
  it("descarta las que no llevan a ninguna parte", () => {
    expect(noticiaValida(base)).toBe(true);
    expect(noticiaValida({ ...base, link: "#" })).toBe(false);
    expect(noticiaValida({ ...base, link: "javascript:alert(1)" })).toBe(false);
  });
});

describe("eSports para la app", () => {
  it("los escudos de PandaScore pasan por nuestro dominio y los vacíos son null", () => {
    const p = partidoMovil(partido);
    expect(p.local.escudo).toBe("/api/esports/img?u=https%3A%2F%2Fcdn-api.pandascore.co%2Fimages%2Fteam%2F1.png");
    expect(p.visitante).toEqual({ nombre: "Fnatic", siglas: "FNC", escudo: null, puntos: 0 });
  });
  it("los partidos de ejemplo no salen", () => {
    expect(partidoReal(partido)).toBe(true);
    expect(partidoReal({ ...partido, id: "mock-live-1" })).toBe(false);
  });
});
