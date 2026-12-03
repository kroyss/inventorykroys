import { redirect } from 'next/navigation'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { llevaInventario } from '@/lib/modulos'

// La entrada (también después de iniciar sesión). 03-12 (el dueño): la mayoría viene por Automatizaciones; el
// Inventario Básico es opcional (para ver números), así que esas cuentas entran a Automatiza. Solo quien lleva el
// inventario completo (módulo «inventario», como SolucionesMC) entra directo al Inicio del Inventario.
export default async function RootPage() {
  const session = await getServerSession(authOptions)
  redirect(session?.user && !llevaInventario(session.user) ? '/automatizaciones' : '/dashboard')
}
