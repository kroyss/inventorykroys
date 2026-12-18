import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import PasarLista, { type DatosLista } from '@/components/despachos/PasarLista'
import { deApi } from '@/lib/inicial'
import { GET as lista } from '@/app/api/despachos/lista/route'

export const metadata = { title: 'Pasar lista' }

// 18-12 (mig. 229): Despachos → «Pasar lista» de los paquetes de la jornada abierta.
// ?jornada=ID (desde Historial): la lista de esa jornada; si está cerrada, solo lectura.
export default async function DespachosListaPage({ searchParams }: { searchParams: Promise<{ jornada?: string }> }) {
  const session = await getServerSession(authOptions)
  if (session!.user.country !== 'VE') {
    return <p className="text-sm text-neutral-500">Despachos solo está disponible en Venezuela.</p>
  }
  const { jornada } = await searchParams
  const id = jornada && /^\d{1,9}$/.test(jornada) ? jornada : null
  const url = id ? `/api/despachos/lista?jornada=${id}` : '/api/despachos/lista'
  return <PasarLista key={id ?? 'abierta'} jornadaId={id} inicial={await deApi<DatosLista>(lista, url)} />
}
