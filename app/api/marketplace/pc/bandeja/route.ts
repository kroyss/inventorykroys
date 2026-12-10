import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { autenticarPC, guardarBandeja } from '@/lib/marketplacePC'

const Esquema = z.object({
  filas: z.array(z.object({
    comprador: z.string().trim().min(1).max(200),
    publicacion: z.string().trim().max(300),
    resumen: z.string().max(1000).default(''),
    no_leido: z.boolean().default(false),
    espera: z.boolean().default(false),
  })).max(200),
})

/** POST /api/marketplace/pc/bandeja (x-fb-clave) → la bandeja de Marketplace (pestaña Venta) como se ve sin abrir los
 *  chats. Responde qué chats abrir para leer sus mensajes (pocos por ronda, con pausas en la PC). */
export async function POST(req: NextRequest) {
  const a = await autenticarPC(req)
  if ('error' in a) return a.error
  try {
    const p = Esquema.safeParse(await req.json().catch(() => null))
    if (!p.success) return NextResponse.json({ error: p.error.message }, { status: 400 })
    const abrir = await guardarBandeja(a.db, p.data.filas)
    await a.db.query(
      `UPDATE fb_pc SET revisado_at = NOW(),
         estado = CASE WHEN estado IN ('nueva', 'error') THEN 'ok' ELSE estado END,
         estado_detalle = CASE WHEN estado IN ('nueva', 'error') THEN NULL ELSE estado_detalle END`)
    if (!p.data.filas.length) console.warn('[marketplace pc] bandeja vacía', a.empresaId)
    return NextResponse.json({ abrir })
  } catch (err) {
    return apiError(err)
  }
}
