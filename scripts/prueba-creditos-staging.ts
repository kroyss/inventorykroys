// Prueba de los créditos del plan contra la base de STAGING con las funciones reales (cobros, cupo, vencimientos).
// Crea una organización de prueba, simula el paso del tiempo corriendo fechas hacia atrás y la borra al final.
import { aprobarCobro, rechazarCobro, situacionPlan } from '../lib/cobros'
import { conEmpresa, dbGlobal } from '../lib/db'
import { creditosPorVencer, cupoIA } from '../lib/ia'
import { creditosMejora } from '../lib/planes'
import { vencerPlanes } from '../lib/planesCuenta'
import { gastoIAClientes } from '../lib/alertaGastoIA'

let mal = 0
const ok = (t: string, a: unknown, b: unknown) => { const v = JSON.stringify(a) === JSON.stringify(b); if (!v) mal++; console.log(v ? 'OK ' : 'MAL', t, v ? JSON.stringify(a) : `${JSON.stringify(a)} != ${JSON.stringify(b)}`) }
async function main() {
  if (process.env.APP_ENV !== 'staging') throw new Error('Solo en staging')
  const db = dbGlobal()
  const { rows: [adm] } = await db.query(`SELECT id FROM users ORDER BY id LIMIT 1`)
  const { rows: [o] } = await db.query(`INSERT INTO organizaciones (nombre, estado, prueba_hasta, fundador) VALUES ('ZZ prueba creditos 234', 'prueba', CURRENT_DATE + 5, true) RETURNING id`)
  const org = Number(o.id)
  const { rows: [e] } = await db.query(`INSERT INTO empresas (organizacion_id, nombre, country, modulos, ia_limite_mes, ia_saldo_desde) VALUES ($1, 'ZZ prueba creditos 234', 'VE', ARRAY['preguntas'], 100, NOW() - INTERVAL '1 hour') RETURNING id`, [org])
  const emp = Number(e.id)
  const cupo = async () => { const c = await conEmpresa(emp, 'VE', d => cupoIA(d, emp)); return [c.plan?.quedan ?? null, c.guardados] }
  const aviso = async () => { const v = await conEmpresa(emp, 'VE', async d => creditosPorVencer(await cupoIA(d, emp), emp)); return v ? [v.quedan, v.dias] : null }
  const usar = (n: number) => conEmpresa(emp, 'VE', d => d.query(`INSERT INTO ia_uso (modulo, modelo) SELECT 'mensajes', 'prueba' FROM generate_series(1, $1::int)`, [n]))
  const pasar = async (dias: number) => {
    await db.query(`UPDATE ia_creditos SET fecha = fecha - $2 * INTERVAL '1 day', vence = vence - $2::int WHERE empresa_id = $1`, [emp, dias])
    await conEmpresa(emp, 'VE', d => d.query(`UPDATE ia_uso SET fecha = fecha - $1 * INTERVAL '1 day'`, [dias]))
    await db.query(`UPDATE empresas SET ia_saldo_desde = ia_saldo_desde - $2 * INTERVAL '1 day' WHERE id = $1`, [emp, dias])
    await db.query(`UPDATE organizaciones SET plan_hasta = plan_hasta - $2::int, prueba_hasta = prueba_hasta - $2::int WHERE id = $1`, [org, dias])
  }
  const reportar = async (tipo: string, plan: string, ciclo: string, detalle: object = {}) => (await db.query(
    `INSERT INTO organizacion_cobros (organizacion_id, plan, escalon, ciclo, radar_pro, cuentas_extra, ventas_30d, monto_usd, metodo, referencia, fecha_pago, tipo, detalle)
     VALUES ($1, $2, 1, $3, false, 0, 100, 1, 'pago_movil', 'ZZ' || random(), CURRENT_DATE, $4, $5) RETURNING id`, [org, plan, ciclo, tipo, detalle])).rows[0].id as number
  const org1 = async () => (await db.query(`SELECT estado, plan, fundador, plan_hasta - (NOW() AT TIME ZONE 'America/Caracas')::date AS dias FROM organizaciones WHERE id = $1`, [org])).rows[0]
  try {
    await db.query(`INSERT INTO ia_creditos (empresa_id, motivo, creditos, nota) VALUES ($1, 'prueba', 500, 'prueba')`, [emp])
    const venceP = async () => (await db.query(`SELECT c.vence - o.prueba_hasta AS d FROM ia_creditos c, organizaciones o WHERE c.empresa_id = $1 AND c.motivo = 'prueba' AND o.id = $2`, [emp, org])).rows[0].d
    await vencerPlanes(); ok('prueba gratis: 500 que vencen con la prueba', [await cupo(), await venceP()], [[500, 0], 0])
    await db.query(`UPDATE organizaciones SET prueba_hasta = prueba_hasta + 3 WHERE id = $1`, [org]); await vencerPlanes()
    ok('le extienden la prueba: la fecha la sigue', await venceP(), 0)
    ok('en la prueba no avisa que vencen', await aviso(), null)
    await pasar(8); const rp = await reportar('plan', 'automatizaciones', 'mensual'); await vencerPlanes(); await pasar(1)
    await db.query(`UPDATE organizacion_cobros SET creado_at = creado_at - INTERVAL '1 day' WHERE id = $1`, [rp]); await vencerPlanes()
    ok('prueba terminada con pago en revisión: siguen sirviendo', await cupo(), [500, 0])
    await rechazarCobro(rp, 'prueba', adm.id); await vencerPlanes(); ok('prueba terminada sin pagar: vencen', await cupo(), [null, 0])
    // Para lo que sigue, los 500 hacen de recarga (no vencen) y la prueba vuelve a estar vigente.
    await db.query(`UPDATE ia_creditos SET vence = NULL, motivo = 'regalo' WHERE empresa_id = $1`, [emp]); await db.query(`UPDATE organizaciones SET prueba_hasta = CURRENT_DATE + 5, fundador = true WHERE id = $1`, [org])
    await usar(100); await pasar(1)
    await aprobarCobro(await reportar('plan', 'automatizaciones', 'mensual'), adm.id)
    ok('paga durante la prueba: 1.000 del plan + 400 guardados', await cupo(), [1000, 400])
    let s = await situacionPlan(org)
    const au = s.opciones.find(x => x.id === 'automatizaciones')!
    ok('Mi plan: saldos, cuota y descuento de Fundador', [s.creditosPlan?.quedan, s.creditosGuardados, au.creditosMes, au.desc], [1000, 400, au.creditosMes, { mensual: 20, trimestral: 30 }])
    await usar(300); ok('usa 300: salen del plan', await cupo(), [700, 400]); await pasar(5)
    const k = await reportar('plan', 'automatizaciones', 'mensual'); await aprobarCobro(k, adm.id)
    ok('renueva antes: se suman', await cupo(), [1700, 400])
    ok('aprobar dos veces no duplica', await aprobarCobro(k, adm.id).then(() => 'duplicó', () => 'rechazado'), 'rechazado')
    let d = (await org1()).dias as number
    const { rows: [v1] } = await db.query(`SELECT min(vence) - (NOW() AT TIME ZONE 'America/Caracas')::date AS d FROM ia_creditos WHERE empresa_id = $1 AND motivo = 'cuota'`, [emp])
    ok('lejos de vencer: sin aviso', await aviso(), null)
    await pasar(v1.d - 3); ok('3 días antes: avisa solo los que vencen', await aviso(), [700, 3])
    await pasar(3); ok('último día: avisa 0 días', await aviso(), [700, 0]); ok('último día del primer período: todavía sirven', await cupo(), [1700, 400])
    await pasar(1); ok('al día siguiente vencen los viejos', await cupo(), [1000, 400])
    d = (await org1()).dias
    const up = await reportar('upgrade', 'completo', 'mensual'); await aprobarCobro(up, adm.id)
    const mejora = creditosMejora('automatizaciones', 'completo', 1, d)
    ok(`mejora a Completo con ${d} días: +${mejora}`, await cupo(), [1000 + mejora, 400])
    await usar(1000 + mejora + 50); ok('gasta todo el plan y 50 guardados', await cupo(), [0, 350])
    await aprobarCobro(await reportar('recarga', 'completo', 'mensual', { creditos: 500 }), adm.id)
    ok('recarga: va a guardados', await cupo(), [0, 850])
    await usar(850); const c0 = await conEmpresa(emp, 'VE', x => cupoIA(x, emp)); ok('se queda en cero', [c0.quedan, c0.agotado], [0, true])
    await aprobarCobro(await reportar('recarga', 'completo', 'mensual', { creditos: 500 }), adm.id)
    ok('recarga: la IA vuelve', await cupo(), [0, 500])
    await pasar((await org1()).dias); await aprobarCobro(await reportar('plan', 'automatizaciones', 'trimestral'), adm.id)
    await pasar(1); ok('baja a Automatizaciones trimestral: 3.000 juntos', await cupo(), [3000, 500])
    // Pago en revisión al vencer
    await usar(200); d = (await org1()).dias; await pasar(d)
    const rev = await reportar('plan', 'automatizaciones', 'mensual'); await vencerPlanes()
    await pasar(1); await db.query(`UPDATE organizacion_cobros SET creado_at = creado_at - INTERVAL '1 day' WHERE id = $1`, [rev]); await vencerPlanes()
    ok('vencido con pago en revisión: sigue activo y con sus créditos', [(await org1()).estado, await cupo()], ['activo', [2800, 500]])
    ok('en revisión no avisa', await aviso(), null)
    await usar(100); await rechazarCobro(rev, 'prueba', adm.id); await vencerPlanes()
    ok('pago rechazado: se pausa y deja de ser Fundador', [(await org1()).estado, (await org1()).fundador], ['vencido', false])
    await pasar(2); ok('los del plan vencen; los guardados siguen', await cupo(), [null, 500])
    await aprobarCobro(await reportar('plan', 'esencial', 'mensual'), adm.id)
    ok('vuelve en Esencial: 200 nuevos + guardados', [(await org1()).estado, await cupo()], ['activo', [200, 500]])
    s = await situacionPlan(org); ok('ya no es Fundador: 0 y 10 %', s.opciones[0].desc, { mensual: 0, trimestral: 10 })
    console.log('gasto IA clientes', JSON.stringify(await gastoIAClientes()))
  } finally {
    // Solo lo creado aquí.
    await conEmpresa(emp, 'VE', x => x.query(`DELETE FROM ia_uso`))
    for (const q of [`DELETE FROM ia_creditos WHERE empresa_id = ${emp}`, `DELETE FROM organizacion_cobros WHERE organizacion_id = ${org}`, `DELETE FROM organizacion_pagos WHERE organizacion_id = ${org}`,
      `DELETE FROM organizacion_eventos WHERE organizacion_id = ${org}`])
      await db.query(q).catch(x => { mal++; console.log('limpieza', q, x.message) })
  }
  // El rol de la app no puede borrar empresas ni organizaciones: estas dos se borran como postgres.
  console.log(`Falta borrar como postgres: empresa ${emp} y organización ${org} (ZZ prueba creditos 234)`)
  console.log(mal ? `${mal} MAL` : 'Todo bien'); process.exit(mal ? 1 : 0)
}
main().catch(e => { console.error(e); process.exit(1) })
