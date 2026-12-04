import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { getSessionDb, unauthorized, forbidden } from '@/lib/session'
import { puede } from '@/lib/permisos'
import { CLAVE_TABLA } from '@/lib/costosEnviosML'

// PUT /api/negocio/tabla-envios { tabla } → guarda la tabla de costos de MercadoEnvíos por peso (la de Reportes → Cobros de
// envíos ME). 04-12 (el dueño: «sácalo de Finanzas»): antes vivía en Finanzas → Costos ML. Solo VE, permiso costos_ml_config.
const Tabla = z.object({
  tabla: z.array(z.object({ maxKg: z.number().positive(), c1: z.number().min(0), c2: z.number().min(0), c3: z.number().min(0) })).min(1).max(40),
})

export async function PUT(req: NextRequest) {
  const { session, db } = await getSessionDb()
  if (!session || !db) return unauthorized()
  if (session.user.country !== 'VE' || !puede(session.user, 'costos_ml_config')) return forbidden()
  try {
    const p = Tabla.safeParse(await req.json())
    if (!p.success) return NextResponse.json({ error: p.error.message }, { status: 400 })
    const tabla = [...p.data.tabla].sort((a, b) => a.maxKg - b.maxKg)
    await db.query(
      `INSERT INTO app_settings (key, value) VALUES ($1, $2)
       ON CONFLICT (empresa_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [CLAVE_TABLA, JSON.stringify(tabla)])
    console.log('[tabla envíos ME] guardada por', session.user.id, '·', tabla.length, 'rangos')
    return NextResponse.json({ ok: true })
  } catch (err) { return apiError(err) }
}
