import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { getSessionDb, unauthorized, forbidden } from '@/lib/session'
import { puede } from '@/lib/permisos'
import { COUNTRY_TZ, currentDate } from '@/lib/tz'
import { enviosNegocio } from '@/lib/negocioML'

// 05-12-2026 (el dueño: «nivel contador y auditor»; mig 210): cierre de un mes de Reportes → Cobros de envíos ME.
// POST   { mes, cuenta } → recalcula la conciliación y la congela (me_cierres). Solo con factura de ML y cargos del portal.
// DELETE { mes, cuenta } → reabre: no borra, marca anulado_at (queda el historial).
// Solo VE, permiso costos_ml_config (el mismo que edita la tabla de MercadoEnvíos).
const Body = z.object({ mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), cuenta: z.string().trim().min(1).max(80) })

async function contexto(req: NextRequest) {
  const { session, db } = await getSessionDb()
  if (!session || !db) return { error: unauthorized() }
  if (session.user.country !== 'VE' || !puede(session.user, 'costos_ml_config')) return { error: forbidden() }
  const p = Body.safeParse(await req.json().catch(() => null))
  if (!p.success) return { error: NextResponse.json({ error: p.error.issues[0]?.message ?? 'Datos inválidos' }, { status: 400 }) }
  return { session, db, ...p.data }
}

export async function POST(req: NextRequest) {
  const c = await contexto(req)
  if ('error' in c) return c.error
  try {
    const actual = currentDate(COUNTRY_TZ.VE).slice(0, 7)
    if (c.mes >= actual) return NextResponse.json({ error: 'El mes todavía no terminó: no se puede cerrar' }, { status: 400 })
    const d = await enviosNegocio(c.db, c.mes, false)
    const cu = d.cuentas.find(x => x.cuenta === c.cuenta)
    if (!cu) return NextResponse.json({ error: 'No se encontró esa cuenta en el mes' }, { status: 404 })
    if (!cu.concilia) return NextResponse.json({ error: 'Faltan los cargos del portal de MercadoEnvíos de ese mes: no se puede cerrar' }, { status: 400 })
    if (!cu.concilia.factura) return NextResponse.json({ error: 'MercadoLibre todavía no facturó ese mes: no se puede cerrar' }, { status: 400 })
    const { rowCount } = await c.db.query(
      `INSERT INTO me_cierres (cuenta, periodo, datos, cerrado_por) VALUES ($1, $2, $3, $4)
       ON CONFLICT (empresa_id, cuenta, periodo) WHERE anulado_at IS NULL DO NOTHING`,
      [c.cuenta, c.mes, JSON.stringify(cu.concilia), Number(c.session.user.id) || null])
    if (!rowCount) return NextResponse.json({ error: 'Ese mes ya estaba cerrado' }, { status: 409 })
    console.log('[cierre envíos ME] cerrado', c.mes, c.cuenta, 'por', c.session.user.id, '· sin explicar', cu.concilia.sinExplicar,
      '· factura dif Bs', cu.concilia.factura.difBs)
    return NextResponse.json({ ok: true })
  } catch (err) { return apiError(err) }
}

export async function DELETE(req: NextRequest) {
  const c = await contexto(req)
  if ('error' in c) return c.error
  try {
    const { rowCount } = await c.db.query(
      `UPDATE me_cierres SET anulado_at = NOW(), anulado_por = $3 WHERE cuenta = $1 AND periodo = $2 AND anulado_at IS NULL`,
      [c.cuenta, c.mes, Number(c.session.user.id) || null])
    if (!rowCount) return NextResponse.json({ error: 'Ese mes no estaba cerrado' }, { status: 404 })
    console.log('[cierre envíos ME] reabierto', c.mes, c.cuenta, 'por', c.session.user.id)
    return NextResponse.json({ ok: true })
  } catch (err) { return apiError(err) }
}
