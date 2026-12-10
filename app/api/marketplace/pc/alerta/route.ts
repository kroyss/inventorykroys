import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { autenticarPC, avisarMarketplace, botonMensajes, esc } from '@/lib/marketplacePC'

const Esquema = z.object({
  estado: z.enum(['sin_sesion', 'verificacion', 'error']),
  detalle: z.string().max(500).default(''),
})

const TITULO = {
  sin_sesion: '🔒 <b>Marketplace: Facebook cerró la sesión</b>',
  verificacion: '🛑 <b>Marketplace: Facebook pide una verificación</b>',
  error: '⚠️ <b>Marketplace: la PC no pudo leer la bandeja</b>',
}
const QUE_HACER = {
  sin_sesion: 'En la PC de Marketplace, inicia sesión en Facebook y después toca «Ya lo resolví» en el sistema.',
  verificacion: 'La PC se detuvo y no intentará resolverla. Resuélvela tú en la PC de Marketplace y después toca «Ya lo resolví» en el sistema.',
  error: 'Lo vuelve a intentar sola en unos minutos.',
}

/** POST /api/marketplace/pc/alerta (x-fb-clave) → la PC encontró algo que no debe resolver sola (verificación, captcha,
 *  sesión cerrada) o no pudo leer. Queda en pantalla y se avisa por Telegram. */
export async function POST(req: NextRequest) {
  const a = await autenticarPC(req)
  if ('error' in a) return a.error
  try {
    const p = Esquema.safeParse(await req.json().catch(() => null))
    if (!p.success) return NextResponse.json({ error: p.error.message }, { status: 400 })
    const { estado, detalle } = p.data
    console.warn('[marketplace pc] alerta', a.empresaId, estado, detalle)
    const { rows: [pc] } = await a.db.query(
      `UPDATE fb_pc SET estado = $1, estado_detalle = NULLIF($2, ''), estado_at = NOW()
       WHERE estado IS DISTINCT FROM $1 OR estado_detalle IS DISTINCT FROM NULLIF($2, '') RETURNING 1 AS cambio`, [estado, detalle])
    if (pc && estado !== 'error') {   // el error de lectura se reintenta solo: queda en pantalla y en el log
      await avisarMarketplace(a.empresaId, 'fb_pc', `${estado}:${Math.floor(Date.now() / 60_000)}`,
        `${TITULO[estado]}\n\n${detalle ? esc(detalle) + '\n\n' : ''}${QUE_HACER[estado]}`, botonMensajes())
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    return apiError(err)
  }
}
