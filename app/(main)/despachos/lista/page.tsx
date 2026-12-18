import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import PasarLista, { type DatosLista } from '@/components/despachos/PasarLista'
import { deApi } from '@/lib/inicial'
import { GET as lista } from '@/app/api/despachos/lista/route'

export const metadata = { title: 'Pasar lista' }

// 18-12 (mig. 229): Despachos → «Pasar lista» de los paquetes de la jornada abierta.
export default async function DespachosListaPage() {
  const session = await getServerSession(authOptions)
  if (session!.user.country !== 'VE') {
    return <p className="text-sm text-neutral-500">Despachos solo está disponible en Venezuela.</p>
  }
  return <PasarLista inicial={await deApi<DatosLista>(lista, '/api/despachos/lista')} />
}
