import { NextRequest, NextResponse } from 'next/server'
import { apiError } from '@/lib/apiError'
import { getSessionDb, unauthorized, forbidden } from '@/lib/session'
import { despachosForbidden } from '@/lib/despachos'
import { puede } from '@/lib/permisos'
import { esDemoEmpresa } from '@/lib/demo'
import { SQL_RASTREABLE, refrescarTodas } from '@/lib/rastreoZoom'
import type { Country } from '@/lib/types'

// 16-12 (el dueño): sin «Trabados» ni «Sin retirar»: solo el estado que dice ZOOM.
const FILTROS = ['todos', 'oficina', 'transito', 'espera', 'entregado', 'novedad'] as const
type Filtro = typeof FILTROS[number]

async function sesion() {
  const { session, db } = await getSessionDb()
  if (!session || !db) return { error: unauthorized() } as const
  const denied = despachosForbidden(session)
  if (denied) return { error: denied } as const
  if (!puede(session.user, 'ver_despachos')) return { error: forbidden() } as const
  return { session, db } as const
}

/**
 * GET /api/despachos/rastreo?filtro=… [VE] — Despachos → Estado ZOOM (mig. 227): guías ZOOM impresas de los últimos 30 días
 * con lo último que dijo ZOOM y los conteos de cada filtro. Lo consulta el POST al abrir la pantalla.
 */
export async function GET(req: NextRequest) {
  const s = await sesion()
  if ('error' in s) return s.error
  const { db } = s
  const f = new URL(req.url).searchParams.get('filtro')
  const filtro: Filtro = (FILTROS as readonly string[]).includes(f ?? '') ? f as Filtro : 'todos'
  const q = (new URL(req.url).searchParams.get('q') ?? '').trim().slice(0, 40)
  try {
    const cond: Record<Filtro, string> = {
      todos: 'TRUE',
      oficina: `e.zoom_grupo = 'oficina'`,
      transito: `e.zoom_grupo = 'transito'`,
      espera: `e.zoom_grupo = 'espera'`,
      entregado: `e.zoom_grupo = 'entregado'`,
      novedad: `e.zoom_grupo IN ('problema', 'devuelto', 'no_existe')`,
    }
    const params: unknown[] = []
    let buscar = ''
    if (q) {
      params.push(`%${q}%`)
      buscar = ` AND (e.guia ILIKE $1 OR e.venta ILIKE $1 OR e.destinatario ILIKE $1 OR e.zoom_oficina ILIKE $1)`
    }
    const [lista, conteo, ultima] = await Promise.all([
      db.query(
        `SELECT e.id, e.venta, e.guia, e.destinatario, l.generated_at, e.zoom_grupo, e.zoom_estado, e.zoom_oficina,
                e.zoom_movido_at, e.zoom_consultado_at, e.zoom_error
         FROM despacho_etiquetas e JOIN despacho_lotes l ON l.id = e.lote_id
         WHERE ${SQL_RASTREABLE} AND ${cond[filtro]}${buscar}
         ORDER BY l.generated_at DESC, e.id DESC
         LIMIT 300`, params),
      db.query(
        `SELECT COUNT(*)::int AS todos,
                COUNT(*) FILTER (WHERE ${cond.oficina})::int AS oficina,
                COUNT(*) FILTER (WHERE ${cond.transito})::int AS transito,
                COUNT(*) FILTER (WHERE ${cond.espera})::int AS espera,
                COUNT(*) FILTER (WHERE ${cond.entregado})::int AS entregado,
                COUNT(*) FILTER (WHERE ${cond.novedad})::int AS novedad,
                COUNT(*) FILTER (WHERE e.zoom_consultado_at IS NULL)::int AS sin_consultar,
                COUNT(*) FILTER (WHERE e.zoom_error IS NOT NULL)::int AS con_error
         FROM despacho_etiquetas e JOIN despacho_lotes l ON l.id = e.lote_id WHERE ${SQL_RASTREABLE}`),
      db.query(
        `SELECT MAX(e.zoom_consultado_at) AS at FROM despacho_etiquetas e JOIN despacho_lotes l ON l.id = e.lote_id
         WHERE ${SQL_RASTREABLE} AND e.zoom_error IS NULL`),
    ])
    return NextResponse.json({ filtro, envios: lista.rows, conteo: conteo.rows[0], ultima_consulta: ultima.rows[0]?.at ?? null })
  } catch (err) {
    return apiError(err)
  }
}

/**
 * POST /api/despachos/rastreo [VE] — al abrir Estado ZOOM: consulta en ZOOM, al momento, una tanda de las guías que todavía
 * pueden cambiar (no repite las de los últimos 30 min). Devuelve cuántas consultó, cuántas fallaron y cuántas quedan: la
 * pantalla pide tandas hasta que no quede ninguna, mostrando el avance.
 */
export async function POST() {
  const s = await sesion()
  if ('error' in s) return s.error
  const { session, db } = s
  try {
    if (await esDemoEmpresa(session.user.empresaId, session.user.country as Country)) {
      return NextResponse.json({ consultadas: 0, errores: 0, quedan: 0 })   // guías de mentira
    }
    const r = await refrescarTodas(db)
    if (r.consultadas) console.log('[estado zoom]', session.user.empresaId, r)
    return NextResponse.json(r)
  } catch (err) {
    return apiError(err)
  }
}
