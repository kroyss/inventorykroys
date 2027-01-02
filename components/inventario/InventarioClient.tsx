'use client'
import { useState, useCallback, useEffect } from 'react'
import { FotoProducto } from '@/components/ui/FotoProducto'
import type { InventoryItem, InventoryMovement, StockStatus, UserRole, Country } from '@/lib/types'
import { Pagination, KPICard, StatusBadge } from '@/components/ui'
import Link from '@/components/ui/Link'
import EtiquetasModal from './EtiquetasModal'
import { useEscape } from '@/components/ui/useEscape'
import NumberInput from '@/components/ui/NumberInput'
import { matchTokens } from '@/lib/search'
import { useDeepLinkParam } from '@/lib/useDeepLinkParam'
import { useRefetchOnFocus } from '@/lib/useRefetchOnFocus'
import { EncabezadoInfo } from '@/components/ui/Info'
import { avisarLlegada } from '@/lib/avisoLlegada'

// ─── helpers ────────────────────────────────────────────────────────────────
function fmt(n: number) {
  return Number(n).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
// Pesos colombianos: sin decimales (ej. 140.700)
function fmtPeso(n: number) {
  return Number(n).toLocaleString('de-DE', { maximumFractionDigits: 0 })
}
function fmtDate(s: string) {
  return new Date(s).toLocaleString('es-VE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

const STATUS_LABEL: Record<StockStatus, string> = {
  OK:        'En nivel',
  BAJO:      'Stock bajo',
  SIN_STOCK: 'Sin stock',
  INACTIVO:  'Inactivo',
}

type SortKey = 'code' | 'name' | 'quantity' | 'min_stock' | 'max_stock' | 'sale_price' | 'mlprice' | 'ventas_6m' | 'status'

// En el ajuste de stock el 0 es un valor VÁLIDO (Ajuste → "nuevo total 0" deja
// el producto sin stock), así que no puede ser también el "campo vacío": se usa
// -1 como centinela de vacío para que el 0 se vea y se pueda guardar.
const EMPTY_QTY = -1

// IN/OUT necesitan una cantidad > 0; ADJUST acepta 0 (dejar el stock en cero).
const adjQtyOk = (f: { movement_type: 'IN' | 'OUT' | 'ADJUST'; quantity: number }) =>
  f.movement_type === 'ADJUST' ? f.quantity >= 0 : f.quantity > 0

interface AdjForm {
  movement_type: 'IN' | 'OUT' | 'ADJUST'
  quantity:  number
  notes:     string
  reference: string
}
const EMPTY_ADJ: AdjForm = { movement_type: 'IN', quantity: EMPTY_QTY, notes: '', reference: '' }

/** Nota que el sistema escribe solo en los ajustes, para no depender de cómo la tipee cada uno. */
const autoNote = (sistema: number, fisico: number) =>
  `sistema ${sistema} -> fisico ${fisico} (${fisico > sistema ? '+' : ''}${fisico - sistema})`

// Campos del ajuste de stock. Definido a nivel de módulo a propósito: adentro del
// componente, React lo trataría como un tipo nuevo en cada tecla y remontaría los
// inputs, perdiendo el foco letra a letra.
function AdjustFields({ form, setForm, currentQty }: {
  form: AdjForm
  setForm: (fn: (f: AdjForm) => AdjForm) => void
  currentQty: number
}) {
  const isAdjust = form.movement_type === 'ADJUST'
  const input = 'w-full border border-linea-control rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foco'
  return (
    <>
      <div className={`grid gap-3 ${isAdjust ? 'grid-cols-2 md:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3'}`}>
        <div>
          <label className="block text-xs font-medium text-texto-tenue mb-1">Tipo</label>
          <select
            value={form.movement_type}
            onChange={e => setForm(f => ({ ...f, movement_type: e.target.value as AdjForm['movement_type'] }))}
            className={`${input} bg-tarjeta`}
          >
            <option value="IN">Entrada (+)</option>
            <option value="OUT">Salida (−)</option>
            <option value="ADJUST">Ajuste (=)</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-texto-tenue mb-1">
            {isAdjust ? 'Nuevo total' : 'Cantidad'}
          </label>
          <NumberInput
            int min="0" step="1" emptyValue={EMPTY_QTY}
            value={form.quantity}
            onValueChange={n => setForm(f => ({ ...f, quantity: n }))}
            className={input}
          />
        </div>
        {isAdjust && (
          <div>
            <label className="block text-xs font-medium text-texto-tenue mb-1" title="Agrupa los ajustes de un mismo conteo (aparece en los movimientos).">
              Referencia
            </label>
            <input
              value={form.reference}
              onChange={e => setForm(f => ({ ...f, reference: e.target.value }))}
              placeholder="CONTEO-2026-11"
              className={input}
            />
          </div>
        )}
        <div className={isAdjust ? '' : 'col-span-2 sm:col-span-1'}>
          <label className="block text-xs font-medium text-texto-tenue mb-1">Notas</label>
          <input
            value={form.notes}
            onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
            placeholder="Opcional"
            className={input}
          />
        </div>
      </div>
      {isAdjust && form.quantity >= 0 && form.quantity !== currentQty && (
        <p className="text-[11px] text-texto-tenue">
          Se guardará con la nota: <b>{autoNote(currentQty, form.quantity)}</b>
        </p>
      )}
    </>
  )
}

// ─── component ──────────────────────────────────────────────────────────────
interface Props {
  initialItems: InventoryItem[]
  acceso:       { config: boolean; costos: boolean }   // lib/permisos.ts
  country:      Country
  etiquetas?:   boolean   // módulo "etiquetas" (25-10): solo SolucionesMC
  stockML?:     boolean   // cuentas de ML conectadas (26-10): botón «Stock en ML»
}

export default function InventarioClient({ initialItems, acceso, country, etiquetas: conEtiquetas = false, stockML = false, excesoInicial = null }: Props & { excesoInicial?: number | null }) {
  // "Configurar inventario" (mín/máx, recomendados, ventas 6m) y "Ver costos" van por separado.
  const isAdmin = acceso.config
  const verCostos = acceso.costos
  const isCO    = country === 'CO'
  const isVE    = country === 'VE'
  // En CO el precio de venta está en pesos (sin decimales); en VE en USD.
  const priceLabel = (n: number) => isCO ? `$${fmtPeso(n)}` : `$${fmt(n)}`
  // Precio ML (solo VE) = costo × (1+ganancia%) × (1+exceso%) = publicado con exceso.
  // 12-11 (rapidez): el exceso ya viene en el HTML (excesoInicial); si no vino, se pide como antes.
  const [veExcess, setVeExcess] = useState(excesoInicial ?? 0)
  useEffect(() => {
    if (country !== 'VE' || excesoInicial !== null) return
    fetch('/api/rates/latest').then(r => r.json()).then(d => setVeExcess(d?.excess_percentage ?? 0)).catch(() => {})
  }, [country, excesoInicial])
  const mlPriceVE = (it: InventoryItem) =>
    it.total_cost * (1 + (it.profit_percentage ?? 0) / 100) * (1 + veExcess / 100)
  const [items,    setItems]    = useState<InventoryItem[]>(initialItems)
  const [aviso, setAviso]       = useState<{ type: 'ok' | 'error'; text: string } | null>(null)
  // Etiquetas (18-10): null = cerrada; 0 = todos con stock; id = solo ese producto.
  const [etiquetas, setEtiquetas] = useState<number | null>(null)
  const [selected, setSelected] = useState<InventoryItem | null>(null)
  const [search,   setSearch]   = useState('')
  const [statusF,  setStatusF]  = useState<StockStatus | ''>('')
  const [sortKey,  setSortKey]  = useState<SortKey>('name')
  const [sortDir,  setSortDir]  = useState<'asc' | 'desc'>('asc')
  const [tab,      setTab]      = useState<'config' | 'movimientos'>('config')
  const [msg,      setMsg]      = useState<{ type: 'error' | 'ok'; text: string } | null>(null)

  // config panel
  const [configEditing, setConfigEditing] = useState(false)
  const [configForm,    setConfigForm]    = useState({ min_stock: 0, max_stock: 0, sale_price: 0 })
  const [savingConfig,  setSavingConfig]  = useState(false)

  // adjustment panel
  const [adjForm, setAdjForm] = useState<AdjForm>(EMPTY_ADJ)
  const [savingAdj, setSavingAdj] = useState(false)

  // movements
  const [movements,      setMovements]      = useState<InventoryMovement[]>([])
  const [loadingMovements, setLoadingMovements] = useState(false)
  const [movPage, setMovPage] = useState(1)
  const MOV_PAGE_SIZE = 15

  // Deep-link ?estado= desde las cards del dashboard. Con useSearchParams se
  // re-aplica si cambia la URL sin desmontar la pantalla (el efecto de montaje
  // no volvía a correr y el filtro quedaba sin aplicar).
  const [urlEstado] = useDeepLinkParam('estado', ['SIN_STOCK', 'BAJO', 'OK', 'INACTIVO'] as const)
  useEffect(() => { if (urlEstado) setStatusF(urlEstado as StockStatus) }, [urlEstado])

  // Esc closes the slide-over
  useEscape(!!selected, () => setSelected(null))

  // ── select product → open slide-over ──
  async function selectItem(item: InventoryItem) {
    const nextTab = isAdmin ? 'config' : 'movimientos'
    setSelected(item)
    setTab(nextTab)
    setConfigEditing(false)
    setMovements([])
    setMsg(null)
    setConfigForm({ min_stock: item.min_stock, max_stock: item.max_stock, sale_price: item.sale_price })
    setAdjForm(EMPTY_ADJ)
    // Use nextTab (not stale `tab` state) to decide whether to load movements immediately
    if (nextTab === 'movimientos' || tab === 'movimientos') await loadMovements(item.product_id)
  }

  async function loadMovements(productId: number) {
    setLoadingMovements(true)
    setMovPage(1)
    try {
      const res = await fetch(`/api/inventory/${productId}/movements`)
      setMovements(await res.json())
    } finally {
      setLoadingMovements(false)
    }
  }

  async function handleTabChange(t: 'config' | 'movimientos') {
    setTab(t)
    if (t === 'movimientos' && selected) await loadMovements(selected.product_id)
  }

  // ── save config ──
  const saveConfig = useCallback(async () => {
    if (!selected) return
    setSavingConfig(true); setMsg(null)
    try {
      const res = await fetch(`/api/inventory/${selected.product_id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(configForm),
      })
      if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg({ type: 'error', text: d.error ?? 'Error al guardar' }); return }
      const listRes = await fetch('/api/inventory')
      const updated: InventoryItem[] = await listRes.json()
      setItems(updated)
      const fresh = updated.find(i => i.product_id === selected.product_id)
      if (fresh) { setSelected(fresh); setConfigForm({ min_stock: fresh.min_stock, max_stock: fresh.max_stock, sale_price: fresh.sale_price }) }
      setConfigEditing(false)
      setMsg({ type: 'ok', text: 'Configuración guardada' })
      setTimeout(() => setMsg(null), 2500)
    } finally {
      setSavingConfig(false)
    }
  }, [selected, configForm])

  // ── refresco de la lista ──
  // La lista llega renderizada del servidor y, sin esto, se queda con los datos
  // del momento en que se abrió la pantalla: si la pestaña queda abierta, las
  // ventas y recepciones de otros no se ven nunca (solo un F5 las traía).
  const reloadItems = useCallback(async () => {
    try {
      const res = await fetch('/api/inventory', { cache: 'no-store' })
      if (!res.ok) return
      const updated: InventoryItem[] = await res.json()
      setItems(updated)
      setSelected(prev => (prev ? updated.find(i => i.product_id === prev.product_id) ?? prev : prev))
    } catch { /* sin red: se reintenta en el próximo foco */ }
  }, [])
  // Se pausa mientras se edita la configuración del producto, para no cambiarle
  // los datos de abajo del formulario a alguien que está tipeando.
  useRefetchOnFocus(reloadItems, !configEditing, 60_000)

  // ── save adjustment ──
  const saveAdjust = useCallback(async () => {
    if (!selected) return
    if (!adjQtyOk(adjForm)) return
    setSavingAdj(true); setMsg(null)
    try {
      // En los ajustes la nota la escribe el sistema (sistema X -> fisico Y): así
      // el historial queda comparable entre conteos sin depender de cómo la
      // redacte cada uno. Lo que tipeó el usuario se conserva a continuación.
      const auto  = adjForm.movement_type === 'ADJUST' ? autoNote(selected.quantity, adjForm.quantity) : ''
      const notes = [auto, adjForm.notes.trim()].filter(Boolean).join(' | ')
      const res = await fetch(`/api/inventory/${selected.product_id}/adjust`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          movement_type: adjForm.movement_type,
          quantity:      adjForm.quantity,
          notes:         notes || undefined,
          reference:     adjForm.reference.trim() || undefined,
        }),
      })
      if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg({ type: 'error', text: d.error ?? 'Error' }); return }
      avisarLlegada()   // 24-11: una entrada o ajuste hacia arriba puede dejar con stock algo pausado o en 0 en ML
      const listRes = await fetch('/api/inventory')
      const updated: InventoryItem[] = await listRes.json()
      setItems(updated)
      const fresh = updated.find(i => i.product_id === selected.product_id)
      if (fresh) setSelected(fresh)
      setAdjForm(EMPTY_ADJ)
      if (tab === 'movimientos') await loadMovements(selected.product_id)
      setMsg({ type: 'ok', text: 'Movimiento registrado' })
      setTimeout(() => setMsg(null), 2500)
    } finally {
      setSavingAdj(false)
    }
  }, [selected, adjForm, tab])

  // Stock por verificar (Importar desde ML): el número vino de MercadoLibre y nadie lo confirmó.
  const [soloVerificar, setSoloVerificar] = useState(false)
  const [verificando, setVerificando] = useState(false)
  const [urlVerificar] = useDeepLinkParam('verificar', ['1'] as const)   // aviso de Inicio
  useEffect(() => { if (urlVerificar) setSoloVerificar(true) }, [urlVerificar])
  const porVerificar = items.filter(i => i.is_active && i.stock_por_verificar).length
  const confirmarStock = async () => {
    if (!selected) return
    setVerificando(true); setMsg(null)
    const res = await fetch(`/api/inventory/${selected.product_id}/verificar`, { method: 'POST' })
    setVerificando(false)
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg({ type: 'error', text: d.error ?? 'Error' }); return }
    setItems(prev => prev.map(i => i.product_id === selected.product_id ? { ...i, stock_por_verificar: false } : i))
    setSelected({ ...selected, stock_por_verificar: false })
    setMsg({ type: 'ok', text: 'Stock confirmado' })
    setTimeout(() => setMsg(null), 2500)
  }

  // pagination
  const PAGE_SIZE = 15
  const [page, setPage] = useState(1)

  // ── sort helpers ──
  const toggleSort = (k: SortKey) => {
    if (sortKey === k) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortKey(k); setSortDir('asc') }
  }
  const sortArrow = (k: SortKey) => sortKey === k ? <span className="ml-1">{sortDir === 'asc' ? '▲' : '▼'}</span> : null

  // ── filter + sort ──
  const filtered = items
    .filter(item => {
      const matchSearch = matchTokens(search, item.code, item.name)
      const matchStatus = !statusF || item.status === statusF
      return matchSearch && matchStatus && (!soloVerificar || porVerificar === 0 || !!item.stock_por_verificar)
    })
    .sort((a, b) => {
      const valueFor = (i: InventoryItem): number | string => {
        switch (sortKey) {
          case 'code':       return i.code
          case 'name':       return i.name.toLowerCase()
          case 'quantity':   return i.quantity
          case 'min_stock':  return i.min_stock
          case 'max_stock':  return i.max_stock
          case 'sale_price': return i.sale_price || i.final_price_usd
          case 'mlprice':    return mlPriceVE(i)
          case 'ventas_6m':  return i.ventas_6m
          case 'status':     return i.status
        }
      }
      const va = valueFor(a), vb = valueFor(b)
      const cmp = typeof va === 'number' && typeof vb === 'number'
        ? va - vb
        : String(va).localeCompare(String(vb))
      return sortDir === 'desc' ? -cmp : cmp
    })

  useEffect(() => { setPage(1) }, [search, statusF, sortKey, sortDir, soloVerificar])

  const displayed = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const counts = {
    OK:        items.filter(i => i.status === 'OK').length,
    BAJO:      items.filter(i => i.status === 'BAJO').length,
    SIN_STOCK: items.filter(i => i.status === 'SIN_STOCK').length,
    INACTIVO:  items.filter(i => i.status === 'INACTIVO').length,
  }

  const activeItems = items.filter(i => i.is_active)
  const valorCosto  = activeItems.reduce((s, i) => s + i.quantity * i.total_cost, 0)                        // USD
  const valorVenta  = activeItems.reduce((s, i) => s + i.quantity * (i.sale_price || i.final_price_usd), 0) // CO: pesos · VE: USD

  type StockChip = StockStatus | ''
  const CHIPS: { val: StockChip; label: string; count: number; adminOnly?: boolean }[] = [
    { val: '',          label: 'Todos',        count: items.length },
    { val: 'SIN_STOCK', label: 'Sin stock',    count: counts.SIN_STOCK },
    { val: 'BAJO',      label: 'Stock bajo',   count: counts.BAJO,     adminOnly: true },
    { val: 'OK',        label: 'En nivel',     count: counts.OK,       adminOnly: true },
    // Inactivos ya no se listan en Inventario (solo en Productos).
  ]

  // Fase 2 (18-11): «Usar recomendados» ya no va: el mínimo y máximo recomendados se usan SOLOS (siguen tus reglas de
  // Reponer y se mueven con las ventas); guardarlos a mano los congelaba. Lo escrito a mano en un producto sigue mandando.

  const th = (key: SortKey, label: string, align: 'left' | 'right' | 'center' = 'left') => (
    <th onClick={() => toggleSort(key)}
      className={`px-3 py-2 font-medium text-texto-tenue cursor-pointer select-none hover:text-texto ${
        align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left'
      }`}>
      {label}{sortArrow(key)}
    </th>
  )

  return (
    <div className="space-y-4">
      {/* 18-11 (el dueño): ⓘ en cada sección. */}
      <EncabezadoInfo info={<><li><b className="font-medium text-texto">Bajo</b>: lo que tienes alcanza para menos de lo que tarda en llegar la mercancía (las reglas de Reponer, las mismas en todo el sistema). Si le escribiste un mínimo a mano a un producto, manda ese.</li><li>Mín y máx en gris = los recomendados según lo que vendes; se mueven solos con las ventas.</li><li>Cada venta registrada resta y cada compra recibida suma. En el detalle de un producto ves todos sus movimientos.</li><li><b className="font-medium text-texto">Ajuste de stock</b>: si contaste y no cuadra, guarda el número real; queda como un ajuste en sus movimientos.</li><li><b className="font-medium text-texto">Reponer</b>: qué comprar según lo que vendes; en Parados y Se están cayendo, <b className="font-medium text-texto">Ofertas en ML</b> lleva esas publicaciones a la Central de promociones para ponerlas en oferta. <b className="font-medium text-texto">Stock en ML</b>: compara tu stock con tus publicaciones.</li></>} title="Inventario" subtitle="Stock actual de cada producto y sus movimientos" actions={<>
        {stockML && (
          <Link href="/inventario/stock-ml" className="btn-secondary text-sm whitespace-nowrap"
            title="Cada producto con todas sus publicaciones de MercadoLibre: iguala el stock y reactiva en todas tus cuentas de una vez">
            Stock en ML
          </Link>
        )}
        {conEtiquetas && (
          <button onClick={() => setEtiquetas(0)} className="btn-secondary text-sm whitespace-nowrap"
            title="Etiquetas con código, nombre y código de barras para estantes y cajas">
            🏷 Imprimir etiquetas
          </button>
        )}
      </>} />
      {etiquetas !== null && <EtiquetasModal items={items} soloId={etiquetas || null} onCerrar={() => setEtiquetas(null)} />}
      {aviso && (
        <div className={`px-4 py-2 rounded-lg text-sm border ${aviso.type === 'ok' ? 'bg-bien-fondo border-bien-linea text-bien-texto-medio' : 'bg-problema-fondo border-problema-linea text-problema-texto'}`}>
          {aviso.text}
        </div>
      )}
      {porVerificar > 0 && (
        <button type="button" onClick={() => setSoloVerificar(v => !v)}
          className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-left text-sm transition-colors ${
            soloVerificar ? 'border-atencion-linea-fuerte bg-atencion-fondo' : 'border-atencion-linea bg-atencion-fondo/60 hover:border-atencion-linea-media'}`}>
          <span className="flex items-center gap-2 text-atencion-texto-fuerte">
            <span className="h-2 w-2 shrink-0 rounded-full bg-atencion-vivo" />
            <span><b className="num">{porVerificar}</b> {porVerificar === 1 ? 'producto tiene' : 'productos tienen'} el stock que dijo MercadoLibre, sin verificar.
              <span className="text-atencion-texto"> Revísalos uno por uno: confirma el número o ajústalo.</span></span>
          </span>
          <span className="shrink-0 text-xs font-medium text-atencion-texto-medio">{soloVerificar ? 'Ver todos' : 'Ver solo esos'}</span>
        </button>
      )}
      {/* KPI cards clickeables (filtran la tabla) */}
      <div className={`grid gap-3 ${isAdmin ? 'grid-cols-2 md:grid-cols-4' : 'grid-cols-2 md:grid-cols-3'}`}>
        {CHIPS.filter(c => !c.adminOnly || isAdmin).map(c => (
          <KPICard key={c.val} compact label={c.label} value={c.count}
            active={statusF === c.val} onClick={() => setStatusF(c.val as StockStatus)}
            tone={c.val === 'SIN_STOCK' && c.count > 0 ? 'problema' : c.val === 'BAJO' && c.count > 0 ? 'atencion' : 'neutro'} />
        ))}
      </div>

      {/* Toolbar */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        {verCostos && (
          <div className="text-xs text-texto-tenue flex flex-wrap gap-x-4">
            <span>Valor a costo: <span className="font-semibold text-texto">${fmt(valorCosto)}{isCO ? ' USD' : ''}</span></span>
            <span>Valor a venta: <span className="font-semibold text-bien-texto">{priceLabel(valorVenta)}{isCO ? ' pesos' : ''}</span></span>
          </div>
        )}
        <input
          type="search"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Buscar código o nombre…"
          className="border border-linea-control rounded-lg px-3 py-2 text-sm w-full md:w-64 focus:outline-none focus:ring-2 focus:ring-foco"
        />
      </div>

      {/* Tabla completa */}
      <div className="bg-tarjeta rounded-xl border border-linea shadow-sm overflow-hidden">
        {/* Celular (20-11): tarjetas como en Productos; la tabla queda para la computadora. */}
        <div className="md:hidden">
          <div className="flex items-center gap-2 overflow-x-auto border-b border-linea-suave bg-suave px-3 py-2 text-xs text-texto-tenue [scrollbar-width:none]">
            <span className="shrink-0">Ordenar:</span>
            {([['name', 'Nombre'], ['quantity', 'Stock'], ['code', 'Código'], ['status', 'Estado'], ...(isAdmin ? [['ventas_6m', 'Ventas 6m']] : [])] as [SortKey, string][]).map(([k, t]) => (
              <button key={k} type="button" onClick={() => toggleSort(k)}
                className={`shrink-0 rounded-full border px-2.5 py-1 ${sortKey === k ? 'border-principal bg-principal text-sobre-principal' : 'border-linea bg-tarjeta text-texto-suave'}`}>
                {t}{sortKey === k ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ''}
              </button>
            ))}
          </div>
          <div className="divide-y divide-linea-suave">
            {displayed.length === 0 && <p className="px-3 py-8 text-center text-texto-apagado">Sin resultados</p>}
            {displayed.map(item => (
              <div key={item.product_id} onClick={() => selectItem(item)} className="cursor-pointer px-4 py-3 active:bg-suave">
                <div className="flex items-start gap-3">
                  <FotoProducto id={item.product_id} nombre={item.name} tam="md" />
                  <div className="min-w-0 flex-1">
                    <div className="font-mono text-xs text-texto-apagado">{item.code}</div>
                    <div className="text-sm font-medium leading-snug text-texto-fuerte">{item.name}</div>
                    {item.stock_por_verificar && (
                      <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-atencion-fondo px-1.5 py-px text-[10px] font-semibold text-atencion-texto-medio">
                        <span className="h-1.5 w-1.5 rounded-full bg-atencion-vivo" />por verificar
                      </span>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <div className={`text-xl font-semibold leading-none num ${item.quantity === 0 && item.status !== 'INACTIVO' ? 'text-problema-texto-suave' : 'text-texto-fuerte'}`}>{item.quantity}</div>
                    <div className="mt-1.5"><StatusBadge status={item.status} label={STATUS_LABEL[item.status]} /></div>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-texto-tenue">
                  <span>Precio: <span className="font-medium text-texto">{priceLabel(item.sale_price || item.final_price_usd)}</span></span>
                  {isVE && <span>ML: <span className="font-medium text-texto">${fmt(mlPriceVE(item))}</span></span>}
                  {isAdmin && <span>Mín/Máx: <span className="font-medium text-texto num">{item.min_stock || <i className="text-texto-apagado">{item.min_stock_rec || '—'}</i>}/{item.max_stock || <i className="text-texto-apagado">{item.max_stock_rec || '—'}</i>}</span></span>}
                  {isAdmin && <span>Ventas 6m: <span className="font-medium text-texto">{item.ventas_6m}</span></span>}
                </div>
                <div className="mt-2 flex items-center gap-2" onClick={e => e.stopPropagation()}>
                  {item.is_active && conEtiquetas && (
                    <button onClick={() => setEtiquetas(item.product_id)} className="btn-secondary px-3 py-1.5 text-xs" aria-label="Etiqueta">🏷 Etiqueta</button>
                  )}
                  <button onClick={() => selectItem(item)} className="btn-secondary px-3 py-1.5 text-xs">Ajustar</button>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-suave text-xs">
              <tr className="border-b border-linea-suave">
                {th('code', 'Código')}
                {th('name', 'Nombre')}
                {th('quantity', 'Stock', 'right')}
                {isAdmin && th('min_stock', 'Mín', 'right')}
                {isAdmin && th('max_stock', 'Máx', 'right')}
                {th('sale_price', 'P. Venta', 'right')}
                {isVE && th('mlprice', 'Precio ML', 'right')}
                {isAdmin && th('ventas_6m', 'Ventas 6m', 'right')}
                {th('status', 'Estado', 'center')}
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {displayed.length === 0 && (
                <tr><td colSpan={(isAdmin ? 9 : 6) + (isVE ? 1 : 0)} className="px-3 py-8 text-center text-texto-apagado">Sin resultados</td></tr>
              )}
              {displayed.map((item, i) => (
                <tr key={item.product_id}
                  onClick={() => selectItem(item)}
                  className={`border-b border-linea-tenue hover:bg-suave cursor-pointer ${i % 2 ? 'bg-suave/40' : ''}`}>
                  <td className="px-3 py-2 font-mono text-xs text-texto-tenue whitespace-nowrap">{item.code}</td>
                  <td className="px-3 py-1.5 font-medium text-texto-fuerte">
                    <div className="flex items-center gap-2"><FotoProducto id={item.product_id} nombre={item.name} /><span>
                    {item.name}
                    {item.stock_por_verificar && (
                      <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-atencion-fondo px-1.5 py-px align-middle text-[10px] font-semibold text-atencion-texto-medio"
                        title="El stock vino de MercadoLibre: confírmalo o ajústalo">
                        <span className="h-1.5 w-1.5 rounded-full bg-atencion-vivo" />por verificar
                      </span>
                    )}
                    </span></div>
                  </td>
                  <td className={`px-3 py-2 text-right font-semibold num ${item.quantity === 0 && item.status !== 'INACTIVO' ? 'text-problema-texto-suave' : 'text-texto-fuerte'}`}>{item.quantity}</td>
                  {/* Sin configurar (0): se muestra el recomendado por ventas, en gris y cursiva */}
                  {isAdmin && <td className="px-3 py-2 text-right text-texto-suave num">{item.min_stock || <span className="text-texto-apagado italic" title="Sin escribir a mano: el recomendado según lo que vendes y lo que tarda en llegar (reglas de Reponer). Es el que se usa para «Bajo».">{item.min_stock_rec || '—'}</span>}</td>}
                  {isAdmin && <td className="px-3 py-2 text-right text-texto-suave num">{item.max_stock || <span className="text-texto-apagado italic" title="Sin escribir a mano: el recomendado según lo que vendes y lo que compras al pedir (reglas de Reponer).">{item.max_stock_rec || '—'}</span>}</td>}
                  <td className="px-3 py-2 text-right text-texto-medio">{priceLabel(item.sale_price || item.final_price_usd)}</td>
                  {isVE && <td className="px-3 py-2 text-right font-medium text-texto-fuerte num">${fmt(mlPriceVE(item))}</td>}
                  {isAdmin && <td className="px-3 py-2 text-right text-texto-suave">{item.ventas_6m}</td>}
                  <td className="px-3 py-2 text-center">
                    <StatusBadge status={item.status} label={STATUS_LABEL[item.status]} />
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    {item.is_active && conEtiquetas && (
                      <button onClick={e => { e.stopPropagation(); setEtiquetas(item.product_id) }}
                        className="btn-secondary text-xs px-2 py-1 mr-1.5" title="Imprimir la etiqueta de este producto" aria-label="Etiqueta">🏷</button>
                    )}
                    <button
                      onClick={e => { e.stopPropagation(); selectItem(item) }}
                      className="btn-secondary text-xs px-2.5 py-1 whitespace-nowrap"
                    >
                      Ajustar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination total={filtered.length} page={page} pageSize={PAGE_SIZE} onChange={setPage} />
      </div>

      {/* ── SLIDE-OVER: detalle / ajuste ── */}
      {selected && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-velo/30" onClick={() => setSelected(null)} />
          <div className="absolute right-0 top-0 h-full w-full max-w-xl bg-tarjeta shadow-2xl flex flex-col overflow-y-auto md:overflow-hidden">
            {/* header (celular: se desplaza junto con el contenido) */}
            <div className="px-4 sm:px-5 py-4 border-b border-linea-suave shrink-0">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-3">
                  <FotoProducto id={selected.product_id} nombre={selected.name} tam="md" />
                  <div className="min-w-0">
                    <h2 className="font-bold text-texto-fuerte text-lg leading-tight">{selected.name}</h2>
                    <p className="text-xs font-mono text-texto-apagado mt-0.5">{selected.code}</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <StatusBadge status={selected.status} label={STATUS_LABEL[selected.status]} />
                  <button onClick={() => setSelected(null)} aria-label="Cerrar" className="-mr-2 p-2 text-texto-apagado hover:text-texto-medio text-xl leading-none">×</button>
                </div>
              </div>

              {msg && (
                <div className={`mt-2 px-3 py-1.5 rounded text-sm ${msg.type === 'error' ? 'bg-problema-fondo text-problema-texto border border-problema-linea' : 'bg-listo-fondo text-listo-texto border border-listo-linea'}`}>
                  {msg.text}
                </div>
              )}

              {selected.stock_por_verificar && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-atencion-linea bg-atencion-fondo px-3 py-2 text-xs text-atencion-texto-fuerte">
                  <span>Este stock (<b className="num">{selected.quantity}</b>) es el que decía MercadoLibre. ¿Es el real?</span>
                  <span className="flex gap-2">
                    <button type="button" onClick={confirmarStock} disabled={verificando}
                      className="rounded-md bg-atencion-solido px-2.5 py-1 font-semibold text-sobre-color hover:bg-atencion-solido-fuerte disabled:opacity-60">
                      {verificando ? 'Guardando…' : `Sí, hay ${selected.quantity}`}
                    </button>
                    <span className="self-center text-atencion-texto">o corrígelo con un ajuste abajo</span>
                  </span>
                </div>
              )}

              <div className="flex flex-wrap gap-4 mt-3 text-sm">
                <div>
                  <span className="text-texto-apagado text-xs">Stock</span>
                  <p className="font-bold text-texto-fuerte">{selected.quantity}</p>
                </div>
                {verCostos && (
                  <>
                    <div>
                      <span className="text-texto-apagado text-xs">Valor stock</span>
                      <p className="font-bold text-texto-fuerte">${fmt(selected.quantity * selected.total_cost)}</p>
                    </div>
                    <div>
                      <span className="text-texto-apagado text-xs">Costo unit.</span>
                      <p className="font-medium text-texto-medio">${fmt(selected.total_cost)}</p>
                    </div>
                    <div>
                      <span className="text-texto-apagado text-xs">Precio venta</span>
                      <p className="font-medium text-texto-medio">{priceLabel(selected.sale_price || selected.final_price_usd)}</p>
                    </div>
                    <div>
                      <span className="text-texto-apagado text-xs">Ventas 6m</span>
                      <p className="font-medium text-texto-medio">{selected.ventas_6m} uds</p>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* tabs — Configuración solo admin */}
            <div className="flex border-b border-linea-suave shrink-0 bg-tarjeta sticky top-0 z-10 md:static">
              {(isAdmin ? (['config', 'movimientos'] as const) : (['movimientos'] as const)).map(t => (
                <button
                  key={t}
                  onClick={() => handleTabChange(t)}
                  className={`px-5 py-2.5 text-sm font-medium transition-colors border-b-2 ${
                    tab === t ? 'border-principal text-texto-fuerte' : 'border-transparent text-texto-apagado hover:text-texto-medio'
                  }`}
                >
                  {t === 'config' ? 'Configuración' : 'Movimientos'}
                </button>
              ))}
            </div>

            {/* tab content */}
            <div className="md:flex-1 md:overflow-y-auto p-4 sm:p-5">
              {tab === 'config' && isAdmin && (
                <div className="space-y-5">
                  <div className="bg-suave border border-linea rounded-xl px-4 py-3 text-sm">
                    <p className="font-semibold text-texto mb-1.5">Recomendaciones (ventas 6m: {selected.ventas_6m})</p>
                    <div className="flex flex-wrap gap-x-6 gap-y-1 text-texto-medio">
                      <span>Min recomendado: <strong>{selected.min_stock_rec}</strong></span>
                      <span>Max recomendado: <strong>{selected.max_stock_rec}</strong></span>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-texto">Configuración de stock</h3>
                      {!configEditing ? (
                        <button onClick={() => setConfigEditing(true)}
                          className="text-xs px-3 py-1 border border-linea-control rounded-lg hover:bg-suave">
                          Editar
                        </button>
                      ) : (
                        <div className="flex gap-2">
                          <button
                            onClick={() => { setConfigEditing(false); setConfigForm({ min_stock: selected.min_stock, max_stock: selected.max_stock, sale_price: selected.sale_price }) }}
                            className="text-xs px-3 py-1 border border-linea-control rounded-lg hover:bg-suave">
                            Cancelar
                          </button>
                          <button onClick={saveConfig} disabled={savingConfig}
                            className="text-xs px-3 py-1 bg-principal text-sobre-principal rounded-lg hover:bg-principal-hover disabled:opacity-50">
                            {savingConfig ? 'Guardando…' : 'Guardar'}
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 sm:gap-3">
                      {[
                        { label: 'Stock mínimo',  key: 'min_stock'  as const, rec: selected.min_stock_rec },
                        { label: 'Stock máximo',  key: 'max_stock'  as const, rec: selected.max_stock_rec },
                        { label: 'Precio venta',  key: 'sale_price' as const, rec: null },
                      ].map(({ label, key, rec }) => (
                        <div key={key} className="flex flex-col">
                          {/* 20-11: en el celular el «(rec: N)» va en su línea; el cuadro queda abajo alineado en las 3 columnas. */}
                          <label className="block text-xs font-medium text-texto-tenue mb-1 flex-1">
                            {label}
                            {rec !== null ? <span className="block sm:inline sm:ml-1 text-texto-apagado">(rec: {rec})</span>
                              : <span className="block sm:hidden">&nbsp;</span>}
                          </label>
                          {configEditing ? (
                            <NumberInput
                              min="0" step={key === 'sale_price' && !isCO ? '0.01' : '1'}
                              int={!(key === 'sale_price' && !isCO)}
                              value={configForm[key]}
                              onValueChange={n => setConfigForm(f => ({ ...f, [key]: n }))}
                              className="w-full border border-linea-control rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foco"
                            />
                          ) : (
                            <div className="border border-linea rounded-lg px-3 py-2 text-sm bg-suave text-texto-medio">
                              {key === 'sale_price' ? priceLabel(configForm[key]) : configForm[key]}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {selected.status !== 'INACTIVO' && (
                    <div className="space-y-3 border-t border-linea-suave pt-5">
                      <h3 className="font-semibold text-texto">Ajuste de stock</h3>
                      <AdjustFields form={adjForm} setForm={setAdjForm} currentQty={selected.quantity} />
                      <button
                        onClick={saveAdjust}
                        disabled={savingAdj || !adjQtyOk(adjForm)}
                        className="px-4 py-2 bg-principal text-sobre-principal rounded-lg text-sm font-medium hover:bg-principal-hover disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {savingAdj ? 'Guardando…' : 'Registrar movimiento'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {tab === 'movimientos' && (
                <div className="space-y-5">
                  {/* Ajuste de stock — visible para todos los usuarios */}
                  {selected.status !== 'INACTIVO' && (
                    <div className="space-y-3">
                      <h3 className="font-semibold text-texto text-sm">Ajuste de stock</h3>
                      <AdjustFields form={adjForm} setForm={setAdjForm} currentQty={selected.quantity} />
                      <button
                        onClick={saveAdjust}
                        disabled={savingAdj || !adjQtyOk(adjForm)}
                        className="px-4 py-2 bg-principal text-sobre-principal rounded-lg text-sm font-medium hover:bg-principal-hover disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {savingAdj ? 'Guardando…' : 'Registrar movimiento'}
                      </button>
                    </div>
                  )}

                  <div className="border-t border-linea-suave pt-4">
                  {loadingMovements ? (
                    <p className="text-sm text-texto-apagado">Cargando…</p>
                  ) : movements.length === 0 ? (
                    <p className="text-sm text-texto-apagado">Sin movimientos registrados</p>
                  ) : (
                    <>
                    {/* El Total se calcula hacia atrás desde el stock real: si en algún
                        punto da negativo, el historial no alcanza a explicar el stock
                        (hubo cambios de inventario sin su movimiento). Se avisa en vez
                        de mostrar un número inventado. */}
                    {(() => {
                      // Stock que el historial implica ANTES del primer movimiento
                      // (la lista viene del más nuevo al más viejo). Positivo es
                      // normal: stock inicial cargado sin movimiento. Negativo es
                      // imposible: el historial registra más entradas netas de las
                      // que el inventario tiene.
                      const primero = movements[movements.length - 1] as any
                      const inicial = Number(primero?.running_total ?? 0) - Number(primero?.quantity ?? 0)
                      return inicial < 0 ? (
                        <p className="mb-2 text-xs bg-atencion-fondo border border-atencion-linea text-atencion-texto-medio rounded-lg px-3 py-2">
                          ⚠️ El historial de este producto no cierra con el stock: registra <b>{-inicial}</b> unidades
                          de más en entradas netas. El stock actual es el real (lo respalda el último conteo);
                          lo que está desfasado es el registro viejo, así que el Total de las filas antiguas
                          puede verse negativo.
                        </p>
                      ) : null
                    })()}
                    <div className="rounded-lg border border-linea overflow-hidden">
                      <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-linea-suave bg-suave">
                            <th className="px-2 py-2 text-left text-xs font-medium text-texto-apagado">Fecha</th>
                            <th className="px-2 py-2 text-left text-xs font-medium text-texto-apagado">Tipo</th>
                            <th className="px-2 py-2 text-right text-xs font-medium text-texto-apagado">Cant.</th>
                            <th className="px-2 py-2 text-right text-xs font-medium text-texto-apagado">Total</th>
                            <th className="hidden sm:table-cell px-2 py-2 text-left text-xs font-medium text-texto-apagado">Nota</th>
                            <th className="hidden sm:table-cell px-2 py-2 text-left text-xs font-medium text-texto-apagado">Usuario</th>
                          </tr>
                        </thead>
                        <tbody>
                          {movements
                            .slice((movPage - 1) * MOV_PAGE_SIZE, movPage * MOV_PAGE_SIZE)
                            .map(m => (
                            <tr key={m.id} className="border-b border-linea-tenue">
                              <td className="px-2 py-1.5 text-xs text-texto-apagado">
                                <span className="block whitespace-nowrap">{fmtDate(m.created_at)}</span>
                                {/* Celular (20-11): la nota y el usuario van debajo de la fecha. */}
                                <span className="block text-texto-tenue sm:hidden">{m.notes ?? m.reference ?? '—'}{m.username ? <span className="text-texto-apagado"> · {m.username}</span> : null}</span>
                              </td>
                              <td className="px-2 py-1.5">
                                <span className={`text-xs px-1.5 py-0.5 rounded font-mono font-medium ${
                                  m.movement_type === 'IN'  ? 'bg-listo-fondo text-listo-texto' :
                                  m.movement_type === 'OUT' ? 'bg-problema-fondo text-problema-texto' : 'bg-info-fondo text-info-texto'
                                }`}>
                                  {m.movement_type}
                                </span>
                              </td>
                              <td className={`px-2 py-1.5 text-right font-medium ${
                                m.movement_type === 'IN'  ? 'text-listo-texto-suave' :
                                m.movement_type === 'OUT' ? 'text-problema-texto-suave' : 'text-info-texto-suave'
                              }`}>
                                {m.movement_type === 'IN' ? '+' : m.movement_type === 'OUT' ? '−' : '='}{Math.abs(m.quantity)}
                              </td>
                              <td className="px-2 py-1.5 text-right font-bold text-texto-medio">{m.running_total}</td>
                              <td className="hidden sm:table-cell px-2 py-1.5 text-xs text-texto-tenue max-w-[10rem] truncate" title={m.notes ?? m.reference ?? ''}>{m.notes ?? m.reference ?? '—'}</td>
                              <td className="hidden sm:table-cell px-2 py-1.5 text-xs text-texto-apagado">{m.username}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      </div>
                      <Pagination total={movements.length} page={movPage} pageSize={MOV_PAGE_SIZE} onChange={setMovPage} />
                    </div>
                    </>
                  )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
