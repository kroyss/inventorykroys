import { NextRequest } from 'next/server'
import { sesionChats } from '@/lib/preguntasSesion'
import { accionBandeja } from '@/lib/chatsBandeja'

// PUT { accion: reintentar | descartar } sobre una respuesta escrita en Chats (lib/chatsBandeja.ts).
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const s = await sesionChats()
  if ('error' in s) return s.error
  return accionBandeja(req, s.db, (await params).id, s.conMarketplace)
}
