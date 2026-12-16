import { NextRequest, NextResponse } from 'next/server'
import { apiError } from '@/lib/apiError'
import { getSessionDb, unauthorized, forbidden } from '@/lib/session'
import { despachosForbidden } from '@/lib/despachos'
import { puede } from '@/lib/permisos'
import { refrescarEtiqueta, linkZoom } from '@/lib/rastreoZoom'

/**
 * GET  /api/despachos/rastreo/[id] [VE] — el historial completo guardado de una guía ZOOM.
 * POST /api/despachos/rastreo/[id] — consulta a ZOOM ahora (botón «Actualizar») y devuelve lo nuevo.
 */
async function sesion() {
  const { session, db } = await getSessionDb()
  if (!session || !db) return { error: unauthorized() } as const
  const denied = despachosForbidden(session)
  if (denied) return { error: denied } as const
  if (!puede(session.user, 'ver_despachos')) return { error: forbidden() } as const
  return { db } as const
}

const SELECT = `SELECT e.id, e.venta, e.guia, e.destinatario, e.zoom_grupo, e.zoom_estado, e.zoom_oficina, e.zoom_movido_at,
  e.zoom_consultado_at, e.zoom_error, COALESCE(e.zoom_eventos, '[]'::jsonb) AS eventos
  FROM despacho_etiquetas e WHERE e.id = $1 AND e.carrier = 'ZOOM' AND e.impresa`

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const s = await sesion()
  if ('error' in s) return s.error
  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'Envío inválido' }, { status: 400 })
  try {
    const { rows: [e] } = await s.db.query(SELECT, [id])
    if (!e) return NextResponse.json({ error: 'No existe esa guía ZOOM' }, { status: 404 })
    return NextResponse.json({ ...e, link: linkZoom(e.guia) })
  } catch (err) {
    return apiError(err)
  }
}

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const s = await sesion()
  if ('error' in s) return s.error
  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'Envío inválido' }, { status: 400 })
  try {
    const { rows: [e] } = await s.db.query(SELECT, [id])
    if (!e) return NextResponse.json({ error: 'No existe esa guía ZOOM' }, { status: 404 })
    try {
      await refrescarEtiqueta(s.db, id, e.guia)
    } catch (err) {
      return NextResponse.json({ error: `No se pudo consultar a ZOOM: ${err instanceof Error ? err.message : 'sin respuesta'}. Prueba de nuevo en un rato.` }, { status: 502 })
    }
    const { rows: [n] } = await s.db.query(SELECT, [id])
    return NextResponse.json({ ...n, link: linkZoom(n.guia) })
  } catch (err) {
    return apiError(err)
  }
}
