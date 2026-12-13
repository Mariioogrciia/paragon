/**
 * El nombre de la lista de trofeos sin el «Trophies» que Sony le pega a
 * algunos juegos (auditoría 13 dic 2026: «FIFA 22 Trophies», «EA SPORTS FC™ 26
 * Trophies»). Como la sincronización reescribe el título cada vez, los que ya
 * estaban guardados se arreglan solos en la siguiente pasada.
 */
export function limpiarNombrePsn(nombre: string): string {
  const limpio = nombre.replace(/\s+(trophies|trophy set|trophy)\s*$/i, "").trim();
  return limpio || nombre;
}
