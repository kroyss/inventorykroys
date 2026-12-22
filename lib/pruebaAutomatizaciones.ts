// Prueba de Automatizaciones para las cuentas en Esencial (07-12-2026, migración 213). El dueño:
//  · Cuando a una cuenta en Esencial le sale el aviso de que su plan vence (los últimos 5 días, AvisoCuenta), se le ofrece
//    probar Automatizaciones gratis HASTA ESE VENCIMIENTO. La activa su admin con un clic.
//  · Se ofrece SIEMPRE que esté en Esencial (cada mes, aunque ya la haya usado): si hay novedades, que las pruebe y pague más.
//  · Trae 100 créditos de IA que NO se acumulan: si no contrata, lo que quede de esos 100 se quita al cerrar la prueba; la
//    próxima vez se le vuelven a poner 100. Si contrata Automatizaciones o Completo, se quedan.
//  · Al vencer decide él: paga Esencial → vuelve a lo de Esencial (la prueba dura igual hasta su fecha); paga
//    Automatizaciones/Completo → se queda con todo; no paga → la cuenta se pausa como siempre.
//  · Le avisa al dueño por Telegram al activarla y al cerrarla. Queda en organizacion_eventos (Plataforma).
import type { PoolClient } from 'pg'
import { conEmpresa, dbGlobal } from '@/lib/db'
import { cupoIA } from '@/lib/ia'
import { MODULOS_PLAN } from '@/lib/planes'
import { chatsDuenoPlataforma } from '@/lib/registro'
import { enviarTelegram, esc } from '@/lib/telegram'
import type { Country } from '@/lib/types'

/** Días antes del vencimiento en que sale la oferta (los mismos del aviso de vencimiento). */
export const OFERTA_AUTOM_DESDE = 5
export const CREDITOS_PRUEBA_AUTOM = 100
/** Lo que Automatizaciones trae y Esencial no (+ el Inventario Básico, que viene con Automatizaciones). */
export const MODULOS_PRUEBA_AUTOM = MODULOS_PLAN.automatizaciones.filter(m => !MODULOS_PLAN.esencial.includes(m))

const ddmm = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}`

export class ErrorPruebaAutom extends Error {}

/** Prende los módulos de la prueba (y el Inventario Básico donde hay Preguntas). Lo usa también cobros.ts al aprobar
 *  un pago de Esencial con la prueba en curso: la prueba sigue hasta su fecha. */
export async function prenderModulosPrueba(client: PoolClient, org: number) {
  await client.query(
    `UPDATE empresas SET modulos = ARRAY(SELECT DISTINCT unnest(modulos || $2::text[])),
       ia_limite_mes = COALESCE(ia_limite_mes, 100), ia_saldo_desde = COALESCE(ia_saldo_desde, NOW())
     WHERE organizacion_id = $1`, [org, [...MODULOS_PRUEBA_AUTOM]])
  await client.query(
    `UPDATE empresas SET modulos = ARRAY(SELECT DISTINCT unnest(modulos || ARRAY['negocio_ml']::text[]))
     WHERE organizacion_id = $1 AND 'preguntas' = ANY(modulos) AND NOT 'negocio_ml' = ANY(modulos)`, [org])
}

/** El admin activa la prueba (aviso de vencimiento). Devuelve hasta cuándo va (YYYY-MM-DD). */
export async function activarPruebaAutomatizaciones(org: number, userId: number) {
  const client = await dbGlobal().connect()
  try {
    await client.query('BEGIN')
    const { rows: [o] } = await client.query(
      `SELECT nombre, estado, plan, interna, to_char(plan_hasta, 'YYYY-MM-DD') AS plan_hasta,
              plan_hasta - (NOW() AT TIME ZONE 'America/Caracas')::date AS quedan, autom_prueba_hasta IS NOT NULL AS en_curso
       FROM organizaciones WHERE id = $1 FOR UPDATE`, [org])
    if (!o || o.interna || o.estado !== 'activo' || o.plan !== 'esencial' || !o.plan_hasta)
      throw new ErrorPruebaAutom('La prueba de Automatizaciones es para las cuentas en el plan Esencial.')
    if (o.en_curso) throw new ErrorPruebaAutom('Ya tienes la prueba de Automatizaciones activa.')
    const q = Number(o.quedan)
    if (q < 0 || q > OFERTA_AUTOM_DESDE)
      throw new ErrorPruebaAutom(`La prueba se puede activar en los últimos ${OFERTA_AUTOM_DESDE} días de tu plan.`)
    await client.query(`UPDATE organizaciones SET autom_prueba_hasta = plan_hasta WHERE id = $1`, [org])
    await prenderModulosPrueba(client, org)
    await client.query(
      // 22-12 (mig. 234): vencen solos con la prueba (vence); si contrata, al cerrarla se vuelven permanentes.
      `INSERT INTO ia_creditos (empresa_id, motivo, creditos, vence, nota, por)
       SELECT id, 'prueba_autom', $2, $5::date, $3, $4 FROM empresas WHERE organizacion_id = $1`,
      [org, CREDITOS_PRUEBA_AUTOM, `Prueba de Automatizaciones hasta ${o.plan_hasta}`, userId, o.plan_hasta])
    await client.query(`INSERT INTO organizacion_eventos (organizacion_id, tipo, detalle, por) VALUES ($1, 'prueba_autom', $2, $3)`,
      [org, `Prueba de Automatizaciones hasta ${o.plan_hasta} (+${CREDITOS_PRUEBA_AUTOM} créditos de IA)`, userId])
    await client.query('COMMIT')
    const html = `⚙️ <b>${esc(o.nombre)}</b> (Esencial) activó la <b>prueba de Automatizaciones</b> hasta el ${ddmm(o.plan_hasta)}.`
    for (const chat of await chatsDuenoPlataforma().catch(() => [])) await enviarTelegram(chat, html).catch(() => {})
    return { hasta: o.plan_hasta as string }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
  }
}

/** Cron: cierra las pruebas terminadas (el día después de `autom_prueba_hasta`).
 *  · Contrató Automatizaciones o Completo → se queda con todo (y con los créditos).
 *  · Pago de Automatizaciones/Completo en revisión → se espera (no se apaga mientras se confirma).
 *  · Si no → se apagan los módulos de la prueba y se quita lo que quede de sus 100 créditos (no se acumulan). */
export async function cerrarPruebasAutomatizaciones() {
  const { rows } = await dbGlobal().query(
    `SELECT o.id, o.nombre, o.plan,
            EXISTS (SELECT 1 FROM organizacion_cobros k WHERE k.organizacion_id = o.id AND k.estado = 'revision'
                      AND k.tipo IN ('plan', 'upgrade') AND k.plan IN ('automatizaciones', 'completo')) AS en_revision
     FROM organizaciones o
     WHERE o.autom_prueba_hasta < (NOW() AT TIME ZONE 'America/Caracas')::date`)
  const cerradas: string[] = [], contrataron: string[] = []
  for (const o of rows) {
    if (o.en_revision) continue
    const contrato = o.plan === 'automatizaciones' || o.plan === 'completo'
    // Lo que queda de los créditos de la prueba (se gastan primero: a favor del cliente). Fuera de la transacción porque
    // ia_uso es por empresa (RLS); si falla una empresa no se cierra la prueba y se reintenta en la próxima pasada.
    const quitar: { id: number; n: number }[] = []
    if (!contrato) {
      const { rows: emps } = await dbGlobal().query(
        `SELECT e.id, e.country,
                (SELECT COALESCE(SUM(c.creditos), 0) FROM ia_creditos c WHERE c.empresa_id = e.id AND c.motivo = 'prueba_autom'
                   AND c.vence IS NULL AND c.creditos > 0 AND c.id > COALESCE((SELECT MAX(c2.id) FROM ia_creditos c2 WHERE c2.empresa_id = e.id
                     AND c2.motivo = 'prueba_autom' AND c2.creditos < 0), 0))::int AS dados
         FROM empresas e WHERE e.organizacion_id = $1`, [o.id])
      for (const e of emps) {
        if (!e.dados) continue
        const c = await conEmpresa(e.id, e.country as Country, db => cupoIA(db, e.id))
        const n = Math.min(Number(e.dados), c.guardados ?? 0)
        if (n > 0) quitar.push({ id: e.id, n })
      }
    }
    const client = await dbGlobal().connect()
    try {
      await client.query('BEGIN')
      const { rows: [sigue] } = await client.query(
        `SELECT 1 FROM organizaciones WHERE id = $1 AND autom_prueba_hasta < (NOW() AT TIME ZONE 'America/Caracas')::date FOR UPDATE`, [o.id])
      if (!sigue) { await client.query('ROLLBACK'); continue }
      if (!contrato) {
        await client.query(
          `UPDATE empresas SET modulos = ARRAY(SELECT x FROM unnest(modulos) x WHERE x <> ALL($2::text[]))
           WHERE organizacion_id = $1`, [o.id, [...MODULOS_PRUEBA_AUTOM, 'negocio_ml']])
        for (const q of quitar) await client.query(
          `INSERT INTO ia_creditos (empresa_id, motivo, creditos, nota) VALUES ($1, 'prueba_autom', $2, 'Fin de la prueba: los créditos que sobraron no se acumulan')`,
          [q.id, -q.n])
      }
      else await client.query(
        `UPDATE ia_creditos SET vence = NULL WHERE motivo = 'prueba_autom' AND vence IS NOT NULL
           AND vence = (SELECT autom_prueba_hasta FROM organizaciones WHERE id = $1)
           AND empresa_id IN (SELECT id FROM empresas WHERE organizacion_id = $1)`, [o.id])
      await client.query(`UPDATE organizaciones SET autom_prueba_hasta = NULL WHERE id = $1`, [o.id])
      await client.query(`INSERT INTO organizacion_eventos (organizacion_id, tipo, detalle) VALUES ($1, 'prueba_autom_fin', $2)`,
        [o.id, contrato ? `Fin de la prueba de Automatizaciones: contrató ${o.plan}`
          : `Fin de la prueba de Automatizaciones: vuelve a Esencial${quitar.length ? ` (se quitaron ${quitar.reduce((a, q) => a + q.n, 0)} créditos sin usar)` : ''}`])
      await client.query('COMMIT')
      ;(contrato ? contrataron : cerradas).push(String(o.nombre))
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      console.error('[prueba automatizaciones] cerrar', o.id, err instanceof Error ? err.message : err)
    } finally {
      client.release()
    }
  }
  if (!cerradas.length && !contrataron.length) return null
  const html = [
    contrataron.length ? `⚙️✅ Se quedaron con Automatizaciones después de la prueba: <b>${contrataron.map(esc).join(', ')}</b>.` : '',
    cerradas.length ? `⚙️ Terminó la prueba de Automatizaciones sin contratar (vuelven a Esencial): <b>${cerradas.map(esc).join(', ')}</b>.` : '',
  ].filter(Boolean).join('\n')
  for (const chat of await chatsDuenoPlataforma().catch(() => [])) await enviarTelegram(chat, html).catch(() => {})
  return { cerradas, contrataron }
}
