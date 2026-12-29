import { NextRequest } from 'next/server'
import { sesionChats } from '@/lib/preguntasSesion'
import { listarBandeja, marcarBandeja, responderBandeja } from '@/lib/chatsBandeja'

// Chats (14-12, módulo `chats`): Instagram y Messenger por la vía oficial de Meta; Marketplace solo si la empresa
// también tiene ese módulo (lib/chatsBandeja.ts).
// GET → estado + chats · GET ?chat=id → mensajes · GET ?buscar= → buscador · POST { chat_id, texto } → responder ·
// PUT { chat_id, pendiente } → marcar atendido / por responder.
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

export async function PUT(req: NextRequest) {
  const s = await sesionChats()
  if ('error' in s) return s.error
  return marcarBandeja(req, s.db, s.conMarketplace)
}
