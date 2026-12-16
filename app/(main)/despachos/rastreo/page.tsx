import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import RastreoZoom from '@/components/despachos/RastreoZoom'
import { deApi } from '@/lib/inicial'
import { GET as rastreo } from '@/app/api/despachos/rastreo/route'

export const metadata = { title: 'Estado ZOOM' }

// Enlaces viejos (?filtro=trabados / sin_retirar, quitados el 16-12) caen en Todos.
const FILTROS = ['todos', 'oficina', 'transito', 'espera', 'entregado', 'devuelto', 'novedad']

export default async function DespachosRastreoPage({ searchParams }: { searchParams: Promise<{ filtro?: string }> }) {
  const session = await getServerSession(authOptions)
  if (session!.user.country !== 'VE') {
    return <p className="text-sm text-neutral-500">Despachos solo está disponible en Venezuela.</p>
  }
  const { filtro } = await searchParams
  const f = filtro && FILTROS.includes(filtro) ? filtro : 'todos'
  return <RastreoZoom filtroInicial={f} inicial={await deApi(rastreo, `/api/despachos/rastreo?filtro=${f}`)} />
}
