import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { redirect } from 'next/navigation'
import ReportesClient from '@/components/reportes/ReportesClient'
import ReportesFase1 from '@/components/reportes/ReportesFase1'
import { tieneModulo, conConteos, inventarioFase1 } from '@/lib/modulos'
import { puede, entradaInventarioBasico } from '@/lib/permisos'

export const metadata = { title: 'Reportes' }

export default async function ReportesPage({ searchParams }: { searchParams: Promise<{ tab?: string; desde?: string; hasta?: string }> }) {
  const session = await getServerSession(authOptions)
  // 02-12: fase 1 del inventario → los reportes que salen solos de MercadoLibre (agotadas, cobros de envíos).
  if (session && inventarioFase1(session.user)) {
    if (!puede(session.user, 'ver_reportes')) redirect(entradaInventarioBasico(session.user))
    const sp = await searchParams
    return <ReportesFase1 pais={session.user.country} inicial={sp.tab ? { tab: sp.tab, desde: sp.desde, hasta: sp.hasta } : undefined} />
  }
  if (!session || !puede(session.user, 'ver_reportes')) redirect('/dashboard')
  return <ReportesClient analisisStock={tieneModulo(session.user, 'analisis_stock')} conteos={conConteos(session.user)} importaciones={tieneModulo(session.user, 'importaciones')}
    despachaVE={session.user.country === 'VE' && tieneModulo(session.user, 'despachos')}
    desdeML={{ agotadas: tieneModulo(session.user, 'preguntas'),
      // 04-12 (el dueño): también con Finanzas (Costos ML se mudó aquí).
      envios: session.user.country === 'VE' && tieneModulo(session.user, 'preguntas') }}
  />
}
