'use client'

import { useState, useEffect, useCallback } from 'react'
import { FotoProducto } from '@/components/ui/FotoProducto'
import type { PurchaseOrder, PurchaseOrderItem, Supplier, UserRole } from '@/lib/types'
import { Stepper, KPICard, int, Pagination, StatusBadge, chipCls } from '@/components/ui'
import { Combobox } from '@/components/ui/Combobox'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { itemsTooltip } from '@/lib/itemsTooltip'
import NumberInput from '@/components/ui/NumberInput'
import { useDeepLinkList } from '@/lib/useDeepLinkParam'
import { SortableTh, toggleSort, type SortState } from './SortableTh'
import { matchTokens, matchFuzzy, dateTokens } from '@/lib/search'
import { useRefetchOnFocus } from '@/lib/useRefetchOnFocus'
import type { AccesoCompras } from '@/lib/permisos'
import { avisarLlegada } from '@/lib/avisoLlegada'

const PAGE_SIZE = 15

const LOCAL_STEPS = [
  { key: 'PENDIENTE',  label: 'Pendiente' },
  { key: 'PAGADA',     label: 'Pagada' },
  { key: 'EN_CAMINO',  label: 'En camino' },
  { key: 'RECIBIDA',   label: 'Recibida' },
  { key: 'FINALIZADA', label: 'Finalizada' },
]

const fmt = (n: number) =>
  Number(n).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const STATUS_LABELS: Record<string, string> = {
  PENDIENTE:     'Pendiente',
  PAGADA:        'Pagada',
  EN_CAMINO:     'En Camino',
  RECIBIDA:      'Recibida',
  PARCIAL:       'Parcial',
  FINALIZADA:    'Finalizada',
  INCONSISTENTE: 'Inconsistente',
  REABIERTA:     'Reabierta',
}

// Estados aceptados en ?estado= (deep-link desde las cards del dashboard)
const PURCHASE_STATUSES = Object.keys(STATUS_LABELS) as readonly string[]

const STATUS_COLORS: Record<string, string> = {
  PENDIENTE:     'bg-relleno text-texto-medio',
  PAGADA:        'bg-relleno text-texto-medio',
  EN_CAMINO:     'bg-relleno text-texto-medio',
  RECIBIDA:      'bg-relleno text-texto-medio',
  PARCIAL:       'bg-relleno text-texto-medio',
  FINALIZADA:    'bg-relleno text-texto-medio',
  INCONSISTENTE: 'bg-relleno text-texto-medio',
  REABIERTA:     'bg-relleno text-texto-medio',
}

interface FormItem {
  product_id: number
  product_name: string
  product_code: string
  quantity: number
  unit_cost_usd: number
}

interface RecvItem {
  product_id: number
  product_name: string
  product_code: string
  expected: number
  received_qty: number
  already_received: number
}

interface Props {
  initialOrders: PurchaseOrder[]
  initialSuppliers: Supplier[]
  acceso: AccesoCompras
  /** Módulo "compras_etapas". Apagado (Inventario simple): crear = "Entró mercancía" (nace finalizada). */
  etapas?: boolean
  /** Para el borrador de la compra nueva en este navegador (uno por empresa). */
  borradorKey?: string
  historyMode?: boolean
  /** Aviso al padre (ComprasTabs) tras cualquier cambio, para refrescar contadores y la otra pestaña. */
  onChanged?: () => void
  /** El padre pide abrir el form de creación (botón unificado "+ Compra"). */
  autoCreate?: boolean
  onAutoCreateHandled?: () => void
}

export default function ComprasClient({ initialOrders, initialSuppliers, acceso, etapas = true, borradorKey = '', historyMode = false, onChanged, autoCreate = false, onAutoCreateHandled }: Props) {
  // Permisos (lib/permisos.ts): crear/editar compras y ver costos van por separado.
  const isAdmin = acceso.editar
  const verCostos = acceso.costos
  const confirm = useConfirm()

  const [orders, setOrders]       = useState<PurchaseOrder[]>(initialOrders)
  const [suppliers, setSuppliers] = useState<Supplier[]>(initialSuppliers)
  const [selected, setSelected]   = useState<PurchaseOrder | null>(null)
  // Single chip filter: replaces previous active/all/done + kpi filter
  type ChipFilter = 'all' | 'pendientes' | 'pagadas' | 'camino' | 'recibir' | 'parcial' | 'inconsistentes' | 'finalizadas'
  const [chipFilter, setChipFilter] = useState<ChipFilter>('all')
  const [search, setSearch]       = useState('')
  const [saving, setSaving]       = useState(false)
  const [error, setError]         = useState('')

  // Create/Edit modal
  const [showForm, setShowForm]   = useState(false)
  const [editId, setEditId]       = useState<number | null>(null)
  const [formSupplierName, setFormSupplierName] = useState('')
  const [formSupplierId, setFormSupplierId]     = useState<number | null>(null)
  const [formNotes, setFormNotes] = useState('')
  const [formItems, setFormItems] = useState<FormItem[]>([])
  const [products, setProducts]   = useState<{id:number;code:string;name:string;total_cost?:number;quantity?:number}[]>([])
  const [productSearch, setProductSearch] = useState('')
  const [showProductList, setShowProductList] = useState(false)
  const [formMsg, setFormMsg] = useState('')

  // Receive modal
  const [showReceive, setShowReceive]   = useState(false)
  const [recvItems, setRecvItems]       = useState<RecvItem[]>([])

  // Inconsistente modal
  const [showIncNote, setShowIncNote]   = useState(false)
  const [incNote, setIncNote]           = useState('')

  // Orden por columna (default: último movimiento, descendente)
  const [sort, setSort] = useState<SortState>({ key: 'updated_at', dir: 'desc' })
  const onSort = (key: string) => setSort(prev => toggleSort(prev, key))

  // Paginación
  const [page, setPage] = useState(1)
  useEffect(() => { setPage(1) }, [chipFilter, search, sort])

  // Esc cierra el overlay de encima primero, luego el slide-over de detalle
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (showIncNote)      { setShowIncNote(false) }
      else if (showReceive) { setShowReceive(false) }
      else if (showForm)    { setShowForm(false) }
      else if (selected)    { setSelected(null) }
    }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [showIncNote, showReceive, showForm, selected])

  const reload = useCallback(async () => {
    const r = await fetch('/api/purchases', { cache: 'no-store' })
    if (r.ok) {
      const data: PurchaseOrder[] = await r.json()
      setOrders(data)
      setSelected(prev => {
        if (!prev) return null
        const fresh = data.find(o => o.id === prev.id) ?? null
        // En las pestañas activas, si la orden pasó a Historial (FINALIZADA/INCONSISTENTE)
        // ya no pertenece a esta vista: cerrar el detalle para que no quede "pegada".
        if (fresh && !historyMode && ['FINALIZADA', 'INCONSISTENTE'].includes(fresh.status)) return null
        return fresh
      })
      onChanged?.()  // refresca contadores y la otra pestaña en ComprasTabs
    }
  }, [historyMode, onChanged])

  // Lista de productos para el form. Se recarga al abrir el form y, mientras
  // esté abierto, cada vez que la pestaña recupera el foco (para reflejar
  // productos creados o stock ajustado en paralelo, sin recargar la página).
  const loadProducts = useCallback(() => {
    fetch('/api/products', { cache: 'no-store' }).then(r => r.json()).then(setProducts).catch(() => {})
  }, [])
  useEffect(() => { if (showForm) loadProducts() }, [showForm, loadProducts])
  useRefetchOnFocus(loadProducts, showForm)

  // Un chip por paso del flujo, en el orden en que se ejecutan:
  // PENDIENTE → PAGADA → EN_CAMINO → RECIBIDA → FINALIZADA (↘ PARCIAL).
  const CHIP_GROUPS: Record<ChipFilter, string[] | null> = {
    all:            null,
    pendientes:     ['PENDIENTE', 'REABIERTA'],
    pagadas:        ['PAGADA'],
    camino:         ['EN_CAMINO'],
    recibir:        ['RECIBIDA'],
    parcial:        ['PARCIAL'],
    inconsistentes: ['INCONSISTENTE'],
    finalizadas:    ['FINALIZADA'],
  }

  const CHIP_LABELS: Record<ChipFilter, string> = {
    all:            'Todas',
    pendientes:     'Pendientes',
    pagadas:        'Pagadas',
    camino:         'En camino',
    recibir:        'Por recibir',
    parcial:        'Parcial',
    inconsistentes: 'Inconsistentes',
    finalizadas:    'Finalizadas',
  }

  // Filtro por estado que llega en la URL desde las cards del dashboard.
  // Se suma al chip elegido y se puede quitar desde el aviso que aparece arriba.
  const [urlStatuses, clearUrlStatuses] = useDeepLinkList('estado', PURCHASE_STATUSES)

  const baseVisible = orders.filter(o => {
    // Historial (solo lectura): muestra finalizadas/inconsistentes
    if (historyMode) return ['FINALIZADA', 'INCONSISTENTE'].includes(o.status)
    // Activas: finalizadas e inconsistentes viven solo en Historial
    if (['FINALIZADA', 'INCONSISTENTE'].includes(o.status)) return false
    if (!isAdmin && !['EN_CAMINO','RECIBIDA','PARCIAL'].includes(o.status)) return false
    return true
  })

  // Valor de orden por columna clickeable
  const SORT_ACCESSORS: Record<string, (o: PurchaseOrder) => string | number> = {
    order_number: o => o.order_number,
    supplier:     o => (o.supplier_name ?? '').toLowerCase(),
    productos:    o => o.items.length,
    cantidad:     o => o.items.reduce((a, i) => a + i.quantity, 0),
    total:        o => o.total_usd ?? 0,
    updated_at:   o => new Date(o.updated_at ?? o.created_at ?? 0).getTime(),
    estado:       o => STATUS_LABELS[o.status] ?? o.status,
  }

  const visibleOrders = [...baseVisible.filter(o => {
    // Deep-link desde el dashboard (?estado=EN_CAMINO, ?estado=RECIBIDA,PARCIAL)
    if (urlStatuses && !urlStatuses.includes(o.status)) return false
    const grp = CHIP_GROUPS[chipFilter]
    if (grp && !grp.includes(o.status)) return false
    if (!search) return true
    // Igual que en importaciones: busca en todo lo visible de la fila (tracking,
    // estado y fechas incluidos) y tolera errores de tipeo.
    return matchFuzzy(search,
      o.order_number, o.supplier_name, o.notes, o.tracking_info,
      STATUS_LABELS[o.status] ?? o.status,
      dateTokens(o.created_at), dateTokens(o.updated_at),
      ...o.items.flatMap(i => [i.product_name, i.product_code]),
    )
  })].sort((a, b) => {
    const get = SORT_ACCESSORS[sort.key] ?? SORT_ACCESSORS.updated_at
    const va = get(a), vb = get(b)
    let r = typeof va === 'number' && typeof vb === 'number'
      ? va - vb
      : String(va).localeCompare(String(vb), 'es', { numeric: true })
    if (r === 0) return b.order_number.localeCompare(a.order_number)  // desempate estable
    return sort.dir === 'asc' ? r : -r
  })

  const chipCount = (k: ChipFilter) => {
    const grp = CHIP_GROUPS[k]
    return grp ? baseVisible.filter(o => grp.includes(o.status)).length : baseVisible.length
  }

  const paginatedOrders = visibleOrders.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  // ── Borrador de la compra NUEVA (2026-10-12): mientras se llena se guarda en este navegador, así
  // cerrar el formulario (Esc, ×, afuera o Cancelar) no pierde nada. Se borra al guardar la compra o
  // con "Descartar". No aplica a editar una compra existente.
  type Borrador = { supplierName: string; supplierId: number | null; notes: string; items: typeof formItems }
  const claveBorrador = `borrador:compra:${borradorKey}`
  const leerBorrador = (): Borrador | null => {
    try { const r = localStorage.getItem(claveBorrador); return r ? JSON.parse(r) as Borrador : null } catch { return null }
  }
  const [borrador, setBorrador] = useState<Borrador | null>(null)
  const [recuperado, setRecuperado] = useState(false)
  useEffect(() => { if (!historyMode) setBorrador(leerBorrador()) }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!showForm || editId || historyMode) return
    const b: Borrador = { supplierName: formSupplierName, supplierId: formSupplierId, notes: formNotes, items: formItems }
    const vacio = !b.supplierName.trim() && !b.notes.trim() && b.items.length === 0
    try { if (vacio) localStorage.removeItem(claveBorrador); else localStorage.setItem(claveBorrador, JSON.stringify(b)) } catch { /* sin almacenamiento */ }
    setBorrador(vacio ? null : b)
  }, [showForm, editId, historyMode, formSupplierName, formSupplierId, formNotes, formItems, claveBorrador])
  function limpiarForm() {
    setFormSupplierName('')
    setFormSupplierId(null)
    setFormNotes('')
    setFormItems([])
  }
  function descartarBorrador() {
    try { localStorage.removeItem(claveBorrador) } catch { /* nada */ }
    setBorrador(null); setRecuperado(false)
    limpiarForm()
  }

  function openCreate() {
    setEditId(null)
    const b = historyMode ? null : leerBorrador()
    if (b) {
      setFormSupplierName(b.supplierName); setFormSupplierId(b.supplierId); setFormNotes(b.notes); setFormItems(b.items)
    } else limpiarForm()
    setRecuperado(!!b)
    setError('')
    setShowForm(true)
  }

  // Botón unificado "+ Compra" del padre: abre el form al activarse autoCreate
  useEffect(() => {
    // 14-11: en Inventario simple (sin etapas) «+ Compra» puede caer en Entradas (historyMode) si no hay nada en curso.
    if (autoCreate && (!historyMode || !etapas) && isAdmin) { openCreate(); onAutoCreateHandled?.() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoCreate])

  // Open create modal when arriving via command palette (/compras?new=1)
  // Skip if ?tab=import (that opens the import form instead)
  // If ?from=reposicion: load items stashed in sessionStorage by the report
  useEffect(() => {
    const p = new URLSearchParams(window.location.search)
    if (!isAdmin || p.get('new') !== '1' || p.get('tab') === 'import') return
    openCreate()

    if (p.get('from') === 'reposicion') {
      const raw = sessionStorage.getItem('repo_items')
      if (!raw) return
      sessionStorage.removeItem('repo_items')
      try {
        const repoItems = JSON.parse(raw) as { id: number; code: string; name: string; quantity: number; cost?: number }[]
        if (!repoItems.length) return
        // Pre-fill formItems immediately; product_id is what we need for the POST
        setFormItems(repoItems.map(r => ({
          product_id:    r.id,
          product_name:  r.name,
          product_code:  r.code,
          quantity:      r.quantity,
          unit_cost_usd: r.cost ?? 0,   // 14-11: Reportes → Stock manda el último costo (se puede cambiar)
        })))
        setFormMsg(`${repoItems.length} producto(s) cargados desde Reportes → Stock. Elige el proveedor y revisa los costos.`)
        setTimeout(() => setFormMsg(''), 5000)
      } catch { /* ignore */ }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function openEdit(o: PurchaseOrder) {
    setEditId(o.id)
    setFormSupplierName(o.supplier_name ?? '')
    setFormSupplierId(o.supplier_id ?? null)
    setFormNotes(o.notes ?? '')
    setFormItems(o.items.map(i => ({
      product_id: i.product_id,
      product_name: i.product_name,
      product_code: i.product_code,
      quantity: i.quantity,
      unit_cost_usd: i.unit_cost_usd,
    })))
    setError('')
    setShowForm(true)
  }

  function addProductToForm(p: {id:number;code:string;name:string;total_cost?:number}) {
    const exists = formItems.find(i => i.product_id === p.id)
    if (exists) return
    setFormItems(prev => [...prev, {
      product_id: p.id,
      product_name: p.name,
      product_code: p.code,
      quantity: 1,
      // Pre-llena con el costo registrado del producto (igual que legacy); editable.
      unit_cost_usd: p.total_cost ?? 0,
    }])
    setProductSearch('')
    setShowProductList(false)
  }

  function updateFormItem(idx: number, field: keyof FormItem, val: string) {
    setFormItems(prev => prev.map((it, i) =>
      i === idx ? { ...it, [field]: field === 'quantity' || field === 'unit_cost_usd' ? parseFloat(val) || 0 : val } : it
    ))
  }

  function removeFormItem(idx: number) {
    setFormItems(prev => prev.filter((_, i) => i !== idx))
  }

  // mode: 'close' = guardar y cerrar | 'another' = guardar y crear otra | 'continue' = guardar y abrir detalle
  async function saveOrder(mode: 'close' | 'another' | 'continue' = 'close') {
    if (!formSupplierName.trim()) { setError('Indique un proveedor'); return }
    if (formItems.length === 0) { setError('Agregue al menos un producto'); return }
    if (formItems.some(i => !(i.quantity >= 1))) { setError('Hay productos con cantidad vacía o en 0'); return }
    setSaving(true); setError('')
    const body = {
      supplier_id: formSupplierId ?? undefined,
      supplier_name: formSupplierName.trim(),
      notes: formNotes || undefined,
      items: formItems.map(i => ({ product_id: i.product_id, quantity: i.quantity, unit_cost_usd: i.unit_cost_usd })),
      ...(!etapas && !editId ? { entrada: true } : {}),
    }
    const url = editId ? `/api/purchases/${editId}` : '/api/purchases'
    const method = editId ? 'PUT' : 'POST'
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const data = await r.json()
    setSaving(false)
    if (!r.ok) { setError(data.error ?? 'Error'); return }
    if (!editId) { try { localStorage.removeItem(claveBorrador) } catch { /* nada */ } setBorrador(null); setRecuperado(false) }
    await reload()

    if (mode === 'another' && !editId) {
      // reset for next order, keep panel open
      setFormSupplierName('')
      setFormSupplierId(null)
      setFormNotes('')
      setFormItems([])
      setProductSearch('')
      setFormMsg('Orden creada. Listo para la siguiente.')
      setTimeout(() => setFormMsg(''), 3000)
    } else if (mode === 'continue') {
      // Open the just-saved order's detail to advance its states
      const targetId = editId ?? data.id
      setShowForm(false)
      const list: PurchaseOrder[] = await fetch('/api/purchases').then(x => x.json())
      const fresh = list.find(o => o.id === targetId)
      if (fresh) setSelected(fresh)
    } else {
      setShowForm(false)
    }
  }

  async function doAction(action: string, note?: string) {
    if (!selected) return
    setSaving(true); setError('')
    const r = await fetch(`/api/purchases/${selected.id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, note }),
    })
    const data = await r.json()
    setSaving(false)
    if (!r.ok) {
      setError(data.error ?? 'Error')
      await reload() // sincroniza la UI con el estado real (pudo cambiar en otra sesión)
      return
    }
    if (action === 'finalize') avisarLlegada()   // 24-11: ¿algo pausado o en 0 en ML ya tiene con qué volver a la venta?
    await reload()
  }

  // Atajo "Ya la tengo": para la compra que ya está en la mano (p. ej. comprada en una tienda) hace
  // de una vez los pasos que faltan: pagada → en camino → recibida COMPLETA → finalizada (carga el
  // inventario). Usa los mismos pasos de siempre; el proceso paso a paso sigue disponible igual.
  async function yaLaTengo() {
    if (!selected) return
    if (!await confirm({
      title: 'Ya la tengo',
      message: 'Se marca pagada, se recibe completa (todas las cantidades de la orden) y se finaliza: el stock entra ahora al inventario. ¿Continuar?',
      confirmText: 'Sí, cargar al inventario',
    })) return
    const o = selected
    const paso = async (ruta: string, body: object, method = 'PUT') => {
      const r = await fetch(`/api/purchases/${o.id}/${ruta}`, {
        method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error ?? 'Error')
    }
    setSaving(true); setError('')
    try {
      let st = o.status
      if (st === 'PENDIENTE') { await paso('status', { action: 'advance' }); st = 'PAGADA' }
      if (st === 'PAGADA') { await paso('status', { action: 'advance' }); st = 'EN_CAMINO' }
      if (st === 'EN_CAMINO') {
        await paso('receive', {
          partial: false,
          items: o.items.map(i => ({ product_id: i.product_id, received_qty: i.quantity - (i.total_received_qty ?? 0) })),
        }, 'POST')
        st = 'RECIBIDA'
      }
      if (st === 'RECIBIDA') await paso('status', { action: 'finalize' })
    } catch (e) {
      setError(`Se avanzó hasta donde se pudo: ${e instanceof Error ? e.message : 'error'}`)
    } finally {
      setSaving(false)
      await reload()
    }
  }

  // Recepción: deshacer último paso (vuelve un estado atrás)
  async function undoLast() {
    if (!selected) return
    // Un paso atrás en cada estado (24-10).
    const MSG: Record<string, string> = {
      PARCIAL: 'Se revertirán TODAS las recepciones parciales y el inventario cargado, volviendo a EN CAMINO.',
      RECIBIDA: 'Se anularán las cantidades recibidas (no se había cargado inventario), volviendo a EN CAMINO.',
      FINALIZADA: 'Se revertirá la finalización (y su inventario), volviendo a RECIBIDA.',
      INCONSISTENTE: 'Se revertirá la finalización (y su inventario), volviendo a RECIBIDA.',
      EN_CAMINO: 'Vuelve a PAGADA.',
      PAGADA: 'Vuelve a PENDIENTE (si el pago anotado era el total de la orden, queda en 0).',
    }
    if (!MSG[selected.status]) return
    if (!await confirm({ title: 'Volver al paso anterior', message: `${MSG[selected.status]} ¿Continuar?`, confirmText: 'Volver' })) return
    await doAction('undo')
  }

  // Recepción: reabrir desde cero (vuelve a EN CAMINO)
  async function resetReception() {
    if (!selected) return
    if (!await confirm({
      title: 'Reabrir recepción',
      message: 'Se revertirá el inventario cargado y se borrarán las cantidades recibidas, volviendo a EN CAMINO para recibir de nuevo. ¿Continuar?',
      confirmText: 'Reabrir',
    })) return
    await doAction('reset_reception')
  }

  // Recepción: finalizar (carga el inventario con lo recibido)
  async function finalizeReception() {
    if (!selected) return
    if (!await confirm({
      title: 'Finalizar recepción',
      message: 'Se cargará al inventario lo recibido y la orden quedará FINALIZADA. ¿Continuar?',
      confirmText: 'Finalizar y cargar',
    })) return
    await doAction('finalize')
  }

  function openReceive() {
    if (!selected) return
    setRecvItems(selected.items.map(i => ({
      product_id: i.product_id,
      product_name: i.product_name,
      product_code: i.product_code,
      expected: i.quantity,
      received_qty: i.quantity - (i.total_received_qty ?? 0),
      already_received: i.total_received_qty ?? 0,
    })))
    setShowReceive(true)
  }

  // Sin casilla "Recepción parcial" (24-10, pedido del dueño): lo decide lo que se pone.
  //   llegó TODO lo que faltaba (o más) → se recibe y se finaliza (carga el inventario y cierra la orden);
  //   llegó MENOS → parcial: lo recibido entra YA al inventario y se puede recibir el resto después.
  const recvFaltan = recvItems.reduce((s, i) => s + Math.max(0, i.expected - i.already_received - i.received_qty), 0)
  const recvTotal = recvItems.reduce((s, i) => s + i.received_qty, 0)
  const recvPend = recvItems.reduce((s, i) => s + Math.max(0, i.expected - i.already_received), 0)
  const recvPartial = recvFaltan > 0
  const recibeTodo = recvItems.length > 0 && recvTotal > 0 && !recvPartial

  async function submitReceive() {
    if (!selected) return

    if (recvTotal === 0) { setError('Indica las cantidades que llegaron'); return }
    // Avisar solo lo que llega DE MÁS (lo que falta es parcial y se muestra en el botón).
    const diffs = recvItems
      .map(i => ({ i, rem: i.expected - i.already_received }))
      .filter(({ i, rem }) => i.received_qty > rem)
      .map(({ i, rem }) => `· ${i.product_name}: esperado ${rem}, recibes ${i.received_qty} (+${i.received_qty - rem})`)
    if (diffs.length > 0) {
      const ok = await confirm({
        title: 'Cantidades distintas a lo esperado',
        message: `Algunos productos se registrarán con una cantidad diferente:\n\n${diffs.join('\n')}\n\nSe registrará tal como lo ingresaste. ¿Continuar?`,
        confirmText: 'Sí, registrar así',
      })
      if (!ok) return
    }

    setSaving(true); setError('')
    const r = await fetch(`/api/purchases/${selected.id}/receive`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        partial: recvPartial,
        items: recvItems.map(i => ({ product_id: i.product_id, received_qty: i.received_qty })),
      }),
    })
    const data = await r.json()
    if (!r.ok) { setSaving(false); setError(data.error ?? 'Error'); return }
    // Llegó todo (23-10): recibir ya la finaliza y carga el inventario; antes eran dos clics seguidos (35 de 36
    // finalizadas a los minutos). Es el mismo "finalize" de siempre: si falla, queda RECIBIDA como antes.
    if (recibeTodo) {
      const f = await fetch(`/api/purchases/${selected.id}/status`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'finalize' }),
      })
      if (!f.ok) setError(`Quedó recibida pero no se pudo finalizar: ${(await f.json().catch(() => ({}))).error ?? 'error'}`)
    }
    setSaving(false)
    setShowReceive(false)
    avisarLlegada()   // 24-11: «Entró mercancía» si algo pausado o en 0 en ML ya tiene inventario
    await reload()
  }

  async function deleteOrder() {
    if (!selected) return
    if (!await confirm({ title: 'Eliminar orden', message: `¿Eliminar la orden ${selected.order_number}? Esta acción no se puede deshacer.`, confirmText: 'Eliminar', danger: true })) return
    setSaving(true)
    const r = await fetch(`/api/purchases/${selected.id}`, { method: 'DELETE' })
    setSaving(false)
    if (!r.ok) { const d = await r.json(); setError(d.error ?? 'Error'); return }
    setSelected(null)
    await reload()
  }

  // Eliminar proveedor (solo si no tiene órdenes; el backend valida y avisa)
  async function deleteSupplier(opt: { id: number; name: string }) {
    if (!await confirm({ title: 'Eliminar proveedor', message: `¿Eliminar el proveedor "${opt.name}"?`, confirmText: 'Eliminar', danger: true })) return
    const r = await fetch(`/api/suppliers/${opt.id}`, { method: 'DELETE' })
    if (!r.ok) {
      const d = await r.json().catch(() => ({}))
      await confirm({ title: 'No se puede eliminar', message: d.error ?? 'El proveedor tiene órdenes registradas.', confirmText: 'Entendido', cancelText: '' })
      return
    }
    setSuppliers(prev => prev.filter(s => s.id !== opt.id))
    if (formSupplierId === opt.id) { setFormSupplierName(''); setFormSupplierId(null) }
  }

  const filteredProducts = products.filter(p =>
    // Los ya agregados no vuelven a salir en la búsqueda (solo hacen ruido).
    !!productSearch.trim() && !formItems.some(i => i.product_id === p.id) && matchTokens(productSearch, p.code, p.name)
  ).slice(0, 10)

  const formTotal = formItems.reduce((s, i) => s + i.quantity * i.unit_cost_usd, 0)

  // ── KPIs (local purchases) ──
  const kpis = {
    pendientes: orders.filter(o => o.status === 'PENDIENTE').length,
    enTransito: orders.filter(o => ['PAGADA', 'EN_CAMINO'].includes(o.status)).length,
    porRecibir: orders.filter(o => ['RECIBIDA', 'PARCIAL'].includes(o.status)).length,
    valorActivo: orders
      .filter(o => !['FINALIZADA'].includes(o.status))
      .reduce((s, o) => s + (o.total_usd || 0), 0),
    // Acompaña a "Valor activo": solo órdenes activas (sin finalizadas).
    totalPagado: orders
      .filter(o => !['FINALIZADA'].includes(o.status))
      .reduce((s, o) => s + (o.total_paid || 0), 0),
  }

  // Finalizadas/Inconsistentes ya no van en chips: viven en la pestaña Historial.
  // El usuario normal solo ve de EN_CAMINO en adelante (ver baseVisible), así que
  // los chips de los pasos previos le darían siempre 0.
  const CHIP_ORDER: ChipFilter[] = isAdmin
    ? ['all','pendientes','pagadas','camino','recibir','parcial']
    : ['all','camino','recibir','parcial']

  return (
    <div className="space-y-4">
      {/* Filtro que llegó por URL desde el dashboard — visible y quitable, para
          que no parezca que faltan órdenes. */}
      {urlStatuses && (
        <div className="flex items-center gap-2 text-xs bg-suave border border-linea text-texto-medio rounded-lg px-3 py-2">
          <span>
            Mostrando solo: <b>{urlStatuses.map(s => STATUS_LABELS[s] ?? s).join(', ')}</b>
          </span>
          <button onClick={clearUrlStatuses} className="ml-auto underline hover:no-underline">
            Ver todas
          </button>
        </div>
      )}

      {/* Toolbar: chips + buscador + nueva compra */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-4 gap-2">
        {!historyMode ? (
          <div className="flex gap-1.5 overflow-x-auto">
            {CHIP_ORDER.map(c => {
              const active = chipFilter === c
              return (
                <button key={c} onClick={() => setChipFilter(c)}
                  className={chipCls(active)}>
                  {CHIP_LABELS[c]} <span className={active ? 'text-sobre-principal/60' : 'text-texto-apagado'}>{chipCount(c)}</span>
                </button>
              )
            })}
          </div>
        ) : <div />}
        <div className="flex gap-2 items-center flex-wrap">
          <input
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar…"
            className="border border-linea-control rounded-lg px-3 py-2 text-sm flex-1 min-w-[140px] md:flex-none md:w-40 focus:outline-none focus:ring-2 focus:ring-foco"
          />
        </div>
      </div>

      {borrador && !showForm && !historyMode && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-atencion-linea bg-atencion-fondo/70 px-4 py-2.5 text-sm">
          <span className="flex items-center gap-2 text-atencion-texto-fuerte">
            <span className="h-2 w-2 shrink-0 rounded-full bg-atencion-vivo" />
            Tienes una compra sin terminar{borrador.supplierName.trim() ? <> de <b>{borrador.supplierName}</b></> : ''}
            {borrador.items.length > 0 && <span className="text-atencion-texto"> · {borrador.items.length} {borrador.items.length === 1 ? 'producto' : 'productos'}</span>}
          </span>
          <span className="flex gap-2">
            <button type="button" onClick={descartarBorrador} className="btn-secondary text-xs">Descartar</button>
            <button type="button" onClick={openCreate} className="btn-primary text-xs">Continuar</button>
          </span>
        </div>
      )}

      {/* Resumen financiero compacto */}
      {verCostos && (
        <div className="text-xs text-texto-tenue -mt-2">
          Valor activo: <span className="font-semibold text-texto">${fmt(kpis.valorActivo)}</span>
          <span className="mx-2 text-texto-minimo">·</span>
          Total pagado: <span className="font-semibold text-listo-texto">${fmt(kpis.totalPagado)}</span>
        </div>
      )}

    {/* Tabla ancha */}
    <div className="bg-tarjeta rounded-xl border border-linea shadow-sm overflow-hidden">
      {/* Celular (20-11): tarjetas; la tabla ancha queda para la computadora. */}
      <div className="md:hidden divide-y divide-linea-suave">
        {visibleOrders.length === 0 && <p className="px-3 py-8 text-center text-texto-apagado">Sin órdenes</p>}
        {paginatedOrders.map(o => {
          const dateSrc = o.updated_at ?? o.created_at
          const date = dateSrc ? new Date(dateSrc).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: '2-digit' }) : ''
          const units     = o.items.reduce((a, i) => a + i.quantity, 0)
          const prods     = o.items.length
          const recUnits  = o.items.reduce((a, i) => a + (i.total_received_qty || i.received_qty || 0), 0)
          const receiving = ['PARCIAL','RECIBIDA'].includes(o.status)
          return (
            <button key={o.id} type="button" onClick={() => setSelected(o)}
              className={`block w-full px-4 py-3 text-left active:bg-suave ${selected?.id === o.id ? 'bg-marca-fondo/70' : ''}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono text-xs font-bold text-texto-fuerte">{o.order_number}
                    {historyMode && (o.is_incomplete || o.status === 'INCONSISTENTE') && <span className="ml-1.5 text-problema-texto-suave" title={o.incomplete_note || o.notes || 'Inconsistente'}>⚠</span>}</div>
                  <div className="truncate text-sm text-texto-medio">{o.supplier_name || '—'}</div>
                </div>
                <span className="shrink-0"><StatusBadge status={o.status} label={STATUS_LABELS[o.status]} /></span>
              </div>
              <div className="mt-1 truncate text-xs text-texto-tenue">
                {o.items.map((i, k) => <span key={i.id}>{k > 0 && <span className="text-texto-minimo"> · </span>}{i.product_name} <span className="text-texto-apagado">x{i.quantity}</span></span>)}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-xs text-texto-tenue">
                <span>{prods} {prods === 1 ? 'producto' : 'productos'}</span>
                <span>{receiving
                  ? <span className={recUnits >= units ? 'font-medium text-listo-texto-suave' : 'font-medium text-atencion-texto-suave'}>{recUnits}/{units}</span>
                  : <span className="font-medium text-texto-medio">{units}</span>} und</span>
                {verCostos && <span className="font-semibold text-texto-fuerte">${fmt(o.total_usd)}</span>}
                <span className="ml-auto text-texto-apagado">{date}</span>
              </div>
            </button>
          )
        })}
      </div>
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-suave text-xs text-texto-tenue">
            <tr className="border-b border-linea-suave">
              <SortableTh label="Orden" sortKey="order_number" sort={sort} onSort={onSort} />
              <SortableTh label="Proveedor" sortKey="supplier" sort={sort} onSort={onSort} />
              <th className="px-3 py-2 text-left">Detalle</th>
              <SortableTh label="Productos" sortKey="productos" sort={sort} onSort={onSort} align="right" title="Productos distintos (completos/total en recepción)" />
              <SortableTh label="Cantidad" sortKey="cantidad" sort={sort} onSort={onSort} align="right" title="Unidades totales (recibidas/total en recepción)" />
              {verCostos && <SortableTh label="Total" sortKey="total" sort={sort} onSort={onSort} align="right" />}
              <SortableTh label="Últ. mov." sortKey="updated_at" sort={sort} onSort={onSort} align="right" title="Fecha del último movimiento" />
              <SortableTh label="Estado" sortKey="estado" sort={sort} onSort={onSort} align="center" />
              {historyMode && <th className="px-2 py-2 text-center">Inconsistente</th>}
            </tr>
          </thead>
          <tbody>
            {visibleOrders.length === 0 && (
              <tr><td colSpan={(verCostos ? 8 : 7) + (historyMode ? 1 : 0)} className="px-3 py-8 text-center text-texto-apagado">Sin órdenes</td></tr>
            )}
            {paginatedOrders.map((o, idx) => {
              const dateSrc = o.updated_at ?? o.created_at
              const date = dateSrc ? new Date(dateSrc).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: '2-digit' }) : ''
              const units     = o.items.reduce((a, i) => a + i.quantity, 0)
              const prods     = o.items.length
              const recUnits  = o.items.reduce((a, i) => a + (i.total_received_qty || i.received_qty || 0), 0)
              const recProds  = o.items.filter(i => (i.total_received_qty || i.received_qty || 0) >= i.quantity).length
              const receiving = ['PARCIAL','RECIBIDA'].includes(o.status)
              return (
                <tr key={o.id} onClick={() => setSelected(o)}
                  className={`border-b border-linea-tenue hover:bg-suave cursor-pointer ${idx % 2 ? 'bg-suave/40' : ''} ${selected?.id === o.id ? 'bg-marca-fondo/70' : ''}`}>
                  <td className="px-3 py-2 font-mono text-xs font-bold text-texto-fuerte whitespace-nowrap">{o.order_number}</td>
                  <td className="px-3 py-2 text-texto-medio max-w-[12rem] truncate">{o.supplier_name || '—'}</td>
                  <td className="px-3 py-2 text-xs text-texto-tenue max-w-[18rem] truncate cursor-help"
                    title={itemsTooltip(o.items, o.notes)}>
                    {o.items.map((i, k) => (
                      <span key={i.id}>
                        {k > 0 && <span className="text-texto-minimo"> · </span>}
                        <FotoProducto id={i.product_id} nombre={i.product_name} tam="xs" className="mr-1 inline-block align-middle" />{i.product_name} <span className="text-texto-apagado">x{i.quantity}</span>
                      </span>
                    ))}
                    {o.notes && <span className="text-texto-tenue italic"> · {o.notes}</span>}
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    {receiving ? (
                      <span className={recProds >= prods ? 'text-listo-texto-suave font-medium' : 'text-atencion-texto-claro font-medium'}>
                        {recProds}/{prods}
                      </span>
                    ) : (
                      <span className="text-texto-medio font-medium">{prods}</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    {receiving ? (
                      <span className={recUnits >= units ? 'text-listo-texto-suave font-medium' : 'text-atencion-texto-claro font-medium'}>
                        {recUnits}/{units}
                      </span>
                    ) : (
                      <span className="text-texto-medio font-medium">{units}</span>
                    )}
                    <span className="text-texto-apagado text-xs"> und</span>
                  </td>
                  {verCostos && <td className="px-3 py-2 text-right font-bold text-texto-fuerte whitespace-nowrap">${fmt(o.total_usd)}</td>}
                  <td className="px-3 py-2 text-right text-texto-apagado text-xs whitespace-nowrap">{date}</td>
                  <td className="px-3 py-2 text-center">
                    <StatusBadge status={o.status} label={STATUS_LABELS[o.status]} />
                  </td>
                  {historyMode && (
                    <td className="px-2 py-2 text-center">
                      {(o.is_incomplete || o.status === 'INCONSISTENTE') ? (
                        <span className="text-problema-texto-suave cursor-help" title={o.incomplete_note || o.notes || 'Inconsistente'}>⚠</span>
                      ) : (
                        <span className="text-texto-minimo text-xs">—</span>
                      )}
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <Pagination total={visibleOrders.length} page={page} pageSize={PAGE_SIZE} onChange={setPage} />
    </div>

    {/* Slide-over detalle */}
    {selected && (
      <div className="fixed inset-0 z-50">
        <div className="absolute inset-0 bg-velo/30" onClick={() => setSelected(null)} />
        <div className="absolute right-0 top-0 h-full w-full max-w-2xl bg-tarjeta shadow-2xl flex flex-col overflow-y-auto md:overflow-hidden">
          {/* Header (celular: se desplaza junto con los productos) */}
          <div className="p-4 sm:p-5 border-b border-linea-suave shrink-0">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-xl font-bold text-texto font-mono">{selected.order_number}</h3>
                <p className="text-texto-suave mt-1">{selected.supplier_name}</p>
                {selected.reopen_count > 0 && (
                  <p className="text-xs text-atencion-texto-suave mt-1">Reabierta {selected.reopen_count} vez(ces)</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-3 py-1 rounded-full text-sm font-semibold ${STATUS_COLORS[selected.status] ?? 'bg-relleno'}`}>
                  {STATUS_LABELS[selected.status] ?? selected.status}
                </span>
                <button onClick={() => setSelected(null)} aria-label="Cerrar" className="-mr-2 p-2 text-texto-apagado hover:text-texto-medio text-xl leading-none">×</button>
              </div>
            </div>

            <div className="mt-4 border-t border-linea-suave pt-3">
              <Stepper
                steps={LOCAL_STEPS}
                current={selected.status === 'PARCIAL' ? 'RECIBIDA' : selected.status === 'REABIERTA' ? 'PENDIENTE' : selected.status}
                terminal="INCONSISTENTE"
              />
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-sm">
              {verCostos && (
                <div>
                  <span className="text-texto-tenue">Total:</span>
                  <span className="ml-2 font-semibold">${fmt(selected.total_usd)}</span>
                </div>
              )}
              {selected.received_by && (
                <div>
                  <span className="text-texto-tenue">Recibido por:</span>
                  <span className="ml-2">{selected.received_by}</span>
                </div>
              )}
              {selected.notes && (
                <div className="sm:col-span-2">
                  <span className="text-texto-tenue">Notas:</span>
                  <span className="ml-2 text-texto-tenue italic">{selected.notes}</span>
                </div>
              )}
              {selected.is_incomplete && selected.incomplete_note && (
                <div className="sm:col-span-2 text-problema-texto-suave">
                  <span className="font-semibold">Inconsistencia:</span>
                  <span className="ml-2">{selected.incomplete_note}</span>
                </div>
              )}
            </div>

            {error && <div className="mt-3 bg-problema-fondo text-problema-texto p-3 rounded text-sm">{error}</div>}

            {['PAGADA','EN_CAMINO','RECIBIDA','PARCIAL'].includes(selected.status) && (
              <div className="mt-4">
                <a href={`/recepcion/local/${selected.id}`} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm px-3 py-1.5 border border-linea-control rounded-lg text-texto-medio hover:bg-suave">
                  🖨 Imprimir lista de recepción
                </a>
              </div>
            )}

            {isAdmin && !historyMode && (
              <div className="mt-4 flex flex-wrap gap-2">
                {(selected.status === 'PENDIENTE' || selected.status === 'REABIERTA') && (
                  <>
                    <button onClick={() => openEdit(selected)} className="btn-secondary text-sm">Editar</button>
                    <button onClick={() => doAction('advance')} disabled={saving} className="btn-primary text-sm">Marcar Pagada</button>
                    {selected.status === 'PENDIENTE' && (
                      <button onClick={yaLaTengo} disabled={saving} className="btn-secondary text-sm"
                        title="La compra ya está en tu mano: la marca pagada, recibida completa y finalizada (carga el inventario)">✓ Ya la tengo</button>
                    )}
                    <button onClick={deleteOrder} disabled={saving} className="btn-danger text-sm">Eliminar</button>
                  </>
                )}
                {selected.status === 'PAGADA' && (
                  <>
                    <button onClick={() => doAction('advance')} disabled={saving} className="btn-primary text-sm">En Camino</button>
                    <button onClick={yaLaTengo} disabled={saving} className="btn-secondary text-sm"
                      title="Ya la recibiste: la marca recibida completa y finalizada (carga el inventario)">✓ Ya la tengo</button>
                  </>
                )}
                {selected.status === 'EN_CAMINO' && (
                  <>
                    <button onClick={openReceive} className="btn-primary text-sm">Recibir</button>
                    <button onClick={yaLaTengo} disabled={saving} className="btn-secondary text-sm"
                      title="Llegó completa: la recibe con todas las cantidades y la finaliza (carga el inventario)">✓ Llegó completa</button>
                  </>
                )}
                {selected.status === 'RECIBIDA' && (
                  <>
                    <button onClick={() => doAction('finalize')} disabled={saving} className="btn-primary text-sm">Finalizar</button>
                    <button onClick={() => setShowIncNote(true)} className="btn-secondary text-sm">Inconsistente</button>
                  </>
                )}
                {selected.status === 'PARCIAL' && (
                  <>
                    <button onClick={openReceive} className="btn-primary text-sm">Recibir Más</button>
                    <button onClick={() => doAction('finalize')} disabled={saving} className="btn-secondary text-sm">Finalizar</button>
                  </>
                )}
                {/* Un paso atrás en cada estado (24-10): el de abajo es reabrir desde cero. */}
                {['PAGADA','EN_CAMINO','RECIBIDA','PARCIAL','FINALIZADA','INCONSISTENTE'].includes(selected.status) && (
                  <button onClick={undoLast} disabled={saving} className="btn-secondary text-sm">↩ Volver al paso anterior</button>
                )}
                {['FINALIZADA','INCONSISTENTE','RECIBIDA','PARCIAL','PAGADA','EN_CAMINO','REABIERTA'].includes(selected.status) && (
                  <button onClick={() => doAction('reopen')} disabled={saving} className="btn-warning text-sm">Reabrir orden desde cero</button>
                )}
              </div>
            )}
            {!isAdmin && !historyMode && (
              <div className="mt-4 flex flex-wrap gap-2">
                {selected.status === 'EN_CAMINO' && (
                  <button onClick={openReceive} className="btn-primary text-sm">Recibir Mercancía</button>
                )}
                {selected.status === 'PARCIAL' && (
                  <button onClick={openReceive} className="btn-primary text-sm">Recibir Más</button>
                )}
                {['RECIBIDA','PARCIAL'].includes(selected.status) && (
                  <button onClick={finalizeReception} disabled={saving} className="btn-primary text-sm">
                    ✓ Finalizar y cargar al inventario
                  </button>
                )}
                {['PARCIAL','RECIBIDA','FINALIZADA','INCONSISTENTE'].includes(selected.status) && (
                  <>
                    <button onClick={undoLast} disabled={saving} className="btn-secondary text-sm">↩ Deshacer último</button>
                    <button onClick={resetReception} disabled={saving} className="btn-warning text-sm">Reabrir recepción</button>
                  </>
                )}
              </div>
            )}
            {/* En Historial el usuario normal puede reabrir una compra ya finalizada
                (p.ej. para corregir una recepción incompleta): vuelve a EN CAMINO y
                reaparece en su lista activa para recibir de nuevo. */}
            {!isAdmin && historyMode && ['FINALIZADA','INCONSISTENTE'].includes(selected.status) && (
              <div className="mt-4 flex flex-wrap gap-2">
                <button onClick={resetReception} disabled={saving} className="btn-warning text-sm">Reabrir recepción</button>
              </div>
            )}
            {isAdmin && historyMode && ['FINALIZADA','INCONSISTENTE'].includes(selected.status) && (
              <div className="mt-4 flex flex-wrap gap-2">
                <button onClick={undoLast} disabled={saving} className="btn-secondary text-sm">↩ Volver al paso anterior</button>
                <button onClick={() => doAction('reopen')} disabled={saving} className="btn-warning text-sm">Reabrir orden desde cero</button>
              </div>
            )}
          </div>

          {/* Items table */}
          <div className="md:flex-1 md:overflow-y-auto">
            <div className="px-4 sm:px-5 py-3 border-b border-linea bg-suave sticky top-0 z-10">
              <h4 className="font-semibold text-texto-medio text-sm">Productos ({selected.items.length})</h4>
            </div>
            <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-suave text-texto-tenue text-xs">
                <tr>
                  <th className="px-2 sm:px-4 py-2 text-left">Producto</th>
                  <th className="px-2 sm:px-4 py-2 text-right">Cant.</th>
                  {verCostos && <th className="hidden sm:table-cell px-4 py-2 text-right">C/U</th>}
                  {verCostos && <th className="px-2 sm:px-4 py-2 text-right">Total</th>}
                  <th className="px-2 sm:px-4 py-2 text-right">Recibido</th>
                </tr>
              </thead>
              <tbody>
                {selected.items.map((item, idx) => (
                  <tr key={idx} className="border-t border-linea-suave hover:bg-suave">
                    <td className="px-2 sm:px-4 py-2">
                      <div className="flex items-center gap-2"><FotoProducto id={item.product_id} nombre={item.product_name} tam="xs" /><span>
                      <span className="block sm:inline text-texto-tenue font-mono text-xs sm:mr-2">{item.product_code}</span>
                      {item.product_name}
                      </span></div>
                    </td>
                    <td className="px-2 sm:px-4 py-2 text-right">{item.quantity}</td>
                    {verCostos && <td className="hidden sm:table-cell px-4 py-2 text-right whitespace-nowrap">${fmt(item.unit_cost_usd)}</td>}
                    {verCostos && <td className="px-2 sm:px-4 py-2 text-right font-semibold whitespace-nowrap">${fmt(item.total_cost_usd)}</td>}
                    <td className="px-2 sm:px-4 py-2 text-right">
                      {(() => {
                        // total_received_qty puede venir 0/null en finalizadas (datos legacy
                        // o vía "completa"): una FINALIZADA está recibida al 100%.
                        const rec = item.total_received_qty || item.received_qty ||
                          (selected.status === 'FINALIZADA' ? item.quantity : 0)
                        return (
                          <span className={rec >= item.quantity ? 'text-listo-texto-suave font-semibold' : 'text-atencion-texto-claro'}>
                            {rec}/{item.quantity}
                          </span>
                        )
                      })()}
                    </td>
                  </tr>
                ))}
                {verCostos && (
                  <tr className="border-t border-linea-suave bg-suave font-semibold">
                    <td colSpan={2} className="px-2 sm:px-4 py-2 text-right text-texto-suave">Total:</td>
                    <td className="hidden sm:table-cell" />
                    <td className="px-2 sm:px-4 py-2 text-right whitespace-nowrap">${fmt(selected.total_usd)}</td>
                    <td />
                  </tr>
                )}
              </tbody>
            </table>
            </div>
          </div>
        </div>
      </div>
    )}

      {/* Create/Edit slide-over */}
      {showForm && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-velo/30" onClick={() => setShowForm(false)} />
          <div className="absolute right-0 top-0 h-full w-full max-w-2xl bg-tarjeta shadow-2xl flex flex-col">
            <div className="p-4 sm:p-5 border-b border-linea flex justify-between gap-3 shrink-0">
              <div>
                <h3 className="font-semibold text-lg">{editId ? 'Editar orden' : etapas ? 'Nueva orden de compra' : 'Nueva compra'}</h3>
                {!etapas && !editId && (
                  <p className="text-xs text-texto-tenue mt-0.5">Se suma al stock al guardar, y el costo de cada producto pasa a ser lo que pagaste.</p>
                )}
              </div>
              <button onClick={() => setShowForm(false)} aria-label="Cerrar" className="-mr-2 -mt-1 self-start p-2 text-texto-apagado hover:text-texto-medio text-xl leading-none">×</button>
            </div>
            <div className="p-4 sm:p-5 space-y-4 flex-1 overflow-y-auto">
              {error && <div className="bg-problema-fondo text-problema-texto p-3 rounded text-sm">{error}</div>}
              {formMsg && <div className="bg-listo-fondo text-listo-texto border border-listo-linea p-3 rounded text-sm">{formMsg}</div>}
              {recuperado && !editId && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-atencion-linea bg-atencion-fondo px-3 py-2 text-xs text-atencion-texto-fuerte">
                  <span>Seguiste donde lo dejaste: esta compra no se había guardado.</span>
                  <button type="button" onClick={descartarBorrador} className="font-semibold text-atencion-texto-medio underline-offset-2 hover:underline">Empezar de cero</button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-texto-medio mb-1">Proveedor *</label>
                  <Combobox
                    value={formSupplierName}
                    options={suppliers}
                    placeholder="Escribe o busca el proveedor…"
                    onChange={(name, id) => { setFormSupplierName(name); setFormSupplierId(id) }}
                    onDelete={deleteSupplier}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-texto-medio mb-1">Notas</label>
                  <input
                    value={formNotes}
                    onChange={e => setFormNotes(e.target.value)}
                    className="w-full border border-linea-control rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foco"
                    placeholder="Notas opcionales..."
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-texto-medio mb-1">Buscar Producto</label>
                <div className="relative">
                  <input
                    value={productSearch}
                    onChange={e => { setProductSearch(e.target.value); setShowProductList(true) }}
                    onFocus={() => setShowProductList(true)}
                    placeholder="Código o nombre..."
                    className="w-full border border-linea-control rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foco"
                  />
                  {showProductList && filteredProducts.length > 0 && (
                    <div className="absolute z-10 w-full mt-1 bg-tarjeta border border-linea rounded shadow-lg max-h-48 overflow-y-auto">
                      {filteredProducts.map(p => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => addProductToForm(p)}
                          className="w-full text-left px-3 py-2 text-sm hover:bg-suave flex justify-between gap-2"
                        >
                          <span className="flex min-w-0 items-center gap-2"><FotoProducto id={p.id} nombre={p.name} tam="xs" /><span className="truncate">
                            <span className="font-mono text-texto-tenue mr-2">{p.code}</span>
                            {p.name}
                          </span></span>
                          {(p.total_cost ?? 0) > 0 && (
                            <span className="text-texto-apagado whitespace-nowrap">${fmt(p.total_cost!)}</span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {formItems.length > 0 && (
                <div className="border border-linea rounded overflow-hidden">
                  {/* Celular (20-11): cada producto en dos líneas (nombre arriba; cantidad, costo y total abajo). */}
                  <div className="sm:hidden divide-y divide-linea-suave">
                    {formItems.map((item, idx) => (
                      <div key={idx} className="px-3 py-2.5 space-y-2">
                        <div className="flex items-start gap-2 text-xs">
                          <FotoProducto id={item.product_id} nombre={item.product_name} tam="xs" />
                          <span className="min-w-0 flex-1"><span className="text-texto-apagado mr-1">{item.product_code}</span>{item.product_name}</span>
                          <button type="button" onClick={() => removeFormItem(idx)} aria-label="Quitar" className="-mr-1 -mt-1 px-2 py-1 text-lg leading-none text-problema-texto-tenue hover:text-problema-texto-suave">×</button>
                        </div>
                        <div className="flex items-end gap-2">
                          <label className="w-20 text-[11px] text-texto-tenue">Cant.
                            <NumberInput int min={1} value={item.quantity}
                              onValueChange={n => updateFormItem(idx, 'quantity', String(n))}
                              className="mt-0.5 w-full text-right border border-linea rounded px-2 py-1 text-sm" />
                          </label>
                          <label className="w-28 text-[11px] text-texto-tenue">Costo U.
                            <NumberInput min={0} step="0.01" value={item.unit_cost_usd}
                              onValueChange={n => updateFormItem(idx, 'unit_cost_usd', String(n))}
                              className="mt-0.5 w-full text-right border border-linea rounded px-2 py-1 text-sm" />
                          </label>
                          <span className="ml-auto pb-1.5 text-right text-sm font-semibold">${fmt(item.quantity * item.unit_cost_usd)}</span>
                        </div>
                      </div>
                    ))}
                    <div className="flex justify-between bg-suave px-3 py-2 text-sm">
                      <span className="font-semibold">Total:</span><span className="font-bold">${fmt(formTotal)}</span>
                    </div>
                  </div>
                  <table className="hidden sm:table w-full text-sm">
                    <thead className="bg-suave text-xs text-texto-tenue">
                      <tr>
                        <th className="px-3 py-2 text-left">Producto</th>
                        <th className="px-3 py-2 text-right w-20">Cant.</th>
                        <th className="px-3 py-2 text-right w-28">Costo U.</th>
                        <th className="px-3 py-2 text-right w-28">Total</th>
                        <th className="px-3 py-2 w-10" />
                      </tr>
                    </thead>
                    <tbody>
                      {formItems.map((item, idx) => (
                        <tr key={idx} className="border-t border-linea-suave">
                          <td className="px-3 py-1.5 text-xs">
                            <div className="flex items-center gap-2"><FotoProducto id={item.product_id} nombre={item.product_name} tam="xs" /><span>
                            <span className="text-texto-apagado mr-1">{item.product_code}</span>
                            {item.product_name}
                            </span></div>
                          </td>
                          <td className="px-3 py-1.5">
                            <NumberInput
                              int min={1}
                              value={item.quantity}
                              onValueChange={n => updateFormItem(idx, 'quantity', String(n))}
                              className="w-full text-right border border-linea rounded px-2 py-1 text-sm"
                            />
                          </td>
                          <td className="px-3 py-1.5">
                            <NumberInput
                              min={0} step="0.01"
                              value={item.unit_cost_usd}
                              onValueChange={n => updateFormItem(idx, 'unit_cost_usd', String(n))}
                              className="w-full text-right border border-linea rounded px-2 py-1 text-sm"
                            />
                          </td>
                          <td className="px-3 py-1.5 text-right font-semibold">
                            ${fmt(item.quantity * item.unit_cost_usd)}
                          </td>
                          <td className="px-3 py-1.5 text-center">
                            <button onClick={() => removeFormItem(idx)} className="text-problema-texto-tenue hover:text-problema-texto-suave">×</button>
                          </td>
                        </tr>
                      ))}
                      <tr className="border-t border-linea-suave bg-suave">
                        <td colSpan={3} className="px-3 py-2 text-right font-semibold text-sm">Total:</td>
                        <td className="px-3 py-2 text-right font-bold">${fmt(formTotal)}</td>
                        <td />
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="p-4 sm:p-5 border-t border-linea flex flex-wrap justify-end gap-2 shrink-0 bg-suave">
              <button onClick={() => setShowForm(false)} className="btn-secondary">Cancelar</button>
              {editId ? (
                <button onClick={() => saveOrder('close')} disabled={saving} className="btn-primary">
                  {saving ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              ) : !etapas ? (
                <button onClick={() => saveOrder('close')} disabled={saving} className="btn-primary">
                  {saving ? 'Guardando...' : 'Registrar entrada'}
                </button>
              ) : (
                <>
                  <button onClick={() => saveOrder('close')} disabled={saving} className="btn-secondary">
                    {saving ? 'Guardando...' : 'Crear Orden'}
                  </button>
                  <button onClick={() => saveOrder('continue')} disabled={saving} className="btn-primary">
                    {saving ? 'Guardando...' : 'Crear y continuar'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Receive Modal */}
      {showReceive && (
        <div className="fixed inset-0 bg-velo/50 flex items-end sm:items-center justify-center z-50 sm:p-4">
          {/* 20-11: alto máximo y lista desplazable; Cancelar/Confirmar siempre a la vista (antes en el celular quedaban fuera). */}
          <div className="bg-tarjeta rounded-t-2xl sm:rounded-lg w-full max-w-lg max-h-[90vh] flex flex-col">
            <div className="p-4 sm:p-5 border-b border-linea flex justify-between gap-3 shrink-0">
              <h3 className="font-semibold text-lg">Recibir Mercancía — {selected?.order_number}</h3>
              <button onClick={() => setShowReceive(false)} aria-label="Cerrar" className="-mr-2 -mt-1 self-start p-2 text-texto-apagado hover:text-texto-suave text-xl leading-none">×</button>
            </div>
            <div className="p-4 sm:p-5 space-y-4 flex-1 overflow-y-auto">
              {error && <div className="bg-problema-fondo text-problema-texto p-3 rounded text-sm">{error}</div>}
              <table className="w-full text-sm">
                <thead className="bg-suave text-xs text-texto-tenue">
                  <tr>
                    <th className="px-2 sm:px-3 py-2 text-left">Producto</th>
                    <th className="px-2 sm:px-3 py-2 text-right">Esperado</th>
                    <th className="px-2 sm:px-3 py-2 text-right w-24">Recibir</th>
                  </tr>
                </thead>
                <tbody>
                  {recvItems.map((item, idx) => (
                    <tr key={idx} className="border-t border-linea-suave">
                      <td className="px-2 sm:px-3 py-2 text-xs">
                        <div className="flex items-center gap-2"><FotoProducto id={item.product_id} nombre={item.product_name} /><span>
                        <span className="text-texto-apagado mr-1">{item.product_code}</span>
                        {item.product_name}
                        {item.already_received > 0 && (
                          <span className="ml-1 text-atencion-texto-claro">(ya {item.already_received})</span>
                        )}
                        </span></div>
                      </td>
                      <td className="px-2 sm:px-3 py-2 text-right text-texto-tenue">{item.expected - item.already_received}</td>
                      <td className="px-2 sm:px-3 py-2">
                        <NumberInput
                          int min={0}
                          value={item.received_qty}
                          onValueChange={n => setRecvItems(prev =>
                            prev.map((r, i) => i === idx ? { ...r, received_qty: n } : r)
                          )}
                          className="w-full text-right border border-linea rounded px-2 py-1"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <p className={`text-xs ${recvPartial ? 'text-atencion-texto-medio' : 'text-texto-tenue'}`}>
                {recvTotal === 0 ? 'Pon las cantidades que llegaron.'
                  : recvPartial ? `Faltan ${recvFaltan} por llegar: lo recibido entra ya al inventario y la orden queda Parcial para recibir el resto (o Finalizar si no llega más).`
                  : 'Llegó todo lo esperado: queda finalizada y se carga al inventario.'}
              </p>
            </div>
            <div className="p-4 sm:p-5 border-t border-linea flex flex-wrap justify-end gap-3 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-5">
              <button onClick={() => setShowReceive(false)} className="btn-secondary">Cancelar</button>
              <button onClick={submitReceive} disabled={saving} className="btn-primary">
                {saving ? 'Guardando...' : recibeTodo ? 'Recibir y finalizar' : recvPartial ? `Recibir ${recvTotal} de ${recvPend}` : 'Confirmar Recepción'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inconsistente note modal */}
      {showIncNote && (
        <div className="fixed inset-0 bg-velo/50 flex items-center justify-center z-50 p-4">
          <div className="bg-tarjeta rounded-lg w-full max-w-sm">
            <div className="p-5 border-b border-linea">
              <h3 className="font-semibold">Marcar como Inconsistente</h3>
            </div>
            <div className="p-5">
              <label className="block text-sm font-medium text-texto-medio mb-1">Nota explicativa *</label>
              <textarea
                value={incNote}
                onChange={e => setIncNote(e.target.value)}
                rows={3}
                className="w-full border border-linea-control rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foco"
                placeholder="Describe la inconsistencia..."
              />
            </div>
            <div className="p-5 border-t border-linea flex justify-end gap-3">
              <button onClick={() => setShowIncNote(false)} className="btn-secondary">Cancelar</button>
              <button
                onClick={async () => {
                  if (!incNote.trim()) return
                  await doAction('inconsistente', incNote)
                  setShowIncNote(false)
                  setIncNote('')
                }}
                disabled={saving || !incNote.trim()}
                className="btn-danger"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
