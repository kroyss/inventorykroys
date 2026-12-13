import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { autenticarPC } from '@/lib/marketplacePC'

const Esquema = z.object({ texto: z.string().trim().min(1).max(300) })

/** POST /api/marketplace/pc/actividad (x-fb-clave) → el paso en el que está la PC de Marketplace (Asistente 0.2.5+):
 *  «Leyendo la bandeja…», «Abriendo el chat de X (1 de 2)…», «✓ Listo: …». Se muestra en la tarjeta de la PC (mig. 225). */
export async function POST(req: NextRequest) {
  const a = await autenticarPC(req)
  if ('error' in a) return a.error
  try {
    const p = Esquema.safeParse(await req.json().catch(() => null))
    if (!p.success) return NextResponse.json({ error: p.error.message }, { status: 400 })
    await a.db.query(`UPDATE fb_pc SET actividad = $1, actividad_at = NOW()`, [p.data.texto])
    return NextResponse.json({ ok: true })
  } catch (err) {
    return apiError(err)
  }
}
