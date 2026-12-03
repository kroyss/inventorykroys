import { NextRequest, NextResponse } from 'next/server'
import { apiError } from '@/lib/apiError'
import { getSessionDb, unauthorized, forbidden } from '@/lib/session'
import { tieneModulo } from '@/lib/modulos'
import { puede } from '@/lib/permisos'
import { COUNTRY_TZ, currentDate } from '@/lib/tz'
import { rangoInicio, moverFecha } from '@/lib/rangoInicio'
import { agotadasNegocio, enviosNegocio, resumenNegocio } from '@/lib/negocioML'

// GET /api/negocio?period=today|month|quarter|year|custom&date_from&date_to → «Tu negocio» (lib/negocioML.ts): ventas de
//     ML del período contra el anterior, por cuenta, más vendidos y agotadas. Solo lectura.
// GET /api/negocio?envios=YYYY-MM → cobros de envíos de ese mes (consulta la facturación de ML: se pide a mano).
// Módulo negocio_ml (en prueba) + permiso «Ver costos y ganancias» (muestra montos, como el Inicio completo).
export async function GET(req: NextRequest) {
  const { session, db } = await getSessionDb()
  if (!session || !db) return unauthorized()
  const u = session.user
  if (!tieneModulo(u, 'negocio_ml') || !tieneModulo(u, 'preguntas') || !puede(u, 'costos')) return forbidden()
  const q = req.nextUrl.searchParams
  const tz = COUNTRY_TZ[u.country as 'VE' | 'CO'] ?? COUNTRY_TZ.VE
  try {
    const envios = q.get('envios')
    if (envios !== null) {
      // Por defecto el último mes cerrado (ML factura los envíos del mes en los primeros días del siguiente). Solo VE.
      if (u.country !== 'VE') return NextResponse.json({ error: 'Los cobros de envíos son de MercadoEnvíos Venezuela' }, { status: 400 })
      const mes = /^\d{4}-\d{2}$/.test(envios) ? envios : moverFecha(currentDate(tz).slice(0, 8) + '01', -1).slice(0, 7)
      return NextResponse.json(await enviosNegocio(db, mes))
    }
    const r = rangoInicio(q.get('period'), q.get('date_from'), q.get('date_to'), tz)
    const [resumen, agotadas] = await Promise.all([resumenNegocio(db, r), agotadasNegocio(db)])
    return NextResponse.json({ rango: r, ...resumen, agotadas, moneda: u.country === 'CO' ? 'COP' : 'USD' })
  } catch (err) {
    return apiError(err)
  }
}
