// Saca el SQL real (con sus parámetros) de las consultas de Retiros y Calificaciones tocadas el 01-12 (mig 204/205),
// para correrlas en staging con psql (PREPARE/EXECUTE). No toca ninguna base: captura las consultas.
// Uso: npx tsx scripts/sim-entrega-sql.ts > /tmp/sim.sql
import { listaRetiros, listaApartadosLocales, estadoRetiro, apartadosLocalesPorProducto } from '@/lib/retiros'
import { SQL_BANDEJA, SQL_BANDEJA_ML } from '@/lib/calificacionesML'

const out: string[] = []
let n = 0
const lit = (v: unknown) => v == null ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`
function preparar(sql: string, params: unknown[] = []) {
  n++
  // Los $N se reemplazan por literales: así psql no necesita adivinar los tipos.
  const texto = sql.replace(/\$(\d+)/g, (_, i) => lit(params[Number(i) - 1]))
  out.push(`\\echo consulta ${n}`, `EXPLAIN ${texto};`, `SELECT count(*) FROM (${texto}) x;`)
}
const db = { query: async (sql: string, params?: unknown[]) => { preparar(sql, params); return { rows: [], rowCount: 0 } } }

async function main() {
  await listaRetiros(db as never)
  await listaApartadosLocales(db as never)
  await apartadosLocalesPorProducto(db as never)
  await estadoRetiro(db as never, '2000019825917286').catch(() => {})   // sin filas: solo la primera consulta
  preparar(SQL_BANDEJA, [7])
  preparar(SQL_BANDEJA_ML, [7])
  console.log(['SET app.empresa_id = 1;', ...out].join('\n'))
}
void main()
