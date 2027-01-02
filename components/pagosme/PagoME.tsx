'use client'
// Piezas de Pagos MercadoEnvíos que usan la pantalla de lote y "Nueva venta".
import { compararMonto, type PagoME } from '@/lib/pagosMEComun'

export const bs = (n: number | null | undefined) =>
  n == null ? '—' : `Bs ${n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const METODO: Record<string, string> = {
  mobile_payment: 'Pago móvil', transfer: 'Transferencia', zelle: 'Zelle', binance: 'Binance',
  paypal: 'PayPal', local_dollar_transfer: 'Transf. $', international_transfer: 'Transf. internacional',
  pipol_pay: 'Pipol Pay', reserve: 'Reserve', pay_button: 'Botón de pago',
}
export const metodoPago = (m: string | null) => (m ? METODO[m] ?? m : '—')

const TONO = {
  verde:   'bg-listo-fondo-fuerte text-listo-texto-medio',
  azul:    'bg-info-fondo-fuerte text-info-texto-medio',
  naranja: 'bg-atencion-fondo-fuerte text-atencion-texto-medio',
  gris:    'bg-relleno text-texto-suave',
}

/** Pagado vs. total de la orden: 🟢 coincide · 🔵 de más (o embalaje) · 🟠 de menos.
 *  12-11 (el dueño, caso Ainy: Bs 16.000 en el banco y «Coincide» con los 10.062 declarados): el monto es el que el comprador
 *  declaró en MercadoEnvíos. 17-11 (el dueño): sin cruzar con el banco (`banco` false) solo es ALERTA, nunca confirmación:
 *  si coincide no se muestra nada (99,9 % de los pagos) y las diferencias dicen «según ME». */
export function Monto({ p, banco = false }: { p: Pick<PagoME, 'monto_pagado' | 'total_orden'>; banco?: boolean }) {
  const c = compararMonto(p.monto_pagado, p.total_orden)
  if (c.tono === 'verde' && !banco) return null
  const nota = banco ? '' : ' · Es lo que informó el comprador en MercadoEnvíos, no lo que llegó al banco. Para confirmarlo usa «Comprobar con el banco».'
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-xs whitespace-nowrap ${TONO[c.tono]}`}
      title={`Pagado ${bs(p.monto_pagado)} · total de la orden ${bs(p.total_orden)}${nota}`}>
      {c.texto}{!banco && c.tono !== 'gris' ? ' según ME' : ''}{c.dif != null && c.tono !== 'verde' ? ` (${c.dif > 0 ? '+' : ''}${bs(c.dif)})` : ''}
    </span>
  )
}

export const VERIF = {
  pendiente: { t: 'Sin verificar', c: 'bg-atencion-fondo-fuerte text-atencion-texto-medio' },
  valido:    { t: '✓ Verificado',  c: 'bg-listo-fondo-fuerte text-listo-texto-medio' },
  invalido:  { t: '✗ Inválido',    c: 'bg-problema-fondo-fuerte text-problema-texto-medio' },
} as const

/** Recuadro de "Nueva venta": el pago de esta venta traído de MercadoEnvíos. */
export function PagoVenta({ p }: { p: PagoME }) {
  const v = VERIF[p.verificacion]
  return (
    <div className="rounded-lg border border-especial-linea bg-especial-fondo/60 px-3 py-2 text-xs space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium text-especial-texto-fuerte">Pago en MercadoEnvíos{p.cuenta ? ` (${p.cuenta})` : ''}</span>
        <span className={`px-2 py-0.5 rounded-full ${v.c}`}>{v.t}{p.verificado_por ? ` · ${p.verificado_por}` : ''}</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-texto-medio">
        <span>{metodoPago(p.metodo_pago)}</span>
        {(p.banco_emisor || p.banco_receptor) && <span>{p.banco_emisor ?? '?'} → {p.banco_receptor ?? '?'}</span>}
        {p.referencia && <span>Ref <b className="font-mono">{p.referencia}</b></span>}
        <span><b>{bs(p.monto_pagado)}</b></span>
        <Monto p={p} />
        {p.tiene_comprobante && (
          <a href={`/api/pagos-me/${p.id}/archivo?tipo=comprobante`} target="_blank" rel="noreferrer" className="underline text-especial-texto-medio">Ver comprobante</a>
        )}
      </div>
      <p className="text-texto-tenue">
        {p.verificacion === 'valido'
          ? 'Al guardar, la venta queda en Pago verificado y su guía entra al lote de Despachos.'
          : p.verificacion === 'invalido'
            ? 'Este pago se marcó INVÁLIDO en Pagos ME: revísalo antes de despachar.'
            : 'Al guardar, la guía entra al lote de Despachos, pero no se imprime hasta verificar el pago en Pagos ME.'}
        {!p.tiene_guia && ' (Todavía no tiene guía en MercadoEnvíos.)'}
      </p>
    </div>
  )
}
