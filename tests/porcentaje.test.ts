import { describe, expect, it } from "vitest";
import { porcentajeHaciaAbajo } from "@/lib/porcentaje";
import { bibliotecaDesdeResumenes } from "@/lib/epic/client";
import { parsearDatosEpic } from "@/lib/epic/extensionData";

describe("porcentajeHaciaAbajo", () => {
  it("el 100 % solo con todo; lo demás, hacia abajo", () => {
    expect(porcentajeHaciaAbajo(199, 200)).toBe(99);
    expect(porcentajeHaciaAbajo(200, 200)).toBe(100);
    expect(porcentajeHaciaAbajo(53, 88)).toBe(60);
    expect(porcentajeHaciaAbajo(1, 3)).toBe(33);
    expect(porcentajeHaciaAbajo(2, 3)).toBe(66);
  });

  it("sin total, o con datos raros, 0 (y nunca más de 100)", () => {
    expect(porcentajeHaciaAbajo(5, 0)).toBe(0);
    expect(porcentajeHaciaAbajo(0, 10)).toBe(0);
    expect(porcentajeHaciaAbajo(Number.NaN, 10)).toBe(0);
    expect(porcentajeHaciaAbajo(12, 10)).toBe(100);
  });
});

describe("Epic con 199 de 200 (30 nov 2026)", () => {
  it("la biblioteca lo deja en 99 %, no en 100", () => {
    const sandboxId = "a".repeat(32);
    const { resumenes } = parsearDatosEpic({
      epicAccountId: "b".repeat(32),
      displayName: "prueba",
      resumenes: [
        { sandboxId, totalUnlocked: 199, totalXP: 0, product: { name: "Juego largo", slug: "juego-largo" }, productAchievements: { totalAchievements: 200 } },
      ],
      detalles: [],
    } as never);
    const [juego] = bibliotecaDesdeResumenes(resumenes);
    expect(juego.progressPercent).toBe(99);
  });
});
