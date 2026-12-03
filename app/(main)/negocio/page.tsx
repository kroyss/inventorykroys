import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { tieneModulo } from '@/lib/modulos'
import { puede } from '@/lib/permisos'
import { sinCuentasML } from '@/lib/preguntasSesion'
import { deApi } from '@/lib/inicial'
import SinCuentaML from '@/components/automatizaciones/SinCuentaML'
import NegocioML, { type DatosNegocio } from '@/components/negocio/NegocioML'
import { GET as negocio } from '@/app/api/negocio/route'

export const metadata = { title: 'Tu negocio' }

// Automatizaciones → Tu negocio (02-12, fase 1 del inventario, lib/negocioML.ts). Módulo negocio_ml, en prueba solo en
// cuentas internas. Solo lectura: lo que ya se sincroniza de MercadoLibre.
export default async function NegocioPage() {
  const session = await getServerSession(authOptions)
  const u = session?.user
  if (!tieneModulo(u, 'negocio_ml') || !tieneModulo(u, 'preguntas') || !puede(u, 'costos')) redirect('/automatizaciones')
  if (await sinCuentasML(session!)) {
    return <SinCuentaML esAdmin={puede(u, 'ml_cuentas')} titulo="Tu negocio" gancho="Cómo te va en MercadoLibre, sin cargar nada."
      beneficios={['Tus ventas del mes contra el mes pasado, por cuenta.', 'Lo más vendido y lo que se te agotó.', 'Lo que ML te cobró de envíos contra lo que debía cobrar.']} />
  }
  const inicial = await deApi<DatosNegocio>(negocio, '/api/negocio?period=month')
  return <NegocioML inicial={inicial} pais={u!.country} />
}
