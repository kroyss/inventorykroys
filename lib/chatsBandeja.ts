// La bandeja de chats (fb_chats / fb_mensajes) que comparten dos pantallas (14-12):
//  · Publicaciones → Marketplace → Mensajes (/api/marketplace/mensajes): Marketplace (PC) + Instagram + Messenger.
//  · Chats (/api/chats, módulo `chats`): Instagram + Messenger por la vía oficial de Meta, y Marketplace SOLO si la
//    empresa tiene también el módulo Marketplace (`conMarketplace`). Sin él, los chats de Marketplace no se listan,
//    no se abren y no se responden desde aquí (404 como si no existieran).
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import type { Pool } from 'pg'
import { apiError } from '@/lib/apiError'
import { enviarMeta, estadoMeta, ventanaAbierta, VENTANA_H, type EstadoMeta } from '@/lib/metaMensajes'
import { estadoWA, enviarWA, type EstadoWA } from '@/lib/whatsapp'
import { buscarChats, chatsFuera, estadoPC, leerChat, listarChats, marcarChat, unChat, vencerEnviando, type ChatFB, type EstadoPC, type MensajeFB } from '@/lib/marketplacePC'

/** `pc` = null en la bandeja Chats de una empresa sin Marketplace. */
export type MensajesFBRespuesta = { pc: EstadoPC | null; meta: EstadoMeta; wa: EstadoWA; chats: ChatFB[]
  /** Chats más viejos que no entran en la lista (tope por red). */
  fuera?: number }
export type ChatFBRespuesta = { mensajes: MensajeFB[]; chat: ChatFB | null }

const noExiste = () => NextResponse.json({ error: 'Ese chat ya no existe' }, { status: 404 })

/** ¿Se puede usar este chat desde esta bandeja? Devuelve su canal y la última vez que escribió el cliente. */
async function chatPermitido(db: Pool, chatId: number, conMarketplace: boolean) {
  const { rows: [c] } = await db.query(`SELECT canal, ultimo_in_at FROM fb_chats WHERE id = $1`, [chatId])
  if (!c || (c.canal === 'marketplace' && !conMarketplace)) return null
  return c as { canal: ChatFB['canal']; ultimo_in_at: string | null }
}

// GET          → estado (PC si hay Marketplace, páginas de Meta) + chats.
// GET ?chat=id → el chat y sus mensajes (lo marca visto en el sistema).
// GET ?buscar=… → chats que coinciden (nombre, teléfono o texto de un mensaje), también los que no entran en la lista.
export async function listarBandeja(req: NextRequest, db: Pool, conMarketplace: boolean) {
  try {
    if (conMarketplace) await vencerEnviando(db)
    const chat = Number(req.nextUrl.searchParams.get('chat'))
    if (Number.isInteger(chat) && chat > 0) {
      if (!(await chatPermitido(db, chat, conMarketplace))) return noExiste()
      const mensajes = await leerChat(db, chat)
      return NextResponse.json({ mensajes, chat: await unChat(db, chat) } satisfies ChatFBRespuesta)
    }
    const buscar = req.nextUrl.searchParams.get('buscar')?.trim().slice(0, 80)
    if (buscar) return NextResponse.json({ chats: buscar.length < 2 ? [] : await buscarChats(db, buscar, conMarketplace) })
    const [pc, meta, wa, chats, fuera] = await Promise.all([conMarketplace ? estadoPC(db) : null, estadoMeta(db), estadoWA(db), listarChats(db, conMarketplace), chatsFuera(db, conMarketplace)])
    return NextResponse.json({ pc, meta, wa, chats, fuera } satisfies MensajesFBRespuesta)
  } catch (err) {
    return apiError(err)
  }
}

const Nueva = z.object({ chat_id: z.number().int().positive(), texto: z.string().trim().min(1).max(2000) }).strict()

// POST { chat_id, texto }
//  · Marketplace → respuesta en cola: la PC la escribe y envía en Facebook en el próximo latido (~30 s).
//  · Instagram / Messenger (mig. 224) → sale ya por la API de Meta; responde enviado o el motivo del fallo.
export async function responderBandeja(req: NextRequest, db: Pool, userId: number | null, conMarketplace: boolean) {
  const p = Nueva.safeParse(await req.json().catch(() => null))
  if (!p.success) return NextResponse.json({ error: p.error.message }, { status: 400 })
  try {
    const c = await chatPermitido(db, p.data.chat_id, conMarketplace)
    if (!c) return noExiste()
    const meta = c.canal !== 'marketplace'
    if (meta && !ventanaAbierta(c.ultimo_in_at)) {
      return NextResponse.json({ error: c.canal === 'whatsapp'
        ? `Pasaron más de ${VENTANA_H} horas desde el último mensaje del cliente: WhatsApp solo deja enviarle una plantilla aprobada.`
        : `Pasaron más de ${VENTANA_H} horas desde el último mensaje del cliente: Meta no deja responder por aquí. Respóndele desde ${c.canal === 'instagram' ? 'Instagram' : 'Messenger'}.` }, { status: 409 })
    }
    const { rows: [m] } = await db.query(
      `INSERT INTO fb_mensajes (chat_id, direccion, autor, texto, estado, user_id, enviado_at, intentos)
       VALUES ($1, 'out', 'Tú', $2, $4, $3, CASE WHEN $4 = 'enviando' THEN NOW() END, CASE WHEN $4 = 'enviando' THEN 1 ELSE 0 END) RETURNING id`,
      [p.data.chat_id, p.data.texto, userId, meta ? 'enviando' : 'pendiente'])
    if (meta) {
      const r = c.canal === 'whatsapp' ? await enviarWA(db, m.id) : await enviarMeta(db, m.id)
      if (!r.ok) return NextResponse.json({ error: r.error, id: m.id }, { status: 502 })
    }
    return NextResponse.json({ ok: true, id: m.id })
  } catch (err) {
    return apiError(err)
  }
}

const Marca = z.object({ chat_id: z.number().int().positive(), pendiente: z.boolean() }).strict()

// PUT { chat_id, pendiente } → «Marcar atendido» o «Volver a por responder».
export async function marcarBandeja(req: NextRequest, db: Pool, conMarketplace: boolean) {
  const p = Marca.safeParse(await req.json().catch(() => null))
  if (!p.success) return NextResponse.json({ error: 'Pedido inválido' }, { status: 400 })
  try {
    if (!(await chatPermitido(db, p.data.chat_id, conMarketplace))) return noExiste()
    return await marcarChat(db, p.data.chat_id, p.data.pendiente) ? NextResponse.json({ ok: true }) : noExiste()
  } catch (err) {
    return apiError(err)
  }
}

const Accion = z.object({ accion: z.enum(['reintentar', 'descartar']) }).strict()

// PUT { accion } sobre una respuesta escrita en el sistema:
//  reintentar → una que falló vuelve a la cola · descartar → se borra una que no salió (pendiente o fallida).
export async function accionBandeja(req: NextRequest, db: Pool, idTexto: string, conMarketplace: boolean) {
  const id = Number(idTexto)
  const p = Accion.safeParse(await req.json().catch(() => null))
  if (!Number.isInteger(id) || !p.success) return NextResponse.json({ error: 'Pedido inválido' }, { status: 400 })
  try {
    const { rows: [m] } = await db.query(
      `SELECT c.canal FROM fb_mensajes m JOIN fb_chats c ON c.id = m.chat_id WHERE m.id = $1`, [id])
    if (!m || (m.canal === 'marketplace' && !conMarketplace)) {
      return NextResponse.json({ error: 'Esa respuesta ya no existe: recarga' }, { status: 404 })
    }
    // Instagram / Messenger (mig. 224): reintentar = volver a mandarlo ya por la API de Meta.
    if (m.canal !== 'marketplace' && p.data.accion === 'reintentar') {
      const u = await db.query(
        `UPDATE fb_mensajes SET estado = 'enviando', error = NULL, enviado_at = NOW(), intentos = intentos + 1 WHERE id = $1 AND estado = 'fallo'`, [id])
      if (!u.rowCount) return NextResponse.json({ error: 'Esa respuesta ya cambió: recarga' }, { status: 409 })
      const r = m.canal === 'whatsapp' ? await enviarWA(db, id) : await enviarMeta(db, id)
      return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error }, { status: 502 })
    }
    const r = p.data.accion === 'reintentar'
      ? await db.query(`UPDATE fb_mensajes SET estado = 'pendiente', error = NULL WHERE id = $1 AND estado = 'fallo'`, [id])
      : await db.query(`DELETE FROM fb_mensajes WHERE id = $1 AND direccion = 'out' AND estado IN ('pendiente', 'fallo')`, [id])
    if (!r.rowCount) return NextResponse.json({ error: 'Esa respuesta ya cambió (se está enviando o ya salió): recarga' }, { status: 409 })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return apiError(err)
  }
}
