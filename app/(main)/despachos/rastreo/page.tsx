import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import RastreoZoom from '@/components/despachos/RastreoZoom'
import { deApi } from '@/lib/inicial'
import { GET as rastreo } from '@/app/api/despachos/rastreo/route'

export const metadata = { title: 'Rastreo ZOOM' }

export default async function DespachosRastreoPage({ searchParams }: { searchParams: Promise<{ filtro?: string }> }) {
  const session = await getServerSession(authOptions)
  if (session!.user.country !== 'VE') {
    return <p className="text-sm text-neutral-500">Despachos solo está disponible en Venezuela.</p>
  }
  const { filtro } = await searchParams
  const f = filtro && /^[a-z_]{1,20}$/.test(filtro) ? filtro : 'todos'
  return <RastreoZoom filtroInicial={f} inicial={await deApi(rastreo, `/api/despachos/rastreo?filtro=${f}`)} />
}
