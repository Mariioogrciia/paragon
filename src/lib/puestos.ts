/**
 * Puesto en una clasificación ya ordenada de mayor a menor, con empates
 * (auditoría 13 dic 2026: dos cazadores con 110 puntos salían 4º y 5º).
 * Quien empata comparte puesto y el siguiente salta: 1, 2, 2, 4.
 */
export function puestoConEmpates<T>(lista: readonly T[], indice: number, valor: (x: T) => number): number {
  const v = valor(lista[indice]);
  let i = indice;
  while (i > 0 && valor(lista[i - 1]) === v) i--;
  return i + 1;
}
