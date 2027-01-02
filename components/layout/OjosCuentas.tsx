'use client'
import { useCallback, useEffect, useState, type RefObject } from 'react'
import { anotarUso } from '@/lib/usoCliente'

// Ojos por cuenta de MercadoLibre (09-12-2026, mig. 217, lib/cuentaVista.ts). Lo comparten el botón «Cuentas de
// MercadoLibre» de Automatizaciones y el aviso «Viendo 2 de 3» de arriba. Tocar un ojo NO recarga: el cambio queda
// pendiente y se aplica al cerrar el menú (clic afuera, Esc o el mismo botón) con UNA recarga, o con «Aplicar ahora».
// Siempre queda al menos una cuenta visible (la API también lo exige).

const igual = (a: Set<number>, b: Set<number>) => a.size === b.size && [...a].every(x => b.has(x))

/** Guarda las cuentas ocultas ([] = todas) y recarga. Devuelve el error a mostrar, o null si salió bien. */
export async function guardarOcultas(ocultas: number[]): Promise<string | null> {
  try {
    const r = await fetch('/api/cuenta-vista', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ocultas }) })
    const j = await r.json().catch(() => null)
    if (!r.ok || !j?.ok) {
      console.error('[cuenta vista] guardar', r.status, j?.error)
      return j?.error ?? `No se pudo cambiar (error ${r.status}).`
    }
    anotarUso(ocultas.length ? 'cuenta_vista_una' : 'cuenta_vista_todas')   // Quién usa qué (Plataforma)
    window.location.reload()
    return null
  } catch (e) {
    console.error('[cuenta vista] guardar', e)
    return 'No se pudo conectar. Revisa tu internet e intenta de nuevo.'
  }
}

/** Estado del menú de ojos: abierto, ocultas pendientes, cerrar = aplicar. `caja` = el contenedor del botón y el menú
 *  (clic afuera = cerrar); `activas` = ids de las cuentas activas. */
export function useMenuOjos(caja: RefObject<HTMLDivElement | null>, ocultasGuardadas: number[], activas: number[]) {
  const clave = ocultasGuardadas.join(',')
  const [abierto, setAbierto] = useState(false)
  const [ocultas, setOcultas] = useState<Set<number>>(() => new Set(ocultasGuardadas))
  const [aviso, setAviso] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [aplicando, setAplicando] = useState(false)

  // Si lo guardado llega después (el aviso lo pide a la API), se toma como punto de partida.
  const [claveVista, setClaveVista] = useState(clave)
  if (claveVista !== clave) { setClaveVista(clave); setOcultas(new Set(ocultasGuardadas)) }

  const pendiente = !igual(ocultas, new Set(ocultasGuardadas))

  const aplicar = useCallback(async (lista: number[]) => {
    setAplicando(true); setError(null)
    const err = await guardarOcultas(lista)
    if (err) { setError(err); setAplicando(false); setAbierto(true) }   // el error se ve en el menú, no se pierde
  }, [])

  const cerrar = useCallback(() => {
    setAbierto(false); setAviso(null)
    if (pendiente && !aplicando) void aplicar([...ocultas])
  }, [pendiente, aplicando, aplicar, ocultas])

  useEffect(() => {
    if (!abierto) return
    const fuera = (e: MouseEvent) => { if (!caja.current?.contains(e.target as Node)) cerrar() }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar() }
    document.addEventListener('mousedown', fuera)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', esc) }
  }, [abierto, cerrar, caja])

  const alternar = (id: number) => {
    setError(null)
    if (ocultas.has(id)) { const n = new Set(ocultas); n.delete(id); setOcultas(n); setAviso(null); return }
    const visibles = activas.filter(a => !ocultas.has(a))
    if (visibles.length <= 1) { setAviso('Al menos una cuenta tiene que verse.'); return }
    const n = new Set(ocultas); n.add(id); setOcultas(n); setAviso(null)
  }

  return {
    abierto, ocultas, pendiente, aviso, error, aplicando, alternar,
    abrirCerrar: () => (abierto ? cerrar() : setAbierto(true)),
    aplicarAhora: () => void aplicar([...ocultas]),
    verTodas: () => { setOcultas(new Set()); void aplicar([]) },
  }
}

/** El ojo de una cuenta: abierto (gris suave) = se ve; tachado = oculta. */
export function OjoCuenta({ nickname, oculta, onClick, disabled }: { nickname: string; oculta: boolean; onClick: () => void; disabled?: boolean }) {
  const titulo = oculta ? `Mostrar ${nickname}` : `Ocultar ${nickname}`
  return (
    <button type="button" onClick={onClick} disabled={disabled} title={titulo} aria-label={titulo} aria-pressed={!oculta}
      className={`w-9 h-9 -my-1.5 -mr-1.5 shrink-0 rounded-lg flex items-center justify-center transition-colors disabled:opacity-50 ${
        oculta ? 'text-texto-apagado hover:text-texto-medio hover:bg-relleno' : 'text-texto-apagado hover:text-info-texto hover:bg-info-fondo'}`}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="w-[18px] h-[18px]">
        {oculta ? (
          <>
            <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
            <path d="M10.73 5.08A10.4 10.4 0 0 1 12 5c7 0 10 7 10 7a13.2 13.2 0 0 1-1.67 2.68" />
            <path d="M6.61 6.61A13.5 13.5 0 0 0 2 12s3 7 10 7a9.7 9.7 0 0 0 5.39-1.61" />
            <path d="M2 2l20 20" />
          </>
        ) : (
          <>
            <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12z" />
            <circle cx="12" cy="12" r="3" />
          </>
        )}
      </svg>
    </button>
  )
}

/** Pie del menú: «Se aplica al cerrar · Aplicar ahora», el aviso de la última cuenta y los errores. */
export function PieOjos({ m }: { m: ReturnType<typeof useMenuOjos> }) {
  return (
    <>
      {m.aplicando ? (
        <p className="px-3 pb-1.5 pt-1 text-xs text-texto-tenue">Aplicando…</p>
      ) : m.pendiente ? (
        <p className="px-3 pb-1.5 pt-1 text-xs text-texto-tenue flex items-center gap-1.5">
          Se aplica al cerrar <span aria-hidden className="text-texto-minimo">·</span>
          <button type="button" onClick={m.aplicarAhora} className="font-medium text-info-texto hover:text-info-texto-fuerte underline underline-offset-2">Aplicar ahora</button>
        </p>
      ) : null}
      {m.aviso && <p role="status" className="px-3 pb-1.5 text-xs font-medium text-atencion-texto">{m.aviso}</p>}
      {m.error && <p role="alert" className="px-3 pb-1.5 text-xs font-medium text-problema-texto">{m.error}</p>}
    </>
  )
}
