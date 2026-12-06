import { NextRequest, NextResponse } from 'next/server'
import { apiError } from '@/lib/apiError'
import { conEmpresa, dbGlobal } from '@/lib/db'
import type { Country } from '@/lib/types'
import { enTandas, soloDueno } from '@/lib/plataforma'
import { medirFrenosEmpresa, resumirFrenos } from '@/lib/frenosMedicion'

// GET /api/plataforma/frenos-mensajes?dias=7 → Plataforma → Interno → «Frenos de la IA de Mensajes» (06-12, el dueño).
// Todas las empresas con la IA de Mensajes (también la propietaria): por cada freno, cuántas veces frenó y si el equipo
// después mandó lo mismo que la IA («sobró») u otra cosa. Cada empresa con conEmpresa (RLS), de a 4. Solo el dueño.
export async function GET(req: NextRequest) {
  const { error } = await soloDueno()
  if (error) return error
  try {
    const dias = Math.min(30, Math.max(1, Number(req.nextUrl.searchParams.get('dias')) || 7))
    const { rows: empresas } = await dbGlobal().query(
      `SELECT e.id, e.nombre, e.country FROM empresas e WHERE e.is_active AND 'mensajes_ia' = ANY(e.modulos) ORDER BY e.nombre`)
    const errores: string[] = []
    const porEmpresa = await enTandas(empresas, async e => {
      try {
        const casos = await conEmpresa(e.id, e.country as Country, db => medirFrenosEmpresa(db, dias))
        return { id: e.id as number, nombre: e.nombre as string, casos }
      } catch (err) {
        // Nada falla en silencio: la empresa que no se pudo leer se nombra en pantalla y queda en el log.
        console.error('[frenos-mensajes]', e.id, err instanceof Error ? err.message : err)
        errores.push(e.nombre)
        return { id: e.id as number, nombre: e.nombre as string, casos: [] }
      }
    })
    const total = resumirFrenos(porEmpresa.flatMap(p => p.casos))
    const empresasRes = porEmpresa.filter(p => p.casos.length).map(p => {
      const r = resumirFrenos(p.casos)
      return { id: p.id, nombre: p.nombre, frenadas: r.frenadas, sobro: r.sobro, cambio: r.cambio, sinRespuesta: r.sinRespuesta }
    }).sort((a, b) => b.frenadas - a.frenadas)
    return NextResponse.json({ dias, total, empresas: empresasRes, errores })
  } catch (err) { return apiError(err) }
}
