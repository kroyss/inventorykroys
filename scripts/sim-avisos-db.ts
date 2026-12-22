// Prueba de los avisos de la cuenta (lib/avisosCuenta.ts) sobre STAGING: todas las empresas (solo lectura) y escenarios en la
// empresa Demo (cambia fechas y las restaura). Uso: DATABASE_URL=<staging> npx tsx scripts/sim-avisos-db.ts
import Module from 'node:module'
type Carga = (r: string, p: unknown, m: boolean) => unknown
const M = Module as unknown as { _load: Carga }
const orig = M._load
M._load = function (r, p, m) { const x = orig.call(this, r, p, m); return r === 'next/server' ? { ...(x as object), after: () => {} } : x }

const CAMPOS = `estado, plan, plan_hasta::text, prueba_hasta::text, prueba_dias, radar_pro_hasta::text, interna`

async function main() {
  const { dbGlobal } = await import('../lib/db')
  const { avisosDeCuenta } = await import('../lib/avisosCuenta')
  const { currentDate } = await import('../lib/tz')
  const D = await import('../lib/diasHabiles')
  let mal = 0
  const ok = (t: string, v: boolean, extra: unknown = '') => { if (!v) mal++; console.log(v ? '✓' : '✗', t, v ? '' : JSON.stringify(extra)) }
  const errores: string[] = []
  const ce = console.error
  console.error = (...a: unknown[]) => { errores.push(a.map(String).join(' ')); ce(...a) }
  const db = dbGlobal(), hoy = currentDate()
  const mas = (n: number) => new Date(Date.parse(`${hoy}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10)

  // 1) Todas las empresas, solo lectura (sin nombres: solo cuántas).
  const { rows: es } = await db.query(`SELECT e.*, (SELECT user_id FROM usuario_empresas u WHERE u.empresa_id = e.id AND u.role = 'admin' LIMIT 1) AS uid FROM empresas e`)
  const cuenta: Record<string, number> = {}
  let largo = 0
  for (const e of es) {
    const pais = e.country ?? e.pais
    const a = await avisosDeCuenta({ userId: e.uid ?? 0, organizacionId: e.organizacion_id, esAdmin: true, empresaId: e.id, country: pais, puedeReconectar: true })
    for (const x of a) {
      const k = `${pais} ${x.nivel} ${x.id}`
      cuenta[k] = (cuenta[k] ?? 0) + 1
      if (x.nivel === 'urgente') largo = Math.max(largo, x.titulo.length)
    }
  }
  console.log(es.length, 'empresas', cuenta, 'título urgente más largo:', largo)

  // 2) Escenarios en la Demo de staging.
  const demo = es.find(e => e.id === 10)
  const org = demo.organizacion_id
  const leer = async () => (await db.query(`SELECT ${CAMPOS} FROM organizaciones WHERE id = $1`, [org])).rows[0]
  const antes = await leer()
  const poner = (o: Record<string, unknown>) =>
    db.query(`UPDATE organizaciones SET ${Object.keys(o).map((k, i) => `${k} = $${i + 2}`).join(', ')} WHERE id = $1`, [org, ...Object.values(o)])
  const { rows: [adm] } = await db.query(`SELECT id, avisos_cerrados FROM users WHERE id = $1`, [demo.uid])
  const cerrados = (v: unknown) => db.query(`UPDATE users SET avisos_cerrados = $2 WHERE id = $1`, [adm.id, JSON.stringify(v)])
  const ver = async (esAdmin = true) =>
    (await avisosDeCuenta({ userId: adm.id, organizacionId: org, esAdmin, empresaId: 10, country: demo.country ?? demo.pais, puedeReconectar: esAdmin })).find(x => x.id === 'vence')
  try {
    for (const que of ['plan', 'prueba'] as const) {
      for (let n = 0; n <= 8; n++) {
        const v = mas(n)
        await poner(que === 'plan'
          ? { interna: false, estado: 'activo', plan: 'completo', plan_hasta: v, radar_pro_hasta: null }
          : { interna: false, estado: 'prueba', prueba_hasta: v, prueba_dias: null })
        const a = await ver()
        const esperado = D.esUrgente(v, hoy) ? 'urgente' : D.enAviso(v, hoy) ? 'pronto' : undefined
        ok(`${que} vence en ${n} días → ${esperado ?? 'nada'} · ${a?.titulo ?? ''}`, a?.nivel === esperado, a)
      }
    }
    await poner({ estado: 'activo', plan: 'completo', plan_hasta: mas(0) })
    const u = await ver(false)
    ok('quien no paga ve «Avísale al administrador»', !!u?.sinPermiso && !u.accion, u)
    let n = 8
    while (D.esUrgente(mas(n), hoy) || !D.enAviso(mas(n), hoy)) n--
    await poner({ plan_hasta: mas(n) })
    await cerrados({ vence: hoy })
    ok('cerrada por hoy', (await ver())?.cerrado === true)
    await cerrados({ vence: mas(-1) })
    ok('al otro día vuelve a salir', !(await ver())?.cerrado)
  } finally {
    await poner(antes)
    await cerrados(adm.avisos_cerrados)
    ok('Demo restaurada', JSON.stringify(await leer()) === JSON.stringify(antes))
  }
  ok('sin errores en el log', errores.length === 0, errores.slice(0, 3))
  console.log(mal ? `FALLÓ: ${mal}` : 'TODO OK')
  process.exit(mal ? 1 : 0)
}
void main()
