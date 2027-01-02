'use client'
import { comun } from '@/lib/comun'
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'

// Numeritos del menú: preguntas sin responder, mensajes sin leer y guías por reportar.
// Se piden cada minuto (el cron trae lo nuevo de ML cada minuto) y al volver a la pestaña.
// El total urgente (preguntas + mensajes) también va en el título de la pestaña: "(5) Ventas".
// negativas / neutrales: calificaciones recibidas de los últimos 30 días sin ver (Reputación): rojo y naranja.
export interface Avisos { preguntas: number; mensajes: number; reportador: number; calificaciones: number; despachos: number; alertas: number
                          negativas: number; neutrales: number; vende_de_mas: number; chats: number
                          zoom_devueltos: number; zoom_novedades: number }
const VACIO: Avisos = { preguntas: 0, mensajes: 0, reportador: 0, calificaciones: 0, despachos: 0, alertas: 0, negativas: 0, neutrales: 0, vende_de_mas: 0, chats: 0, zoom_devueltos: 0, zoom_novedades: 0 }
const Ctx = createContext<Avisos>(VACIO)

export function useAvisos() { return useContext(Ctx) }

/** Cuántos avisos tiene cada página del menú. Dos estilos (2026-10-12):
 *  urgente = ALERTA (rojo): preguntas y mensajes sin responder, calificaciones negativas.
 *  si no = TRABAJO del día (gris): despachos, reportador, por calificar, stock; y las neutrales. */
export const AVISO_DE_RUTA: Record<string, { clave: keyof Avisos; urgente: boolean }> = {
  '/preguntas':  { clave: 'preguntas',  urgente: true },
  '/mensajes':   { clave: 'mensajes',   urgente: true },
  // 14-12: Chats (Instagram, Messenger…): conversaciones con mensajes del cliente que nadie abrió en el sistema.
  '/chats':      { clave: 'chats',      urgente: true },
  '/despachos':  { clave: 'despachos',  urgente: false },
  '/reportador': { clave: 'reportador', urgente: false },
  '/calificaciones': { clave: 'calificaciones', urgente: false },
  '/alertas-stock': { clave: 'alertas', urgente: false },
  // 16-11: productos que ML vende sin tenerlos (lib/vendeDeMas.ts): rojo en Publicaciones y en su pestaña Stock.
  '/publicaciones': { clave: 'vende_de_mas', urgente: true },
}

/** El numerito de un aviso suelto (p. ej. en una pestaña). */
export function NumeritoAviso({ clave, urgente = true, className = '' }: { clave: keyof Avisos; urgente?: boolean; className?: string }) {
  const avisos = useAvisos()
  return <Numerito n={avisos[clave]} urgente={urgente} className={className} />
}

const tope = (n: number) => (n > 99 ? '99+' : n)
const PILDORA = 'inline-flex items-center justify-center min-w-[1.15rem] h-[1.15rem] px-1 text-[11px] font-semibold leading-none num'

/** Calificaciones: dos bolitas sueltas, iguales a las demás: por calificar (gris) y negativas nuevas (rojo).
 *  Las neutrales no son alerta: se cuentan adentro, en la pestaña "Me calificaron". */
export function NumerosCalificaciones({ avisos, className = '' }: { avisos: Avisos; className?: string }) {
  if (avisos.calificaciones <= 0 && avisos.negativas <= 0) return null
  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <Numerito n={avisos.calificaciones} urgente={false} />
      <Numerito n={avisos.negativas} urgente />
    </span>
  )
}

/** ¿Hay alguna alerta (rojo) en estas rutas? Para el punto de "Más" y del espacio. */
export function hayAlerta(avisos: Avisos, rutas: string[]) {
  return rutas.some(r => (AVISO_DE_RUTA[r]?.urgente && avisos[AVISO_DE_RUTA[r].clave] > 0) || (r === '/calificaciones' && avisos.negativas > 0))
}

export function AvisosProvider({ children }: { children: React.ReactNode }) {
  const [avisos, setAvisos] = useState<Avisos>(VACIO)
  const tituloBase = useRef<string | null>(null)
  const pathname = usePathname()
  const ultimaCarga = useRef(0)
  // Hubo una actualización del sistema: la versión del server ya no es la que cargó esta pestaña
  // (<html data-dpl-id>, la pone Next con deploymentId). Ver scripts/rolling.sh.
  const [versionNueva, setVersionNueva] = useState(false)

  const primera = useRef(true)
  const cargar = useCallback(async () => {
    ultimaCarga.current = Date.now()
    try {
      // La primera vez va junto con los demás pedidos comunes (lib/comun.ts); después, siempre fresco.
      // La ayuda (BurbujaAyuda) monta un poco después (Suspense): se le adelanta su parte para que vaya en esta tanda.
      if (primera.current) comun('soporte').catch(() => {})
      const d = await comun<typeof avisos & { version?: string }>('avisos', { fresco: !primera.current })
      primera.current = false
      if (d) {
        setAvisos(d)
        const mia = document.documentElement.dataset.dplId
        if (d.version && mia && d.version !== mia) setVersionNueva(true)
      }
    } catch { /* sin red: se reintenta en el próximo minuto */ }
  }, [])

  useEffect(() => {
    cargar()
    const t = setInterval(cargar, 60_000)
    const alVolver = () => { if (document.visibilityState === 'visible') cargar() }
    document.addEventListener('visibilitychange', alVolver)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', alVolver) }
  }, [cargar])
  // También al cambiar de pantalla (2026-10-12): al volver a Inicio después de responder o calificar,
  // los números se ponen al día sin F5. Como mucho una vez cada 3 s.
  // Con versión nueva, cambiar de pantalla la abre ya actualizada (como un F5, sin que lo pidan).
  // En la misma pantalla nunca se recarga sola: no se pierde lo que estén escribiendo.
  const rutaVista = useRef(pathname)
  useEffect(() => {
    if (versionNueva && rutaVista.current !== pathname) { window.location.reload(); return }
    rutaVista.current = pathname
    if (Date.now() - ultimaCarga.current > 3000) cargar()
  }, [pathname, cargar, versionNueva])

  // "(N) " delante del título de la página, sin pisar el título que pone Next.
  useEffect(() => {
    const urgentes = avisos.preguntas + avisos.mensajes + avisos.chats
    const quitar = (t: string) => t.replace(/^\(\d+\)\s/, '')
    const aplicar = () => {
      const base = quitar(document.title)
      tituloBase.current = base
      const nuevo = urgentes > 0 ? `(${urgentes}) ${base}` : base
      if (document.title !== nuevo) document.title = nuevo
    }
    aplicar()
    const head = document.querySelector('title')
    const obs = head ? new MutationObserver(aplicar) : null
    if (head && obs) obs.observe(head, { childList: true })
    return () => obs?.disconnect()
  }, [avisos])

  return (
    <Ctx.Provider value={avisos}>
      {children}
      {versionNueva && (
        <div role="status" className="fixed z-50 left-1/2 -translate-x-1/2 bottom-20 lg:bottom-5 flex items-center gap-3 rounded-full border border-linea bg-perilla text-texto text-sm pl-4 pr-1.5 py-1.5 shadow-lg whitespace-nowrap">
          <span>Hay una versión nueva del sistema</span>
          <button type="button" onClick={() => window.location.reload()}
            className="rounded-full bg-marca-solido-apagado text-sobre-marca-medio font-semibold px-3 py-1 hover:bg-marca-solido-suave">Recargar</button>
        </div>
      )}
    </Ctx.Provider>
  )
}

export function Numerito({ n, urgente, className = '' }: { n: number; urgente: boolean; className?: string }) {
  if (n <= 0) return null
  return (
    <span className={`${PILDORA} rounded-full ${urgente ? 'bg-problema-vivo text-sobre-color' : 'bg-relleno-fuerte text-texto-medio'} ${className}`}>
      {tope(n)}
    </span>
  )
}
