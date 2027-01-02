'use client'
import { useEffect, useState } from 'react'
import { Icono } from './Iconos'

// Plataforma → Clientes, arriba (28-11, el dueño: «Hoy y Clientes dan casi la misma info»): lo único de la vieja
// pestaña Hoy que pide algo de ti. Pagos por revisar, soporte sin responder y Novedades en borrador aparecen solo si
// hay; la línea de IA (lo pagado a Anthropic) está siempre y lleva a Negocio.

const usd2 = (n: number) => `$${n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const leer = <T,>(url: string, sacar: (d: Record<string, unknown>) => T): Promise<T | null> =>
  fetch(url).then(r => (r.ok ? r.json() : null)).then(d => (d ? sacar(d) : null)).catch(() => null)

// Más del 15 % de lo cobrado en el mes = la línea de IA se pone en rojo.
const IA_TOPE_PCT = 15

export default function FranjaClientes({ pagos, casos, refrescar, onPagos, onSoporte, onNovedades, onGastoIA }: {
  pagos: number; casos: number
  /** Cambia cuando Plataforma relee los pendientes (cada 2 min). */
  refrescar: string
  onPagos: () => void; onSoporte: () => void; onNovedades: () => void; onGastoIA: () => void
}) {
  const [borradores, setBorradores] = useState(0)
  const [ia, setIa] = useState<{ hoy: number; mes: number; cobrado: number } | null>(null)
  useEffect(() => {
    let vivo = true
    leer('/api/plataforma/novedades', d => ((d.novedades as { publicada_at: string | null }[]) ?? []).filter(n => !n.publicada_at).length)
      .then(x => { if (vivo) setBorradores(x ?? 0) })
    leer('/api/plataforma/negocio', d => {
      const m = d.mes as { ia_cuentas: number; ia_internas: number; cobrado: number }
      return { hoy: (d.hoy as { ia_hoy: number }).ia_hoy, mes: m.ia_cuentas + m.ia_internas, cobrado: m.cobrado }
    }).then(x => { if (vivo) setIa(x) })
    return () => { vivo = false }
  }, [refrescar])

  const iaPct = ia && ia.cobrado > 0 ? Math.round((ia.mes / ia.cobrado) * 100) : null
  const iaAlta = iaPct != null && iaPct > IA_TOPE_PCT
  const pendiente = (n: number, uno: string, varios: string, accion: string, onClick: () => void) => n > 0 && (
    <button onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-full border border-problema-linea bg-problema-fondo px-3 py-1 text-sm text-problema-texto-medio transition-colors hover:border-problema-linea-media">
      <b className="font-semibold tabular-nums">{n}</b> {n === 1 ? uno : varios}
      <span className="font-medium underline-offset-2 hover:underline">{accion}</span>
    </button>
  )

  return (
    <div className="flex flex-wrap items-center gap-2" aria-live="polite">
      {pendiente(pagos, 'pago por revisar', 'pagos por revisar', 'Revisar', onPagos)}
      {pendiente(casos, 'caso de soporte sin responder', 'casos de soporte sin responder', 'Responder', onSoporte)}
      {borradores > 0 && (
        <button onClick={onNovedades}
          className="inline-flex items-center gap-1.5 rounded-full border border-linea bg-tarjeta px-3 py-1 text-sm text-texto-medio transition-colors hover:border-linea-control">
          <b className="font-semibold tabular-nums">{borradores}</b> {borradores === 1 ? 'Novedad en borrador' : 'Novedades en borrador'}
          <span className="font-medium underline-offset-2 hover:underline">Ver</span>
        </button>
      )}
      {ia && (
        <button onClick={onGastoIA} title="Ver el gasto de IA en Negocio"
          className={`inline-flex flex-wrap items-center gap-x-1.5 rounded-full border px-3 py-1 text-sm transition-colors md:ml-auto ${iaAlta ? 'border-problema-linea bg-problema-fondo text-problema-texto-medio hover:border-problema-linea-media' : 'border-linea bg-tarjeta text-texto-suave hover:border-linea-control'}`}>
          <Icono n="pieza" className="h-3.5 w-3.5" />
          IA: <b className="font-semibold tabular-nums text-texto-fuerte">{usd2(ia.hoy)}</b> hoy ·
          <b className="font-semibold tabular-nums text-texto-fuerte">{usd2(ia.mes)}</b> este mes
          {iaPct != null && <span className={iaAlta ? 'font-semibold' : 'text-texto-apagado'}>({iaPct} % de lo cobrado)</span>}
        </button>
      )}
    </div>
  )
}
