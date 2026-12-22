import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { dbGlobal } from '@/lib/db'
import { ORGANIZACION_PLATAFORMA } from '@/lib/empresa'
import { soloDueno } from '@/lib/plataforma'
import { ESCALONES, RECARGA_IA, RECARGAS_IA, planConRadar, sumarMeses } from '@/lib/planes'
import { registrarPlan } from '@/lib/cobros'
import { currentDate } from '@/lib/tz'

// Plataforma → ficha del cliente → Plan y pagos (01-11-2026, migración 138).
//   POST { tipo: 'plan' }: activa o renueva el plan (estado activo, pagado hasta, módulos del plan y créditos del escalón;
//        Automatizaciones y Completo traen el Radar Gratis y, el PRIMER plan con Radar, 1 mes de PRO (todos los días desde el 05-12)
//        de regalo; Esencial no trae Radar).
//   POST { tipo: 'recarga' }: créditos de IA que no vencen (se suman al saldo, ia_creditos, mig. 156; monto 0 = regalo).
//   POST { tipo: 'radar_pro' }: Radar PRO pagado ($6/mes, todos los días desde el 05-12) hasta una fecha.
//   POST { tipo: 'radar_mes' } (09-11, mig. 159): Radar mensual (solo Radar, PRO todos los días) hasta una fecha.
//   GET: el historial de pagos.
const Fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida')
const Body = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('plan'), plan: z.enum(['esencial', 'automatizaciones', 'completo']),
    escalon: z.number().int().min(0).max(ESCALONES.length - 1), ciclo: z.enum(['mensual', 'trimestral']),
    hasta: Fecha, monto: z.number().min(0).max(100000), nota: z.string().max(300).optional(),
  }),
  z.object({
    tipo: z.literal('recarga'), empresa_id: z.number().int(), creditos: z.number().int().min(1).max(100000),
    monto: z.number().min(0).max(100000), nota: z.string().max(300).optional(),
  }),
  z.object({ tipo: z.literal('radar_pro'), hasta: Fecha, monto: z.number().min(0).max(100000), nota: z.string().max(300).optional() }),
  z.object({ tipo: z.literal('radar_mes'), hasta: Fecha, monto: z.number().min(0).max(100000), nota: z.string().max(300).optional() }),
])

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { error, session } = await soloDueno()
  if (error) return error
  const { id } = await params
  if (!/^\d+$/.test(id)) return NextResponse.json({ error: 'ID inválido' }, { status: 400 })
  const org = Number(id)
  const db = dbGlobal()
  try {
    const b = Body.parse(await req.json())
    const { rows: [o] } = await db.query(
      `SELECT estado, plan, to_char(plan_hasta, 'YYYY-MM-DD') AS plan_hasta, to_char(radar_pro_hasta, 'YYYY-MM-DD') AS radar_pro_hasta, to_char(radar_mes_hasta, 'YYYY-MM-DD') AS radar_mes_hasta,
              EXISTS (SELECT 1 FROM organizacion_pagos p WHERE p.organizacion_id = o.id AND p.tipo = 'plan') AS pago_antes
       FROM organizaciones o WHERE id = $1`, [org])
    if (!o) return NextResponse.json({ error: 'Organización no encontrada' }, { status: 404 })
    const hoy = currentDate()
    const por = session!.user.id

    if (b.tipo === 'recarga') {
      const { rowCount } = await db.query(`SELECT 1 FROM empresas WHERE id = $1 AND organizacion_id = $2`, [b.empresa_id, org])
      if (!rowCount) return NextResponse.json({ error: 'La empresa no es de este cliente' }, { status: 400 })
      // 09-11 (mig. 156): el pago queda en organizacion_pagos y los créditos en el saldo (ia_creditos), en una sola
      // sentencia. Monto 0 = regalo.
      await db.query(
        `WITH p AS (
           INSERT INTO organizacion_pagos (organizacion_id, empresa_id, tipo, monto, creditos, nota, por)
           VALUES ($1, $2, 'recarga', $3, $4, $5, $6) RETURNING id)
         INSERT INTO ia_creditos (empresa_id, motivo, creditos, pago_id, nota, por)
         SELECT $2, CASE WHEN COALESCE($3::numeric, 0) > 0 THEN 'recarga' ELSE 'regalo' END, $4, p.id, $5, $6 FROM p`,
        [org, b.empresa_id, b.monto, b.creditos, b.nota || null, por])
      return NextResponse.json({ ok: true, mensaje: `${b.monto ? 'Recarga' : 'Regalo'} de ${b.creditos} créditos guardado: ya los puede usar (no vencen).` })
    }

    if (org === ORGANIZACION_PLATAFORMA) return NextResponse.json({ error: 'Tu organización es la propietaria: no tiene plan' }, { status: 400 })

    if (b.tipo === 'radar_mes') {
      if (b.hasta < hoy) return NextResponse.json({ error: 'La fecha "hasta" ya pasó' }, { status: 400 })
      const desde = o.radar_mes_hasta && o.radar_mes_hasta >= hoy ? o.radar_mes_hasta : hoy
      await db.query(`UPDATE organizaciones SET radar_mes_hasta = $2 WHERE id = $1`, [org, b.hasta])
      await db.query(
        `INSERT INTO organizacion_pagos (organizacion_id, tipo, monto, desde, hasta, nota, por) VALUES ($1, 'radar_mes', $2, $3, $4, $5, $6)`,
        [org, b.monto, desde, b.hasta, b.nota || null, por])
      return NextResponse.json({ ok: true, mensaje: `Radar mensual (PRO todos los días) hasta el ${b.hasta.split('-').reverse().join('/')}. Lo ve en su próximo ingreso al Radar.` })
    }

    if (b.tipo === 'radar_pro') {
      if (!planConRadar(o.plan)) return NextResponse.json({ error: 'El Radar viene con Automatizaciones o Completo: primero registra uno de esos planes' }, { status: 400 })
      const desde = o.radar_pro_hasta && o.radar_pro_hasta >= hoy ? o.radar_pro_hasta : hoy
      await db.query(`UPDATE organizaciones SET radar_pro_hasta = $2 WHERE id = $1`, [org, b.hasta])
      await db.query(
        `INSERT INTO organizacion_pagos (organizacion_id, tipo, monto, desde, hasta, nota, por) VALUES ($1, 'radar_pro', $2, $3, $4, $5, $6)`,
        [org, b.monto, desde, b.hasta, b.nota || null, por])
      return NextResponse.json({ ok: true, mensaje: `Radar PRO hasta el ${b.hasta.split('-').reverse().join('/')}.` })
    }

    // Plan: desde el día siguiente al pagado (si sigue vigente) o desde hoy. Misma función que aprueba los pagos
    // reportados en Mi plan (lib/cobros.ts registrarPlan, 02-11).
    if (b.hasta < hoy) return NextResponse.json({ error: 'La fecha "pagado hasta" ya pasó' }, { status: 400 })
    const client = await db.connect()
    let bienvenida = false, creditos = 0
    try {
      await client.query('BEGIN')
      ;({ bienvenida, creditos } = await registrarPlan(client, org, b, Number(por)))
      await client.query('COMMIT')
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {})
      throw e
    } finally { client.release() }
    return NextResponse.json({ ok: true, mensaje: `Plan activo hasta el ${b.hasta.split('-').reverse().join('/')}.`
      + (bienvenida ? ` Incluye Radar PRO hasta el ${sumarMeses(hoy, 1).split('-').reverse().join('/')} (bienvenida).` : '')
      + (creditos ? ` Recibe ${creditos.toLocaleString('de-DE')} créditos de IA hasta esa fecha.` : '') })
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.issues[0]?.message }, { status: 400 })
    return apiError(err)
  }
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { error } = await soloDueno()
  if (error) return error
  const { id } = await params
  if (!/^\d+$/.test(id)) return NextResponse.json({ error: 'ID inválido' }, { status: 400 })
  try {
    const { rows } = await dbGlobal().query(
      `SELECT p.id, p.tipo, p.fecha, p.monto::float, p.plan, p.escalon, p.ciclo, to_char(p.desde, 'YYYY-MM-DD') AS desde,
              to_char(p.hasta, 'YYYY-MM-DD') AS hasta, p.creditos, p.nota, e.nombre AS empresa, u.full_name AS por
       FROM organizacion_pagos p LEFT JOIN empresas e ON e.id = p.empresa_id LEFT JOIN users u ON u.id = p.por
       WHERE p.organizacion_id = $1 ORDER BY p.fecha DESC LIMIT 100`, [id])
    return NextResponse.json({ pagos: rows, recarga: RECARGA_IA, recargas: RECARGAS_IA })
  } catch (err) { return apiError(err) }
}
