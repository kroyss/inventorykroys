import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { SQL_ES_ENTREGA } from '@/lib/entregaPersonal'
import { apiError } from '@/lib/apiError'
import { getSessionDb, unauthorized, forbidden } from '@/lib/session'
import { requestConnection } from '@/lib/requestConnection'
import { despachosForbidden, digitosGuiaTealca } from '@/lib/despachos'
import { puede } from '@/lib/permisos'

/**
 * GET /api/despachos/tealca — envíos TEALCA y de «Otra agencia» (AGENCIA, 29-11) impresos que aún no se reportaron,
 * con su guía final (si ya la tienen). Es la lista que usa quien escribe las guías nuevas.
 * Sin las reimpresiones (ese comprador ya fue reportado por el flujo anterior).
 */
export async function GET() {
  const { session, db } = await getSessionDb()
  if (!session || !db) return unauthorized()
  const denied = despachosForbidden(session)
  if (denied) return denied

  try {
    const { rows } = await db.query(
      `SELECT e.id, e.venta, e.carrier, e.agencia, CASE WHEN e.carrier = 'TEALCA' THEN e.guia END AS pre_guia, e.guia_final, e.remitente, e.destinatario,
              e.reporte_estado, l.generated_at, (j.status = 'CERRADA') AS jornada_cerrada
       FROM despacho_etiquetas e
       JOIN despacho_lotes l ON l.id = e.lote_id
       LEFT JOIN despacho_jornadas j ON j.id = l.jornada_id
       WHERE e.carrier IN ('TEALCA', 'AGENCIA') AND e.impresa AND NOT e.reimpresion AND l.status = 'GENERADO'
         AND NOT ${SQL_ES_ENTREGA('e')}   -- mig 205: la entrega personal no tiene guía de agencia
         AND (e.reporte_estado IS NULL OR e.reporte_estado IN ('RECHAZADO', 'ERROR'))
         AND (e.apartado IS NULL OR e.apartado = 'espera')   -- mig. 107: cancelado no se envía · mig. 147: 'enviada' ya salió por fuera
       ORDER BY l.generated_at DESC, e.id DESC
       LIMIT 300`)
    return NextResponse.json({ digitos: await digitosGuiaTealca(db), envios: rows })
  } catch (err) {
    return apiError(err)
  }
}

/** Guía de «Otra agencia» (MRW y otras son largas): letras, números y guiones, de 4 a 40. */
const GUIA_AGENCIA_MAX = 40
const GUIA_AGENCIA = /^[A-Za-z0-9-]{4,40}$/

const Schema = z.object({
  guias: z.array(z.object({
    id:         z.number().int().positive(),
    guia_final: z.string().trim().max(GUIA_AGENCIA_MAX),   // vacío = quitar la guía (Tealca ≤ 20 dígitos, agencia ≤ 40)
  })).min(1).max(300),
})

/**
 * PUT /api/despachos/tealca — guarda guías finales. Todo o nada: si una guía no cumple
 * (Tealca: solo dígitos, del largo exigido · agencia: letras/números/guiones de 4 a 40 · sin repetir) no se guarda
 * ninguna y se devuelve qué fila falló.
 */
export async function PUT(req: NextRequest) {
  const { session, db: pool } = await getSessionDb()
  if (!session || !pool) return unauthorized()
  const denied = despachosForbidden(session)
  if (denied) return denied

  try {
    const { guias } = Schema.parse(await req.json())
    const db = await requestConnection(pool)
    const digitos = await digitosGuiaTealca(db)

    const errores: { id: number; error: string }[] = []
    await db.query('BEGIN')
    const ids = guias.map(g => g.id)
    const { rows: actuales } = await db.query(
      `SELECT id, carrier, impresa, reporte_estado FROM despacho_etiquetas WHERE id = ANY($1) FOR UPDATE`, [ids])
    const porId = new Map(actuales.map(r => [r.id as number, r]))
    const vistas = new Map<string, number>()
    for (const g of guias) {
      const e = porId.get(g.id)
      const v = g.guia_final.toUpperCase()
      if (!e || !['TEALCA', 'AGENCIA'].includes(e.carrier) || !e.impresa) errores.push({ id: g.id, error: 'No es un envío Tealca o de agencia impreso' })
      else if (e.reporte_estado === 'ENVIADO' || e.reporte_estado === 'SIN_CHAT') errores.push({ id: g.id, error: 'Ya fue reportado: no se puede cambiar' })
      else if (v === '') continue
      else if (e.carrier === 'TEALCA' && !/^\d+$/.test(v))      errores.push({ id: g.id, error: 'Solo números' })
      else if (e.carrier === 'TEALCA' && v.length !== digitos)   errores.push({ id: g.id, error: `Debe tener ${digitos} dígitos (tiene ${v.length})` })
      else if (e.carrier === 'AGENCIA' && !GUIA_AGENCIA.test(v)) errores.push({ id: g.id, error: 'Letras, números o guiones (de 4 a 40)' })
      else if (vistas.has(v))                                    errores.push({ id: g.id, error: 'Repetida en esta lista' })
      else vistas.set(v, g.id)
    }
    if (errores.length) {
      await db.query('ROLLBACK')
      return NextResponse.json({ error: 'Hay guías con problemas', errores }, { status: 400 })
    }

    for (const g of guias) {
      try {
        await db.query(`SAVEPOINT s`)
        await db.query(`UPDATE despacho_etiquetas SET guia_final = $2 WHERE id = $1`, [g.id, g.guia_final.toUpperCase() || null])
        await db.query(`RELEASE SAVEPOINT s`)
      } catch (e) {
        if ((e as { code?: string }).code !== '23505') throw e
        await db.query(`ROLLBACK TO SAVEPOINT s`)
        errores.push({ id: g.id, error: 'Esa guía ya está asignada a otro envío' })
      }
    }
    if (errores.length) {
      await db.query('ROLLBACK')
      return NextResponse.json({ error: 'Hay guías con problemas', errores }, { status: 400 })
    }
    await db.query('COMMIT')
    return NextResponse.json({ ok: true, guardadas: guias.length })
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.message }, { status: 400 })
    return apiError(err)
  }
}

const SchemaDigitos = z.object({ digitos: z.number().int().min(4).max(20) })

/** PATCH /api/despachos/tealca — largo exigido de la guía final (admin) */
export async function PATCH(req: NextRequest) {
  const { session, db } = await getSessionDb()
  if (!session || !db) return unauthorized()
  const denied = despachosForbidden(session)
  if (denied) return denied
  if (!puede(session.user, 'automatizaciones_config')) return forbidden()

  try {
    const { digitos } = SchemaDigitos.parse(await req.json())
    await db.query(
      `INSERT INTO app_settings(key, value) VALUES ('tealca_guia_digitos', $1)
       ON CONFLICT (empresa_id, key) DO UPDATE SET value = EXCLUDED.value`, [String(digitos)])
    return NextResponse.json({ ok: true, digitos })
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.message }, { status: 400 })
    return apiError(err)
  }
}

const SchemaFuera = z.object({
  accion: z.enum(['fuera', 'deshacer']),
  ids:    z.array(z.number().int().positive()).min(1).max(300),
})

/**
 * POST /api/despachos/tealca — «Ya avisé» (10-11-2026, pedido de un cliente): la guía ya se le pasó al comprador por
 * fuera del sistema (p. ej. foto de la guía real de Tealca). Queda con reporte_estado 'FUERA': sale de Guías Tealca y
 * de la cola del Reportador (SQL_PENDIENTE solo toma NULL/RECHAZADO/ERROR). El envío y la venta no cambian.
 * 'deshacer' la devuelve a pendiente (desde Reportador → Historial o el aviso de Guías Tealca).
 */
export async function POST(req: NextRequest) {
  const { session, db } = await getSessionDb()
  if (!session || !db) return unauthorized()
  const denied = despachosForbidden(session)
  if (denied) return denied

  try {
    const { accion, ids } = SchemaFuera.parse(await req.json())
    const { rowCount } = accion === 'fuera'
      ? await db.query(
          `UPDATE despacho_etiquetas SET reporte_estado = 'FUERA', reporte_detalle = $2, reportado_at = NOW(),
                  reporte_tomado_por = NULL, reporte_tomado_at = NULL
           WHERE id = ANY($1) AND carrier IN ('TEALCA', 'AGENCIA') AND impresa
             AND (reporte_estado IS NULL OR reporte_estado IN ('RECHAZADO', 'ERROR'))`,
          [ids, `Avisada por fuera · ${session.user.name ?? 'usuario'}`])
      : await db.query(
          `UPDATE despacho_etiquetas SET reporte_estado = NULL, reporte_detalle = NULL, reportado_at = NULL
           WHERE id = ANY($1) AND reporte_estado = 'FUERA'`, [ids])
    return NextResponse.json({ ok: true, cambiadas: rowCount ?? 0 })
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.message }, { status: 400 })
    return apiError(err)
  }
}
