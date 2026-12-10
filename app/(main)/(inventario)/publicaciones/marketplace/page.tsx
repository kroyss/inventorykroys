import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import PublicacionesMLTabs, { pestanasML } from '@/components/productos/PublicacionesMLTabs'
import MarketplaceSubnav from '@/components/publicaciones/MarketplaceSubnav'
import MarketplaceClient from '@/components/publicaciones/MarketplaceClient'
import { deApi } from '@/lib/inicial'
import { GET as listar, type MarketplaceRespuesta } from '@/app/api/marketplace/route'

export const metadata = { title: 'Marketplace de Facebook' }

// Publicaciones → Marketplace (10-12, módulo marketplace_fb: por ahora solo SolucionesMC; lib/marketplaceFB.ts).
export default async function MarketplacePage({ searchParams }: { searchParams: Promise<{ item?: string }> }) {
  const session = await getServerSession(authOptions)
  if (!session) redirect('/login')
  const u = session.user
  if (!pestanasML(u).some(x => x.k === 'marketplace')) redirect(pestanasML(u)[0]?.href ?? '/productos')
  const [{ item }, inicial] = await Promise.all([searchParams, deApi<MarketplaceRespuesta>(listar, '/api/marketplace', 2500)])
  return <>
    <PublicacionesMLTabs user={u} actual="marketplace" />
    <MarketplaceSubnav actual="publicar" />
    <MarketplaceClient inicial={inicial} itemInicial={item && /^M[A-Z]{2}\d{6,15}$/.test(item) ? item : null} />
  </>
}
