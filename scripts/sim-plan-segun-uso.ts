// Plan sugerido según el uso de Inventario y apagado del dado a mano (29-12). SOLO staging: crea organizaciones de prueba y las borra.
// npx esbuild scripts/sim-plan-segun-uso.ts --bundle --platform=node --external:pg-native --outfile=<tmp>.cjs → correr dentro del contenedor.
import { conEmpresa, dbGlobal } from '../lib/db'
import { registrarPlan, situacionPlan } from '../lib/cobros'
import { currentDate } from '../lib/tz'
import { sumarMeses } from '../lib/planes'
if (process.env.APP_ENV !== 'staging') { console.error('Solo en staging'); process.exit(1) }
let mal = 0
const ok = (n: string, c: boolean, x: unknown = '') => { console.log(c ? 'OK ' : 'MAL', n, c ? '' : x); if (!c) mal++ }
const g = dbGlobal(), orgs: number[] = []
const T = `ZZ SIM ${Date.now()}`
async function crear(n: string, o: { inv: boolean; hasta: number; estado?: string; iph?: boolean; prod?: number; venta?: boolean; dias?: number }) {
  const { rows: [r] } = await g.query(`INSERT INTO organizaciones (nombre, estado, prueba_hasta, inventario_prueba_hasta)
    VALUES ($1, $2, (NOW() AT TIME ZONE 'America/Caracas')::date + $3::int, CASE WHEN $4 THEN (NOW() AT TIME ZONE 'America/Caracas')::date + $3::int END) RETURNING id`, [`${T} ${n}`, o.estado ?? 'prueba', o.hasta, !!o.iph])
  orgs.push(r.id)
  const { rows: [e] } = await g.query(`INSERT INTO empresas (organizacion_id, nombre, country, modulos) VALUES ($1, $2, 'VE', $3) RETURNING id`, [r.id, `${T} ${n}`, o.inv ? ['preguntas', 'inventario'] : ['preguntas']])
  await conEmpresa(e.id, 'VE', async db => {
    let p = 0
    for (let i = 0; i < (o.prod ?? 0); i++) p = (await db.query(`INSERT INTO products (code, name) VALUES ($1, 'sim') RETURNING id`, [`SIM-${i}`])).rows[0].id
    for (let i = 0; i < (o.dias ?? 0); i++) await db.query(`INSERT INTO inventory_movements (product_id, movement_type, quantity, created_at) VALUES ($1, 'IN', 1, NOW() - make_interval(days => $2))`, [p, i])
    if (o.venta) await db.query(`INSERT INTO sales (ml_order_number, status) VALUES ('LOCAL-SIM', 'BORRADOR')`)
  })
  return r.id as number
}
const estado = async (id: number) => (await g.query(`SELECT to_char(inventario_prueba_hasta, 'YYYY-MM-DD') iph, to_char(prueba_hasta, 'YYYY-MM-DD') ph,
  EXISTS (SELECT 1 FROM empresas WHERE organizacion_id = $1 AND 'inventario' = ANY(modulos)) inv FROM organizaciones WHERE id = $1`, [id])).rows[0]
async function pagar(id: number, plan: 'esencial' | 'automatizaciones' | 'completo') {
  const c = await g.connect()
  try { await c.query('BEGIN'); await registrarPlan(c, id, { plan, escalon: 0, ciclo: 'mensual', hasta: sumarMeses(currentDate(), 1), monto: 0 }, null); await c.query('COMMIT') }
  catch (e) { await c.query('ROLLBACK'); throw e } finally { c.release() }
}
async function main() {
  const casos: [string, Parameters<typeof crear>[1], string, string | null][] = [
    ['sin inventario', { inv: false, hasta: 4 }, 'automatizaciones', null],
    ['a mano, no cargó nada', { inv: true, hasta: 4 }, 'automatizaciones', 'sin_usar'],
    ['importó una vez', { inv: true, hasta: 4, iph: true, prod: 3, dias: 1 }, 'automatizaciones', 'sin_usar'],
    ['productos y 2 días', { inv: true, hasta: 4, iph: true, prod: 3, dias: 2 }, 'automatizaciones', 'sin_usar'],
    ['productos y 3 días', { inv: true, hasta: 4, iph: true, prod: 3, dias: 3 }, 'completo', 'usado'],
    ['productos y una venta', { inv: true, hasta: 4, iph: true, prod: 1, dias: 1, venta: true }, 'completo', 'usado'],
    ['lo usó y ya venció', { inv: false, hasta: -2, iph: true, prod: 2, dias: 4 }, 'completo', 'usado'],
    ['no lo usó y ya venció', { inv: false, hasta: -2, iph: true }, 'automatizaciones', 'sin_usar'],
  ]
  const ids: number[] = []
  for (const [n, o, plan, uso] of casos) {
    const id = await crear(n, o); ids.push(id)
    const s = await situacionPlan(id)
    ok(`${n} → ${plan}`, s.planSugerido === plan && s.inventarioPrueba === uso, [s.planSugerido, s.inventarioPrueba])
  }
  await pagar(ids[1], 'automatizaciones'); let e = await estado(ids[1])
  ok('a mano + paga Automatizaciones: termina con su prueba, sigue prendido hoy', e.iph === e.ph && e.inv, e)
  ok('ya con plan: se le sugiere el suyo y sin nota', await situacionPlan(ids[1]).then(s => s.planSugerido === 'automatizaciones' && s.inventarioPrueba === null))
  const c = await crear('a mano paga completo', { inv: true, hasta: 4 }); await pagar(c, 'completo'); e = await estado(c)
  ok('a mano + paga Completo: se lo queda sin fecha', e.iph === null && e.inv, e)
  const d = await crear('cliente con regalo', { inv: false, hasta: -30 }); await pagar(d, 'automatizaciones')
  await g.query(`UPDATE empresas SET modulos = modulos || ARRAY['inventario'] WHERE organizacion_id = $1`, [d]); await pagar(d, 'automatizaciones'); e = await estado(d)
  ok('cliente que ya pagaba y se le regaló después: no se toca', e.iph === null && e.inv, e)
  const f = await crear('sin inventario paga', { inv: false, hasta: 4 }); await pagar(f, 'automatizaciones'); e = await estado(f)
  ok('sin Inventario: no gasta su prueba', e.iph === null && !e.inv, e)
}
main().catch(e => { console.error('ERROR', e); mal++ }).finally(async () => {
  try {
    for (const id of orgs) {
      const { rows: es } = await g.query(`SELECT id FROM empresas WHERE organizacion_id = $1`, [id])
      for (const e of es) await conEmpresa(e.id, 'VE', async db => { for (const t of ['inventory_movements', 'sales', 'inventory', 'products']) await db.query(`DELETE FROM ${t} WHERE empresa_id = $1`, [e.id]) })
    }
    console.log('LIMPIAR', orgs.join(','))
  } catch (e) { console.error('limpieza', e); mal++ }
  console.log(mal ? `${mal} FALLAS` : 'TODO OK'); process.exit(mal ? 1 : 0)
})
