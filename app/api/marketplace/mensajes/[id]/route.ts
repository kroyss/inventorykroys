import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { sesionMarketplace } from '@/lib/preguntasSesion'
import { apiError } from '@/lib/apiError'
import { enviarMeta } from '@/lib/metaMensajes'

const Accion = z.object({ accion: z.enum(['reintentar', 'descartar']) }).strict()

// PUT { accion } sobre una respuesta escrita en el sistema:
//  reintentar → una que falló vuelve a la cola · descartar → se borra una que no salió (pendiente o fallida).
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const s = await sesionMarketplace()
  if ('error' in s) return s.error
  const id = Number((await params).id)
  const p = Accion.safeParse(await req.json().catch(() => null))
  if (!Number.isInteger(id) || !p.success) return NextResponse.json({ error: 'Pedido inválido' }, { status: 400 })
  try {
    // Instagram / Messenger (mig. 224): reintentar = volver a mandarlo ya por la API de Meta.
    const { rows: [meta] } = await s.db.query(
      `SELECT m.id FROM fb_mensajes m JOIN fb_chats c ON c.id = m.chat_id WHERE m.id = $1 AND c.canal <> 'marketplace'`, [id])
    if (meta && p.data.accion === 'reintentar') {
      const u = await s.db.query(
        `UPDATE fb_mensajes SET estado = 'enviando', error = NULL, enviado_at = NOW(), intentos = intentos + 1 WHERE id = $1 AND estado = 'fallo'`, [id])
      if (!u.rowCount) return NextResponse.json({ error: 'Esa respuesta ya cambió: recarga' }, { status: 409 })
      const r = await enviarMeta(s.db, id)
      return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error }, { status: 502 })
    }
    const r = p.data.accion === 'reintentar'
      ? await s.db.query(`UPDATE fb_mensajes SET estado = 'pendiente', error = NULL WHERE id = $1 AND estado = 'fallo'`, [id])
      : await s.db.query(`DELETE FROM fb_mensajes WHERE id = $1 AND direccion = 'out' AND estado IN ('pendiente', 'fallo')`, [id])
    if (!r.rowCount) return NextResponse.json({ error: 'Esa respuesta ya cambió (se está enviando o ya salió): recarga' }, { status: 409 })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return apiError(err)
  }
}
