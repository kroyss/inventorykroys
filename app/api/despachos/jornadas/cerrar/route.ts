import { NextRequest, NextResponse } from 'next/server'
import { unlink } from 'fs/promises'
import { ENTREGA_PERSONAL } from '@/lib/entregaPersonal'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { getSessionDb, unauthorized } from '@/lib/session'
import { currentDate } from '@/lib/tz'
import {
  armarManifiesto, despachosForbidden, guardarArchivo, remitenteConfigurado, respuestaServicio,
  type Transportista,
} from '@/lib/despachos'
import { crearOrdenesAuto } from '@/lib/reportador'

const Schema = z.object({ forzar: z.boolean().optional() })

/**
 * POST /api/despachos/jornadas/cerrar — genera el manifiesto de la jornada abierta
 * (todos sus lotes generados) y la cierra. Equivale a correr Manifiesto.exe.
 * Si hay lotes PENDIENTE sin generar, avisa (409) salvo `forzar`; esos lotes siguen
 * pendientes y entran en la próxima jornada al generarse.
 */
export async function POST(req: NextRequest) {
  const { session, db } = await getSessionDb()
  if (!session || !db) return unauthorized()
  const denied = despachosForbidden(session)
  if (denied) return denied

  const userId = parseInt(session.user.id, 10)
  const client = await db.connect()
  const manifiestos: Partial<Record<Transportista, string>> = {}
  const agencias: Record<string, string> = {}   // 29-11: un manifiesto por agencia («Otra agencia»)
  try {
    const { forzar } = Schema.parse(await req.json().catch(() => ({})))
    await client.query('BEGIN')
    const { rows: [jornada] } = await client.query(
      `SELECT id FROM despacho_jornadas WHERE status = 'ABIERTA' FOR UPDATE`)
    if (!jornada) {
      await client.query('ROLLBACK')
      return NextResponse.json({ error: 'No hay una jornada abierta' }, { status: 400 })
    }

    const { rows: [{ n: pendientes }] } = await client.query(
      `SELECT COUNT(*)::int AS n FROM despacho_lotes WHERE status = 'PENDIENTE'`)
    if (pendientes > 0 && !forzar) {
      await client.query('ROLLBACK')
      return NextResponse.json({
        error: `Hay ${pendientes} lote(s) pendiente(s) sin generar: no entrarán en este manifiesto.`,
        pendientes,
      }, { status: 409 })
    }

    const remitente = await remitenteConfigurado(client)

    const { rows: envios } = await client.query(
      `SELECT to_char(l.generated_at, 'YYYY-MM-DD') AS fecha,
              COALESCE(NULLIF(e.remitente_limpio, ''), $2) AS remitente,
              e.venta, e.guia, e.carrier, e.agencia,
              COALESCE(e.destinatario, '') AS destinatario
       FROM despacho_etiquetas e
       JOIN despacho_lotes l ON l.id = e.lote_id
       WHERE l.jornada_id = $1 AND l.status = 'GENERADO' AND e.impresa
         AND e.apartado IS NULL   -- apartados (mig. 107): no salen en esta jornada
       ORDER BY l.generated_at, e.original_name, e.id`,
      [jornada.id, remitente])
    if (envios.length === 0) {
      await client.query('ROLLBACK')
      const { rows: [ap] } = await client.query(
        `SELECT COUNT(*)::int AS n FROM despacho_etiquetas e JOIN despacho_lotes l ON l.id = e.lote_id
         WHERE l.jornada_id = $1 AND l.status = 'GENERADO' AND e.impresa AND e.apartado IS NOT NULL`, [jornada.id])
      return NextResponse.json({ error: ap.n ? `La jornada no tiene envíos para hoy: ${ap.n} están en espera o cancelados.` : 'La jornada no tiene envíos' }, { status: 400 })
    }

    // Un manifiesto por transportista: van a lugares distintos.
    const hoy = currentDate('America/Caracas')
    for (const t of ['ZOOM', 'TEALCA'] as const) {
      const delT = envios.filter(e => e.carrier === t)
      if (delT.length === 0) continue
      const pdf = await armarManifiesto(remitente, hoy, delT, t)
      const nombre = t === 'ZOOM' ? `manifiesto_jornada_${jornada.id}.pdf` : `manifiesto_tealca_jornada_${jornada.id}.pdf`
      manifiestos[t] = await guardarArchivo('manifiestos', nombre, pdf)
    }
    // 29-11 (mig 200): «Otra agencia», un manifiesto por agencia (MRW, DOMESA…), cada una va a su oficina.
    // 01-12 (mig 205): la entrega personal ya pagada no va a ningún manifiesto (la retira el comprador).
    const nombresAg = [...new Set(envios.filter(e => e.carrier === 'AGENCIA' && e.agencia !== ENTREGA_PERSONAL).map(e => String(e.agencia || 'OTRA')))].sort()
    for (const [k, ag] of nombresAg.entries()) {
      const delA = envios.filter(e => e.carrier === 'AGENCIA' && String(e.agencia || 'OTRA') === ag)
      const pdf = await armarManifiesto(remitente, hoy, delA, `OTRA AGENCIA · ${ag}`)
      agencias[ag] = await guardarArchivo('manifiestos', `manifiesto_agencia${k + 1}_jornada_${jornada.id}.pdf`, pdf)
    }

    await client.query(
      `UPDATE despacho_jornadas
       SET status = 'CERRADA', closed_at = NOW(), closed_by = $2, manifest_path = $3, manifest_tealca_path = $4,
           total_envios = $5, manifest_agencias = $6::jsonb
       WHERE id = $1`,
      // 02-12 (QA): la entrega personal no cuenta como envío (no va a manifiestos); la jornada igual se cierra con ella.
      [jornada.id, userId, manifiestos.ZOOM ?? null, manifiestos.TEALCA ?? null,
       envios.filter(e => !(e.carrier === 'AGENCIA' && e.agencia === ENTREGA_PERSONAL)).length,
       nombresAg.length ? JSON.stringify(agencias) : null])
    await client.query('COMMIT')

    // Equipos con "reportar al cerrar la jornada": se les deja la orden. Fuera de la
    // transacción: si falla, la jornada igual quedó cerrada y se puede reportar a mano.
    const reportando = await crearOrdenesAuto(db, jornada.id, userId).catch(err => {
      console.error('[despachos] no se pudo crear la orden automática del Reportador', err)
      return 0
    })
    return NextResponse.json({
      ok: true, jornada_id: jornada.id, envios: envios.filter(e => !(e.carrier === 'AGENCIA' && e.agencia === ENTREGA_PERSONAL)).length, reportando,
      manifiestos: Object.keys(manifiestos),
      agencias: Object.keys(agencias),
    })
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    for (const f of Object.values(manifiestos)) await unlink(f).catch(() => {})
    for (const f of Object.values(agencias)) await unlink(f).catch(() => {})
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.message }, { status: 400 })
    return respuestaServicio(err) ?? apiError(err)
  } finally {
    client.release()
  }
}
