import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { ORGANIZACION_PLATAFORMA } from '@/lib/empresa'
import MiPlan from '@/components/plan/MiPlan'

export const metadata = { title: 'Mi plan' }

// 05-12: ?compra=radar_pro (desde el Radar) o ?compra=completo (desde Modo Completo, con la prueba ya usada).
// 07-12: ?compra=recarga (desde el aviso de créditos de IA y su Telegram) abre en Créditos de IA.
const pedidoDe = (c?: string) => c === 'radar_pro' || c === 'completo' || c === 'recarga' ? c : undefined

// Menú de la cuenta → Mi plan (mig. 141): solo el admin de una organización cliente (la propietaria no paga plan).
export default async function MiPlanPage({ searchParams }: { searchParams: Promise<{ compra?: string }> }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/login')
  if (session.user.role !== 'admin' || session.user.organizacionId === ORGANIZACION_PLATAFORMA) redirect('/')
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-texto-fuerte">Mi plan</h1>
      <MiPlan pedido={pedidoDe((await searchParams).compra)} />
    </div>
  )
}
