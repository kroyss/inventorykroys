'use client'
// Sección plegable con su estado en una línea (30-11-2026, el dueño: «me encanta», nació en Mi cuenta y pasó a la ficha
// del cliente e Interno de Plataforma). Cabecera: icono, título, chip de alerta, resumen (una línea, «…» si no cabe) y
// flecha. El contenido se monta la primera vez que se abre (o siempre, con `siempreMontada`) y después solo se oculta:
// lo pesado no se carga si nadie lo abre y lo escrito a medias no se pierde al plegarla.
import { useState, type ReactNode } from 'react'

export default function SeccionPlegable({ id, ancla, titulo, icono, resumen, alerta, abierta, onAlternar,
  siempreMontada = false, compacta = false, children }: {
  /** Para el DOM: `seccion-{id}` (scroll) y `contenido-{id}` (aria-controls). */
  id: string
  /** Un id extra para enlaces viejos (#mis-avisos). */
  ancla?: string
  titulo: string
  icono?: ReactNode
  resumen: ReactNode
  alerta?: string | null
  abierta: boolean
  onAlternar: () => void
  siempreMontada?: boolean
  /** Dentro de un panel angosto (la ficha de Plataforma): menos aire y sin sombra. */
  compacta?: boolean
  children: ReactNode
}) {
  const [montada, setMontada] = useState(abierta || siempreMontada)
  if (abierta && !montada) setMontada(true)   // estado derivado: se monta la primera vez que se abre y ahí queda
  const px = compacta ? 'px-3.5' : 'px-4 sm:px-5'
  return (
    <section id={`seccion-${id}`} className={`scroll-mt-4 overflow-hidden rounded-xl border border-linea bg-tarjeta ${compacta ? '' : 'shadow-sm'}`}>
      {ancla && <span id={ancla} className="block scroll-mt-4" />}
      <h2>
        <button type="button" onClick={onAlternar} aria-expanded={abierta} aria-controls={`contenido-${id}`}
          className={`flex w-full items-center gap-3 ${px} ${compacta ? 'py-2.5' : 'py-3.5'} text-left transition-colors hover:bg-suave focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-marca-linea-fuerte`}>
          {icono && (
            <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-lg bg-relleno text-texto-medio ${compacta ? 'h-7 w-7' : 'h-9 w-9'}`}>{icono}</span>
          )}
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-sm font-semibold text-texto-fuerte">{titulo}</span>
              {alerta && <span className="rounded-full bg-atencion-fondo px-2 py-px text-[11px] font-medium text-atencion-texto-medio ring-1 ring-inset ring-atencion-linea">{alerta}</span>}
            </span>
            <span className="mt-0.5 block truncate text-xs text-texto-tenue">{resumen}</span>
          </span>
          <svg className={`h-4 w-4 shrink-0 text-texto-apagado transition-transform ${abierta ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
        </button>
      </h2>
      <div id={`contenido-${id}`} hidden={!abierta} className={`border-t border-linea-suave ${px} ${compacta ? 'py-3' : 'py-4'}`}>
        {montada && children}
      </div>
    </section>
  )
}
