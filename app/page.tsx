import { redirect } from 'next/navigation'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { llevaInventario, tieneModulo } from '@/lib/modulos'
import { puede } from '@/lib/permisos'
import { esDemoEmpresa } from '@/lib/demo'

// La entrada (también después de iniciar sesión). 03-12 (el dueño): la mayoría viene por Automatizaciones; el
// Inventario Básico es opcional (para ver números), así que esas cuentas entran a Automatiza. Solo quien lleva el
// inventario completo (módulo «inventario», como SolucionesMC) entra directo al Inicio del Inventario.
export default async function RootPage() {
  const session = await getServerSession(authOptions)
  // 14-12 (el dueño, revisión de Meta): la empresa de demostración entra directo a Redes (Chats), si lo tiene.
  const u = session?.user
  if (u?.empresaId && tieneModulo(u, 'chats') && puede(u, 'ver_chats') && await esDemoEmpresa(u.empresaId, u.country)) redirect('/chats')
  redirect(session?.user && !llevaInventario(session.user) ? '/automatizaciones' : '/dashboard')
}
