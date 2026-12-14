import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import PublicacionesMLTabs, { pestanasML } from '@/components/productos/PublicacionesMLTabs'
import MarketplaceSubnav from '@/components/publicaciones/MarketplaceSubnav'
import MensajesFBClient from '@/components/publicaciones/MensajesFBClient'
import { deApi } from '@/lib/inicial'
import { GET as listar } from '@/app/api/marketplace/mensajes/route'
import type { MensajesFBRespuesta } from '@/lib/chatsBandeja'

export const metadata = { title: 'Mensajes' }

// Publicaciones → Marketplace → Mensajes (10-12, mig. 222: PC de Marketplace; lib/marketplacePC.ts).
export default async function MensajesMarketplacePage() {
  const session = await getServerSession(authOptions)
  if (!session) redirect('/login')
  const u = session.user
  if (!pestanasML(u).some(x => x.k === 'marketplace')) redirect(pestanasML(u)[0]?.href ?? '/productos')
  const inicial = await deApi<MensajesFBRespuesta>(listar, '/api/marketplace/mensajes', 2500)
  return <>
    <PublicacionesMLTabs user={u} actual="marketplace" />
    <MarketplaceSubnav actual="mensajes" />
    <MensajesFBClient inicial={inicial} />
  </>
}
