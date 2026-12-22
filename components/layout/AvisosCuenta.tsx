'use client'
import { createContext, use, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { comun } from '@/lib/comun'
import type { AvisoCuenta } from '@/lib/avisosCuentaTipos'

// Los avisos de la cuenta, compartidos por la franja, la tarjeta del Inicio y la campana (22-12). Vienen con la pantalla y se
// vuelven a pedir al navegar: así se van solos al resolverse (pagó, reconectó, recargó) sin recargar la página.
interface Estado { avisos: AvisoCuenta[]; refrescar: () => void; cerrarHoy: (id: string) => Promise<boolean> }
const Contexto = createContext<Estado>({ avisos: [], refrescar: () => {}, cerrarHoy: async () => false })
export const useAvisosCuenta = () => useContext(Contexto)

/** La franja y la tarjeta la abren desde afuera (NovedadesNav). */
export const EVENTO_ABRIR_AVISOS = 'abrir-avisos'
const CADA_MS = 60_000, CADA_URGENTE_MS = 10_000

export function AvisosCuentaProvider({ inicial, children }: { inicial: Promise<AvisoCuenta[]>; children: ReactNode }) {
  const primeros = use(inicial)
  const [avisos, setAvisos] = useState(primeros)
  const [previos, setPrevios] = useState(primeros)
  if (previos !== primeros) { setPrevios(primeros); setAvisos(primeros) }   // el servidor mandó otros (cambio de empresa, refresh)
  const pathname = usePathname()
  const ultimo = useRef(0)
  const urgente = avisos.some(a => a.nivel === 'urgente')

  const refrescar = useCallback(() => {
    ultimo.current = Date.now()
    comun<{ avisos: AvisoCuenta[] }>('cuenta', { fresco: true }).then(d => { if (d) setAvisos(d.avisos) }).catch(() => {})
  }, [])
  const urgenteAhora = useRef(urgente)
  useEffect(() => { urgenteAhora.current = urgente }, [urgente])
  useEffect(() => {
    if (!ultimo.current) { ultimo.current = Date.now(); return }   // recién llegaron con la pantalla
    if (Date.now() - ultimo.current > (urgenteAhora.current ? CADA_URGENTE_MS : CADA_MS)) refrescar()
  }, [pathname, refrescar])

  const cerrarHoy = useCallback(async (id: string) => {
    const r = await fetch('/api/cuenta-avisos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) })
      .catch(e => { console.error('[avisos] cerrar', e); return null })
    if (!r?.ok) return false
    setAvisos(l => l.map(a => a.id === id ? { ...a, cerrado: true } : a))
    return true
  }, [])

  return <Contexto.Provider value={{ avisos, refrescar, cerrarHoy }}>{children}</Contexto.Provider>
}

const TRAZOS: Record<AvisoCuenta['icono'], ReactNode> = {
  reloj: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  desconectado: <><path d="M9 7H7a5 5 0 0 0 0 10h2" /><path d="M15 7h2a5 5 0 0 1 3.5 8.5" /><path d="M8 12h4" /><path d="M4 4l16 16" /></>,
  ia: <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 16v4M17 18h4" />,
  listo: <><circle cx="12" cy="12" r="9" /><path d="M8.5 12.5l2.5 2.5 4.5-5" /></>,
}
export function IconoAviso({ icono, className = 'w-4 h-4' }: { icono: AvisoCuenta['icono']; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"
      className={`shrink-0 ${className}`}>{TRAZOS[icono]}</svg>
  )
}
