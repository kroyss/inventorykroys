'use client'
import { useEffect, useState, useMemo } from 'react'
import HistorialTasas from '@/components/tasas/HistorialTasas'
import { KPICard, money } from '@/components/ui'
import { calcSpreadAndDiscount } from '@/lib/rateUtils'
import { parseLocalDate } from '@/lib/tz'
import { parseShippingTable, tierFor, TABLA_ZOOM } from '@/lib/mlShipping'
import MlBreakdown from '@/components/productos/MlBreakdown'
import BonusSettings from '@/components/tasas/BonusSettings'
import NegocioSettings from '@/components/tasas/NegocioSettings'

interface Rate {
  id?: number
  official_rate: number
  parallel_rate: number
  spread_percentage: number
  recommended_discount: number
  excess_percentage: number
  rate_date: string | null
  source: string
}

// Fila editable de la tabla de MercadoEnvíos: peso máx → precio mínimo de ZOOM y de TEALCA (19-10: cada
// transportista tiene el suyo; antes era una sola columna = TEALCA).
interface FilaEnvio { maxKg: number; zoom: number; tealca: number }
function ShipRowInputs({ row, onChange, onRemove, soloLectura }: {
  row: FilaEnvio
  soloLectura?: boolean
  onChange: (field: keyof FilaEnvio, val: number) => void
  onRemove: () => void
}) {
  return (
    <>
      <input type="number" step="0.001" min="0" value={row.maxKg === 0 ? '' : row.maxKg}
        onChange={e => onChange('maxKg', Number(e.target.value))} placeholder="0.5" disabled={soloLectura}
        className="border border-linea-control rounded px-2 py-1 text-sm disabled:bg-suave disabled:text-texto-medio" />
      <input type="number" step="0.01" min="0" value={row.zoom === 0 ? '' : row.zoom}
        onChange={e => onChange('zoom', Number(e.target.value))} placeholder="3" disabled={soloLectura}
        className="border border-linea-control rounded px-2 py-1 text-sm disabled:bg-suave disabled:text-texto-medio" />
      <input type="number" step="0.01" min="0" value={row.tealca === 0 ? '' : row.tealca}
        onChange={e => onChange('tealca', Number(e.target.value))} placeholder="3" disabled={soloLectura}
        className="border border-linea-control rounded px-2 py-1 text-sm disabled:bg-suave disabled:text-texto-medio" />
      {soloLectura ? <span /> : <button onClick={onRemove} title="Quitar rango"
        className="text-texto-minimo hover:text-problema-texto-suave px-1 text-sm">✕</button>}
    </>
  )
}

// descuento / finanzas: módulos (lib/modulos.ts). Sin Descuento ML no se ven el descuento global, el
// recomendado ni la tabla de MercadoEnvíos (queda el exceso); sin Finanzas, su factor de tránsito.
export default function TasasClient({ bonos, puedeTasas, descuento, finanzas, categorias = true }: {
  bonos: boolean; puedeTasas: boolean; descuento: boolean; finanzas: boolean
  categorias?: boolean   // módulo precios_categorias: sin él (Inventario simple) no hay exceso que configurar
}) {
  const [latest,   setLatest]   = useState<Rate | null>(null)
  const [history,  setHistory]  = useState<Rate[]>([])
  const [official, setOfficial] = useState('')
  const [parallel, setParallel] = useState('')
  const [excess,   setExcess]   = useState('')
  const [simUsd,   setSimUsd]   = useState('100')
  // Parámetros de costos de ML Venezuela (editables; simples vs CO)
  const [simCost,    setSimCost]    = useState('')      // costo USD para ver ganancia
  const [veComision, setVeComision] = useState('12')    // % comisión ML
  const [veEnvio,    setVeEnvio]     = useState('0.65')  // $ envío por venta
  const [veUmbral,   setVeUmbral]    = useState('5')     // envío gratis aplica desde $5
  const [veDescuento, setVeDescuento] = useState('')     // descuento manual GLOBAL (vacío = usa el recomendado)
  const [shipRows, setShipRows] = useState<FilaEnvio[]>([]) // tabla MercadoEnvíos peso → mínimo ZOOM y TEALCA
  const [shipOpen, setShipOpen] = useState(false)          // modal de edición de la tabla
  const [transitoFactor, setTransitoFactor] = useState('1.4') // Finanzas: factor venta mercancía en tránsito
  const [busy,     setBusy]     = useState(false)
  const [error,    setError]    = useState<string | null>(null)
  const [okMsg,    setOkMsg]    = useState<string | null>(null)
  const [manualOpen, setManualOpen] = useState(false)  // edición manual bloqueada por defecto

  const loadAll = async () => {
    const [l, h, s] = await Promise.all([
      fetch('/api/rates/latest').then(r => r.json()),
      fetch('/api/rates/history?limit=30').then(r => r.json()),
      fetch('/api/settings').then(r => r.json()).catch(() => ({})),
    ])
    setLatest(l)
    setHistory(Array.isArray(h) ? h : [])
    setExcess(String(l.excess_percentage ?? 100))
    if (s && typeof s === 'object') {
      if (s.ml_comision) setVeComision(String(s.ml_comision))
      if (s.ml_envio)    setVeEnvio(String(s.ml_envio))
      if (s.ml_umbral)   setVeUmbral(String(s.ml_umbral))
      if (s.ml_descuento != null && s.ml_descuento !== '') setVeDescuento(String(s.ml_descuento))
      if (s.transito_sale_factor) setTransitoFactor(String(s.transito_sale_factor))
      // TEALCA = la tabla de siempre (sus rangos de peso mandan); ZOOM, su precio para cada rango.
      const tealca = parseShippingTable(s.ml_shipping_table)
      const zoom = parseShippingTable(s.ml_shipping_table_zoom, TABLA_ZOOM)
      setShipRows(tealca.map(t => ({ maxKg: t.maxKg, tealca: t.minPrice, zoom: tierFor(t.maxKg, zoom)?.minPrice ?? t.minPrice })))
    }
  }
  useEffect(() => { loadAll() }, [])

  const saveSettings = async () => {
    setBusy(true); setError(null); setOkMsg(null)
    const res = await fetch('/api/settings', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ml_comision: veComision, ml_envio: veEnvio, ml_umbral: veUmbral }),
    })
    setBusy(false)
    if (!res.ok) { setError((await res.json()).error ?? 'Error al guardar'); return }
    setOkMsg('Parámetros guardados'); setTimeout(() => setOkMsg(null), 2500)
  }

  const saveTransitoFactor = async () => {
    const f = parseFloat(transitoFactor)
    if (isNaN(f) || f < 1) { setError('El factor debe ser ≥ 1 (ej. 1.4 = +40%)'); return }
    setBusy(true); setError(null); setOkMsg(null)
    const res = await fetch('/api/settings', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transito_sale_factor: transitoFactor }),
    })
    setBusy(false)
    if (!res.ok) { setError((await res.json()).error ?? 'Error al guardar'); return }
    setOkMsg('Factor de tránsito guardado'); setTimeout(() => setOkMsg(null), 2500)
  }

  // ── freshness ──
  const freshness = useMemo(() => {
    if (!latest?.rate_date) return null
    const rd = parseLocalDate(latest.rate_date)
    const today = new Date(); today.setHours(0, 0, 0, 0)
    const days = Math.round((today.getTime() - rd.getTime()) / 86400000)
    return { days, stale: days >= 1 }
  }, [latest])

  // ── live preview of excess change ──
  const excessPreview = useMemo(() => {
    if (!latest) return null
    const ex = parseFloat(excess)
    if (isNaN(ex)) return null
    return calcSpreadAndDiscount(latest.official_rate, latest.parallel_rate, ex)
  }, [excess, latest])


  const saveManual = async () => {
    setBusy(true); setError(null); setOkMsg(null)
    const res = await fetch('/api/rates/manual', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ official_rate: parseFloat(official), parallel_rate: parseFloat(parallel) }),
    })
    setBusy(false)
    if (!res.ok) { setError((await res.json()).error ?? 'Error'); return }
    setOfficial(''); setParallel(''); setOkMsg('Tasa guardada'); setTimeout(() => setOkMsg(null), 2500)
    loadAll()
  }

  const fetchBcv = async () => {
    setBusy(true); setError(null); setOkMsg(null)
    const res = await fetch('/api/rates/fetch-bcv')
    setBusy(false)
    if (!res.ok) { setError((await res.json()).error ?? 'Error obteniendo tasa BCV'); return }
    setOkMsg('Tasa actualizada desde BCV'); setTimeout(() => setOkMsg(null), 2500)
    loadAll()
  }

  const saveExcess = async () => {
    setBusy(true); setError(null); setOkMsg(null)
    const res = await fetch('/api/rates/excess-percentage', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ excess_percentage: parseFloat(excess) }),
    })
    setBusy(false)
    if (!res.ok) { setError((await res.json()).error ?? 'Error'); return }
    setOkMsg('% exceso actualizado'); setTimeout(() => setOkMsg(null), 2500)
    loadAll()
  }

  // Descuento manual GLOBAL: se aplica a TODOS los productos VE. Vacío = usa el recomendado.
  const saveDescuento = async () => {
    const d = veDescuento.trim() === '' ? '' : parseFloat(veDescuento)
    if (d !== '' && (isNaN(d as number) || (d as number) < 0 || (d as number) > 99)) {
      setError('El descuento debe estar entre 0 y 99 (o vacío para usar el recomendado)'); return
    }
    setBusy(true); setError(null); setOkMsg(null)
    const res = await fetch('/api/settings', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ml_descuento: String(d) }),
    })
    setBusy(false)
    if (!res.ok) { setError((await res.json()).error ?? 'Error al guardar'); return }
    setOkMsg(d === '' ? 'Descuento manual quitado (usa el recomendado)' : 'Descuento manual actualizado')
    setTimeout(() => setOkMsg(null), 2500)
  }

  // Tabla MercadoEnvíos (peso→precio mínimo para envío gratis) — VE
  const saveShipTable = async () => {
    const clean = shipRows
      .map(r => ({ maxKg: Number(r.maxKg), zoom: Number(r.zoom), tealca: Number(r.tealca) }))
      .filter(r => r.maxKg > 0 && r.zoom >= 0 && r.tealca >= 0)
      .sort((a, b) => a.maxKg - b.maxKg)
    if (clean.length === 0) { setError('La tabla debe tener al menos un rango válido'); return }
    setBusy(true); setError(null); setOkMsg(null)
    const res = await fetch('/api/settings', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ml_shipping_table: JSON.stringify(clean.map(r => ({ maxKg: r.maxKg, minPrice: r.tealca }))),
        ml_shipping_table_zoom: JSON.stringify(clean.map(r => ({ maxKg: r.maxKg, minPrice: r.zoom }))),
      }),
    })
    setBusy(false)
    if (!res.ok) { setError((await res.json()).error ?? 'Error al guardar'); return }
    setShipRows(clean)
    setOkMsg('Tabla de MercadoEnvíos guardada'); setTimeout(() => setOkMsg(null), 2500)
  }

  if (!latest) return <div className="p-8 text-texto-tenue">Cargando…</div>


  return (
    <div className="space-y-4">
      {error && <div className="bg-problema-fondo border border-problema-linea text-problema-texto px-4 py-2 rounded">{error}</div>}
      {okMsg && <div className="bg-listo-fondo border border-listo-linea text-listo-texto px-4 py-2 rounded">{okMsg}</div>}

      {/* KPI header */}
      <div className={`grid grid-cols-2 gap-3 ${descuento ? 'md:grid-cols-4' : 'md:grid-cols-3'}`}>
        <KPICard label="Oficial"  value={`Bs ${money(latest.official_rate)}`} />
        <KPICard label="Paralelo" value={`Bs ${money(latest.parallel_rate)}`} />
        <KPICard label="Diferencial"   value={`${latest.spread_percentage}%`} accent="text-atencion-texto-suave" />
        {descuento && <KPICard label="Descuento recom." value={`${latest.recommended_discount}%`} accent="text-texto-fuerte" />}
      </div>

      {/* Barra superior (una sola línea): estado+TASA │ edición manual │ tabla envíos │ exceso │ descuento */}
      <div className="flex items-end gap-3 bg-tarjeta rounded-xl border border-linea shadow-sm px-5 py-3 overflow-x-auto">
        {/* Estado de la tasa + Actualizar TASA */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="text-sm">
            <div className="text-[11px] text-texto-apagado">Última actualización</div>
            {latest.rate_date ? (
              <div className="flex items-center gap-2">
                <span className="font-medium">{parseLocalDate(latest.rate_date).toLocaleDateString('es-VE')}</span>
                {freshness && (
                  <span className={`px-2 py-0.5 rounded-full text-xs ${freshness.stale ? 'bg-atencion-fondo-fuerte text-atencion-texto' : 'bg-listo-fondo-fuerte text-listo-texto'}`}>
                    {freshness.days === 0 ? 'Hoy' : freshness.days === 1 ? 'hace 1 día' : `hace ${freshness.days} días`}
                    {freshness.stale ? ' · desact.' : ''}
                  </span>
                )}
              </div>
            ) : <span className="text-texto-apagado">Sin fecha</span>}
          </div>
          {puedeTasas && (
            <button onClick={fetchBcv} disabled={busy} className="btn-primary text-sm whitespace-nowrap">
              {busy ? 'Cargando…' : 'Actualizar TASA'}
            </button>
          )}
        </div>

        {/* Edición manual (bloqueada por defecto, poco usada; solo el dueño de la plataforma) */}
        {puedeTasas && <div className="border-l border-linea pl-3 shrink-0">
          <button type="button" onClick={() => setManualOpen(o => !o)}
            className="text-[11px] text-texto-tenue hover:text-texto flex items-center gap-1 mb-1">
            <span>{manualOpen ? '🔓' : '🔒'}</span> Edición manual
          </button>
          <div className="flex items-end gap-1.5">
            <input type="number" step="0.01" value={official} onChange={e => setOfficial(e.target.value)} disabled={!manualOpen}
              title="Tasa oficial" placeholder="Oficial"
              className="w-16 border border-linea-control rounded px-2 py-1.5 text-sm disabled:bg-relleno disabled:text-texto-apagado disabled:cursor-not-allowed" />
            <input type="number" step="0.01" value={parallel} onChange={e => setParallel(e.target.value)} disabled={!manualOpen}
              title="Tasa paralela" placeholder="Paralela"
              className="w-16 border border-linea-control rounded px-2 py-1.5 text-sm disabled:bg-relleno disabled:text-texto-apagado disabled:cursor-not-allowed" />
            <button onClick={saveManual} disabled={!manualOpen || busy || !official || !parallel}
              className="text-xs px-3 py-1.5 rounded-lg bg-principal text-sobre-principal font-medium hover:bg-principal-hover disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap">Guardar</button>
          </div>
        </div>}

        {/* Tabla MercadoEnvíos (abre modal de edición) */}
        {descuento && <div className="border-l border-linea pl-3 self-center shrink-0">
          <button type="button" onClick={() => setShipOpen(true)}
            title={puedeTasas ? 'Editar la tabla de envío gratis por peso de MercadoLibre (global, para todas las empresas)' : 'Ver la tabla de envío gratis por peso de MercadoLibre'}
            className="text-sm px-3 py-1.5 rounded-lg border border-linea-control text-texto-medio font-medium hover:bg-relleno whitespace-nowrap">
            📦 Tabla MercadoEnvíos
          </button>
        </div>}

        {/* Config Exceso ML */}
        {categorias && <div className="border-l border-linea pl-3 shrink-0">
          <label className="text-[11px] text-texto-tenue block mb-1 whitespace-nowrap"
            title={descuento ? 'Margen del precio publicado sobre el base. Afecta el descuento recomendado.'
              : 'Cuánto subes el precio publicado sobre lo que quieres recibir, para cubrir el diferencial: MercadoLibre te paga en bolívares a tasa oficial y tú los cambias al paralelo.'}>Exceso ML</label>
          <div className="flex items-end gap-1.5">
            <input type="number" step="0.1" min={0} max={500} value={excess} onChange={e => setExcess(e.target.value)}
              className="w-16 border border-linea-control rounded px-2 py-1.5 text-sm" />
            <button onClick={saveExcess} disabled={busy}
              className="text-xs px-2.5 py-1.5 rounded-lg border border-linea-control text-texto-medio font-medium hover:bg-relleno disabled:opacity-50 whitespace-nowrap">OK</button>
            {descuento && excessPreview && (
              <div className="text-sm leading-tight">
                <div className="text-[10px] text-texto-tenue">Desc.</div>
                <div className={`font-bold ${Math.abs(excessPreview.recommended_discount - latest.recommended_discount) > 0.01 ? 'text-info-texto-suave' : 'text-texto-fuerte'}`}>
                  {excessPreview.recommended_discount}%
                </div>
              </div>
            )}
          </div>
        </div>}

        {/* Config Descuento ML (manual GLOBAL) — se aplica a TODOS los productos */}
        {descuento && <div className="border-l border-linea pl-3 shrink-0">
          <label className="text-[11px] text-texto-tenue block mb-1 whitespace-nowrap" title="Descuento general aplicado a TODOS los productos. Si lo dejás vacío, se usa el recomendado.">Descuento ML</label>
          <div className="flex items-end gap-1.5">
            <input type="number" step="0.1" min={0} max={99} value={veDescuento} onChange={e => setVeDescuento(e.target.value)}
              placeholder={`${latest.recommended_discount}`}
              className="w-16 border border-linea-control rounded px-2 py-1.5 text-sm" />
            <button onClick={saveDescuento} disabled={busy}
              className="text-xs px-2.5 py-1.5 rounded-lg border border-linea-control text-texto-medio font-medium hover:bg-relleno disabled:opacity-50 whitespace-nowrap">OK</button>
            <div className="text-sm leading-tight">
              <div className="text-[10px] text-texto-tenue">Rec.</div>
              <div className="font-bold text-info-texto-suave">{latest.recommended_discount}%</div>
            </div>
          </div>
        </div>}
      </div>

      {/* Tabla MercadoEnvíos — modal (se abre solo al hacer clic en el botón de la barra) */}
      {shipOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setShipOpen(false)}>
          <div className="absolute inset-0 bg-velo/30" />
          <div className="relative bg-tarjeta rounded-xl border border-linea shadow-2xl p-5 w-full max-w-md max-h-[92vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-1">
              <h2 className="font-semibold">📦 Tabla MercadoEnvíos</h2>
              <button onClick={() => setShipOpen(false)} className="text-texto-apagado hover:text-texto-medio text-lg">✕</button>
            </div>
            <p className="text-xs text-texto-tenue mb-3">
              Peso máximo del rango → precio mínimo (USD) para tener envío gratis con cada transportista. Se usa en todo el
              sistema (Productos, Promociones, Preguntas, Mensajes, la IA y la ficha). TEALCA también es la que usa Productos
              para el tope de descuento y el costo de envío.
            </p>
            {/* 14-11: la tabla es GLOBAL (lib/tablasEnvioGlobal.ts): la política de ML es la misma para todos los vendedores. */}
            <p className={`text-xs rounded-lg px-3 py-2 mb-3 ${puedeTasas ? 'bg-atencion-fondo text-atencion-texto-medio border border-atencion-linea' : 'bg-suave text-texto-suave border border-linea'}`}>
              {puedeTasas
                ? 'Es la misma para todas las empresas de Venezuela: lo que guardes aquí cambia para todos tus clientes.'
                : 'Es la misma para todos los vendedores de MercadoLibre Venezuela. La mantiene al día El Comerciante Digital cuando ML la cambia.'}
            </p>
            <div className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2 items-center">
              <div className="text-[11px] text-texto-tenue">Hasta (kg)</div>
              <div className="text-[11px] text-texto-tenue">ZOOM (USD)</div>
              <div className="text-[11px] text-texto-tenue">TEALCA (USD)</div>
              <div></div>
              {shipRows.map((r, i) => (
                <ShipRowInputs key={i} row={r} soloLectura={!puedeTasas}
                  onChange={(field, val) => setShipRows(rows => rows.map((x, j) => j === i ? { ...x, [field]: val } : x))}
                  onRemove={() => setShipRows(rows => rows.filter((_, j) => j !== i))} />
              ))}
            </div>
            {puedeTasas && <div className="flex items-center justify-between gap-2 mt-4">
              <button onClick={() => setShipRows(rows => [...rows, { maxKg: 0, zoom: 0, tealca: 0 }])}
                className="text-xs px-3 py-1.5 rounded-lg border border-linea-control text-texto-medio font-medium hover:bg-relleno">
                + Agregar rango
              </button>
              <button onClick={saveShipTable} disabled={busy}
                className="text-xs px-3 py-1.5 rounded-lg bg-principal text-sobre-principal font-medium hover:bg-principal-hover disabled:opacity-50">
                {busy ? 'Guardando…' : '💾 Guardar tabla'}
              </button>
            </div>}
            <a href="/productos/mercadoenvios" className="block mt-3 text-xs text-texto-medio underline underline-offset-2 hover:text-texto-fuerte">Ir a gestión de pesos →</a>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* Price simulator */}
        <div className="bg-tarjeta rounded-xl border border-linea shadow-sm p-5">
          <h2 className="font-semibold mb-1">Simulador de ganancia</h2>
          <p className="text-xs text-texto-tenue mb-3">Costo (compra + envío) + precio de venta estimado → lo que te queda y tu rentabilidad sobre costo.</p>
          <div className="flex items-end gap-3 mb-4">
            <div className="flex-1">
              <label className="text-xs text-texto-tenue">Costo (compra + envío) USD</label>
              <input type="number" step="0.01" min={0} value={simCost} onChange={e => setSimCost(e.target.value)}
                placeholder="0.00" className="mt-1 w-full border border-linea-control rounded px-3 py-2 text-sm" />
            </div>
            <div className="flex-1">
              <label className="text-xs text-texto-tenue">Precio de venta estimado USD</label>
              <input type="number" step="0.01" min={0} value={simUsd} onChange={e => setSimUsd(e.target.value)}
                className="mt-1 w-full border border-linea-control rounded px-3 py-2 text-sm" />
            </div>
          </div>

          {/* Parámetros + lo que te queda en ML Venezuela */}
          <div className="mt-1 border-t border-linea-suave pt-4">
            {(() => {
              const parametros = (
                <>
                <div className="grid grid-cols-3 gap-2 mb-3">
                  <div>
                    <label className="text-[11px] text-texto-tenue">Comisión %</label>
                    <input type="number" step="0.5" value={veComision} onChange={e => setVeComision(e.target.value)}
                      className="mt-1 w-full border border-linea-control rounded px-2 py-1.5 text-sm" />
                  </div>
                  <div>
                    <label className="text-[11px] text-texto-tenue">Envío $</label>
                    <input type="number" step="0.01" value={veEnvio} onChange={e => setVeEnvio(e.target.value)}
                      className="mt-1 w-full border border-linea-control rounded px-2 py-1.5 text-sm" />
                  </div>
                  <div>
                    <label className="text-[11px] text-texto-tenue"
                      title="Solo se usa para productos SIN peso registrado. Los que tienen peso toman el mínimo de su rango en la Tabla MercadoEnvíos.">
                      Envío gratis desde $ <span className="text-texto-apagado">(sin peso)</span>
                    </label>
                    <input type="number" step="0.5" value={veUmbral} onChange={e => setVeUmbral(e.target.value)}
                      className="mt-1 w-full border border-linea-control rounded px-2 py-1.5 text-sm" />
                  </div>
                </div>
                <div className="flex justify-end mb-3">
                  <button onClick={saveSettings} disabled={busy}
                    className="text-xs px-3 py-1.5 rounded-lg border-2 border-principal/40 font-semibold text-texto hover:bg-principal hover:text-sobre-principal hover:border-principal transition-colors disabled:opacity-60 whitespace-nowrap">
                    {busy ? 'Guardando…' : '💾 Guardar parámetros'}
                  </button>
                </div>
                </>
              )
              // Inventario simple (Fundadores): los costos de ML quedan con los valores normales, cerrados.
              return categorias ? (
                <>
                  <p className="text-sm font-semibold text-texto-medio mb-2">Costos de ML Venezuela</p>
                  {parametros}
                </>
              ) : (
                <details className="mb-3 rounded-lg border border-linea px-3 py-2 [&[open]]:pb-0">
                  <summary className="cursor-pointer select-none text-xs text-texto-tenue hover:text-texto">
                    Ajustar costos de ML (avanzado) · comisión {veComision}% · envío ${veEnvio}
                  </summary>
                  <div className="mt-3">{parametros}</div>
                </details>
              )
            })()}
            <MlBreakdown
              country="VE"
              totalCost={parseFloat(simCost) || 0}
              ml={{ ml_comision: veComision, ml_envio: veEnvio, ml_umbral: veUmbral }}
              finalPriceUsd={parseFloat(simUsd) || 0}
              veRate={latest ? { official: latest.official_rate, parallel: latest.parallel_rate } : null}
              priceBs={(parseFloat(simUsd) || 0) * (latest?.official_rate ?? 0)}
            />
            <div className="mt-3 text-[11px] text-texto-tenue bg-suave rounded-lg p-3 leading-relaxed">
              <b>Cómo se calcula:</b> ML descuenta la comisión ({veComision}%) sobre el precio en bolívares; lo que queda se cambia a <b>dólar paralelo</b> (por eso se multiplica sobre "lo que recibes"). El <b>envío</b> (${veEnvio}) es gratis solo desde <b>${veUmbral}</b>: si el precio es menor, el cliente debe juntar varias unidades hasta llegar a ${veUmbral}, así que el costo de envío se reparte → <b>envío = ${veEnvio} × (precio / {veUmbral})</b>. Ej: precio $2 → envío ≈ ${money((parseFloat(veEnvio) || 0) * 2 / (parseFloat(veUmbral) || 5))}.
            </div>
          </div>

          {/* Finanzas: factor de venta de la mercancía en tránsito (global) */}
          {finanzas && <div className="mt-1 border-t border-linea-suave pt-4">
            <p className="text-sm font-semibold text-texto-medio mb-1">Finanzas · Mercancía en tránsito</p>
            <p className="text-[11px] text-texto-tenue mb-2">
              Factor con el que se estima el <b>valor de venta</b> de la mercancía pagada que aún no recibes,
              en el <b>Capital a venta · potencial</b> de Finanzas. Ej: <b>1.4</b> = +40%. Es global (VE + CO).
            </p>
            <div className="flex items-end gap-2">
              <div className="w-40">
                <label className="text-[11px] text-texto-tenue">Factor (× costo)</label>
                <input type="number" step="0.05" min="1" value={transitoFactor} onChange={e => setTransitoFactor(e.target.value)}
                  className="mt-1 w-full border border-linea-control rounded px-2 py-1.5 text-sm" />
              </div>
              <button onClick={saveTransitoFactor} disabled={busy}
                className="text-xs px-3 py-1.5 rounded-lg border-2 border-principal/40 font-semibold text-texto hover:bg-principal hover:text-sobre-principal hover:border-principal transition-colors disabled:opacity-60 whitespace-nowrap">
                {busy ? 'Guardando…' : '💾 Guardar'}
              </button>
            </div>
          </div>}

          <NegocioSettings conDespachos={false} />
        </div>

        {/* Columna derecha: historial corto (los últimos días; el resto en una ventana) */}
        <div className="flex flex-col gap-4">
        {/* History — compacto, scroll, últimos 30 días (solo referencia) */}
        <HistorialTasas filas={history} tabla={filas => (
            <table className="w-full text-sm">
              <thead className="bg-suave text-texto-tenue text-xs sticky top-0 z-10">
                <tr>
                  <th className="px-2 sm:px-4 py-2 whitespace-nowrap text-left">Fecha</th>
                  <th className="px-2 sm:px-4 py-2 whitespace-nowrap text-right">Oficial</th>
                  <th className="px-2 sm:px-4 py-2 whitespace-nowrap text-right">Paralelo</th>
                  <th className="px-2 sm:px-4 py-2 whitespace-nowrap text-right">Diferencial</th>
                  {descuento && <th className="px-2 sm:px-4 py-2 whitespace-nowrap text-right">Descuento</th>}
                  <th className="px-2 sm:px-4 py-2 whitespace-nowrap text-center">Fuente</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((r, i) => (
                  <tr key={r.id} className={`border-t border-linea-tenue hover:bg-suave ${i % 2 ? 'bg-suave/40' : ''}`}>
                    <td className="px-2 sm:px-4 py-2 whitespace-nowrap">{r.rate_date ? parseLocalDate(r.rate_date).toLocaleDateString('es-VE') : ''}</td>
                    <td className="px-2 sm:px-4 py-2 whitespace-nowrap text-right">Bs {money(r.official_rate)}</td>
                    <td className="px-2 sm:px-4 py-2 whitespace-nowrap text-right">Bs {money(r.parallel_rate)}</td>
                    <td className="px-2 sm:px-4 py-2 whitespace-nowrap text-right">{r.spread_percentage}%</td>
                    {descuento && <td className="px-2 sm:px-4 py-2 whitespace-nowrap text-right">{r.recommended_discount}%</td>}
                    <td className="px-2 sm:px-4 py-2 whitespace-nowrap text-center text-xs">
                      <span className={`px-2 py-0.5 rounded ${r.source === 'api' ? 'bg-listo-fondo-fuerte text-listo-texto' : 'bg-info-fondo-fuerte text-info-texto'}`}>{r.source}</span>
                    </td>
                  </tr>
                ))}
                {filas.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-6 text-center text-texto-apagado">Sin historial</td></tr>
                )}
              </tbody>
            </table>
        )} />
        {/* Bonos por ventas del mes (19-10: debajo del historial, que tenía el espacio vacío) */}
        {bonos && <BonusSettings />}
        </div>
      </div>

    </div>
  )
}
