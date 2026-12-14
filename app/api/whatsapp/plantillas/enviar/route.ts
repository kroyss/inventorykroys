import { NextResponse } from 'next/server'
import { z } from 'zod'
import { sesionChats } from '@/lib/preguntasSesion'
import { apiError } from '@/lib/apiError'
import { ErrorMeta } from '@/lib/metaMensajes'
import { enviarPlantilla } from '@/lib/whatsapp'

const Envio = z.object({
  chat_id: z.number().int().positive().optional(),
  telefono: z.string().trim().max(30).optional(),
  phone_number_id: z.string().regex(/^\d{5,30}$/).optional(),
  nombre: z.string().min(1).max(512),
  idioma: z.string().min(2).max(10),
  valores: z.array(z.string().max(1000)).max(10),
}).strict().refine(d => d.chat_id || d.telefono, 'Falta a quién enviarla')

// POST → enviar una plantilla aprobada a un chat de WhatsApp (fuera de las 24 h) o a un número nuevo (abre el chat).
export async function POST(req: Request) {
  const s = await sesionChats()
  if ('error' in s) return s.error
  const p = Envio.safeParse(await req.json().catch(() => null))
  if (!p.success) return NextResponse.json({ error: p.error.issues[0]?.message ?? p.error.message }, { status: 400 })
  try {
    const r = await enviarPlantilla(s.db, Number(s.session.user.id) || null, p.data)
    return r.ok ? NextResponse.json({ ok: true, chat_id: r.chat_id }) : NextResponse.json({ error: r.error, chat_id: r.chat_id }, { status: 502 })
  } catch (err) {
    if (err instanceof ErrorMeta) return NextResponse.json({ error: err.message }, { status: 400 })
    return apiError(err)
  }
}
