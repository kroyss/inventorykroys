'use client'
import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { fueraDeFase1 } from '@/lib/modulos'

// 02-12: fase 1 del inventario. El layout del espacio Inventario frena las entradas directas, pero al navegar dentro de la
// app el layout no se vuelve a ejecutar: esto lleva a Automatiza si se llega a algo de la fase 2 (Ventas, Productos…).
// 05-12 (el dueño): con el Básico el inicio es Automatiza, no el Inicio del Inventario.
export default function GuardaFase1() {
  const pathname = usePathname()
  const router = useRouter()
  const fuera = fueraDeFase1(pathname)
  useEffect(() => { if (fuera) router.replace('/automatizaciones') }, [fuera, router])
  return null
}
