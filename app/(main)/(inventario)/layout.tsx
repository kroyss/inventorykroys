import { getServerSession } from 'next-auth'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { llevaInventario, inventarioFase1, fueraDeFase1 } from '@/lib/modulos'
import GuardaFase1 from '@/components/layout/GuardaFase1'

// Todo el espacio Inventario (Inicio, Ventas, Inventario, Compras, Productos, Reportes,
// Ajustes): la empresa que trabaja "todo desde MercadoLibre" (módulo inventario apagado) no lo
// ve y cae en Automatizaciones. El grupo (inventario) no cambia las direcciones.
// 02-12: con la FASE 1 del inventario (módulo negocio_ml, sin «inventario») entra, pero solo a lo que se llena solo con
// MercadoLibre (Inicio, Reportes, Publicaciones); lo de registrar/stock/compras lleva al Inicio. La ruta llega del proxy.
export default async function InventarioLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions)
  if (session?.user && !llevaInventario(session.user)) {
    if (!inventarioFase1(session.user)) redirect('/automatizaciones')
    const ruta = (await headers()).get('x-ruta') ?? ''
    if (ruta && fueraDeFase1(ruta)) redirect('/dashboard')
    return <><GuardaFase1 />{children}</>
  }
  return children
}
