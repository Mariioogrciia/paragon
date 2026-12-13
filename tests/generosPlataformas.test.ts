import { describe, expect, it } from "vitest";
import { nombreGenero, plataformasOrdenadas } from "@/lib/generosPlataformas";

describe("generosPlataformas", () => {
  it("traduce los géneros de IGDB y deja igual los desconocidos", () => {
    expect(nombreGenero("Role-playing (RPG)", "es")).toBe("Rol (RPG)");
    expect(nombreGenero("Adventure", "fr")).toBe("Aventure");
    expect(nombreGenero("Algo nuevo", "es")).toBe("Algo nuevo");
  });

  it("ordena las plataformas y les pone nombre completo", () => {
    expect(plataformasOrdenadas(["Series X|S", "PS4", "Linux", "PC", "PS5", "XONE", "Mac"])).toEqual([
      "PS5",
      "PS4",
      "Xbox Series X|S",
      "Xbox One",
      "PC",
      "Mac",
      "Linux",
    ]);
  });
});
