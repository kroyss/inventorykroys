'use client'
// Imprimir etiquetas de producto (18-10): elegir productos y copias, tamaño del rollo, y bajar UN PDF
// con una página por etiqueta (lib/etiquetasProducto.ts). Desde Inventario: todos los que tienen stock,
// o uno solo desde su fila.
import { useEffect, useMemo, useState } from 'react'
import type { InventoryItem } from '@/lib/types'
import { TAMANOS, type TamanoEtiqueta } from '@/lib/etiquetasTamanos'

const CLAVE_TAMANO = 'etiquetas_tamano'

interface Ajuste { ancho: number; alto: number; x: number; y: number }
const num = (v: string) => Number(v.replace(',', '.'))

export default function EtiquetasModal({ items, soloId, onCerrar }: {
  items: InventoryItem[]
  /** Abierta desde la fila de un producto: arranca con solo ese marcado. */
  soloId?: number | null
  onCerrar: () => void
}) {
  const activos = useMemo(() => items.filter(i => i.is_active).sort((a, b) => a.code.localeCompare(b.code)), [items])
  const [copias, setCopias] = useState<Record<number, number>>(() => {
    const ini: Record<number, number> = {}
    for (const i of activos) if (soloId ? i.product_id === soloId : i.quantity > 0) ini[i.product_id] = 1
    return ini
  })
  const [tamano, setTamano] = useState<TamanoEtiqueta>('50x25')
  const [buscar, setBuscar] = useState('')
  const [generando, setGenerando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Ajuste de la impresora (por empresa y tamaño): página que espera el driver y dónde cae la etiqueta.
  const [ajustes, setAjustes] = useState<Partial<Record<TamanoEtiqueta, Ajuste>>>({})
  const [verAjuste, setVerAjuste] = useState(false)
  const [borrador, setBorrador] = useState({ ancho: '', alto: '', x: '', y: '' })
  const [guardandoAjuste, setGuardandoAjuste] = useState(false)
  useEffect(() => {
    fetch('/api/inventory/etiquetas-ajuste').then(r => (r.ok ? r.json() : {})).then(setAjustes).catch(() => {})
  }, [])
  const ajuste = ajustes[tamano] ?? null
  useEffect(() => {
    const t = TAMANOS[tamano], a = ajustes[tamano]
    setBorrador({ ancho: String(a?.ancho ?? t.ancho), alto: String(a?.alto ?? t.alto), x: String(a?.x ?? 0), y: String(a?.y ?? 0) })
  }, [tamano, ajustes])
  const guardarAjuste = async (sinAjuste = false) => {
    const nuevo = sinAjuste ? null : { ancho: num(borrador.ancho), alto: num(borrador.alto), x: num(borrador.x) || 0, y: num(borrador.y) || 0 }
    if (nuevo && (!(nuevo.ancho > 0) || !(nuevo.alto > 0))) { setError('Ancho y alto de la página deben ser números'); return }
    setGuardandoAjuste(true); setError(null)
    const r = await fetch('/api/inventory/etiquetas-ajuste', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tamano, ajuste: nuevo }),
    }).catch(() => null)
    setGuardandoAjuste(false)
    const d = r ? await r.json().catch(() => null) : null
    if (!r?.ok) { setError(d?.error ?? 'No se pudo guardar el ajuste'); return }
    setAjustes(d ?? {})
    setVerAjuste(false)
  }

  useEffect(() => {
    try { const t = localStorage.getItem(CLAVE_TAMANO); if (t === '50x25' || t === '57x32') setTamano(t) } catch { /* sin almacenamiento */ }
  }, [])
  const elegirTamano = (t: TamanoEtiqueta) => {
    setTamano(t)
    try { localStorage.setItem(CLAVE_TAMANO, t) } catch { /* sin almacenamiento */ }
  }

  const q = buscar.trim().toLowerCase()
  const visibles = q ? activos.filter(i => i.code.toLowerCase().includes(q) || i.name.toLowerCase().includes(q)) : activos
  const marcados = activos.filter(i => copias[i.product_id] > 0)
  const total = marcados.reduce((s, i) => s + copias[i.product_id], 0)

  const marcar = (id: number, n: number) => setCopias(c => {
    const nuevo = { ...c }
    if (n > 0) nuevo[id] = Math.min(999, Math.round(n)); else delete nuevo[id]
    return nuevo
  })
  const marcarTodos = (lista: InventoryItem[], n: number) => setCopias(c => {
    const nuevo = { ...c }
    for (const i of lista) { if (n > 0) nuevo[i.product_id] = n; else delete nuevo[i.product_id] }
    return nuevo
  })

  const descargar = async () => {
    if (!total) return
    setGenerando(true); setError(null)
    try {
      // pdf-lib solo se carga al imprimir (no pesa en la pantalla de Inventario).
      const { pdfEtiquetas, descargarPdf } = await import('@/lib/etiquetasProducto')
      const bytes = await pdfEtiquetas(marcados.map(i => ({ code: i.code, name: i.name, copias: copias[i.product_id] })), tamano, ajuste)
      const hoy = new Date().toLocaleDateString('en-CA')
      descargarPdf(bytes, marcados.length === 1 ? `etiqueta-${marcados[0].code}-${tamano}.pdf` : `etiquetas-${total}-${tamano}-${hoy}.pdf`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo generar el PDF')
    } finally {
      setGenerando(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-velo/40" onClick={onCerrar} />
      <div className="relative flex h-full w-full max-w-2xl flex-col bg-tarjeta shadow-2xl sm:h-[90vh] sm:rounded-xl">
        <div className="flex items-start justify-between gap-3 border-b border-linea px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold">🏷 Imprimir etiquetas</h2>
            <p className="text-xs text-texto-tenue">Código, nombre de inventario y código de barras. Un PDF con una página por etiqueta, ya a la medida del rollo.</p>
          </div>
          <button onClick={onCerrar} className="text-xl leading-none text-texto-apagado hover:text-texto-medio">×</button>
        </div>

        <div className="space-y-3 border-b border-linea px-5 py-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-texto-tenue">Tamaño del rollo:</span>
            {(Object.keys(TAMANOS) as TamanoEtiqueta[]).map(t => (
              <button key={t} onClick={() => elegirTamano(t)}
                className={`rounded-full border px-3 py-1 text-xs ${tamano === t ? 'border-principal bg-principal text-sobre-principal' : 'border-linea-control text-texto-medio'}`}>
                {TAMANOS[t].nombre}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input type="search" value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar por código o nombre…"
              className="min-w-0 flex-1 rounded-lg border border-linea-control px-3 py-1.5 text-sm" />
            <button onClick={() => marcarTodos(activos.filter(i => i.quantity > 0), 1)} className="btn-secondary text-xs">Todos con stock</button>
            <button onClick={() => marcarTodos(visibles, 1)} className="btn-secondary text-xs">{q ? 'Marcar los buscados' : 'Todos'}</button>
            <button onClick={() => setCopias({})} className="text-xs text-texto-tenue underline hover:text-texto">Ninguno</button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-suave text-xs text-texto-tenue">
              <tr>
                <th className="w-8 px-3 py-2" />
                <th className="px-2 py-2 text-left">Código</th>
                <th className="px-2 py-2 text-left">Nombre</th>
                <th className="px-2 py-2 text-right">Stock</th>
                <th className="w-24 px-3 py-2 text-right">Etiquetas</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map(i => {
                const n = copias[i.product_id] ?? 0
                return (
                  <tr key={i.product_id} className={`border-t border-linea-suave ${n ? 'bg-marca-fondo/40' : ''}`}>
                    <td className="px-3 py-1.5">
                      <input type="checkbox" checked={n > 0} onChange={e => marcar(i.product_id, e.target.checked ? 1 : 0)} className="h-4 w-4" />
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 font-mono text-xs text-texto-suave">{i.code}</td>
                    <td className="px-2 py-1.5 text-texto-fuerte">{i.name}</td>
                    <td className="px-2 py-1.5 text-right text-texto-tenue num">{i.quantity}</td>
                    <td className="px-3 py-1.5 text-right">
                      <input type="number" min={0} max={999} value={n || ''} placeholder="0"
                        onChange={e => marcar(i.product_id, Number(e.target.value) || 0)}
                        className="w-16 rounded border border-linea-control px-2 py-1 text-right text-sm" />
                    </td>
                  </tr>
                )
              })}
              {!visibles.length && <tr><td colSpan={5} className="px-3 py-8 text-center text-texto-apagado">Sin resultados</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="space-y-2 border-t border-linea bg-suave px-5 py-3">
          {error && <p className="text-sm text-problema-texto-suave">{error}</p>}
          <p className="text-[11px] text-texto-tenue">
            Al imprimir el PDF: <b>Escala 100 %</b> (no “Ajustar”) y <b>márgenes: ninguno</b>.
            Página del PDF: <b>{ajuste ? `${ajuste.ancho} × ${ajuste.alto} mm` : TAMANOS[tamano].nombre}</b>
            {ajuste && (ajuste.x || ajuste.y) ? <> · etiqueta movida {ajuste.x} mm → / {ajuste.y} mm ↓</> : null}.
            {' '}<button onClick={() => setVerAjuste(v => !v)} className="underline hover:text-texto">Ajuste de la impresora</button>
          </p>
          {verAjuste && (
            <div className="rounded-lg border border-linea bg-tarjeta p-3 space-y-2">
              <p className="text-[11px] text-texto-tenue">
                Si la impresora no detecta bien la etiqueta o sale corrida, pon aquí el tamaño de papel que tiene configurado y
                cuánto mover la etiqueta (mm). Se guarda para toda la empresa, para el rollo de {TAMANOS[tamano].nombre}.
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {([['ancho', 'Ancho de página'], ['alto', 'Alto de página'], ['x', 'Mover → (mm)'], ['y', 'Mover ↓ (mm)']] as const).map(([k, l]) => (
                  <label key={k} className="text-[11px] text-texto-tenue">{l}
                    <input value={borrador[k]} inputMode="decimal" onChange={e => setBorrador(b => ({ ...b, [k]: e.target.value }))}
                      className="mt-0.5 w-full rounded border border-linea-control px-2 py-1 text-sm" />
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                {ajuste && <button onClick={() => guardarAjuste(true)} disabled={guardandoAjuste} className="text-xs text-texto-tenue underline">Quitar ajuste</button>}
                <button onClick={() => guardarAjuste()} disabled={guardandoAjuste} className="btn-primary text-xs">{guardandoAjuste ? 'Guardando…' : 'Guardar ajuste'}</button>
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-texto-medio">
              <b className="num">{marcados.length}</b> {marcados.length === 1 ? 'producto' : 'productos'} · <b className="num">{total}</b> {total === 1 ? 'etiqueta' : 'etiquetas'}
            </span>
            <div className="flex gap-2">
              <button onClick={onCerrar} className="btn-secondary text-sm">Cerrar</button>
              <button onClick={descargar} disabled={!total || generando} className="btn-primary text-sm">
                {generando ? 'Generando…' : 'Descargar PDF'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
