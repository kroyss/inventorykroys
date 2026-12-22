import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { tieneModulo } from '@/lib/modulos'
import { puede } from '@/lib/permisos'
import MensajesFBClient from '@/components/publicaciones/MensajesFBClient'
import { deApi } from '@/lib/inicial'
import { GET as listar } from '@/app/api/chats/route'
import type { MensajesFBRespuesta } from '@/lib/chatsBandeja'

export const metadata = { title: 'Redes' }

// Chats (14-12, módulo `chats`): Instagram y Messenger de las páginas de la empresa por la vía oficial de Meta (y WhatsApp
// cuando se active). Con el módulo Marketplace, sus chats también aparecen aquí. La pantalla es la de
// Marketplace → Mensajes en modo 'chats' (sin la tarjeta de la PC).
export default async function ChatsPage() {
  const session = await getServerSession(authOptions)
  if (!session) redirect('/login')
  // Sin acceso → a su inicio de siempre (no a «/», que manda a la Demo aquí y daría vueltas).
  if (!tieneModulo(session.user, 'chats') || !puede(session.user, 'ver_chats')) redirect('/automatizaciones')
  const inicial = await deApi<MensajesFBRespuesta>(listar, '/api/chats', 2500)
  return <MensajesFBClient inicial={inicial} modo="chats"
    puedeMarketplace={tieneModulo(session.user, 'publicaciones') && puede(session.user, 'editar_publicaciones')} />
}
