'use client'
// Demostración de la portada (22-12-2026): tres momentos del día que se van encendiendo. Datos de ejemplo (lo dice la
// tarjeta). Todo el texto está siempre visible; da dos vueltas y se queda quieta (y no se mueve con «reducir movimiento»).
import { useEffect, useState } from 'react'

const PASOS = [
  { hora: '8:02 a. m.', titulo: 'Entra una pregunta', de: '«Hola, ¿lo tienes en negro? ¿Envían a Mérida?»',
    listo: 'La IA respondió', a: '«Sí, disponible en negro. Enviamos a Mérida por ZOOM o TEALCA.»',
    d: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z' },
  { hora: '8:15 a. m.', titulo: 'Te pagan por MercadoEnvíos', de: 'Pago móvil · Bs 8.730,50',
    listo: 'Llegó con su comprobante', a: 'Listo para verificar con tu banco.', d: 'M3 7h18v10H3zM3 10h18M7 15h3' },
  { hora: '3:40 p. m.', titulo: 'Despachas el paquete', de: 'Guía ZOOM 1717643630',
    listo: 'El comprador ya la tiene', a: 'Se le escribió por MercadoLibre.', d: 'M21 8 12 3 3 8v8l9 5 9-5V8zM3 8l9 5 9-5M12 13v8' },
]

export default function DemoPortada() {
  const [n, setN] = useState(-1)   // -1 = quieta, todo encendido
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let k = 0
    const t = setInterval(() => {
      if (k >= PASOS.length * 2) { setN(-1); clearInterval(t); return }
      setN(k++ % PASOS.length)
    }, 2600)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="relative rounded-3xl border border-white/10 bg-white/[0.04] p-4 sm:p-5">
      <p className="flex items-center justify-between gap-3 text-sm">
        <span className="font-semibold text-white">Tu día, en automático</span>
        <span className="text-xs text-neutral-400">Ejemplo</span>
      </p>
      <ol className="mt-4 space-y-2.5">
        {PASOS.map((p, i) => {
          const on = n === -1 || n === i
          return (
            <li key={p.titulo} className={`rounded-2xl border p-3.5 transition-colors duration-700 ${on && n !== -1 ? 'border-lime-400/60 bg-lime-400/10' : 'border-white/10 bg-neutral-900/70'}`}>
              <p className="flex items-center gap-2 text-sm font-medium text-white">
                <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-lime-400" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={p.d} /></svg>
                <span className="flex-1">{p.titulo}</span>
                <span className="text-xs font-normal tabular-nums text-neutral-400">{p.hora}</span>
              </p>
              <p className="mt-1.5 text-sm leading-snug text-neutral-300">{p.de}</p>
              <p className={`mt-2 border-t border-white/10 pt-2 text-sm leading-snug transition-colors duration-700 ${on ? 'text-neutral-200' : 'text-neutral-400'}`}>
                <b className="font-semibold text-lime-400">✓ {p.listo}.</b> {p.a}
              </p>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
