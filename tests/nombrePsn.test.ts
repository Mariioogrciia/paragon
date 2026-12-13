import { describe, expect, it } from "vitest";
import { limpiarNombrePsn } from "@/lib/psn/nombre";

describe("limpiarNombrePsn", () => {
  it("quita el «Trophies» que Sony pega al final", () => {
    expect(limpiarNombrePsn("FIFA 22 Trophies")).toBe("FIFA 22");
    expect(limpiarNombrePsn("EA SPORTS FC™ 26 Trophies")).toBe("EA SPORTS FC™ 26");
    expect(limpiarNombrePsn("Ratchet & Clank Trophy Set")).toBe("Ratchet & Clank");
  });

  it("deja igual lo demás", () => {
    expect(limpiarNombrePsn("God of War Ragnarök")).toBe("God of War Ragnarök");
    expect(limpiarNombrePsn("Trophies")).toBe("Trophies");
  });
});
