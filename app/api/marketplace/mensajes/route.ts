import { NextRequest } from 'next/server'
import { sesionMarketplace } from '@/lib/preguntasSesion'
import { listarBandeja, responderBandeja } from '@/lib/chatsBandeja'

export type { MensajesFBRespuesta, ChatFBRespuesta } from '@/lib/chatsBandeja'

// Publicaciones → Marketplace → Mensajes (mig. 222, lib/marketplacePC.ts). La lógica es la de la bandeja compartida
// (lib/chatsBandeja.ts, 14-12): aquí siempre con Marketplace.
export async function GET(req: NextRequest) {
  const s = await sesionMarketplace()
  if ('error' in s) return s.error
  return listarBandeja(req, s.db, true)
}

export async function POST(req: NextRequest) {
  const s = await sesionMarketplace()
  if ('error' in s) return s.error
  return responderBandeja(req, s.db, Number(s.session.user.id) || null, true)
}
