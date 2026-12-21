import { NextRequest, NextResponse } from 'next/server'
import { apiError } from '@/lib/apiError'
import { dbGlobal } from '@/lib/db'
import { soloDueno } from '@/lib/plataforma'
import { ORGANIZACION_PLATAFORMA } from '@/lib/empresa'

// GET /api/plataforma/uso-pantallas?dias=30[&empresa=ID] (06-12-2026, mig. 211) → Quién usa qué.
//   con empresa: sus pantallas y momentos clave (días que la usó, veces, última vez, quién).
//   sin empresa: cada pantalla con cuántas empresas y personas la usaron (sin tus empresas ni las internas).
export async function GET(req: NextRequest) {
  const g = await soloDueno()
  if ('error' in g) return g.error
  const sp = req.nextUrl.searchParams
  const d = Number(sp.get('dias'))
  const dias = [7, 30, 90].includes(d) ? d : 30
  const empresa = Number(sp.get('empresa')) || null
  try {
    if (empresa) {
      const { rows } = await dbGlobal().query(
        `SELECT x.tipo, x.clave, COUNT(DISTINCT x.dia)::int AS dias, SUM(x.veces)::int AS veces, MAX(x.ultima) AS ultima,
                string_agg(DISTINCT COALESCE(NULLIF(u.full_name, ''), u.username), ', ') AS personas
         FROM uso_eventos x JOIN users u ON u.id = x.user_id
         WHERE x.empresa_id = $1 AND x.dia >= (NOW() AT TIME ZONE 'America/Caracas')::date - $2::int
         GROUP BY x.tipo, x.clave ORDER BY MAX(x.ultima) DESC LIMIT 600`, [empresa, dias])
      const { rows: autos } = await dbGlobal().query(
        `SELECT clave, SUM(ejecuciones)::int AS ejecuciones, SUM(items)::int AS items, SUM(fallos)::int AS fallos, MAX(ultima) AS ultima
         FROM uso_automaticos WHERE empresa_id = $1 AND dia >= (NOW() AT TIME ZONE 'America/Caracas')::date - $2::int
         GROUP BY clave ORDER BY MAX(ultima) DESC`, [empresa, dias])
      return NextResponse.json({ dias, filas: rows, autos })
    }
    // Tope de 1000 filas POR tipo (los clics y el catálogo de botones pueden ser muchos y no deben tapar las pantallas).
    const { rows } = await dbGlobal().query(
      `SELECT tipo, clave, empresas, personas, veces, ultima, quienes FROM (
         SELECT x.tipo, x.clave, COUNT(DISTINCT x.empresa_id)::int AS empresas, COUNT(DISTINCT x.user_id)::int AS personas,
                SUM(x.veces)::int AS veces, MAX(x.ultima) AS ultima,
                (array_agg(DISTINCT e.nombre))[1:6] AS quienes,
                ROW_NUMBER() OVER (PARTITION BY x.tipo ORDER BY COUNT(DISTINCT x.empresa_id) DESC, SUM(x.veces) DESC) AS n
         FROM uso_eventos x JOIN empresas e ON e.id = x.empresa_id JOIN organizaciones o ON o.id = e.organizacion_id
         WHERE x.dia >= (NOW() AT TIME ZONE 'America/Caracas')::date - $1::int AND o.id <> $2 AND NOT o.interna
         GROUP BY x.tipo, x.clave) q
       WHERE n <= 1000 ORDER BY empresas DESC, veces DESC`, [dias, ORGANIZACION_PLATAFORMA])
    const { rows: [t] } = await dbGlobal().query(
      `SELECT COUNT(DISTINCT x.empresa_id)::int AS empresas FROM uso_eventos x JOIN empresas e ON e.id = x.empresa_id
       JOIN organizaciones o ON o.id = e.organizacion_id
       WHERE x.dia >= (NOW() AT TIME ZONE 'America/Caracas')::date - $1::int AND o.id <> $2 AND NOT o.interna`, [dias, ORGANIZACION_PLATAFORMA])
    // Automatizaciones (mig. 232): cuántas veces corrió cada una. Incluye tus empresas (son las que más las usan) y las del sistema.
    const { rows: autos } = await dbGlobal().query(
      `SELECT a.clave, COUNT(DISTINCT a.empresa_id) FILTER (WHERE a.empresa_id <> 0)::int AS empresas, SUM(a.ejecuciones)::int AS ejecuciones,
              SUM(a.items)::int AS items, SUM(a.fallos)::int AS fallos, MAX(a.ultima) AS ultima
       FROM uso_automaticos a
       WHERE a.dia >= (NOW() AT TIME ZONE 'America/Caracas')::date - $1::int
       GROUP BY a.clave ORDER BY SUM(a.ejecuciones) DESC`, [dias])
    return NextResponse.json({ dias, filas: rows, empresas: t?.empresas ?? 0, autos })
  } catch (err) { return apiError(err) }
}
