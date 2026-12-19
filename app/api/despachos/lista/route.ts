import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { getSessionDb, unauthorized } from '@/lib/session'
import { despachosForbidden, SQL_LISTA_EDITABLE, SQL_ULTIMA_CERRADA } from '@/lib/despachos'

// Despachos → «Pasar lista» (18-12-2026, mig. 229) [VE]. Antes de cerrar la jornada se marca cada paquete impreso:
// Empacado o Falta algo (con nota), con quién y cuándo. Mismo comprador con varias guías = sale agrupado para revisar
// si van en un solo paquete. No es obligatorio: si nadie marca, Despachos funciona igual.
// Entran las guías impresas de la jornada abierta que salen hoy: sin las apartadas (en espera, canceladas, ya enviadas)
// ni las reimpresiones (son el mismo paquete).

const VENTA_NUM = `CASE WHEN e.venta ~ '^[0-9]{1,18}$' THEN e.venta::bigint END`

/** GET /api/despachos/lista[?jornada=ID] — paquetes de la jornada abierta (o de la pedida), en el orden de las ventas.
 *  `editable`: la abierta y la última cerrada se pueden marcar. `actual` / `anterior`: para las pestañas de la pantalla. */
export async function GET(req: NextRequest) {
  const { session, db } = await getSessionDb()
  if (!session || !db) return unauthorized()
  const denied = despachosForbidden(session)
  if (denied) return denied

  try {
    const pedida = req.nextUrl.searchParams.get('jornada') ?? null
    if (pedida !== null && !/^\d{1,9}$/.test(pedida)) return NextResponse.json({ error: 'Jornada inválida' }, { status: 400 })
    const [{ rows: [jornada] }, { rows: [actual] }, { rows: [anterior] }] = await Promise.all([
      db.query(
        `SELECT j.id, j.opened_at, j.closed_at, j.status, ${SQL_LISTA_EDITABLE('j')} AS editable FROM despacho_jornadas j
         WHERE ${pedida ? 'j.id = $1' : `j.status = 'ABIERTA'`}`, pedida ? [pedida] : []),
      db.query(`SELECT id, opened_at FROM despacho_jornadas WHERE status = 'ABIERTA'`),
      db.query(`SELECT id, closed_at FROM despacho_jornadas WHERE id = ${SQL_ULTIMA_CERRADA}`),
    ])
    const pestañas = { actual: actual ?? null, anterior: anterior ?? null }
    if (pedida && !jornada) return NextResponse.json({ error: 'No se encontró esa jornada' }, { status: 404 })
    if (!jornada) return NextResponse.json({ jornada: null, paquetes: [], ...pestañas })

    const { rows } = await db.query(
      `SELECT e.id, e.venta, e.guia, e.carrier, e.agencia, l.id AS lote_id, l.generated_at AS impresa_at,
              COALESCE(o.fecha, s.created_at, l.generated_at) AS fecha_venta,
              COALESCE(NULLIF(o.comprador_nombre, ''), NULLIF(e.destinatario, ''), s.customer_name, o.comprador) AS comprador,
              COALESCE(o.comprador, s.customer_name, NULLIF(e.destinatario, '')) AS apodo,
              NULLIF(TRIM(COALESCE(e.nota_despacho, s.notes, o.notas, '')), '') AS nota,
              CASE WHEN s.id IS NOT NULL THEN COALESCE((
                     SELECT JSON_AGG(JSON_BUILD_OBJECT('producto', p.name, 'cantidad', si.quantity) ORDER BY si.id)
                     FROM sale_items si JOIN products p ON p.id = si.product_id WHERE si.sale_id = s.id), '[]'::json)
                   ELSE COALESCE((
                     SELECT JSON_AGG(JSON_BUILD_OBJECT('producto', (d->>'titulo') || COALESCE(' (' || (d->>'variante') || ')', ''),
                                                       'cantidad', (d->>'cantidad')::int))
                     FROM jsonb_array_elements(o.detalle) d), '[]'::json) END AS items,
              e.lista_estado, e.lista_nota, e.lista_at, u.username AS lista_por
       FROM despacho_etiquetas e
       JOIN despacho_lotes l ON l.id = e.lote_id AND l.status = 'GENERADO'
       LEFT JOIN LATERAL (
         SELECT fecha, comprador, comprador_nombre, notas, detalle FROM ml_ordenes
         WHERE id = ${VENTA_NUM} OR pack_id = ${VENTA_NUM}
         ORDER BY (id = ${VENTA_NUM}) DESC LIMIT 1
       ) o ON TRUE
       LEFT JOIN LATERAL (
         SELECT id, created_at, customer_name, notes FROM sales WHERE ml_order_number = e.venta ORDER BY id DESC LIMIT 1
       ) s ON TRUE
       LEFT JOIN users u ON u.id = e.lista_por
       WHERE l.jornada_id = $1 AND e.impresa AND e.apartado IS NULL AND NOT e.reimpresion
       ORDER BY fecha_venta, e.id`, [jornada.id])

    return NextResponse.json({ jornada, paquetes: rows, ...pestañas })
  } catch (err) {
    return apiError(err)
  }
}

const Schema = z.object({
  id: z.number().int().positive(),
  estado: z.enum(['ok', 'falta']).nullable(),
  nota: z.string().trim().max(200).optional(),
})

/** PUT /api/despachos/lista — marca un paquete: { id, estado: 'ok' | 'falta' | null (desmarcar), nota? }. */
export async function PUT(req: NextRequest) {
  const { session, db } = await getSessionDb()
  if (!session || !db) return unauthorized()
  const denied = despachosForbidden(session)
  if (denied) return denied

  try {
    const parsed = Schema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 })
    const { id, estado, nota } = parsed.data
    const userId = parseInt(session.user.id, 10)
    // Solo guías impresas de la jornada abierta o de la última cerrada (18-12); las más viejas no se tocan.
    const { rows: [fila] } = await db.query(
      `UPDATE despacho_etiquetas e
       SET lista_estado = $2,
           lista_nota   = CASE WHEN $2::text = 'falta' THEN NULLIF($3, '') END,
           lista_por    = CASE WHEN $2::text IS NULL THEN NULL ELSE $4::int END,
           lista_at     = CASE WHEN $2::text IS NULL THEN NULL ELSE NOW() END
       FROM despacho_lotes l JOIN despacho_jornadas j ON j.id = l.jornada_id AND ${SQL_LISTA_EDITABLE('j')}
       WHERE e.id = $1 AND l.id = e.lote_id AND e.impresa
       RETURNING e.id, e.lista_estado, e.lista_nota, e.lista_at,
                 (SELECT u.username FROM users u WHERE u.id = e.lista_por) AS lista_por`,
      [id, estado, nota ?? '', userId])
    if (!fila) {
      return NextResponse.json({ error: 'Esa lista ya no se puede marcar: solo la jornada actual y la anterior. Recarga la lista.' }, { status: 409 })
    }
    return NextResponse.json(fila)
  } catch (err) {
    return apiError(err)
  }
}
