import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { getSessionDb, unauthorized, forbidden } from '@/lib/session'
import { despachosForbidden } from '@/lib/despachos'
import { puede } from '@/lib/permisos'
import { SQL_RASTREABLE, SQL_SIN_RETIRAR, diasTrabado, sqlTrabado } from '@/lib/rastreoZoom'

const FILTROS = ['todos', 'trabados', 'sin_retirar', 'oficina', 'transito', 'espera', 'entregado', 'novedad'] as const
type Filtro = typeof FILTROS[number]

/**
 * GET /api/despachos/rastreo?filtro=… [VE] — Despachos → Rastreo ZOOM (mig. 227): guías ZOOM impresas de los últimos 30 días
 * con lo último que dijo ZOOM (el cron las consulta ~1 vez por hora), los conteos de cada filtro y los días para «trabado».
 */
export async function GET(req: NextRequest) {
  const { session, db } = await getSessionDb()
  if (!session || !db) return unauthorized()
  const denied = despachosForbidden(session)
  if (denied) return denied
  if (!puede(session.user, 'ver_despachos')) return forbidden()

  const f = new URL(req.url).searchParams.get('filtro')
  const filtro: Filtro = (FILTROS as readonly string[]).includes(f ?? '') ? f as Filtro : 'todos'
  const q = (new URL(req.url).searchParams.get('q') ?? '').trim().slice(0, 40)
  try {
    const dias = await diasTrabado(db)
    const cond: Record<Filtro, string> = {
      todos: 'TRUE',
      trabados: sqlTrabado(dias),
      sin_retirar: SQL_SIN_RETIRAR,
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
                e.zoom_movido_at, e.zoom_consultado_at, e.zoom_error,
                ${sqlTrabado(dias)} AS trabado, ${SQL_SIN_RETIRAR} AS sin_retirar
         FROM despacho_etiquetas e JOIN despacho_lotes l ON l.id = e.lote_id
         WHERE ${SQL_RASTREABLE} AND ${cond[filtro]}${buscar}
         ORDER BY ${filtro === 'trabados' || filtro === 'sin_retirar' ? 'COALESCE(e.zoom_movido_at, l.generated_at)' : 'l.generated_at DESC, e.id DESC'}
         LIMIT 300`, params),
      db.query(
        `SELECT COUNT(*)::int AS todos,
                COUNT(*) FILTER (WHERE ${cond.trabados})::int AS trabados,
                COUNT(*) FILTER (WHERE ${cond.sin_retirar})::int AS sin_retirar,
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
    return NextResponse.json({
      filtro, dias, envios: lista.rows, conteo: conteo.rows[0], ultima_consulta: ultima.rows[0]?.at ?? null,
      puede_configurar: puede(session.user, 'automatizaciones_config'),
    })
  } catch (err) {
    return apiError(err)
  }
}

/** PUT /api/despachos/rastreo { trabado_dias } — días sin moverse para marcar un paquete como trabado (1 a 30). */
export async function PUT(req: NextRequest) {
  const { session, db } = await getSessionDb()
  if (!session || !db) return unauthorized()
  const denied = despachosForbidden(session)
  if (denied) return denied
  if (!puede(session.user, 'automatizaciones_config')) return forbidden()
  const p = z.object({ trabado_dias: z.number().int().min(1).max(30) }).safeParse(await req.json().catch(() => null))
  if (!p.success) return NextResponse.json({ error: 'Los días deben ser un número entre 1 y 30' }, { status: 400 })
  try {
    await db.query(
      `INSERT INTO app_settings (key, value) VALUES ('zoom_trabado_dias', $1)
       ON CONFLICT (empresa_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`, [String(p.data.trabado_dias)])
    return NextResponse.json({ ok: true, dias: p.data.trabado_dias })
  } catch (err) {
    return apiError(err)
  }
}
