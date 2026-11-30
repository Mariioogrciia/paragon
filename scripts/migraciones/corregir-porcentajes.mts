/**
 * Los juegos guardados al 100 % sin estar completos, a su porcentaje de
 * verdad (lib/porcentaje.ts, SQL_FALSOS_100). Lo corre el despliegue
 * DESPUÉS de desplegar (desplegar-cloud-run.yml): antes, la revisión vieja
 * seguía sirviendo unos minutos con el redondeo de antes y podía volver a
 * escribir 100. Idempotente. Necesita DATABASE_URL.
 */
import postgres from "postgres";
import { SQL_FALSOS_100 } from "../../src/lib/porcentaje";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta DATABASE_URL");
  const sql = postgres(url, { prepare: false });
  try {
    const r = await sql.unsafe(SQL_FALSOS_100);
    console.log("Al 100 % sin estar completos, corregidos:", r.count);
  } finally {
    await sql.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
