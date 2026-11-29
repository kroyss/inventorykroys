import { NextRequest, NextResponse } from 'next/server'
import { apiError } from '@/lib/apiError'
import { getSessionDb, unauthorized } from '@/lib/session'
import { descargaPdf, despachosForbidden } from '@/lib/despachos'

/** GET /api/despachos/jornadas/[id]/manifiesto?transportista=ZOOM|TEALCA (o ?agencia=MRW) — PDF del manifiesto de una
 *  jornada cerrada (ZOOM por defecto: es el de todas las jornadas anteriores). */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^\d+$/.test(id)) return NextResponse.json({ error: 'ID inválido' }, { status: 400 })
  const { session, db } = await getSessionDb()
  if (!session || !db) return unauthorized()
  const denied = despachosForbidden(session)
  if (denied) return denied

  try {
    // 29-11 (mig 200): ?agencia=MRW → el manifiesto de esa agencia («Otra agencia»).
    const agencia = req.nextUrl.searchParams.get('agencia')
    if (agencia) {
      const { rows: [j] } = await db.query(
        `SELECT manifest_agencias ->> $2 AS ruta, to_char(closed_at, 'YYYY-MM-DD_HH24MISS') AS sello
         FROM despacho_jornadas WHERE id = $1 AND status = 'CERRADA'`, [id, agencia])
      if (!j?.ruta) return NextResponse.json({ error: `Jornada sin manifiesto de ${agencia}` }, { status: 404 })
      return descargaPdf(j.ruta, `MANIFIESTO_${agencia.replace(/[^A-Z0-9]+/gi, '_')}_${j.sello}.pdf`)
    }
    const tealca = req.nextUrl.searchParams.get('transportista') === 'TEALCA'
    const { rows: [j] } = await db.query(
      `SELECT manifest_path, manifest_tealca_path, to_char(closed_at, 'YYYY-MM-DD_HH24MISS') AS sello
       FROM despacho_jornadas WHERE id = $1 AND status = 'CERRADA'`, [id])
    const ruta = tealca ? j?.manifest_tealca_path : j?.manifest_path
    if (!ruta) return NextResponse.json({ error: `Jornada sin manifiesto${tealca ? ' Tealca' : ''}` }, { status: 404 })
    return descargaPdf(ruta, `MANIFIESTO${tealca ? '_TEALCA' : ''}_${j.sello}.pdf`)
  } catch (err) {
    return apiError(err)
  }
}
