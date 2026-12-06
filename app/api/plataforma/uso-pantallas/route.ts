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
         GROUP BY x.tipo, x.clave ORDER BY MAX(x.ultima) DESC`, [empresa, dias])
      return NextResponse.json({ dias, filas: rows })
    }
    const { rows } = await dbGlobal().query(
      `SELECT x.tipo, x.clave, COUNT(DISTINCT x.empresa_id)::int AS empresas, COUNT(DISTINCT x.user_id)::int AS personas,
              SUM(x.veces)::int AS veces, MAX(x.ultima) AS ultima,
              (array_agg(DISTINCT e.nombre))[1:6] AS quienes
       FROM uso_eventos x JOIN empresas e ON e.id = x.empresa_id JOIN organizaciones o ON o.id = e.organizacion_id
       WHERE x.dia >= (NOW() AT TIME ZONE 'America/Caracas')::date - $1::int AND o.id <> $2 AND NOT o.interna
       GROUP BY x.tipo, x.clave ORDER BY COUNT(DISTINCT x.empresa_id) DESC, SUM(x.veces) DESC`, [dias, ORGANIZACION_PLATAFORMA])
    const { rows: [t] } = await dbGlobal().query(
      `SELECT COUNT(DISTINCT x.empresa_id)::int AS empresas FROM uso_eventos x JOIN empresas e ON e.id = x.empresa_id
       JOIN organizaciones o ON o.id = e.organizacion_id
       WHERE x.dia >= (NOW() AT TIME ZONE 'America/Caracas')::date - $1::int AND o.id <> $2 AND NOT o.interna`, [dias, ORGANIZACION_PLATAFORMA])
    return NextResponse.json({ dias, filas: rows, empresas: t?.empresas ?? 0 })
  } catch (err) { return apiError(err) }
}
