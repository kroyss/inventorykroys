'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Sale, UserRole } from '@/lib/types'
import { bs, fmtDate, type Invoice, type Membrete } from '@/lib/invoices'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import NumberInput from '@/components/ui/NumberInput'
import FacturaForm from './FacturaForm'
import { useImprimirFactura } from './ImprimirAqui'
import SalioMal from './SalioMal'
import MoverFactura from './MoverFactura'
import { chipCls } from '@/components/ui'
import { DateField } from '@/components/ui/DateField'
import { usePrimera } from '@/lib/primera'
import { EncabezadoInfo } from '@/components/ui/Info'

type Filter = 'all' | 'EMITIDA' | 'ANULADA' | 'RET_PENDIENTE'
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all',           label: 'Todas' },
  { key: 'EMITIDA',       label: 'Emitidas' },
  { key: 'ANULADA',       label: 'Anuladas' },
  { key: 'RET_PENDIENTE', label: 'Retención pendiente' },
]

const RET_LABEL: Record<string, string> = { PENDIENTE: 'Retención pendiente', RECIBIDA: 'Retención recibida' }

export default function FacturasClient({ inicial = null }: { userRole: UserRole
  /** 12-11 (rapidez): facturas y borradores de la primera carga (filtro Todas, sin búsqueda), ya en el HTML. */
  inicial?: { facturas: unknown; borradores: unknown } | null }) {
  const primera = usePrimera(inicial?.facturas && inicial?.borradores ? inicial : null)
  const [rows, setRows]         = useState<Invoice[]>([])
  const [loading, setLoading]   = useState(true)
  const [filter, setFilter]     = useState<Filter>('all')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch]     = useState('')
  const [selected, setSelected] = useState<Invoice | null>(null)
  const [reemit, setReemit]     = useState<Invoice | null>(null)
  // "¿Salió mal?" (18-10): primero pregunta qué pasó; "mismo número" edita la misma factura.
  const [salioMal, setSalioMal] = useState<Invoice | null>(null)
  const [moviendo, setMoviendo] = useState<Invoice | null>(null)            // factura en la venta equivocada (27-10)
  const [movida, setMovida] = useState<string | null>(null)
  const [editar, setEditar]     = useState<Invoice | null>(null)
  const { imprimir: verHoja, marco: marcoHoja } = useImprimirFactura()
  // Facturas a medio llenar (autoguardadas): por si se fue la luz o se cerró la ventana.
  const [borradores, setBorradores] = useState<{ sale_id: number; ml_order_number: string; cliente: string | null; updated_at: string; updated_by: string | null }[]>([])
  const [retomar, setRetomar] = useState<Sale | null>(null)
  const [showConfig, setShowConfig] = useState(false)
  // Cambia cada vez que llega una versión nueva del detalle → remonta el panel con los datos frescos
  const [detailVersion, setDetailVersion] = useState(0)

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 300)
    return () => clearTimeout(t)
  }, [searchInput])

  const reqId = useRef(0)
  const load = useCallback(async () => {
    const my = ++reqId.current
    const qs = new URLSearchParams()
    if (filter === 'EMITIDA' || filter === 'ANULADA') qs.set('status', filter)
    if (filter === 'RET_PENDIENTE') qs.set('retention', 'PENDIENTE')
    if (search) qs.set('search', search)
    const pre = primera()
    const [data, drafts] = pre && filter === 'all' && !search ? [pre.facturas, pre.borradores] : await Promise.all([
      fetch(`/api/invoices?${qs}`).then(r => r.json()).catch(() => []),
      fetch('/api/invoices/drafts').then(r => r.json()).catch(() => []),
    ])
    if (my !== reqId.current) return
    setRows(Array.isArray(data) ? data : [])
    setBorradores(Array.isArray(drafts) ? drafts : [])
    setLoading(false)
  }, [filter, search, primera])
  useEffect(() => { load() }, [load])

  const openDetail = useCallback(async (id: number) => {
    const inv = await fetch(`/api/invoices/${id}`).then(r => r.json()).catch(() => null)
    if (inv?.id) { setSelected(inv); setDetailVersion(v => v + 1) }
  }, [])

  // Deep-link desde Ventas: /facturas?id=123
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('id')
    if (!id || !/^\d+$/.test(id)) return
    fetch(`/api/invoices/${id}`).then(r => r.json()).then(inv => { if (inv?.id) setSelected(inv) }).catch(() => {})
  }, [])

  // Esc cierra lo que esté arriba
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (salioMal) setSalioMal(null)
      else if (editar) setEditar(null)
      else if (reemit) setReemit(null)
      else if (showConfig) setShowConfig(false)
      else if (selected) setSelected(null)
    }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [reemit, showConfig, selected, salioMal, editar])

  const pendingRet = rows.filter(r => r.status === 'EMITIDA' && r.retention_status === 'PENDIENTE')

  return (
    <div>
      {/* 18-11 (el dueño): ⓘ en cada sección. */}
      <EncabezadoInfo info={<><li>Las facturas fiscales emitidas desde las ventas.</li><li><b className="font-medium text-texto">Retención pendiente</b>: facturas que esperan el comprobante de retención del cliente.</li><li><b className="font-medium text-texto">Hoja de prueba</b>: imprime una de prueba para cuadrar el papel. <b className="font-medium text-texto">Configuración</b>: el número siguiente y el corrimiento al imprimir.</li></>} title="Facturas" subtitle="Facturas fiscales emitidas desde las ventas" actions={<>
        <a href="/factura/prueba" target="_blank" rel="noreferrer" className="btn-secondary text-sm whitespace-nowrap">Hoja de prueba</a>
        {/* Configuración: también los usuarios, por si hay que corregir el número o el corrimiento al imprimir. */}
        <button onClick={() => setShowConfig(true)} className="btn-secondary text-sm whitespace-nowrap">Configuración</button>
      </>} />
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map(f => (
            <button key={f.key} onClick={() => setFilter(f.key)} className={chipCls(filter === f.key)}>
              {f.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <input type="search" value={searchInput} onChange={e => setSearchInput(e.target.value)}
            placeholder="N°, cliente, RIF u orden…"
            className="border border-linea-control rounded-lg px-3 py-2 text-sm w-full sm:w-72" />
        </div>
      </div>

      {filter === 'RET_PENDIENTE' && pendingRet.length > 0 && (
        <div className="mb-3 text-sm bg-atencion-fondo border border-atencion-linea text-atencion-texto-medio rounded-lg px-4 py-2">
          {pendingRet.length} {pendingRet.length === 1 ? 'factura espera' : 'facturas esperan'} comprobante de retención ·
          Bs {bs(pendingRet.reduce((a, r) => a + r.retention_bs, 0))} retenidos sin respaldo todavía.
        </div>
      )}

      {borradores.length > 0 && (
        <div className="mb-3 rounded-xl border border-atencion-linea bg-atencion-fondo px-4 py-3 text-sm">
          <p className="font-medium text-atencion-texto-fuerte">
            {borradores.length === 1 ? '1 factura quedó a medio llenar' : `${borradores.length} facturas quedaron a medio llenar`}
          </p>
          <ul className="mt-2 space-y-1.5">
            {borradores.map(b => (
              <li key={b.sale_id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-mono text-xs">{b.ml_order_number}</span>
                <span>{b.cliente ?? '—'}</span>
                <span className="text-xs text-atencion-texto-medio/70">
                  guardado {new Date(b.updated_at).toLocaleString('es-VE', { timeZone: 'America/Caracas', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                  {b.updated_by ? ` · ${b.updated_by}` : ''}
                </span>
                <button onClick={async () => {
                  const s = await fetch(`/api/sales/${b.sale_id}`).then(r => (r.ok ? r.json() : null)).catch(() => null)
                  if (s) setRetomar(s)
                }} className="ml-auto underline text-atencion-texto-fuerte hover:text-atencion-texto-intenso">Continuar</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="bg-tarjeta rounded-xl border border-linea shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-suave text-xs text-texto-tenue">
              <tr className="border-b border-linea-suave">
                <th className="px-3 py-2 text-left">N°</th>
                <th className="px-3 py-2 text-left">Fecha</th>
                <th className="px-3 py-2 text-left">Cliente</th>
                <th className="px-3 py-2 text-left hidden md:table-cell">Venta</th>
                <th className="px-3 py-2 text-right">Total Bs</th>
                <th className="px-3 py-2 text-center">Estado</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={6} className="px-3 py-8 text-center text-texto-apagado">Cargando…</td></tr>}
              {!loading && rows.length === 0 && (
                <tr><td colSpan={6} className="px-3 py-8 text-center text-texto-apagado">
                  Sin facturas. Se emiten desde Ventas → abrir la venta → “Facturar”.
                </td></tr>
              )}
              {!loading && rows.map(r => (
                <tr key={r.id} onClick={() => openDetail(r.id)}
                  className={`border-b border-linea-tenue hover:bg-suave cursor-pointer ${r.status === 'ANULADA' ? 'text-texto-apagado' : ''} ${selected?.id === r.id ? 'bg-marca-fondo/70' : ''}`}>
                  <td className="px-3 py-2 font-mono font-bold">{r.invoice_number}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{fmtDate(r.invoice_date)}</td>
                  <td className="px-3 py-2 max-w-[16rem] truncate">
                    {r.customer_name}
                    {r.customer_doc && <span className="text-xs text-texto-apagado ml-1">{r.customer_doc}</span>}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs hidden md:table-cell">{r.sale_order_number ?? '—'}
                    {!!r.otras_ventas?.length && <span className="ml-1 font-sans text-texto-tenue">+{r.otras_ventas.length}</span>}</td>
                  <td className={`px-3 py-2 text-right tabular-nums whitespace-nowrap ${r.status === 'ANULADA' ? 'line-through' : 'font-semibold'}`}>{bs(r.total_bs)}</td>
                  <td className="px-3 py-2 text-center whitespace-nowrap">
                    {r.status === 'ANULADA' ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] bg-problema-fondo text-problema-texto">Anulada</span>
                    ) : r.retention_status !== 'NO_APLICA' ? (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] ${r.retention_status === 'PENDIENTE' ? 'bg-atencion-fondo-fuerte text-atencion-texto-medio' : 'bg-listo-fondo-fuerte text-listo-texto-medio'}`}>
                        {RET_LABEL[r.retention_status]}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] bg-relleno text-texto-medio">Emitida</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selected && (
        <InvoiceDetail
          key={`${selected.id}-${detailVersion}`}
          invoice={selected}
          onClose={() => setSelected(null)}
          onChanged={inv => { setSelected(inv); setDetailVersion(v => v + 1); load() }}
          onReemit={() => setSalioMal(selected)}
          onOpen={openDetail}
        />
      )}

      {salioMal && (
        <SalioMal invoice={salioMal} onCerrar={() => setSalioMal(null)} onElegir={a => {
          const inv = salioMal
          setSalioMal(null)
          if (a === 'mismo') setEditar(inv)
          else if (a === 'nueva') setReemit(inv)
          else if (a === 'venta') setMoviendo(inv)
          else verHoja(inv.id)
        }} />
      )}
      {moviendo && (
        <MoverFactura invoice={moviendo} onCerrar={() => setMoviendo(null)} onMovida={r => {
          const inv = moviendo
          setMoviendo(null)
          setMovida(`La factura #${inv.invoice_number} pasó a la venta ${r.a}. La venta ${r.de ?? ''} quedó sin factura: si no se va a hacer, elimínala en Ventas.`)
          load(); openDetail(inv.id)
        }} />
      )}
      {movida && (
        <div className="fixed bottom-4 left-1/2 z-[80] w-[min(92vw,32rem)] -translate-x-1/2 rounded-xl border border-bien-linea bg-bien-fondo px-4 py-3 text-sm text-bien-texto-fuerte shadow-lg">
          <div className="flex items-start gap-3">
            <span className="flex-1">{movida}</span>
            <button onClick={() => setMovida(null)} className="text-bien-texto hover:text-bien-texto-fuerte">×</button>
          </div>
        </div>
      )}
      {marcoHoja}

      {editar && (
        <FacturaForm
          edita={editar}
          onClose={() => setEditar(null)}
          onSaved={inv => { load(); openDetail(inv.id) }}
        />
      )}

      {reemit && (
        <FacturaForm
          replaces={reemit}
          onClose={() => setReemit(null)}
          onSaved={inv => { load(); openDetail(inv.id) }}
        />
      )}

      {retomar && (
        <FacturaForm
          sale={retomar}
          onClose={() => { setRetomar(null); load() }}
          onSaved={() => load()}
        />
      )}

      {showConfig && <ConfigPanel onClose={() => setShowConfig(false)} />}
    </div>
  )
}

// ─── Detalle ────────────────────────────────────────────────────────────────

function InvoiceDetail({ invoice: inv, onClose, onChanged, onReemit, onOpen }: {
  invoice: Invoice
  onClose: () => void
  onChanged: (inv: Invoice) => void
  onReemit: () => void
  onOpen: (id: number) => void
}) {
  const confirm = useConfirm()
  const { imprimir, marco } = useImprimirFactura()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [control, setControl] = useState(inv.control_number ?? '')
  const [voucher, setVoucher] = useState(inv.retention_voucher ?? '')
  const [retDate, setRetDate] = useState(inv.retention_date ?? '')
  const [retAmount, setRetAmount] = useState(inv.retention_amount_bs ?? inv.retention_bs)
  const [voiding, setVoiding] = useState(false)
  const [voidReason, setVoidReason] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const refresh = async () => {
    const fresh = await fetch(`/api/invoices/${inv.id}`).then(r => r.json())
    if (fresh?.id) onChanged(fresh)
  }

  const put = async (body: Record<string, unknown>) => {
    setBusy(true); setError(null)
    const res = await fetch(`/api/invoices/${inv.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    setBusy(false)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { setError(data.error ?? 'Error'); return }
    await refresh()
  }

  const doVoid = async () => {
    if (!voidReason.trim()) { setError('Indicá el motivo de la anulación'); return }
    if (!await confirm({
      title: `Anular factura #${inv.invoice_number}`,
      message: 'Queda en la lista como ANULADA y su número no se vuelve a usar. La venta queda libre para facturarla de nuevo.',
      confirmText: 'Anular', danger: true,
    })) return
    setBusy(true); setError(null)
    const res = await fetch(`/api/invoices/${inv.id}/void`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason: voidReason }),
    })
    setBusy(false)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { setError(data.error ?? 'Error'); return }
    await refresh()
  }

  const upload = async (files: FileList | File[]) => {
    setBusy(true); setError(null)
    for (const f of Array.from(files)) {
      const fd = new FormData()
      fd.append('file', f)
      const res = await fetch(`/api/invoices/${inv.id}/files`, { method: 'POST', body: fd })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error ?? `No se pudo subir ${f.name}`)
      }
    }
    setBusy(false)
    await refresh()
  }

  const removeFile = async (fileId: number, fileName: string) => {
    if (!await confirm({ title: 'Quitar comprobante', message: `¿Quitar ${fileName}?`, confirmText: 'Quitar', danger: true })) return
    await fetch(`/api/invoices/${inv.id}/files/${fileId}`, { method: 'DELETE' })
    await refresh()
  }

  // Pegar una captura del comprobante con Ctrl+V mientras el detalle está abierto
  const hasRetention = inv.retention_status !== 'NO_APLICA'
  useEffect(() => {
    if (!hasRetention) return
    const h = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return
      const files = Array.from(e.clipboardData?.files ?? [])
      if (files.length) { e.preventDefault(); upload(files) }
    }
    document.addEventListener('paste', h)
    return () => document.removeEventListener('paste', h)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasRetention, inv.id])

  const voided = inv.status === 'ANULADA'

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-velo/30" onClick={onClose} />
      <div className="absolute right-0 top-0 h-full w-full max-w-lg bg-tarjeta shadow-2xl flex flex-col">
        <div className="p-4 border-b border-linea shrink-0">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-sm text-texto-tenue">Factura</div>
              <div className="text-2xl font-bold font-mono">#{inv.invoice_number}</div>
            </div>
            <div className="flex items-center gap-2">
              {voided
                ? <span className="px-2 py-1 rounded text-xs bg-problema-fondo text-problema-texto">ANULADA</span>
                : <span className="px-2 py-1 rounded text-xs bg-relleno text-texto-medio">Emitida</span>}
              <button onClick={onClose} className="text-texto-apagado hover:text-texto-medio text-xl leading-none">×</button>
            </div>
          </div>
          {voided && (
            <div className="mt-2 text-xs bg-problema-fondo border border-problema-linea text-problema-texto-medio rounded px-2 py-1.5">
              Anulada {inv.voided_by ? `por ${inv.voided_by}` : ''}: {inv.void_reason}
              {inv.replaced_by && inv.replaced_by_number && (
                <> · Reemplazada por <button onClick={() => onOpen(inv.replaced_by!)} className="underline font-semibold">#{inv.replaced_by_number}</button></>
              )}
            </div>
          )}
          {inv.replaces_number && (
            <div className="mt-2 text-xs text-texto-tenue">Reemplaza a la #{inv.replaces_number} (anulada).</div>
          )}
          {!!inv.correcciones?.length && (
            <div className="mt-2 text-xs text-info-texto-medio bg-info-fondo border border-info-linea rounded px-2 py-1.5 space-y-0.5">
              <div className="font-medium">Cambios con el mismo número ({inv.correcciones.length}):</div>
              {inv.correcciones.map((c, i) => (
                <div key={i}>
                  {new Date(c.fecha).toLocaleString('es-VE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                  {c.usuario ? ` · ${c.usuario}` : ''} · {c.tipo === 'mover' ? `pasó de la venta ${c.de_venta} a la ${c.a_venta}: ` : ''}{c.motivo}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-sm">
          {error && <div className="bg-problema-fondo border border-problema-linea text-problema-texto px-3 py-2 rounded">{error}</div>}

          <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            <div><div className="text-texto-tenue">Fecha</div><div className="font-medium">{fmtDate(inv.invoice_date)}</div></div>
            <div><div className="text-texto-tenue">{inv.otras_ventas?.length ? `Ventas (${inv.otras_ventas.length + 1})` : 'Venta'}</div>
              <div className="font-mono">{inv.sale_order_number ?? '—'}</div>
              {inv.otras_ventas?.map(v => <div key={v.id} className="font-mono">{v.ml_order_number}</div>)}</div>
            <div className="col-span-2"><div className="text-texto-tenue">Cliente</div>
              <div className="font-medium">{inv.customer_name}</div>
              <div className="text-texto-tenue">
                {inv.customer_doc || 'Consumidor final'}
                {inv.customer_phone && ` · ${inv.customer_phone}`}
              </div>
              {inv.customer_address && <div className="text-texto-tenue">{inv.customer_address}</div>}
            </div>
            <div><div className="text-texto-tenue">Tasa</div><div>{bs(inv.exchange_rate)} Bs/$</div></div>
            <div><div className="text-texto-tenue">Emitida por</div><div>{inv.created_by ?? '—'}</div></div>
            <div><div className="text-texto-tenue">Impresiones</div><div>{inv.print_count}</div></div>
          </div>

          <div className="border border-linea rounded-lg divide-y divide-linea">
            {inv.items.map((it, k) => (
              <div key={k} className="flex justify-between gap-2 px-3 py-1.5">
                <span className="min-w-0 truncate">{it.description}</span>
                <span className="shrink-0 tabular-nums text-texto-suave">{it.quantity} × {bs(it.unit_price_bs)}</span>
              </div>
            ))}
            <div className="px-3 py-2 space-y-0.5 tabular-nums bg-suave">
              <div className="flex justify-between"><span className="text-texto-tenue">Monto base</span><span>{bs(inv.base_bs)}</span></div>
              <div className="flex justify-between"><span className="text-texto-tenue">IVA ({inv.iva_rate}%)</span><span>{bs(inv.iva_bs)}</span></div>
              <div className="flex justify-between font-semibold"><span>Total a pagar</span><span>Bs {bs(inv.total_bs)}</span></div>
            </div>
          </div>

          {/* N° de control de la hoja */}
          <div>
            <label className="text-xs text-texto-tenue">N° de control (hoja preimpresa)</label>
            <div className="flex gap-2 mt-1">
              <input value={control} onChange={e => setControl(e.target.value)} placeholder="Opcional"
                className="flex-1 border border-linea-control rounded px-3 py-1.5 text-sm" />
              {control !== (inv.control_number ?? '') && (
                <button onClick={() => put({ control_number: control })} disabled={busy} className="btn-secondary text-xs">Guardar</button>
              )}
            </div>
          </div>

          {/* Retención */}
          {hasRetention && (
            <div className={`rounded-lg border p-3 space-y-3 ${inv.retention_status === 'PENDIENTE' ? 'border-atencion-linea-media bg-atencion-fondo/50' : 'border-listo-linea-media bg-listo-fondo/50'}`}>
              <div className="flex items-center justify-between">
                <div className="font-semibold">Retención de IVA ({inv.retention_percent}%)</div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] ${inv.retention_status === 'PENDIENTE' ? 'bg-atencion-fondo-fuerte text-atencion-texto-medio' : 'bg-listo-fondo-fuerte text-listo-texto-medio'}`}>
                  {inv.retention_status === 'PENDIENTE' ? 'Esperando comprobante' : 'Comprobante recibido'}
                </span>
              </div>
              <div className="text-xs tabular-nums space-y-0.5">
                <div className="flex justify-between"><span className="text-texto-tenue">Retención calculada</span><span>Bs {bs(inv.retention_bs)}</span></div>
                <div className="flex justify-between font-semibold"><span>Neto a cobrar</span><span>Bs {bs(inv.total_bs - inv.retention_bs)}</span></div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="col-span-2">
                  <label className="text-xs text-texto-tenue">N° de comprobante</label>
                  <input value={voucher} onChange={e => setVoucher(e.target.value)} placeholder="Ej: 20260900000123"
                    className="mt-1 w-full border border-linea-control rounded px-3 py-1.5 text-sm font-mono" />
                </div>
                <div>
                  <label className="text-xs text-texto-tenue">Fecha comprobante</label>
                  <DateField value={retDate} onChange={(v: string) => setRetDate(v)}
                    className="mt-1 w-full border border-linea-control rounded px-2 py-1.5 text-sm" />
                </div>
                <div>
                  <label className="text-xs text-texto-tenue">Monto retenido (Bs)</label>
                  <NumberInput value={retAmount} onValueChange={setRetAmount}
                    className="mt-1 w-full border border-linea-control rounded px-2 py-1.5 text-sm text-right" />
                </div>
              </div>
              {Math.abs(retAmount - inv.retention_bs) > 0.01 && (
                <p className="text-[11px] text-atencion-texto">El monto del comprobante no coincide con el calculado (Bs {bs(inv.retention_bs)}).</p>
              )}
              <button disabled={busy}
                onClick={() => put({ retention: { voucher: voucher.trim(), date: retDate || null, amount_bs: retAmount } })}
                className="btn-primary text-xs">
                Guardar comprobante
              </button>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-texto-tenue">Archivo del comprobante (imagen o PDF)</span>
                  <button onClick={() => fileRef.current?.click()} disabled={busy} className="text-xs underline">+ Adjuntar</button>
                  <input ref={fileRef} type="file" accept="image/*,application/pdf" multiple className="hidden"
                    onChange={e => { if (e.target.files?.length) upload(e.target.files); e.target.value = '' }} />
                </div>
                {(inv.files ?? []).length === 0 ? (
                  <p className="text-[11px] text-texto-apagado">Sin archivos. También podés pegar una captura con Ctrl+V.</p>
                ) : (
                  <ul className="space-y-1">
                    {inv.files!.map(f => (
                      <li key={f.id} className="flex items-center justify-between gap-2 text-xs bg-tarjeta border border-linea rounded px-2 py-1">
                        <a href={`/api/invoices/${inv.id}/files/${f.id}`} target="_blank" rel="noreferrer" className="truncate underline">
                          {f.file_name}
                        </a>
                        <span className="shrink-0 text-texto-apagado">{f.file_size_kb} KB</span>
                        <button onClick={() => removeFile(f.id, f.file_name)} className="shrink-0 text-texto-apagado hover:text-problema-texto-suave">×</button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {inv.notes && <div className="text-xs"><div className="text-texto-tenue">Notas</div><div>{inv.notes}</div></div>}

          {voiding && (
            <div className="rounded-lg border border-problema-linea bg-problema-fondo p-3 space-y-2">
              <p className="text-xs text-problema-texto-medio">
                Anular sin reemplazo: usalo si la factura no debía emitirse (venta equivocada, datos del cliente mal).
                Si te equivocaste en algún dato o se dañó la hoja, usa “¿Salió mal?”.
              </p>
              <input value={voidReason} onChange={e => setVoidReason(e.target.value)} placeholder="Motivo de la anulación"
                className="w-full border border-linea-control rounded px-3 py-1.5 text-sm" />
              <div className="flex gap-2">
                <button onClick={doVoid} disabled={busy} className="btn-danger text-xs">Anular factura</button>
                <button onClick={() => setVoiding(false)} className="btn-secondary text-xs">Cancelar</button>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-linea flex flex-wrap gap-2 shrink-0 bg-suave">
          {marco}
          {voided ? (
            <a href={`/factura/${inv.id}`} target="_blank" rel="noreferrer" className="btn-secondary text-sm">Ver hoja</a>
          ) : (
            <button onClick={() => imprimir(inv.id)} className="btn-primary text-sm">
              {inv.print_count > 0 ? 'Reimprimir (mismo N°)' : 'Imprimir'}
            </button>
          )}
          {!voided && (
            <>
              <button onClick={onReemit} className="btn-warning text-sm"
                title="Un dato mal, no salió impresa o se dañó la hoja: te pregunta qué pasó y te lleva al arreglo correcto">
                ¿Salió mal?
              </button>
              {!voiding && <button onClick={() => setVoiding(true)} className="btn-secondary text-sm">Anular</button>}
            </>
          )}
          {/* Salir (18-10): a la vista, a la derecha; la × de arriba se perdía. */}
          <button onClick={onClose} className="btn-primary text-sm ml-auto inline-flex items-center gap-1.5">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" />
            </svg>
            Salir
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Configuración (admin) ──────────────────────────────────────────────────

function ConfigPanel({ onClose }: { onClose: () => void }) {
  const [loaded, setLoaded] = useState(false)
  const [start, setStart] = useState(1)
  const [next, setNext]   = useState(1)
  const [iva, setIva]     = useState(16)
  const [ox, setOx]       = useState(0)
  const [oy, setOy]       = useState(0)
  const [cx, setCx]       = useState(0)
  const [cy, setCy]       = useState(0)
  const [msg, setMsg]     = useState<string | null>(null)
  const [busy, setBusy]   = useState(false)
  // Membrete (18-10): escaneo de la hoja en blanco, solo para la vista previa.
  const [membrete, setMembrete] = useState<Membrete | null>(null)
  const [mOp, setMOp] = useState(0.45)
  const [mX, setMX]   = useState(0)
  const [mY, setMY]   = useState(0)
  const [mEsc, setMEsc] = useState(100)
  const [subiendo, setSubiendo] = useState(false)
  const aplicarMembrete = (m: Membrete | null) => {
    setMembrete(m)
    if (m) { setMOp(m.opacidad); setMX(m.x); setMY(m.y); setMEsc(m.escala) }
  }

  useEffect(() => {
    fetch('/api/invoices/config').then(r => r.json()).then(c => {
      setStart(c.start_number); setNext(c.next_number); setIva(c.iva); setOx(c.offset_x); setOy(c.offset_y); setCx(c.copy_offset_x); setCy(c.copy_offset_y)
      aplicarMembrete(c.membrete ?? null)
      setLoaded(true)
    })
  }, [])

  const save = async () => {
    setBusy(true); setMsg(null)
    const res = await fetch('/api/invoices/config', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ start_number: start, iva, offset_x: ox, offset_y: oy, copy_offset_x: cx, copy_offset_y: cy }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { setBusy(false); setMsg(data.error ?? 'Error'); return }
    setNext(data.next_number)
    if (membrete) {
      const r = await fetch('/api/invoices/membrete', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ opacidad: mOp, x: mX, y: mY, escala: mEsc }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setBusy(false); setMsg(d.error ?? 'No se pudo guardar el membrete'); return }
      aplicarMembrete(d.membrete ?? null)
    }
    setBusy(false)
    setMsg('Guardado')
  }

  // La imagen se achica en el navegador (máx. 1800 px de ancho, JPG) antes de subirla.
  const subirMembrete = async (file: File) => {
    setSubiendo(true); setMsg(null)
    try {
      const url = URL.createObjectURL(file)
      const img = await new Promise<HTMLImageElement>((ok, mal) => {
        const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error('No se pudo leer la imagen')); i.src = url
      })
      const k = Math.min(1, 1800 / img.naturalWidth)
      const cv = document.createElement('canvas')
      cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k)
      const ctx = cv.getContext('2d')!
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height) // colores: fijo (fondo del logo)
      ctx.drawImage(img, 0, 0, cv.width, cv.height)
      URL.revokeObjectURL(url)
      const r = await fetch('/api/invoices/membrete', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imagen: cv.toDataURL('image/jpeg', 0.85), opacidad: mOp, x: mX, y: mY, escala: mEsc }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setMsg(d.error ?? 'No se pudo subir'); return }
      aplicarMembrete(d.membrete ?? null)
      setMsg('Membrete subido. Míralo en la hoja de prueba.')
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'No se pudo subir')
    } finally {
      setSubiendo(false)
    }
  }
  const quitarMembrete = async () => {
    const r = await fetch('/api/invoices/membrete', { method: 'DELETE' })
    if (r.ok) { aplicarMembrete(null); setMsg('Membrete quitado') }
  }

  const field = 'mt-1 w-full border border-linea-control rounded px-3 py-2 text-sm'
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-velo/30" onClick={onClose} />
      <div className="relative bg-tarjeta rounded-xl shadow-2xl w-full max-w-md p-5 space-y-4 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-lg">Configuración de facturación</h2>
          <button onClick={onClose} className="text-texto-apagado hover:text-texto-medio text-xl leading-none">×</button>
        </div>
        {!loaded ? <p className="text-sm text-texto-apagado">Cargando…</p> : (
          <>
            <div>
              <label className="text-xs text-texto-tenue">Número inicial</label>
              <NumberInput int value={start} onValueChange={setStart} className={field} />
              <p className="text-[11px] text-texto-apagado mt-1">
                La próxima factura toma el mayor entre este número y la última emitida + 1. Próxima: <b>#{next}</b>.
                Ponelo en el número siguiente al último que se usó en Excel.
              </p>
            </div>
            <div>
              <label className="text-xs text-texto-tenue">IVA por defecto (%)</label>
              <NumberInput value={iva} onValueChange={setIva} className={field} />
            </div>
            <div>
              <div className="text-xs text-texto-tenue">Calibración de impresora — toda la hoja (mm)</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-texto-apagado">Horizontal (+ = derecha)</label>
                  <NumberInput value={ox} onValueChange={setOx} emptyValue={0} signed className={field} />
                </div>
                <div>
                  <label className="text-[11px] text-texto-apagado">Vertical (+ = abajo)</label>
                  <NumberInput value={oy} onValueChange={setOy} emptyValue={0} signed className={field} />
                </div>
              </div>
              <div className="text-xs text-texto-tenue mt-3">Ajuste extra solo para la COPIA (mm)</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-texto-apagado">Horizontal (+ = derecha)</label>
                  <NumberInput value={cx} onValueChange={setCx} emptyValue={0} signed className={field} />
                </div>
                <div>
                  <label className="text-[11px] text-texto-apagado">Vertical (− = subir)</label>
                  <NumberInput value={cy} onValueChange={setCy} emptyValue={0} signed className={field} />
                </div>
              </div>
              <p className="text-[11px] text-texto-apagado mt-1">
                Primero cuadrá el original con “toda la hoja”; después, si la copia sale corrida, movela solo a ella acá
                (ej.: sale 5 mm más abajo → Vertical −5).
              </p>
              <p className="text-[11px] text-texto-apagado mt-1">
                Imprimí la <a href="/factura/prueba" target="_blank" rel="noreferrer" className="underline">hoja de prueba</a> en
                papel blanco y ponela al trasluz sobre una impresa desde Excel. Si está corrida, medí la diferencia en mm y cargala acá.
              </p>
            </div>
            <div className="border-t border-linea pt-3">
              <div className="text-xs text-texto-tenue">Membrete de la hoja (solo se ve en pantalla, nunca se imprime)</div>
              <p className="text-[11px] text-texto-apagado mt-1">
                Sube un escaneo de una hoja preimpresa <b>en blanco</b> (completa: original y copia, derecha, JPG o PNG).
                La vista previa la muestra de fondo para ver cómo va a quedar la factura. Si cambia el formato, sube la nueva.
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <label className={`btn-secondary text-xs cursor-pointer ${subiendo ? 'opacity-50 pointer-events-none' : ''}`}>
                  {subiendo ? 'Subiendo…' : membrete ? 'Cambiar imagen' : 'Subir imagen'}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
                    onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) subirMembrete(f) }} />
                </label>
                {membrete && <>
                  <a href="/factura/prueba" target="_blank" rel="noreferrer" className="btn-secondary text-xs">Ver en la hoja de prueba</a>
                  <button onClick={quitarMembrete} className="text-xs text-texto-tenue hover:text-problema-texto-suave underline">Quitar</button>
                </>}
              </div>
              {membrete && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-texto-apagado">Transparencia ({Math.round(mOp * 100)} %)</label>
                    <input type="range" min={0.1} max={1} step={0.05} value={mOp} onChange={e => setMOp(Number(e.target.value))} className="w-full" />
                  </div>
                  <div>
                    <label className="text-[11px] text-texto-apagado">Tamaño (% del ancho A4)</label>
                    <NumberInput value={mEsc} onValueChange={setMEsc} emptyValue={100} className={field} />
                  </div>
                  <div>
                    <label className="text-[11px] text-texto-apagado">Mover horizontal mm (+ = derecha)</label>
                    <NumberInput value={mX} onValueChange={setMX} emptyValue={0} signed className={field} />
                  </div>
                  <div>
                    <label className="text-[11px] text-texto-apagado">Mover vertical mm (+ = abajo)</label>
                    <NumberInput value={mY} onValueChange={setMY} emptyValue={0} signed className={field} />
                  </div>
                  <p className="col-span-2 text-[11px] text-texto-apagado">
                    Si el membrete no calza con las casillas, ajústalo aquí y toca Guardar. Esto no mueve lo que se imprime
                    (eso es la calibración de arriba).
                  </p>
                </div>
              )}
            </div>
            <div className="flex items-center justify-end gap-2">
              {msg && <span className="text-xs text-texto-tenue mr-auto">{msg}</span>}
              <button onClick={onClose} className="btn-secondary text-sm">Cerrar</button>
              <button onClick={save} disabled={busy} className="btn-primary text-sm">Guardar</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
