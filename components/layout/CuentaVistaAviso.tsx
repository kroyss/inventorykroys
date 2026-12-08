'use client'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { anotarUso } from '@/lib/usoCliente'

// «Ver una sola cuenta» (08-12-2026, mig. 216, lib/cuentaVista.ts). Mientras el usuario mira UNA cuenta de MercadoLibre,
// arriba de las pantallas que se filtran sale «Viendo solo X» con Cambiar y Ver todas, para que nadie crea que faltan
// ventas o preguntas por un filtro olvidado. Con todas (lo normal) no se muestra nada.
const FILTRADAS = ['/automatizaciones', '/preguntas', '/mensajes', '/calificaciones', '/alertas-stock', '/pagos-me',
  '/publicaciones', '/despachos', '/reportador', '/dashboard', '/reportes']

interface Cuenta { id: number; nickname: string }
interface Estado { vista: Cuenta | null; cuentas: Cuenta[]; fase1: boolean }

/** Elige la cuenta (null = todas) y recarga: así todo se vuelve a pedir con el filtro nuevo. */
export async function elegirCuentaVista(conexionId: number | null): Promise<string | null> {
  try {
    const r = await fetch('/api/cuenta-vista', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conexion_id: conexionId }) })
    const j = await r.json().catch(() => null)
    if (!r.ok || !j?.ok) return j?.error ?? `No se pudo cambiar la cuenta (error ${r.status}).`
    anotarUso(conexionId === null ? 'cuenta_vista_todas' : 'cuenta_vista_una')   // Quién usa qué (Plataforma)
    window.location.reload()
    return null
  } catch (e) {
    console.error('[cuenta vista] elegir', e)
    return 'No se pudo conectar. Revisa tu internet e intenta de nuevo.'
  }
}

export default function CuentaVistaAviso() {
  const ruta = usePathname()
  const [estado, setEstado] = useState<Estado | null>(null)
  const [abierto, setAbierto] = useState(false)
  const [cambiando, setCambiando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const caja = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let vivo = true
    fetch('/api/cuenta-vista').then(r => (r.ok ? r.json() : null)).then((d: Estado | null) => { if (vivo && d) setEstado(d) })
      .catch(e => console.error('[cuenta vista] leer', e))
    return () => { vivo = false }
  }, [])

  useEffect(() => {
    if (!abierto) return
    const fuera = (e: MouseEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
    document.addEventListener('mousedown', fuera)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', esc) }
  }, [abierto])

  const vista = estado?.vista
  if (!vista || !FILTRADAS.some(f => ruta === f || ruta.startsWith(f + '/'))) return null

  const elegir = async (id: number | null) => {
    setCambiando(true); setError(null)
    const err = await elegirCuentaVista(id)
    if (err) { setError(err); setCambiando(false) }
  }
  // Lo que NO se filtra en la pantalla en que está (lib/cuentaVista.ts).
  const nota = ruta.startsWith('/despachos') || ruta.startsWith('/reportador')
    ? 'Despachos y Reportador muestran todas las cuentas: la jornada es una sola.'
    : ruta.startsWith('/reportes') && !estado.fase1
      ? 'En Reportes, solo «Agotadas que se vendían» y «Cobros de envíos ME» se ven de esta cuenta; lo demás es de todo el negocio.'
      : ruta.startsWith('/dashboard') && !estado.fase1
        ? 'Las ventas registradas son de todo el negocio; lo de MercadoLibre, solo de esta cuenta.'
        : null

  return (
    <div className="bg-sky-50 border-b border-sky-200 text-sky-950">
      <div className="max-w-7xl mx-auto px-4 py-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
        <span className="flex items-center gap-1.5">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 text-sky-600 shrink-0">
            <path d="M3 4h18l-7 8.5V19l-4 2v-8.5z" />
          </svg>
          <span>Viendo solo <b className="font-semibold">{vista.nickname}</b></span>
        </span>
        <div ref={caja} className="relative">
          <button type="button" onClick={() => setAbierto(a => !a)} disabled={cambiando} aria-haspopup="menu" aria-expanded={abierto}
            className="font-medium text-sky-700 underline underline-offset-2 hover:text-sky-900 disabled:opacity-50">Cambiar</button>
          {abierto && (
            <div role="menu" className="absolute left-0 top-full mt-1.5 w-56 bg-white border border-neutral-200 rounded-xl shadow-lg p-1.5 z-40">
              {[{ id: 0, nickname: 'Todas las cuentas' }, ...estado.cuentas].map(c => {
                const actual = c.id === 0 ? false : c.id === vista.id
                return (
                  <button key={c.id} type="button" role="menuitemradio" aria-checked={actual} disabled={cambiando || actual}
                    onClick={() => { setAbierto(false); void elegir(c.id || null) }}
                    className={`w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm text-left transition-colors ${
                      actual ? 'bg-sky-50 text-sky-900 font-medium' : 'text-neutral-700 hover:bg-neutral-50'}`}>
                    <span className="truncate">{c.nickname}</span>
                    {actual && <span className="ml-auto text-xs text-sky-700">Viendo</span>}
                  </button>
                )
              })}
            </div>
          )}
        </div>
        <span aria-hidden className="text-sky-300">·</span>
        <button type="button" onClick={() => void elegir(null)} disabled={cambiando}
          className="font-medium text-sky-700 underline underline-offset-2 hover:text-sky-900 disabled:opacity-50">
          {cambiando ? 'Cambiando…' : 'Ver todas'}
        </button>
        {nota && <span className="basis-full text-xs text-sky-800">{nota}</span>}
        {error && <span className="basis-full text-xs font-medium text-red-700">{error}</span>}
      </div>
    </div>
  )
}
