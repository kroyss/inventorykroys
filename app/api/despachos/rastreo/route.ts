import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { getSessionDb, unauthorized, forbidden } from '@/lib/session'
import { despachosForbidden } from '@/lib/despachos'
import { puede } from '@/lib/permisos'
import { esDemoEmpresa } from '@/lib/demo'
import { SQL_RASTREABLE, refrescarTodas, contarPuntoZoom, ignorarPuntoZoom } from '@/lib/rastreoZoom'
import type { Country } from '@/lib/types'

// 16-12 (el dueño): sin «Trabados» ni «Sin retirar»: solo el estado que dice ZOOM.
// 16-12: Devueltos aparte de Con novedad (el dueño).
const FILTROS = ['todos', 'oficina', 'transito', 'espera', 'entregado', 'devuelto', 'novedad'] as const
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
      devuelto: `e.zoom_grupo = 'devuelto'`,
      novedad: `e.zoom_grupo IN ('problema', 'no_existe')`,
    }
    const params: unknown[] = []
    let buscar = ''
    if (q) {
      params.push(`%${q}%`)
      buscar = ` AND (e.guia ILIKE $1 OR e.venta ILIKE $1 OR e.destinatario ILIKE $1 OR e.zoom_oficina ILIKE $1)`
    }
    const [lista, conteo, ultima, punto] = await Promise.all([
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
                COUNT(*) FILTER (WHERE ${cond.devuelto})::int AS devuelto,
                COUNT(*) FILTER (WHERE ${cond.novedad})::int AS novedad,
                COUNT(*) FILTER (WHERE e.zoom_consultado_at IS NULL)::int AS sin_consultar,
                COUNT(*) FILTER (WHERE e.zoom_error IS NOT NULL)::int AS con_error
         FROM despacho_etiquetas e JOIN despacho_lotes l ON l.id = e.lote_id WHERE ${SQL_RASTREABLE}`),
      db.query(
        `SELECT MAX(e.zoom_consultado_at) AS at FROM despacho_etiquetas e JOIN despacho_lotes l ON l.id = e.lote_id
         WHERE ${SQL_RASTREABLE} AND e.zoom_error IS NULL`),
      contarPuntoZoom(db),
    ])
    // punto = devoluciones y novedades sin ignorar (lo mismo que el punto del botón en Despachos).
    return NextResponse.json({ filtro, envios: lista.rows, conteo: conteo.rows[0], ultima_consulta: ultima.rows[0]?.at ?? null, punto })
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

/**
 * PUT /api/despachos/rastreo { accion: 'ignorar' } [VE] — «Ignorar novedades y devoluciones» (mig. 228): las de hoy dejan
 * de prender el punto del botón Estado ZOOM hasta que cambie su estado en ZOOM.
 */
export async function PUT(req: NextRequest) {
  const s = await sesion()
  if ('error' in s) return s.error
  const p = z.object({ accion: z.literal('ignorar') }).safeParse(await req.json().catch(() => null))
  if (!p.success) return NextResponse.json({ error: 'Acción inválida' }, { status: 400 })
  try {
    const n = await ignorarPuntoZoom(s.db)
    console.log('[estado zoom] ignorar', s.session.user.empresaId, n)
    return NextResponse.json({ ok: true, ignoradas: n })
  } catch (err) {
    return apiError(err)
  }
}
