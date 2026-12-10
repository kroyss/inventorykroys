import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { autenticarPC, avisarMarketplace, botonMensajes, corto, esc, falloLectura, guardarMensajes } from '@/lib/marketplacePC'

const Esquema = z.object({
  comprador: z.string().trim().min(1).max(200),
  publicacion: z.string().trim().max(300),
  mensajes: z.array(z.object({
    autor: z.string().max(200),
    out: z.boolean(),
    texto: z.string().max(6000),
    fecha_txt: z.string().max(120),
  })).max(300).default([]),
  error: z.string().max(300).optional(),   // 0.2.2: no se pudo abrir o leer este chat (se reintenta en la próxima vuelta)
  hoy: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),   // 0.2.1: reloj de la PC (fechas «7:18am», «miércoles 13:30»)
  tz: z.string().max(60).optional(),
})

/** POST /api/marketplace/pc/chat (x-fb-clave) → los mensajes que se ven en un chat abierto. Lo nuevo del comprador
 *  se avisa por Telegram (una vez cada 10 min por chat). */
export async function POST(req: NextRequest) {
  const a = await autenticarPC(req)
  if ('error' in a) return a.error
  try {
    const p = Esquema.safeParse(await req.json().catch(() => null))
    if (!p.success) return NextResponse.json({ error: p.error.message }, { status: 400 })
    const { comprador, publicacion, mensajes, hoy, tz, error } = p.data
    if (error) {
      await falloLectura(a.db, comprador, publicacion, error)
      return NextResponse.json({ ok: true })
    }
    const { chatId, nuevos } = await guardarMensajes(a.db, comprador, publicacion, mensajes, { hoy, tz })
    if (nuevos.length) {
      const html = `🛒 <b>Marketplace · ${esc(comprador)}</b>\n<i>${esc(corto(publicacion, 80))}</i>\n\n`
        + nuevos.slice(-3).map(t => `💬 ${esc(corto(t, 300))}`).join('\n')
      await avisarMarketplace(a.empresaId, 'fb_mensaje', `${chatId}:${Math.floor(Date.now() / 600_000)}`, html, botonMensajes())
    }
    return NextResponse.json({ ok: true, nuevos: nuevos.length })
  } catch (err) {
    return apiError(err)
  }
}
