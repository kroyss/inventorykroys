import { NextRequest } from 'next/server'
import { sesionChats } from '@/lib/preguntasSesion'
import { listarBandeja, responderBandeja } from '@/lib/chatsBandeja'

// Chats (14-12, módulo `chats`): Instagram y Messenger por la vía oficial de Meta; Marketplace solo si la empresa
// también tiene ese módulo (lib/chatsBandeja.ts).
// GET → estado + chats · GET ?chat=id → mensajes · POST { chat_id, texto } → responder.
export async function GET(req: NextRequest) {
  const s = await sesionChats()
  if ('error' in s) return s.error
  return listarBandeja(req, s.db, s.conMarketplace)
}

export async function POST(req: NextRequest) {
  const s = await sesionChats()
  if ('error' in s) return s.error
  return responderBandeja(req, s.db, Number(s.session.user.id) || null, s.conMarketplace)
}
