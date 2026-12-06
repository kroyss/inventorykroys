'use client'
import { useEffect } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { enviarUso } from '@/lib/usoCliente'

// Quién usa qué (06-12-2026, el dueño): cada pantalla (y pestaña ?tab=) que se abre se anota en segundo plano
// (POST /api/uso con sendBeacon: no frena la navegación). Las pantallas nuevas quedan registradas solas. No dibuja nada.
export default function RegistroUso() {
  const pathname = usePathname()
  const sp = useSearchParams()
  const tab = sp.get('tab') ?? sp.get('vista') ?? ''
  useEffect(() => {
    const t = setTimeout(() => enviarUso({ t: 'vista', p: window.location.pathname, q: window.location.search }), 800)
    return () => clearTimeout(t)
  }, [pathname, tab])
  return null
}
