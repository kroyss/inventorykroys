'use client'
// Índice de «Cómo funciona»: se queda arriba al bajar, marca la parte que se está viendo y en el teléfono se desliza de lado.
import { useEffect, useRef, useState } from 'react'

export default function NavPartes({ partes }: { partes: { id: string; t: string }[] }) {
  const [activa, setActiva] = useState('')
  const barra = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const o = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) setActiva(e.target.id) }, { rootMargin: '-25% 0px -65% 0px' })
    for (const p of partes) { const el = document.getElementById(p.id); if (el) o.observe(el) }
    return () => o.disconnect()
  }, [partes])
  useEffect(() => {
    // Trae a la vista el botón activo moviendo solo la barra (no la página).
    const b = barra.current, a = b?.querySelector<HTMLElement>('[aria-current]')
    if (b && a) b.scrollTo({ left: a.offsetLeft - b.clientWidth / 2 + a.clientWidth / 2, behavior: 'smooth' })
  }, [activa])
  return (
    <nav aria-label="Partes del sistema" className="sticky top-0 z-10 border-b border-neutral-200 bg-white/95 backdrop-blur">
      <div ref={barra} className="relative mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 py-1.5 [scrollbar-width:none] sm:px-6">
        {partes.map(p => (
          <a key={p.id} href={`#${p.id}`} aria-current={activa === p.id ? 'true' : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center rounded-lg px-3 text-sm font-medium transition ${activa === p.id ? 'bg-neutral-950 text-lime-400' : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'}`}>{p.t}</a>
        ))}
      </div>
    </nav>
  )
}
