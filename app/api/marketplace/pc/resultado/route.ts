import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { autenticarPC } from '@/lib/marketplacePC'

const Esquema = z.object({ id: z.number().int().positive(), ok: z.boolean(), error: z.string().max(500).optional() })

/** POST /api/marketplace/pc/resultado (x-fb-clave) → la PC confirma si una respuesta salió en Facebook. */
export async function POST(req: NextRequest) {
  const a = await autenticarPC(req)
  if ('error' in a) return a.error
  try {
    const p = Esquema.safeParse(await req.json().catch(() => null))
    if (!p.success) return NextResponse.json({ error: p.error.message }, { status: 400 })
    const { id, ok, error } = p.data
    const { rows: [m] } = await a.db.query(
      `UPDATE fb_mensajes SET estado = $2, error = $3, enviado_at = NOW()
       WHERE id = $1 AND estado = 'enviando' RETURNING chat_id`,
      [id, ok ? 'enviado' : 'fallo', ok ? null : (error || 'No se pudo enviar en Facebook')])
    if (!m) return NextResponse.json({ error: 'Esa respuesta ya no estaba enviándose' }, { status: 409 })
    if (ok) await a.db.query(`UPDATE fb_chats SET pendiente = FALSE, ultimo_at = NOW(), actualizado_at = NOW() WHERE id = $1`, [m.chat_id])
    else console.warn('[marketplace pc] respuesta no enviada', a.empresaId, id, error)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return apiError(err)
  }
}
