import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { tieneModulo, inventarioFase1 } from '@/lib/modulos'
import AprendizajeClient from '@/components/aprendizaje/AprendizajeClient'
import { conAutomatizaciones } from '@/lib/manualAcceso'
import { esDuenoPlataforma } from '@/lib/empresa'

export const metadata = { title: 'Aprendizaje' }

// Aprendizaje: manuales (14-11, Inventario) y videos en orden dentro del sistema (lib/aprendizaje.ts). Para todos.
export default async function AprendizajePage() {
  const session = await getServerSession(authOptions)
  // 05-12: el Inventario Básico también tiene su manual.
  const basico = !!session && inventarioFase1(session.user)
  return <AprendizajeClient manualInventario={!!session && (basico || tieneModulo(session.user, 'inventario'))} inventarioBasico={basico}
    manualAutomatizaciones={!!session && conAutomatizaciones(session.user)}
    todosLosManuales={!!session && esDuenoPlataforma(session.user)} />
}
