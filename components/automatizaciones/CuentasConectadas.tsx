'use client'
import Link from '@/components/ui/Link'
import { useEffect, useRef, useState } from 'react'
import { elegirCuentaVista } from '@/components/layout/CuentaVistaAviso'

export interface CuentaML { id: number; nickname: string; estado: string; con_error: boolean }

// Botón del encabezado de Automatizaciones (mismo estilo que los botones secundarios y el menú de la
// cuenta): cuántas cuentas de MercadoLibre hay y, al tocarlo, cuáles + conectar otra. Manejarlas
// (desconectar, reconectar, link para otra PC) está en su pantalla, /cuentas-ml.
// 08-12 (mig. 216, lib/cuentaVista.ts): con 2 o más cuentas activas, «Ver en el sistema»: todas (lo normal) o una sola.
// Cada usuario elige la suya y queda guardada en él (celular y PC iguales); al elegir se recarga la página.
export default function CuentasConectadas({ cuentas, esAdmin, vista = null }: { cuentas: CuentaML[]; esAdmin: boolean; vista?: number | null }) {
  const [abierto, setAbierto] = useState(false)
  const [cambiando, setCambiando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const caja = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!abierto) return
    const fuera = (e: MouseEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
    document.addEventListener('mousedown', fuera)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', esc) }
  }, [abierto])

  const activas = cuentas.filter(c => c.estado === 'activa').length
  const elegibles = cuentas.filter(c => c.estado === 'activa')
  const viendo = vista ? elegibles.find(c => c.id === vista) ?? null : null
  const elegir = async (id: number | null) => {
    if (id === (viendo?.id ?? null)) return
    setCambiando(true); setError(null)
    const err = await elegirCuentaVista(id)
    if (err) { setError(err); setCambiando(false) }
  }
  const conProblema = cuentas.filter(c => c.estado !== 'activa' || c.con_error).length
  const fila = 'flex items-center gap-2 px-3 py-2 rounded-md text-sm transition-colors'

  return (
    <div ref={caja} className="relative">
      <button type="button" onClick={() => setAbierto(a => !a)} aria-haspopup="menu" aria-expanded={abierto}
        className={`btn-secondary ${abierto ? 'bg-neutral-50 border-neutral-400' : ''}`}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round"
          strokeLinejoin="round" className="w-4 h-4 text-neutral-500">
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </svg>
        {viendo ? <>Viendo: <b className="font-semibold">{viendo.nickname}</b></> : 'Cuentas de MercadoLibre'}
        <span className={`min-w-[1.25rem] h-5 px-1.5 rounded-full text-xs font-semibold flex items-center justify-center num ${
          conProblema ? 'bg-red-500 text-white' : 'bg-neutral-100 text-neutral-700'}`}
          title={conProblema ? `${conProblema} con problema` : undefined}>{activas}</span>
        <svg viewBox="0 0 24 24" className={`w-4 h-4 text-neutral-400 transition-transform ${abierto ? 'rotate-180' : ''}`}
          fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </button>

      {abierto && (
        <div role="menu" className="absolute right-0 top-full mt-1.5 w-72 bg-white border border-neutral-200 rounded-xl shadow-lg p-1.5 z-30">
          <p className="px-3 pt-1.5 pb-1 text-xs font-medium text-neutral-500">Conectadas al sistema</p>
          {cuentas.map(c => {
            const mal = c.estado !== 'activa' || c.con_error
            return (
              <div key={c.nickname} className={`${fila} text-neutral-800`}>
                <span className="truncate font-medium">{c.nickname}</span>
                <span className={`ml-auto text-xs ${mal ? 'text-red-600 font-medium' : 'text-neutral-400'}`}>
                  {c.estado !== 'activa' ? 'Desconectada' : c.con_error ? 'Con error' : 'Conectada'}
                </span>
              </div>
            )
          })}
          {elegibles.length >= 2 && (
            <>
              <div className="my-1 border-t border-neutral-100" />
              <p className="px-3 pt-1.5 pb-1 text-xs font-medium text-neutral-500">Ver en el sistema</p>
              {[{ id: 0, nickname: 'Todas las cuentas' }, ...elegibles].map(c => {
                const marcada = (c.id || null) === (viendo?.id ?? null)
                return (
                  <button key={c.id} type="button" role="menuitemradio" aria-checked={marcada} disabled={cambiando}
                    onClick={() => void elegir(c.id || null)}
                    className={`${fila} w-full text-left ${marcada ? 'text-neutral-900 font-medium' : 'text-neutral-700 hover:bg-neutral-50'} disabled:opacity-60`}>
                    <span className={`w-3.5 h-3.5 rounded-full border shrink-0 flex items-center justify-center ${marcada ? 'border-sky-600' : 'border-neutral-300'}`}>
                      {marcada && <span className="w-1.5 h-1.5 rounded-full bg-sky-600" />}
                    </span>
                    <span className="truncate">{c.id ? `Solo ${c.nickname}` : c.nickname}</span>
                  </button>
                )
              })}
              <p className="px-3 pb-1.5 pt-0.5 text-xs text-neutral-400">
                {cambiando ? 'Cambiando…' : 'Filtra Preguntas, Mensajes, Stock, Calificaciones, Publicaciones, Pagos ME y las ventas del Inicio. Queda guardado en tu usuario.'}
              </p>
              {error && <p className="px-3 pb-1.5 text-xs font-medium text-red-700">{error}</p>}
            </>
          )}
          {esAdmin && (
            <>
              <div className="my-1 border-t border-neutral-100" />
              <a href="/conectar" role="menuitem" className={`${fila} text-neutral-700 hover:bg-neutral-50`}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="w-4 h-4 text-neutral-500"><path d="M12 5v14M5 12h14" /></svg>
                Conectar otra cuenta
              </a>
              <Link href="/cuentas-ml" role="menuitem" onClick={() => setAbierto(false)} className={`${fila} text-neutral-700 hover:bg-neutral-50`}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 text-neutral-500">
                  <circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
                Administrar cuentas
              </Link>
            </>
          )}
        </div>
      )}
    </div>
  )
}
