/**
 * El porcentaje de un juego, hacia abajo (30 nov 2026): con Math.round,
 * 199 de 200 salía 100 % y contaba como platino en rankings sin estar
 * completo. El 100 % solo con todo conseguido.
 *
 * Una sola función para la sincronización (lib/sync.ts), RetroAchievements,
 * Epic, el respaldo de PSN y el modo enfoque, para que ninguno se quede con
 * el redondeo de antes. Módulo puro, sin importaciones (lo usa también el
 * cliente): tests/porcentaje.test.ts.
 */
export function porcentajeHaciaAbajo(conseguidos: number, total: number): number {
  if (!(total > 0) || !(conseguidos > 0)) return 0;
  return Math.min(100, Math.floor((conseguidos / total) * 100));
}

/**
 * Los juegos guardados al 100 % sin estar completos, a su porcentaje de
 * verdad. Fuera de PSN (allí el porcentaje es el de Sony); como la
 * biblioteca solo lo sube, sin esto se quedarían así. Idempotente.
 *
 * SQL en texto para que lo pueda correr el despliegue con solo `postgres`
 * (scripts/migraciones/corregir-porcentajes.mts) y la prueba de integración
 * con drizzle (tests/integracion).
 */
export const SQL_FALSOS_100 = `
  update "user_game" ug
  set "progressPercent" = floor(100.0 * ug."earnedTotal" / g."definedTotal")::int
  from "game" g
  where g."id" = ug."gameId" and g."platform" <> 'psn' and ug."progressPercent" = 100
    and g."definedTotal" > 0 and ug."earnedTotal" < g."definedTotal"`;
