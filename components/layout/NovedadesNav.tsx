'use client'
import { comun, olvidar } from '@/lib/comun'
import { useEffect, useRef, useState } from 'react'
import Link from '@/components/ui/Link'
import { usePathname } from 'next/navigation'
import type { Novedad } from '@/lib/novedades'
import type { AvisoCuenta } from '@/lib/avisosCuentaTipos'
import { EVENTO_ABRIR_AVISOS, useAvisosCuenta } from './AvisosCuenta'
import { PieDudas, TituloSeccion, TuCuenta } from './PanelAvisos'

// Avisos y novedades (22-12; antes el megáfono de Novedades, migración 095): UNA campana en la barra, en el mismo lugar. Arriba
// «Tu cuenta» (lo pendiente, si hay), abajo las novedades. Un solo punto: ROJO si hay algo por resolver (se va al resolverlo, no
// al abrir) o VERDE si solo hay una novedad sin ver (se va al abrir). En el celular va en «Más» → Avisos y novedades.

export function Campana({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round"
      strokeLinejoin="round" className={`shrink-0 ${className}`}>
      <path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z" /><path d="M10 20a2.2 2.2 0 0 0 4 0" />
    </svg>
  )
}

/** Lo que pide acción (punto rojo): urgente o por vencer. */
export const porResolver = (avisos: AvisoCuenta[]) => avisos.some(a => a.nivel !== 'info')

const fechaCorta = (f: string) => {
  const [y, m, d] = f.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('es-VE', { day: 'numeric', month: 'short' })
}

/** La lista (la usan el panel y la página del celular). Si hay nuevas, las ya vistas quedan plegadas en
 *  "Ver anteriores"; si no hay nuevas, se ven todas. */
export function ListaNovedades({ items, onIr }: { items: Novedad[]; onIr?: () => void }) {
  const [anteriores, setAnteriores] = useState(false)
  if (!items.length) return <p className="px-4 py-6 text-sm text-texto-tenue text-center">Todavía no hay novedades.</p>
  const nuevas = items.filter(n => n.nueva)
  const vistas = items.filter(n => !n.nueva)
  const plegar = nuevas.length > 0 && vistas.length > 0
  return <>
    <Filas items={plegar ? nuevas : items} onIr={onIr} />
    {plegar && (
      <>
        <button type="button" onClick={() => setAnteriores(a => !a)}
          className="w-full flex items-center gap-1.5 px-4 py-2 border-t border-linea-suave text-xs text-texto-tenue hover:bg-suave">
          <span className={`transition-transform ${anteriores ? 'rotate-90' : ''}`}>▶</span>
          {anteriores ? 'Ocultar anteriores' : `Ver anteriores (${vistas.length})`}
        </button>
        {anteriores && <div className="border-t border-linea-suave"><Filas items={vistas} onIr={onIr} /></div>}
      </>
    )}
  </>
}

function Filas({ items, onIr }: { items: Novedad[]; onIr?: () => void }) {
  return (
    <ul className="divide-y divide-linea-suave">
      {items.map(n => (
        <li key={n.id} className="px-4 py-3">
          <div className="flex items-center gap-2 text-xs text-texto-tenue">
            <span>{fechaCorta(n.fecha)}</span><span>·</span><span className="font-medium text-texto-medio">{n.titulo}</span>
            {n.nueva && <span className="ml-auto rounded-full bg-marca-fondo-fuerte text-marca-texto-medio px-1.5 py-px text-[10px] font-medium">Nuevo</span>}
          </div>
          <p className="mt-1 text-sm text-texto leading-snug">{n.texto}</p>
          {n.enlace && (
            <Link href={n.enlace} onClick={onIr} className="mt-1 inline-block text-xs font-medium text-marca-texto-medio hover:underline">Ver →</Link>
          )}
        </li>
      ))}
    </ul>
  )
}

export default function NovedadesNav() {
  const pathname = usePathname()
  const { avisos, refrescar } = useAvisosCuenta()
  const [datos, setDatos] = useState<{ items: Novedad[]; nuevas: number } | null>(null)
  const [abierto, setAbierto] = useState(false)
  const caja = useRef<HTMLDivElement>(null)
  const cerrar = () => { setAbierto(false); setDatos(d => d && { ...d, items: d.items.map(i => ({ ...i, nueva: false })) }) }

  useEffect(() => {
    let vivo = true
    comun<{ items: Novedad[]; nuevas: number }>('novedades').then(d => { if (vivo && d) setDatos(d) }).catch(() => {})
    return () => { vivo = false }
  }, [pathname])

  useEffect(() => {
    if (!abierto) return
    const fuera = (e: MouseEvent) => { if (!caja.current?.contains(e.target as Node)) cerrar() }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar() }
    document.addEventListener('mousedown', fuera)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', esc) }
  }, [abierto])

  // «y 1 más» de la franja y de la tarjeta.
  useEffect(() => {
    const abrir = () => setAbierto(true)
    window.addEventListener(EVENTO_ABRIR_AVISOS, abrir)
    return () => window.removeEventListener(EVENTO_ABRIR_AVISOS, abrir)
  }, [])

  // Se dan por vistas al abrir; el «Nuevo» de cada una se mantiene hasta cerrar el panel.
  const nuevas = datos?.nuevas ?? 0
  useEffect(() => { if (abierto) refrescar() }, [abierto, refrescar])
  useEffect(() => {
    if (!abierto || !nuevas) return
    olvidar('novedades')
    fetch('/api/novedades/vistas', { method: 'POST' }).then(r => { if (r.ok) setDatos(d => d && { ...d, nuevas: 0 }) }).catch(() => {})
  }, [abierto, nuevas])

  const pendiente = porResolver(avisos)
  const titulo = pendiente ? 'Avisos: tienes algo por resolver' : nuevas ? `Avisos y novedades: ${nuevas} sin ver` : 'Avisos y novedades'
  return (
    <div ref={caja} className="relative hidden md:block shrink-0">
      <button type="button" onClick={() => (abierto ? cerrar() : setAbierto(true))} data-uso="avisos_campana" aria-haspopup="dialog" aria-expanded={abierto} title={titulo}
        className={`relative flex items-center rounded-full p-1.5 transition-colors ${abierto ? 'bg-relleno text-texto-fuerte' : 'text-texto-tenue hover:bg-relleno hover:text-texto'}`}>
        <Campana />
        {(pendiente || nuevas > 0) && <span className={`absolute top-1 right-1 w-2 h-2 rounded-full ring-2 ring-tarjeta ${pendiente ? 'bg-problema-vivo' : 'bg-marca-vivo'}`} />}
        <span className="sr-only">{titulo}</span>
      </button>
      {abierto && (
        <div role="dialog" aria-label="Avisos y novedades"
          className="absolute right-0 top-full mt-1.5 w-80 bg-tarjeta border border-linea rounded-xl shadow-lg z-30 overflow-hidden">
          <div className="max-h-[60vh] overflow-y-auto">
            <TuCuenta avisos={avisos} onIr={cerrar} />
            <TituloSeccion>Novedades</TituloSeccion>
            {datos ? <ListaNovedades items={datos.items} onIr={cerrar} /> : <p className="px-4 py-6 text-sm text-texto-apagado">Cargando…</p>}
          </div>
          <PieDudas avisos={avisos} />
        </div>
      )}
    </div>
  )
}
