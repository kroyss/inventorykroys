import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { tieneModulo } from '@/lib/modulos'
import { puede } from '@/lib/permisos'
import { sinCuentasML } from '@/lib/preguntasSesion'
import SinCuentaML from '@/components/automatizaciones/SinCuentaML'
import DespachosML from '@/components/despachos/DespachosML'

export const metadata = { title: 'Despachos' }

// [CO] Despachos de Colombia (21-12, mig. 231): etiquetas Flex y drop-off de MercadoLibre con el producto interno, la
// cantidad y la nota, 4 por hoja. Venezuela usa /despachos (otra pantalla, no se toca).
export default async function DespachosMLPage() {
  const session = await getServerSession(authOptions)
  const u = session?.user
  if (!u || u.country !== 'CO' || !tieneModulo(u, 'despachos_ml') || !puede(u, 'ver_despachos_ml')) redirect('/automatizaciones')
  if (await sinCuentasML(session!)) {
    return <SinCuentaML esAdmin={puede(u, 'ml_cuentas')} titulo="Despachos" gancho="Tus etiquetas Flex y drop-off con el producto y la cantidad impresos."
      beneficios={['Trae solas las ventas Flex y drop-off de todas tus cuentas.',
        'Cada etiqueta sale con tu nombre del producto, la cantidad resaltada y la nota de la venta.',
        '4 por hoja, en tandas: bajas varias veces al día y puedes reimprimir.']} />
  }
  return <DespachosML />
}
