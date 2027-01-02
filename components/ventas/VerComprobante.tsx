'use client'
import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

// "Comprobante" sin salir de la lista (19-10, Pagos ME sin inventario): como "Ver guía" (VerGuia.tsx). A la izquierda
// la imagen que subió el comprador; a la derecha lo que hay que buscar en el banco, como texto para copiar.

export interface DatosComprobante {
  monto: number | null; totalOrden: number | null; banco: string | null; referencia: string | null; metodo: string | null
}

/** 29-12 (idea de un cliente): aprobar sin cerrar el comprobante. Solo llega con el pago sin verificar; hace lo mismo que
 *  «✓ Pago correcto» / «✗ Inválido» de la fila. `detalle` = los datos de la venta, para no aprobar a ciegas. */
export interface VerificarAqui {
  comprador: string; detalle: ReactNode; aviso: string; haciendo: boolean
  onElegir: (v: 'valido' | 'invalido') => Promise<void>
}

const bs = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const METODO: Record<string, string> = { mobile_payment: 'Pago móvil', transfer: 'Transferencia', zelle: 'Zelle' }

export function BotonComprobante({ pagoId, venta, datos, verificar }: { pagoId: number; venta: string; datos: DatosComprobante; verificar?: VerificarAqui }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} title="Ver el comprobante de pago que subió el comprador"
        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-info-texto ring-1 ring-inset ring-info-linea hover:bg-info-fondo">
        <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 15l5-5 4 4 3-3 6 6" />
        </svg>
        Comprobante
      </button>
      {abierto && <VerComprobante pagoId={pagoId} venta={venta} datos={datos} verificar={verificar} onCerrar={() => setAbierto(false)} />}
    </>
  )
}

export default function VerComprobante({ pagoId, venta, datos, verificar, onCerrar }: {
  pagoId: number; venta: string; datos: DatosComprobante; verificar?: VerificarAqui; onCerrar: () => void
}) {
  const marcar = async (v: 'valido' | 'invalido') => { await verificar?.onElegir(v); onCerrar() }
  const [copiado, setCopiado] = useState<string | null>(null)
  // 12-11: el comprador también puede subir el pago en PDF: si no se puede ver como imagen, va como PDF.
  const [esPdf, setEsPdf] = useState(false)
  const url = `/api/pagos-me/${pagoId}/archivo?tipo=comprobante`

  // Esc cierra solo esta ventana (en captura en window: antes que la de atrás).
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onCerrar() } }
    window.addEventListener('keydown', h, true)
    return () => window.removeEventListener('keydown', h, true)
  }, [onCerrar])

  const copiar = async (clave: string, texto: string) => {
    await navigator.clipboard.writeText(texto).catch(() => {})
    setCopiado(clave); setTimeout(() => setCopiado(c => c === clave ? null : c), 1500)
  }

  const filas: [string, string, string | null][] = [
    ['monto', 'Monto pagado', datos.monto != null ? `Bs ${bs(datos.monto)}` : null],
    ['orden', 'Total de la orden', datos.totalOrden != null ? `Bs ${bs(datos.totalOrden)}` : null],
    ['metodo', 'Método', datos.metodo ? METODO[datos.metodo] ?? datos.metodo : null],
    ['banco', 'Banco de origen', datos.banco],
    ['referencia', 'Referencia', datos.referencia],
  ]

  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end justify-center bg-velo/50 sm:items-center sm:p-4"
      onMouseDown={e => { if (e.target === e.currentTarget) onCerrar() }} role="dialog" aria-modal="true" aria-label="Comprobante de pago">
      <div className="flex max-h-[95vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-tarjeta shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-linea-suave px-5 py-3">
          <div className="min-w-0">
            <h3 className="font-semibold text-texto-fuerte">Comprobante de pago</h3>
            <p className="truncate text-xs text-texto-tenue">{verificar && <b className="font-semibold text-texto">{verificar.comprador} · </b>}Venta <span className="font-mono">{venta}</span></p>
          </div>
          <div className="flex items-center gap-1">
            <a href={url} target="_blank" rel="noreferrer" className="btn-ghost !px-2.5 !py-1 text-xs">Abrir aparte ↗</a>
            <button onClick={onCerrar} className="btn-ghost !px-2 !py-1" aria-label="Cerrar">✕</button>
          </div>
        </div>
        <div className="grid min-h-0 flex-1 overflow-auto md:grid-cols-[1fr_17rem]">
          <div className="order-2 flex items-start justify-center bg-relleno p-3 md:order-1">
            {esPdf
              ? <iframe src={url} title="Comprobante" className="h-[55vh] w-full rounded-lg border border-linea bg-foto md:h-[75vh]" />
              // eslint-disable-next-line @next/next/no-img-element
              : <img src={url} alt="Comprobante de pago" onError={() => setEsPdf(true)} className="max-h-[75vh] w-auto max-w-full rounded-lg border border-linea bg-foto" />}
          </div>
          <div className="order-1 space-y-2 border-b border-linea-suave p-4 md:order-2 md:border-b-0 md:border-l">
            {verificar?.detalle}
            <p className="text-xs font-semibold uppercase tracking-wide text-texto-tenue">Para buscar en el banco</p>
            <dl className="space-y-2">
              {filas.filter(([, , v]) => v).map(([clave, k, v]) => (
                <div key={clave} className="rounded-lg bg-suave px-3 py-2">
                  <dt className="flex items-center justify-between text-[11px] text-texto-tenue">
                    {k}
                    <button type="button" onClick={() => copiar(clave, v!)} className="font-medium text-info-texto opacity-70 hover:opacity-100">
                      {copiado === clave ? 'copiado ✓' : 'copiar'}
                    </button>
                  </dt>
                  <dd className={`select-text break-words text-sm text-texto-fuerte ${clave === 'referencia' ? 'font-mono' : ''}`}>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        {verificar && (
          <div className="flex flex-col gap-2 border-t border-linea-suave px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-texto-tenue">{verificar.aviso}</p>
            <div className="flex shrink-0 gap-2">
              <button type="button" data-uso="pago_correcto_comprobante" onClick={() => marcar('valido')} disabled={verificar.haciendo}
                className="btn-primary flex-1 whitespace-nowrap text-sm sm:flex-none">{verificar.haciendo ? 'Guardando…' : '✓ Correcto'}</button>
              <button type="button" data-uso="pago_invalido_comprobante" onClick={() => marcar('invalido')} disabled={verificar.haciendo}
                className="btn-secondary flex-1 whitespace-nowrap text-sm !text-problema-texto sm:flex-none">✗ Inválido</button>
              <button type="button" onClick={onCerrar} className="btn-ghost flex-1 whitespace-nowrap text-sm sm:flex-none">Cerrar</button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
