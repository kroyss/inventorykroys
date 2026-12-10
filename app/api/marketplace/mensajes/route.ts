import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { sesionMarketplace } from '@/lib/preguntasSesion'
import { apiError } from '@/lib/apiError'
import { estadoPC, leerChat, listarChats, vencerEnviando, type ChatFB, type EstadoPC, type MensajeFB } from '@/lib/marketplacePC'

export type MensajesFBRespuesta = { pc: EstadoPC; chats: ChatFB[] }
export type ChatFBRespuesta = { mensajes: MensajeFB[] }

// Publicaciones → Marketplace → Mensajes (mig. 222, lib/marketplacePC.ts).
// GET          → estado de la PC de Marketplace + chats.
// GET ?chat=id → mensajes del chat (lo marca visto en el sistema).
export async function GET(req: NextRequest) {
  const s = await sesionMarketplace()
  if ('error' in s) return s.error
  try {
    await vencerEnviando(s.db)
    const chat = Number(req.nextUrl.searchParams.get('chat'))
    if (Number.isInteger(chat) && chat > 0) return NextResponse.json({ mensajes: await leerChat(s.db, chat) } satisfies ChatFBRespuesta)
    return NextResponse.json({ pc: await estadoPC(s.db), chats: await listarChats(s.db) } satisfies MensajesFBRespuesta)
  } catch (err) {
    return apiError(err)
  }
}

const Nueva = z.object({ chat_id: z.number().int().positive(), texto: z.string().trim().min(1).max(2000) }).strict()

// POST { chat_id, texto } → respuesta en cola: la PC la escribe y envía en Facebook en el próximo latido (~30 s).
export async function POST(req: NextRequest) {
  const s = await sesionMarketplace()
  if ('error' in s) return s.error
  const p = Nueva.safeParse(await req.json().catch(() => null))
  if (!p.success) return NextResponse.json({ error: p.error.message }, { status: 400 })
  try {
    const { rows: [m] } = await s.db.query(
      `INSERT INTO fb_mensajes (chat_id, direccion, autor, texto, estado, user_id)
       SELECT id, 'out', 'Tú', $2, 'pendiente', $3 FROM fb_chats WHERE id = $1 RETURNING id`,
      [p.data.chat_id, p.data.texto, Number(s.session.user.id) || null])
    if (!m) return NextResponse.json({ error: 'Ese chat ya no existe' }, { status: 404 })
    return NextResponse.json({ ok: true, id: m.id })
  } catch (err) {
    return apiError(err)
  }
}
