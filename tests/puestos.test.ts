import { describe, expect, it } from "vitest";
import { puestoConEmpates } from "@/lib/puestos";

describe("puestoConEmpates", () => {
  it("comparte puesto en los empates y salta el siguiente", () => {
    const lista = [150, 120, 110, 110, 90].map((points) => ({ points }));
    const puestos = lista.map((_, i) => puestoConEmpates(lista, i, (x) => x.points));
    expect(puestos).toEqual([1, 2, 3, 3, 5]);
  });
});
