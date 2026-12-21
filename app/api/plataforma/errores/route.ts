import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { dbGlobal } from '@/lib/db'
import { soloDueno } from '@/lib/plataforma'

// GET /api/plataforma/errores?dias=30&estado=abiertos|resueltos|todos (21-12-2026, mig. 233) → Centro de control · Errores:
// los errores agrupados (cuántas veces, desde cuándo, qué empresas) y un resumen. PUT {huella, estado, nota?} los marca.
// Solo el dueño de la plataforma.
export async function GET(req: NextRequest) {
  const g = await soloDueno()
  if ('error' in g) return g.error
  const sp = req.nextUrl.searchParams
  const d = Number(sp.get('dias'))
  const dias = [7, 30, 90].includes(d) ? d : 30
  const estado = ['abiertos', 'resueltos', 'todos'].includes(sp.get('estado') ?? '') ? sp.get('estado')! : 'abiertos'
  try {
    const db = dbGlobal()
    const { rows: grupos } = await db.query(
      `SELECT g.huella, g.origen, g.modulo, g.ruta, g.mensaje, g.stack, g.veces, g.primera, g.ultima, g.estado, g.reaparecio, g.version, g.nota,
              (SELECT COUNT(*) FROM errores_empresas x WHERE x.huella = g.huella AND x.empresa_id <> 0)::int AS empresas,
              (SELECT string_agg(n, ', ') FROM (SELECT e.nombre AS n FROM errores_empresas x JOIN empresas e ON e.id = x.empresa_id
                 WHERE x.huella = g.huella ORDER BY x.veces DESC LIMIT 6) q) AS quienes
       FROM errores_grupos g
       WHERE g.ultima >= NOW() - make_interval(days => $1)
         AND ($2 = 'todos' OR ($2 = 'abiertos' AND g.estado IN ('nuevo', 'visto')) OR ($2 = 'resueltos' AND g.estado IN ('resuelto', 'ignorado')))
       ORDER BY (g.estado = 'nuevo') DESC, g.ultima DESC LIMIT 300`, [dias, estado])
    const { rows: [r] } = await db.query(
      `SELECT COUNT(*) FILTER (WHERE estado = 'nuevo')::int AS nuevos,
              COUNT(*) FILTER (WHERE estado IN ('nuevo', 'visto'))::int AS abiertos,
              COUNT(*) FILTER (WHERE estado = 'nuevo' AND reaparecio > 0)::int AS reaparecidos,
              COALESCE(SUM(veces) FILTER (WHERE estado IN ('nuevo', 'visto')), 0)::int AS veces,
              (SELECT COUNT(DISTINCT x.empresa_id) FROM errores_empresas x JOIN errores_grupos q ON q.huella = x.huella
                WHERE q.estado IN ('nuevo', 'visto') AND q.ultima >= NOW() - make_interval(days => $1) AND x.empresa_id <> 0)::int AS empresas
       FROM errores_grupos WHERE ultima >= NOW() - make_interval(days => $1)`, [dias])
    return NextResponse.json({ dias, grupos, resumen: r })
  } catch (err) { return apiError(err) }
}

const Cambio = z.object({ huella: z.string().regex(/^[0-9a-f]{16}$/), estado: z.enum(['nuevo', 'visto', 'resuelto', 'ignorado']), nota: z.string().max(300).optional() })

export async function PUT(req: NextRequest) {
  const g = await soloDueno()
  if ('error' in g) return g.error
  try {
    const c = Cambio.safeParse(await req.json())
    if (!c.success) return NextResponse.json({ error: c.error.message }, { status: 400 })
    const { rowCount } = await dbGlobal().query(
      `UPDATE errores_grupos SET estado = $2, nota = COALESCE($3, nota) WHERE huella = $1`, [c.data.huella, c.data.estado, c.data.nota ?? null])
    if (!rowCount) return NextResponse.json({ error: 'Ese error ya no existe (se borra a los 90 días).' }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (err) { return apiError(err) }
}
