'use client'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useMenuOjos, OjoCuenta, PieOjos } from '@/components/layout/OjosCuentas'

// «Qué cuentas ver» (08-12-2026 mig. 216; 09-12 ojos por cuenta, mig. 217, lib/cuentaVista.ts). Mientras el usuario
// tiene alguna cuenta de MercadoLibre oculta, arriba de las pantallas que se filtran sale «Viendo X y Y (oculta: Z)»
// con Cambiar (el mismo menú de ojos) y Ver todas, para que nadie crea que faltan ventas o preguntas por un filtro
// olvidado. Con todas (lo normal) no se muestra nada.
const FILTRADAS = ['/automatizaciones', '/preguntas', '/mensajes', '/calificaciones', '/alertas-stock', '/pagos-me',
  '/publicaciones', '/despachos', '/reportador', '/dashboard', '/reportes']

interface Cuenta { id: number; nickname: string; oculta: boolean }
interface Estado { cuentas: Cuenta[]; fase1: boolean }

/** «A», «A y B», «A, B y C». */
const enumerar = (n: string[]) => (n.length <= 1 ? n.join('') : `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}`)

export default function CuentaVistaAviso() {
  const ruta = usePathname()
  const [estado, setEstado] = useState<Estado | null>(null)

  useEffect(() => {
    let vivo = true
    fetch('/api/cuenta-vista').then(r => (r.ok ? r.json() : null)).then((d: Estado | null) => { if (vivo && d) setEstado(d) })
      .catch(e => console.error('[cuenta vista] leer', e))
    return () => { vivo = false }
  }, [])

  const cuentas = estado?.cuentas ?? []
  const guardadas = cuentas.filter(c => c.oculta).map(c => c.id)
  const caja = useRef<HTMLDivElement>(null)
  const m = useMenuOjos(caja, guardadas, cuentas.map(c => c.id))

  if (!estado || !guardadas.length || !FILTRADAS.some(f => ruta === f || ruta.startsWith(f + '/'))) return null

  const visibles = cuentas.filter(c => !c.oculta).map(c => c.nickname)
  const ocultas = cuentas.filter(c => c.oculta).map(c => c.nickname)
  // Lo que NO se filtra en la pantalla en que está (lib/cuentaVista.ts).
  const nota = ruta.startsWith('/despachos') || ruta.startsWith('/reportador')
    ? 'Despachos y Reportador muestran todas las cuentas: la jornada es una sola.'
    : ruta.startsWith('/reportes') && !estado.fase1
      ? 'En Reportes, solo «Agotadas que se vendían» y «Cobros de envíos ME» respetan las cuentas ocultas; lo demás es de todo el negocio.'
      : ruta.startsWith('/dashboard') && !estado.fase1
        ? 'Las ventas registradas son de todo el negocio; lo de MercadoLibre, solo de las cuentas que ves.'
        : null

  return (
    <div className="bg-sky-50 border-b border-sky-200 text-sky-950">
      <div className="max-w-7xl mx-auto px-4 py-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
        <span className="flex items-center gap-1.5 min-w-0">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 text-sky-600 shrink-0">
            <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
          </svg>
          <span>
            Viendo <b className="font-semibold">{enumerar(visibles)}</b>
            <span className="text-sky-800/80"> (oculta{ocultas.length > 1 ? 's' : ''}: {enumerar(ocultas)})</span>
          </span>
        </span>
        <div ref={caja} className="relative">
          <button type="button" onClick={m.abrirCerrar} disabled={m.aplicando} aria-haspopup="menu" aria-expanded={m.abierto}
            className="font-medium text-sky-700 underline underline-offset-2 hover:text-sky-900 disabled:opacity-50">Cambiar</button>
          {m.abierto && (
            <div role="menu" className="absolute left-0 top-full mt-1.5 w-64 max-w-[calc(100vw-2rem)] bg-white border border-neutral-200 rounded-xl shadow-lg p-1.5 z-40">
              <p className="px-3 pt-1.5 pb-1 text-xs font-medium text-neutral-500">Cuentas que ves</p>
              {cuentas.map(c => {
                const oculta = m.ocultas.has(c.id)
                return (
                  <div key={c.id} className="flex items-center gap-2 px-3 py-2 rounded-md text-sm text-neutral-800">
                    <span className={`truncate font-medium transition-opacity ${oculta ? 'opacity-40' : ''}`}>{c.nickname}</span>
                    {oculta && <span className="ml-auto text-xs text-neutral-400">Oculta</span>}
                    <span className={oculta ? '' : 'ml-auto'}>
                      <OjoCuenta nickname={c.nickname} oculta={oculta} onClick={() => m.alternar(c.id)} disabled={m.aplicando} />
                    </span>
                  </div>
                )
              })}
              <PieOjos m={m} />
            </div>
          )}
        </div>
        <span aria-hidden className="text-sky-300">·</span>
        <button type="button" onClick={m.verTodas} disabled={m.aplicando}
          className="font-medium text-sky-700 underline underline-offset-2 hover:text-sky-900 disabled:opacity-50">
          {m.aplicando ? 'Aplicando…' : 'Ver todas'}
        </button>
        {nota && <span className="basis-full text-xs text-sky-800">{nota}</span>}
        {m.error && !m.abierto && <span role="alert" className="basis-full text-xs font-medium text-red-700">{m.error}</span>}
      </div>
    </div>
  )
}
