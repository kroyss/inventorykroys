'use client'
import { useState, useEffect, useCallback, useMemo } from 'react'
import { FotoProducto } from '@/components/ui/FotoProducto'
import type { ImportOrder, Supplier, UserRole } from '@/lib/types'
import ImportsForm from './ImportsForm'
import ImportFiles from './ImportFiles'
import { Stepper, KPICard, int, Pagination, StatusBadge, chipCls } from '@/components/ui'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { itemsTooltip } from '@/lib/itemsTooltip'
import { blockNumberKeys, blockIntKeys } from '@/lib/inputGuards'
import NumberInput from '@/components/ui/NumberInput'
import { useDeepLinkList } from '@/lib/useDeepLinkParam'
import { matchFuzzy, dateTokens } from '@/lib/search'
import { SortableTh, toggleSort, type SortState } from './SortableTh'
import { Combobox } from '@/components/ui/Combobox'
import type { AccesoCompras } from '@/lib/permisos'
import { avisarLlegada } from '@/lib/avisoLlegada'

const PAGE_SIZE = 15

// Main 12-state flow (terminal INCONSISTENTE shown off-path)
const IMPORT_STEPS = [
  { key: 'PENDIENTE',           label: 'Pendiente' },
  { key: 'PAGO_PARCIAL',        label: '50%' },
  { key: 'ESPERANDO_FOTOS',     label: 'Fotos' },
  { key: 'PAGADA',              label: '100%' },
  { key: 'EN_TRANSITO',         label: 'Tránsito' },
  { key: 'ADUANA',              label: 'Aduana' },
  { key: 'EN_IMPORTADOR_PAGAR', label: 'Importador' },
  { key: 'EN_CAMINO',           label: 'En camino' },
  { key: 'RECIBIDA',            label: 'Recibida' },
  { key: 'FINALIZADA',          label: 'Finalizada' },
]

const fmt = (n: number) =>
  Number(n).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const STATUS_LABELS: Record<string, string> = {
  PENDIENTE:           'Pendiente',
  PAGO_PARCIAL:        'Pago 50%',
  ESPERANDO_FOTOS:     'Esperando fotos',
  PAGADA:              'Pagada 100%',
  EN_TRANSITO:         'En tránsito',
  ADUANA:              'En aduana',
  EN_IMPORTADOR_PAGAR: 'Importador por pagar',
  EN_CAMINO:           'En camino',
  RECIBIDA:            'Recibida',
  PARCIAL:             'Parcial',
  FINALIZADA:          'Finalizada',
  INCONSISTENTE:       'Inconsistente',
}

// Estados aceptados en ?estado= (deep-link desde las cards del dashboard)
const IMPORT_STATUSES = Object.keys(STATUS_LABELS) as readonly string[]

const STATUS_COLORS: Record<string, string> = {
  PENDIENTE:           'bg-relleno text-texto-medio',
  PAGO_PARCIAL:        'bg-relleno text-texto-medio',
  ESPERANDO_FOTOS:     'bg-relleno text-texto-medio',
  PAGADA:              'bg-relleno text-texto-medio',
  EN_TRANSITO:         'bg-relleno text-texto-medio',
  ADUANA:              'bg-relleno text-texto-medio',
  EN_IMPORTADOR_PAGAR: 'bg-relleno text-texto-medio',
  EN_CAMINO:           'bg-relleno text-texto-medio',
  RECIBIDA:            'bg-relleno text-texto-medio',
  PARCIAL:             'bg-relleno text-texto-medio',
  FINALIZADA:          'bg-relleno text-texto-medio',
  INCONSISTENTE:       'bg-relleno text-texto-medio',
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
  initialOrders: ImportOrder[]
  suppliers: Supplier[]
  acceso: AccesoCompras
  historyMode?: boolean
  /** Aviso al padre (ComprasTabs) tras cualquier cambio, para refrescar contadores y la otra pestaña. */
  onChanged?: () => void
  /** El padre pide abrir el form de creación (botón unificado "+ Compra"). */
  autoCreate?: boolean
  onAutoCreateHandled?: () => void
}

export default function ImportsClient({ initialOrders, suppliers, acceso, historyMode = false, onChanged, autoCreate = false, onAutoCreateHandled }: Props) {
  // Permisos (lib/permisos.ts): crear/editar importaciones y ver costos van por separado.
  const isAdmin = acceso.editar
  const verCostos = acceso.costos
  const confirm = useConfirm()

  const [orders, setOrders]       = useState<ImportOrder[]>(initialOrders)
  const [selected, setSelected]   = useState<ImportOrder | null>(null)
  type ChipFilter = 'all' | 'porPagar' | 'transito' | 'aduana' | 'camino' | 'recibir' | 'parcial' | 'inconsistentes' | 'finalizadas'
  const [chipFilter, setChipFilter] = useState<ChipFilter>('all')
  const [search, setSearch] = useState('')
  const [busy, setBusy]           = useState(false)
  const [error, setError]         = useState<string | null>(null)
  const [showForm, setShowForm]   = useState(false)
  const [editing, setEditing]     = useState<ImportOrder | null>(null)

  // Receive modal
  const [showReceive, setShowReceive]   = useState(false)
  const [recvItems, setRecvItems]       = useState<RecvItem[]>([])

  // Inline state inputs
  const [trackingInput, setTrackingInput] = useState('')
  const [shippingInput, setShippingInput] = useState('')
  const [boxCountInput, setBoxCountInput] = useState('')
  const [notesInput, setNotesInput]       = useState('')
  const [incNote, setIncNote]             = useState('')
  const [showIncNote, setShowIncNote]     = useState(false)
  const [showPay, setShowPay]             = useState<'50' | '100' | null>(null)
  // Datos de envío (tracking + contenedor + transportista): editables en cualquier
  // estado post-pago (no solo PAGADA), para poder completar órdenes viejas.
  // Transportista = origin_country (mismo campo que usa el form de creación,
  // pese al nombre de columna — NO es shipping_company, esa columna no se usa).
  const [containers,  setContainers]        = useState<{ id: number; code: string }[]>([])
  const [trkContName, setTrkContName]       = useState('')
  const [trkContId,   setTrkContId]         = useState<number | null>(null)
  const [carrierInput, setCarrierInput]     = useState('')
  const [trkSaved,    setTrkSaved]          = useState(false)  // feedback "guardado"
  const carrierNames = useMemo(
    () => [...new Set(orders.map(o => o.origin_country).filter(Boolean) as string[])].sort(),
    [orders]
  )

  // Modal "fotos visibles al usuario" al pasar EN_IMPORTADOR_PAGAR → EN_CAMINO
  type VisFile = { id: number; file_name: string; file_type: string | null; visible_to_user: boolean }
  const [showVisModal, setShowVisModal] = useState(false)
  const [visFiles,     setVisFiles]     = useState<VisFile[]>([])
  const [visSel,       setVisSel]       = useState<Set<number>>(new Set())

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
      if (showVisModal)     { setShowVisModal(false) }
      else if (showIncNote) { setShowIncNote(false); setIncNote('') }
      else if (showPay)     { closePay() }
      else if (showReceive) { setShowReceive(false) }
      else if (showForm)    { setShowForm(false); setEditing(null) }
      else if (selected)    { setSelected(null) }
    }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [showVisModal, showIncNote, showPay, showReceive, showForm, selected])

  // Contenedores activos (abiertos / en tránsito) para asignar una orden
  const loadActiveContainers = useCallback(async () => {
    try {
      const r = await fetch('/api/containers', { cache: 'no-store' })
      if (r.ok) {
        const all = await r.json() as { id: number; code: string; status: string }[]
        setContainers(all.filter(c => c.status === 'ABIERTO' || c.status === 'EN_TRANSITO'))
      }
    } catch { /* sin contenedores, igual se puede crear */ }
  }, [])

  // Al abrir una orden, pre-carga tracking/contenedor/transportista ya guardados
  // (para poder completarlos por tandas, o corregir órdenes que ya avanzaron de
  // estado y quedaron con estos campos vacíos).
  useEffect(() => {
    setTrackingInput(selected?.tracking_number ?? '')
    setTrkContName(selected?.container_code ?? '')
    setTrkContId(selected?.container_id ?? null)
    setCarrierInput(selected?.origin_country ?? '')
    if (isAdmin && selected && selected.status !== 'PENDIENTE') loadActiveContainers()
  }, [selected, isAdmin, loadActiveContainers])

  // Botón unificado "+ Compra" del padre: abre el form de importación al activarse
  useEffect(() => {
    if (autoCreate && !historyMode && isAdmin) { setEditing(null); setShowForm(true); onAutoCreateHandled?.() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoCreate])

  const reload = useCallback(async () => {
    const r = await fetch('/api/imports', { cache: 'no-store' })
    if (r.ok) {
      const data: ImportOrder[] = await r.json()
      setOrders(data)
      setSelected(prev => {
        if (!prev) return null
        const fresh = data.find(o => o.id === prev.id) ?? null
        // En las pestañas activas, si pasó a Historial (FINALIZADA/INCONSISTENTE)
        // ya no pertenece aquí: cerrar el detalle para que no quede "pegada".
        if (fresh && !historyMode && ['FINALIZADA', 'INCONSISTENTE'].includes(fresh.status)) return null
        return fresh
      })
      onChanged?.()  // refresca contadores y la otra pestaña en ComprasTabs
    }
  }, [historyMode, onChanged])

  useEffect(() => {
    setNotesInput(selected?.notes ?? '')
  }, [selected])

  // deep-link: /compras?tab=import&new=1 opens the import form
  useEffect(() => {
    if (isAdmin && new URLSearchParams(window.location.search).get('new') === '1') {
      setEditing(null); setShowForm(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Un chip por tramo del flujo, en el orden en que se ejecutan. PAGADA va con
  // tránsito (es la orden ya paga esperando que el proveedor la despache) y
  // EN_IMPORTADOR_PAGAR con aduana (es el cobro del importador al liberarla).
  const CHIP_GROUPS: Record<ChipFilter, string[] | null> = {
    all:            null,
    porPagar:       ['PENDIENTE', 'PAGO_PARCIAL', 'ESPERANDO_FOTOS'],
    transito:       ['PAGADA', 'EN_TRANSITO'],
    aduana:         ['ADUANA', 'EN_IMPORTADOR_PAGAR'],
    camino:         ['EN_CAMINO'],
    recibir:        ['RECIBIDA'],
    parcial:        ['PARCIAL'],
    inconsistentes: ['INCONSISTENTE'],
    finalizadas:    ['FINALIZADA'],
  }
  const CHIP_LABELS_I: Record<ChipFilter, string> = {
    all:            'Todas',
    porPagar:       'Por pagar',
    transito:       'En tránsito',
    aduana:         'En aduana',
    camino:         'En camino',
    recibir:        'Por recibir',
    parcial:        'Parcial',
    inconsistentes: 'Inconsistentes',
    finalizadas:    'Finalizadas',
  }
  // Usuario normal: solo EN_CAMINO en adelante (la mercancía ya viene en camino).
  // Estados anteriores (tránsito, aduana, pagos, fotos) solo los ve el admin.
  const USER_VISIBLE = ['EN_CAMINO', 'RECIBIDA', 'PARCIAL']
  // Finalizadas/Inconsistentes ya no van en chips: viven en la pestaña Historial.
  const CHIP_ORDER_I: ChipFilter[] = isAdmin
    ? ['all','porPagar','transito','aduana','camino','recibir','parcial']
    : ['all','camino','recibir','parcial']

  // Conjunto base según rol y modo (antes de chip/búsqueda)
  // Filtro por estado que llega en la URL desde las cards del dashboard.
  const [urlStatuses, clearUrlStatuses] = useDeepLinkList('estado', IMPORT_STATUSES)

  const baseVisible = orders.filter(o => {
    if (historyMode) return ['FINALIZADA', 'INCONSISTENTE'].includes(o.status)
    // Activas: finalizadas e inconsistentes viven solo en Historial
    if (['FINALIZADA', 'INCONSISTENTE'].includes(o.status)) return false
    if (!isAdmin) return USER_VISIBLE.includes(o.status)
    return true
  })

  // Valor de orden por columna clickeable
  const SORT_ACCESSORS: Record<string, (o: ImportOrder) => string | number> = {
    order_number: o => o.order_number,
    supplier:     o => (o.supplier_name ?? '').toLowerCase(),
    productos:    o => o.items.length,
    cantidad:     o => o.items.reduce((a, i) => a + i.quantity, 0),
    cajas:        o => o.box_count ?? 0,
    total:        o => o.total_usd ?? 0,
    updated_at:   o => new Date(o.updated_at ?? o.created_at ?? 0).getTime(),
    estado:       o => STATUS_LABELS[o.status] ?? o.status,
    contenedor:   o => (o.container_code ?? '').toLowerCase(),
    transportista: o => (o.origin_country ?? '').toLowerCase(),
    tracking:     o => (o.tracking_number ?? '').toLowerCase(),
  }

  const visibleOrders = [...baseVisible.filter(o => {
    // Deep-link desde el dashboard (?estado=EN_CAMINO, ?estado=RECIBIDA,PARCIAL)
    if (urlStatuses && !urlStatuses.includes(o.status)) return false
    const grp = CHIP_GROUPS[chipFilter]
    if (grp && !grp.includes(o.status)) return false
    if (!search) return true
    // Busca en TODO lo que se ve en la fila (contenedor, transportista, estado
    // y fechas incluidos) y tolera errores de tipeo en las palabras largas.
    return matchFuzzy(search,
      o.order_number, o.supplier_name, o.notes,
      o.tracking_number, o.container_code, o.origin_country,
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

  const chipCountI = (k: ChipFilter) => {
    const grp = CHIP_GROUPS[k]
    return grp ? baseVisible.filter(o => grp.includes(o.status)).length : baseVisible.length
  }

  const paginatedOrders = visibleOrders.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const callStatus = async (body: Record<string, unknown>) => {
    if (!selected) return
    setBusy(true); setError(null)
    const res = await fetch(`/api/imports/${selected.id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    setBusy(false)
    if (!res.ok) {
      const e = await res.json()
      setError(e.error ?? 'Error')
      reload() // sincroniza con el estado real (pudo cambiar en otra sesión)
      return false
    }
    setTrackingInput(''); setShippingInput(''); setBoxCountInput(''); setIncNote('')
    setTrkContName(''); setTrkContId(null)
    reload()
    return true
  }

  const advanceTo = async (nextStatus: string) => {
    const extras: Record<string, unknown> = {}
    if (nextStatus === 'EN_TRANSITO') {
      if (!trackingInput.trim()) {
        setError('Tracking number requerido')
        return
      }
      if (!trkContName.trim()) {
        setError('Contenedor requerido')
        return
      }
      if (!selected || (selected.file_count ?? 0) < 1) {
        setError('Adjunta al menos una foto antes de pasar a tránsito')
        return
      }
      extras.tracking_number = trackingInput
      // Resolver contenedor: usar el activo elegido o crear uno nuevo
      let cid = trkContId
      if (!cid) {
        setBusy(true)
        const cr = await fetch('/api/containers', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: trkContName.trim() }),
        })
        setBusy(false)
        if (!cr.ok) { setError('No se pudo crear el contenedor'); return }
        cid = (await cr.json()).id
      }
      extras.container_id = cid
    }
    if (nextStatus === 'EN_CAMINO') {
      const sc = parseFloat(shippingInput)
      const bc = parseInt(boxCountInput, 10)
      if (!sc || sc <= 0) { setError('Costo de envío requerido'); return }
      if (!bc || bc <= 0) { setError('Cantidad de cajas requerida'); return }
      extras.shipping_cost = sc
      extras.box_count     = bc
    }
    await callStatus({ status: nextStatus, ...extras })
  }

  // Persiste tracking y/o contenedor SIN avanzar de estado (completar por tandas:
  // el tracking hoy, y el contenedor cuando llegue días después).
  const saveShipping = async (patch: { tracking_number?: string | null; container_id?: number | null; origin_country?: string | null }) => {
    if (!selected) return
    setBusy(true); setError(null)
    const res = await fetch(`/api/imports/${selected.id}/tracking`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
    setBusy(false)
    if (!res.ok) { setError((await res.json()).error ?? 'Error al guardar'); return }
    setTrkSaved(true); setTimeout(() => setTrkSaved(false), 2000)
    reload()
  }

  // Crea (o reutiliza) un contenedor por nombre y lo guarda en la orden.
  const createAndSaveContainer = async (name: string) => {
    const n = name.trim()
    if (!n || !selected) return
    setBusy(true); setError(null)
    const cr = await fetch('/api/containers', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: n }),
    })
    if (!cr.ok) { setBusy(false); setError('No se pudo crear el contenedor'); return }
    const cid = (await cr.json()).id
    setTrkContName(n); setTrkContId(cid)
    await saveShipping({ container_id: cid })
  }

  // EN_IMPORTADOR_PAGAR → EN_CAMINO: antes de avanzar, validar envío/cajas y
  // abrir el modal para elegir qué fotos verá el usuario normal (recién en
  // EN_CAMINO la mercancía es visible para él). Las de pagos u otras quedan ocultas.
  const openEnCaminoVisibility = async () => {
    if (!selected) return
    const sc = parseFloat(shippingInput)
    const bc = parseInt(boxCountInput, 10)
    if (!sc || sc <= 0) { setError('Costo de envío requerido'); return }
    if (!bc || bc <= 0) { setError('Cantidad de cajas requerida'); return }
    setError(null)
    const r = await fetch(`/api/imports/${selected.id}/files`, { cache: 'no-store' })
    const all: VisFile[] = r.ok ? await r.json() : []
    setVisFiles(all)
    setVisSel(new Set(all.filter(f => f.visible_to_user).map(f => f.id)))
    setShowVisModal(true)
  }

  const confirmEnCamino = async () => {
    if (!selected) return
    setBusy(true)
    const vr = await fetch(`/api/imports/${selected.id}/files/visibility`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visible_ids: [...visSel] }),
    })
    if (!vr.ok) { setBusy(false); setError('No se pudo guardar la visibilidad de fotos'); return }
    setBusy(false)
    setShowVisModal(false)
    await advanceTo('EN_CAMINO')
  }

  const finalize = async (target: 'FINALIZADA' | 'INCONSISTENTE') => {
    if (!selected) return
    if (target === 'INCONSISTENTE' && !incNote.trim()) {
      setError('Nota requerida para inconsistente')
      return
    }
    setBusy(true); setError(null)
    const res = await fetch(`/api/imports/${selected.id}/status/finalize`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: target,
        incomplete_note: target === 'INCONSISTENTE' ? incNote : undefined,
      }),
    })
    setBusy(false)
    if (!res.ok) {
      const e = await res.json()
      setError(e.error ?? 'Error')
      reload() // sincroniza con el estado real (pudo cambiar en otra sesión)
      return
    }
    if (target === 'FINALIZADA') avisarLlegada()   // 24-11: «Entró mercancía»
    setIncNote(''); setShowIncNote(false)
    reload()
  }

  const reopen = async () => {
    if (!selected) return
    if (!await confirm({ title: 'Reabrir orden desde cero', message: 'Vuelve a PENDIENTE: se borran los pagos, el envío y las cajas, y se revierte el inventario cargado (las fotos quedan). Para un solo paso atrás usa «Volver al paso anterior». ¿Continuar?', confirmText: 'Reabrir desde cero' })) return
    await callStatus({ status: 'REABIERTA' })
  }

  // Recepción: deshacer último paso (un estado atrás)
  const undoLast = async () => {
    if (!selected) return
    // Un paso atrás en cada estado (24-10): solo cambia el paso; tracking, fotos, envío y cajas quedan guardados.
    const MSG: Record<string, string> = {
      PARCIAL: 'Se revertirán TODAS las recepciones parciales y el inventario cargado, volviendo a EN CAMINO.',
      RECIBIDA: 'Se anularán las cantidades recibidas (no se había cargado inventario), volviendo a EN CAMINO.',
      FINALIZADA: 'Se revertirá la finalización (y su inventario), volviendo a RECIBIDA.',
      INCONSISTENTE: 'Se revertirá la finalización (y su inventario), volviendo a RECIBIDA.',
      EN_CAMINO: 'Vuelve a IMPORTADOR POR PAGAR. El costo de envío y las cajas quedan guardados.',
      EN_IMPORTADOR_PAGAR: 'Vuelve a ADUANA.',
      ADUANA: 'Vuelve a EN TRÁNSITO.',
      EN_TRANSITO: 'Vuelve a PAGADA. Tracking, contenedor y transportista quedan guardados.',
      PAGADA: `Se desmarca el pago del 100% y vuelve a ${selected.paid_50_done ? 'ESPERANDO FOTOS' : 'PENDIENTE'}. Las fotos quedan.`,
      ESPERANDO_FOTOS: 'Vuelve a PAGO 50%. Las fotos quedan.',
      PAGO_PARCIAL: 'Se desmarca el pago del 50% y vuelve a PENDIENTE.',
    }
    if (!MSG[selected.status]) return
    if (!await confirm({ title: 'Volver al paso anterior', message: `${MSG[selected.status]} ¿Continuar?`, confirmText: 'Volver' })) return
    await callStatus({ status: 'UNDO' })
  }

  // Recepción: reabrir desde cero (vuelve a EN CAMINO)
  const resetReception = async () => {
    if (!selected) return
    if (!await confirm({
      title: 'Reabrir recepción',
      message: 'Se revertirá el inventario cargado y se borrarán las cantidades recibidas, volviendo a EN CAMINO para recibir de nuevo. ¿Continuar?',
      confirmText: 'Reabrir',
    })) return
    await callStatus({ status: 'RESET_RECEPTION' })
  }

  // Recepción: finalizar (carga inventario con lo recibido)
  const finalizeReception = async () => {
    if (!selected) return
    if (!await confirm({
      title: 'Finalizar recepción',
      message: 'Se cargará al inventario lo recibido y la importación quedará FINALIZADA. ¿Continuar?',
      confirmText: 'Finalizar y cargar',
    })) return
    await finalize('FINALIZADA')
  }

  const deleteOrder = async () => {
    if (!selected) return
    if (!await confirm({ title: 'Eliminar importación', message: `¿Eliminar permanentemente la orden ${selected.order_number}? Esta acción no se puede deshacer.`, confirmText: 'Eliminar', danger: true })) return
    setBusy(true); setError(null)
    const res = await fetch(`/api/imports/${selected.id}`, { method: 'DELETE' })
    setBusy(false)
    if (!res.ok) {
      const e = await res.json()
      setError(e.error ?? 'Error')
      return
    }
    setSelected(null)
    reload()
  }

  const openReceive = () => {
    if (!selected) return
    setRecvItems(selected.items.map(it => ({
      product_id:       it.product_id,
      product_name:     it.product_name,
      product_code:     it.product_code,
      expected:         it.quantity,
      received_qty:     0,
      already_received: it.total_received_qty || it.received_qty || 0,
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

  const submitReceive = async () => {
    if (!selected) return
    const items = recvItems
      .filter(i => i.received_qty > 0)
      .map(i => ({ product_id: i.product_id, received_qty: i.received_qty }))
    if (items.length === 0) { setError('Indica cantidades a recibir'); return }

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

    setBusy(true); setError(null)
    const res = await fetch(`/api/imports/${selected.id}/receive`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items, partial: recvPartial }),
    })
    if (!res.ok) {
      setBusy(false)
      const e = await res.json()
      setError(e.error ?? 'Error')
      return
    }
    // El mismo finalizar de siempre, encadenado: si falla, queda RECIBIDA como antes.
    if (recibeTodo) {
      const f = await fetch(`/api/imports/${selected.id}/status/finalize`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'FINALIZADA' }),
      })
      if (!f.ok) setError(`Quedó recibida pero no se pudo finalizar: ${(await f.json().catch(() => ({}))).error ?? 'error'}`)
    }
    setBusy(false)
    setShowReceive(false)
    avisarLlegada()   // 24-11: «Entró mercancía» si algo pausado o en 0 en ML ya tiene inventario
    reload()
  }

  // Monto que se registra (auto, ya no se pide): 50% = mitad del total; 100% =
  // lo que falta (total − pagado 50%). Es solo para mostrar; el backend recalcula.
  const calcPay = (step: '50' | '100'): number => {
    if (!selected) return 0
    const total = selected.total_usd || 0
    if (step === '50') return total / 2
    const remaining = total - (selected.paid_50_done ? (selected.paid_50_amount || 0) : 0)
    return Math.max(0, remaining)
  }
  const closePay = () => setShowPay(null)
  const openPay = (step: '50' | '100') => setShowPay(step)

  const submitPayment = async () => {
    if (!selected || !showPay) return
    setBusy(true); setError(null)
    const res = await fetch(`/api/imports/${selected.id}/payment`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payment_step: showPay }),
    })
    setBusy(false)
    if (!res.ok) {
      const e = await res.json()
      setError(e.error ?? 'Error')
      return
    }
    closePay()
    reload()
  }

  const saveNotes = async () => {
    if (!selected) return
    setBusy(true); setError(null)
    const res = await fetch(`/api/imports/${selected.id}/notes`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes: notesInput }),
    })
    setBusy(false)
    if (!res.ok) {
      const e = await res.json()
      setError(e.error ?? 'Error')
      return
    }
    reload()
  }

  // ── KPIs (imports) ──
  // "Pagado" por ESTADO (no por montos tecleados, que muchas veces quedan vacíos
  // aunque la orden esté "Pagada 100%"): 100%-pagada o posterior → total de la
  // orden; en 50% (parcial/esperando fotos) → mitad (o el monto del 50% si existe).
  const PAID_100 = ['PAGADA', 'EN_TRANSITO', 'ADUANA', 'EN_IMPORTADOR_PAGAR', 'EN_CAMINO', 'RECIBIDA', 'PARCIAL', 'INCONSISTENTE']
  const PAID_50  = ['PAGO_PARCIAL', 'ESPERANDO_FOTOS']
  const paidOf = (o: ImportOrder) =>
    PAID_100.includes(o.status) ? (o.total_usd || 0)
    : PAID_50.includes(o.status) ? (o.paid_50_amount || (o.total_usd || 0) * 0.5)
    : 0
  const kpis = {
    porPagar:   orders.filter(o => ['PENDIENTE', 'PAGO_PARCIAL', 'ESPERANDO_FOTOS'].includes(o.status)).length,
    enTransito: orders.filter(o => ['EN_TRANSITO', 'ADUANA', 'EN_IMPORTADOR_PAGAR', 'EN_CAMINO'].includes(o.status)).length,
    porRecibir: orders.filter(o => ['RECIBIDA', 'PARCIAL'].includes(o.status)).length,
    valorActivo: orders.filter(o => !['FINALIZADA'].includes(o.status)).reduce((s, o) => s + (o.total_usd || 0), 0),
    // Acompaña a "Valor activo": solo órdenes activas (sin finalizadas).
    pagado: orders.filter(o => !['FINALIZADA'].includes(o.status)).reduce((s, o) => s + paidOf(o), 0),
  }

  return (
    <div>
      {error && (
        <div className="mb-3 bg-problema-fondo border border-problema-linea text-problema-texto px-4 py-2 rounded text-sm">{error}</div>
      )}

      {/* Filtro que llegó por URL desde el dashboard — visible y quitable. */}
      {urlStatuses && (
        <div className="mb-3 flex items-center gap-2 text-xs bg-suave border border-linea text-texto-medio rounded-lg px-3 py-2">
          <span>
            Mostrando solo: <b>{urlStatuses.map(s => STATUS_LABELS[s] ?? s).join(', ')}</b>
          </span>
          <button onClick={clearUrlStatuses} className="ml-auto underline hover:no-underline">
            Ver todas
          </button>
        </div>
      )}

      {/* Toolbar: chips + buscador + nueva importación */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-4 gap-2">
        {!historyMode ? (
          <div className="flex gap-1.5 overflow-x-auto">
            {CHIP_ORDER_I.map(c => {
              const active = chipFilter === c
              return (
                <button key={c} onClick={() => setChipFilter(c)}
                  className={chipCls(active)}>
                  {CHIP_LABELS_I[c]} <span className={active ? 'text-sobre-principal/60' : 'text-texto-apagado'}>{chipCountI(c)}</span>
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

      {/* Resumen financiero compacto */}
      {verCostos && (
        <div className="text-xs text-texto-tenue -mt-2 mb-2">
          Valor activo: <span className="font-semibold text-texto">${fmt(kpis.valorActivo)}</span>
          <span className="mx-2 text-texto-minimo">·</span>
          Pagado: <span className="font-semibold text-listo-texto">${fmt(kpis.pagado)}</span>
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
                      {o.file_count > 0 && <span className="ml-1 font-normal text-texto-tenue">📎{o.file_count}</span>}
                      {historyMode && o.status === 'INCONSISTENTE' && <span className="ml-1.5 text-problema-texto-suave" title={o.notes || 'Inconsistente'}>⚠</span>}</div>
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
                  {o.box_count > 0 && <span>{o.box_count} {o.box_count === 1 ? 'caja' : 'cajas'}</span>}
                  {verCostos && <span className="font-semibold text-texto-fuerte">${fmt(o.total_usd)}</span>}
                  <span className="ml-auto text-texto-apagado">{date}</span>
                </div>
                {(o.origin_country || o.tracking_number || o.container_code) && (
                  <div className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-texto-tenue">
                    {o.origin_country && <span>🚚 {o.origin_country}</span>}
                    {o.tracking_number && <span className="max-w-full truncate font-mono">{o.tracking_number}</span>}
                    {o.container_code && <span className="font-mono">{o.container_code}</span>}
                  </div>
                )}
              </button>
            )
          })}
        </div>
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-suave text-xs text-texto-tenue">
              <tr className="border-b border-linea-suave">
                <SortableTh label="Orden" sortKey="order_number" sort={sort} onSort={onSort} />
                <SortableTh label="Prov." sortKey="supplier" sort={sort} onSort={onSort} className="px-2" title="Proveedor" />
                <th className="px-3 py-2 text-left">Detalle</th>
                <SortableTh label="Prod." sortKey="productos" sort={sort} onSort={onSort} align="right" className="px-1" title="Productos distintos (completos/total en recepción)" />
                <SortableTh label="Cant." sortKey="cantidad" sort={sort} onSort={onSort} align="right" className="px-1" title="Unidades totales (recibidas/total en recepción)" />
                <SortableTh label="Cajas" sortKey="cajas" sort={sort} onSort={onSort} align="right" className="px-1" title="Cantidad de cajas de la orden" />
                {verCostos && <SortableTh label="Total" sortKey="total" sort={sort} onSort={onSort} align="right" />}
                <SortableTh label="Últ. mov." sortKey="updated_at" sort={sort} onSort={onSort} align="right" title="Fecha del último movimiento" />
                <SortableTh label="Transportista" sortKey="transportista" sort={sort} onSort={onSort} title="Transportista (clic para agrupar)" />
                <SortableTh label="Tracking" sortKey="tracking" sort={sort} onSort={onSort} title="Número de tracking (clic para agrupar)" />
                <SortableTh label="Contenedor" sortKey="contenedor" sort={sort} onSort={onSort} title="Contenedor asignado (clic para agrupar)" />
                <SortableTh label="Estado" sortKey="estado" sort={sort} onSort={onSort} align="center" />
                {historyMode && <th className="px-2 py-2 text-center">Inconsistente</th>}
              </tr>
            </thead>
            <tbody>
              {visibleOrders.length === 0 && (
                <tr><td colSpan={(verCostos ? 12 : 11) + (historyMode ? 1 : 0)} className="px-3 py-8 text-center text-texto-apagado">Sin órdenes</td></tr>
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
                    <td className="px-3 py-2 font-mono text-xs font-bold text-texto-fuerte whitespace-nowrap">
                      {o.order_number}
                      {o.file_count > 0 && <span className="ml-1 text-texto-tenue font-normal">📎{o.file_count}</span>}
                    </td>
                    <td className="px-2 py-2 text-texto-medio max-w-[7rem] truncate" title={o.supplier_name || ''}>{o.supplier_name || '—'}</td>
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
                    <td className="px-1 py-2 text-right whitespace-nowrap">
                      {receiving ? (
                        <span className={recProds >= prods ? 'text-listo-texto-suave font-medium' : 'text-atencion-texto-claro font-medium'}>
                          {recProds}/{prods}
                        </span>
                      ) : (
                        <span className="text-texto-medio font-medium">{prods}</span>
                      )}
                    </td>
                    <td className="px-1 py-2 text-right whitespace-nowrap">
                      {receiving ? (
                        <span className={recUnits >= units ? 'text-listo-texto-suave font-medium' : 'text-atencion-texto-claro font-medium'}>
                          {recUnits}/{units}
                        </span>
                      ) : (
                        <span className="text-texto-medio font-medium">{units}</span>
                      )}
                      <span className="text-texto-apagado text-xs"> und</span>
                    </td>
                    <td className="px-1 py-2 text-right whitespace-nowrap">
                      {o.box_count
                        ? <span className="font-medium text-texto-medio">{o.box_count}</span>
                        : <span className="text-texto-minimo">—</span>}
                    </td>
                    {verCostos && <td className="px-3 py-2 text-right font-bold text-texto-fuerte whitespace-nowrap">${fmt(o.total_usd)}</td>}
                    <td className="px-3 py-2 text-right text-texto-apagado text-xs whitespace-nowrap">{date}</td>
                    <td className="px-3 py-2 text-xs text-texto-suave whitespace-nowrap max-w-[10rem] truncate">
                      {o.origin_country || <span className="text-texto-minimo">—</span>}
                    </td>
                    <td className="px-3 py-2 text-xs whitespace-nowrap font-mono max-w-[10rem] truncate" title={o.tracking_number ?? ''}>
                      {o.tracking_number || <span className="text-texto-minimo">—</span>}
                    </td>
                    <td className="px-3 py-2 text-xs whitespace-nowrap font-mono">
                      {o.container_code
                        ? <span className="text-texto">{o.container_code}</span>
                        : <span className="text-texto-minimo">—</span>}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <StatusBadge status={o.status} label={STATUS_LABELS[o.status]} />
                    </td>
                    {historyMode && (
                      <td className="px-2 py-2 text-center">
                        {o.status === 'INCONSISTENTE' ? (
                          <span className="text-problema-texto-suave cursor-help" title={o.notes || 'Inconsistente'}>⚠</span>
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
          <div className="absolute right-0 top-0 h-full w-full max-w-2xl bg-tarjeta shadow-2xl flex flex-col">
            {/* Header bar */}
            <div className="px-4 py-3 border-b border-linea-suave shrink-0 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-mono text-sm text-texto-tenue">{selected.order_number}</div>
                <div className="font-semibold mt-0.5">{selected.supplier_name}</div>
                <div className="text-xs text-texto-apagado mt-0.5">
                  {verCostos && <>Total: <span className="font-medium">${fmt(selected.total_usd)}</span></>}
                  {selected.origin_country && <span className={verCostos ? 'ml-2' : ''}>{verCostos ? '· ' : ''}🚚 {selected.origin_country}</span>}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-2 py-1 rounded text-xs ${STATUS_COLORS[selected.status] ?? 'bg-relleno'}`}>
                  {STATUS_LABELS[selected.status] ?? selected.status}
                </span>
                <button onClick={() => setSelected(null)} aria-label="Cerrar" className="-mr-2 p-2 text-texto-apagado hover:text-texto-medio text-xl leading-none">×</button>
              </div>
            </div>

            {/* Scrollable body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {/* Stepper */}
              <div className="bg-tarjeta rounded-lg border border-linea shadow-sm p-4">
                <Stepper
                  steps={IMPORT_STEPS}
                  current={selected.status === 'PARCIAL' ? 'RECIBIDA' : selected.status}
                  terminal="INCONSISTENTE"
                />

                {/* Payment summary — solo admin (montos) */}
                {verCostos && (
                  <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                    <div className={`p-2 rounded ${selected.paid_50_done ? 'bg-listo-fondo' : 'bg-relleno'}`}>
                      <div className="text-texto-tenue">Pago 50%</div>
                      {selected.paid_50_done ? (
                        <div className="font-medium text-listo-texto">${fmt(selected.paid_50_amount)}</div>
                      ) : <div className="text-texto-apagado">Pendiente</div>}
                    </div>
                    <div className={`p-2 rounded ${selected.paid_100_done ? 'bg-listo-fondo' : 'bg-relleno'}`}>
                      <div className="text-texto-tenue">Pago 100%</div>
                      {selected.paid_100_done ? (
                        <div className="font-medium text-listo-texto">${fmt(selected.paid_100_amount)}</div>
                      ) : <div className="text-texto-apagado">Pendiente</div>}
                    </div>
                  </div>
                )}

                {/* Shipping info — tracking y cajas siempre; envío (monto) solo admin */}
                {(selected.tracking_number || selected.box_count > 0 || (verCostos && selected.shipping_cost > 0)) && (
                  <div className="mt-3 text-xs space-y-1 text-texto-suave">
                    {selected.tracking_number && <div>Tracking: <span className="font-mono">{selected.tracking_number}</span></div>}
                    {verCostos && selected.shipping_cost > 0 && <div>Envío: ${fmt(selected.shipping_cost)}</div>}
                    {selected.box_count > 0 && <div>Cajas: {selected.box_count}</div>}
                  </div>
                )}
              </div>

              {/* Datos de envío — editable en CUALQUIER estado post-pago (no solo PAGADA),
                  para completar tracking/contenedor/transportista en órdenes viejas o que
                  ya avanzaron de estado sin tener estos campos cargados. */}
              {isAdmin && selected.status !== 'PENDIENTE' && (
                <div className="bg-tarjeta rounded-lg border border-linea shadow-sm p-4">
                  <div className="text-xs text-texto-tenue mb-2">Datos de envío</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
                    <Combobox
                      value={trackingInput}
                      options={selected.tracking_number ? [{ id: 1, name: selected.tracking_number }] : []}
                      placeholder="Tracking"
                      createLabel="Agregar"
                      onChange={(name) => setTrackingInput(name)}
                      onCreate={(name) => { setTrackingInput(name); saveShipping({ tracking_number: name || null }) }}
                      className="w-full min-w-0 border border-linea rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-foco"
                    />
                    <Combobox
                      value={trkContName}
                      options={containers.map(c => ({ id: c.id, name: c.code }))}
                      placeholder="Contenedor"
                      createLabel="Agregar"
                      onChange={(name, id) => { setTrkContName(name); setTrkContId(id); if (id != null) saveShipping({ container_id: id }) }}
                      onCreate={(name) => createAndSaveContainer(name)}
                      className="w-full min-w-0 border border-linea rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-foco"
                    />
                    <Combobox
                      value={carrierInput}
                      options={carrierNames.map((c, i) => ({ id: i, name: c }))}
                      placeholder="Transportista"
                      createLabel="Agregar"
                      onChange={(name, id) => { setCarrierInput(name); if (id != null) saveShipping({ origin_country: name || null }) }}
                      onCreate={(name) => { setCarrierInput(name); saveShipping({ origin_country: name || null }) }}
                      className="w-full min-w-0 border border-linea rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-foco"
                    />
                  </div>
                  {trkSaved && <span className="text-xs text-listo-texto-suave">✓ Guardado</span>}
                </div>
              )}

              {/* Print reception list */}
              {['EN_TRANSITO','ADUANA','EN_IMPORTADOR_PAGAR','EN_CAMINO','RECIBIDA','PARCIAL'].includes(selected.status) && (
                <div>
                  <a href={`/recepcion/import/${selected.id}`} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm px-3 py-1.5 border border-linea-control rounded-lg text-texto-medio hover:bg-suave">
                    🖨 Imprimir lista de recepción
                  </a>
                </div>
              )}

              {/* Action buttons by state */}
              {isAdmin && !historyMode && (
                <div className="bg-tarjeta rounded-lg border border-linea shadow-sm p-4">
                  <div className="text-xs text-texto-tenue mb-2">Acciones</div>
                  <div className="flex flex-wrap gap-2">
                    {/* Editar: disponible en cualquier estado previo a la recepción física
                        (el inventario recién se toca al recibir, así que hasta entonces
                        productos/cantidades/costos se pueden seguir corrigiendo). */}
                    {!['RECIBIDA', 'PARCIAL'].includes(selected.status) && (
                      <button onClick={() => { setEditing(selected); setShowForm(true) }} className="btn-secondary text-sm">Editar</button>
                    )}
                    {selected.status === 'PENDIENTE' && (
                      <>
                        <button onClick={() => openPay('50')} className="btn-primary text-sm">Pagar 50%</button>
                        <button onClick={() => openPay('100')} className="btn-primary text-sm">Pagar 100%</button>
                        <button onClick={deleteOrder} disabled={busy} className="btn-danger text-sm">Eliminar</button>
                      </>
                    )}
                    {selected.status === 'PAGO_PARCIAL' && (
                      <>
                        <button onClick={() => openPay('100')} className="btn-primary text-sm">Pagar 100%</button>
                        <button onClick={() => advanceTo('ESPERANDO_FOTOS')} disabled={busy} className="btn-secondary text-sm">Esperar fotos</button>
                      </>
                    )}
                    {selected.status === 'ESPERANDO_FOTOS' && (
                      <>
                        {!selected.paid_100_done && (
                          <button onClick={() => openPay('100')} className="btn-primary text-sm">Pagar 100%</button>
                        )}
                        <button onClick={() => advanceTo('PAGADA')} disabled={busy} className="btn-primary text-sm">
                          Marcar pagada
                        </button>
                        <span className="text-xs text-texto-apagado self-center">(necesita ≥1 archivo)</span>
                      </>
                    )}
                    {selected.status === 'PAGADA' && (
                      <div className="w-full">
                        <button onClick={() => advanceTo('EN_TRANSITO')}
                          disabled={busy || !trackingInput.trim() || !trkContName.trim() || !carrierInput.trim() || (selected.file_count ?? 0) < 1}
                          className="btn-primary text-sm">
                          En tránsito
                        </button>
                        <div className="text-[11px] text-texto-apagado mt-1">
                          Completá tracking + contenedor + transportista arriba en "Datos de envío" (≥1 foto también) para poder pasar a <b>tránsito</b>.
                          {(selected.file_count ?? 0) < 1 && <span className="text-atencion-texto-claro"> ⚠ Falta adjuntar foto.</span>}
                        </div>
                      </div>
                    )}
                    {selected.status === 'EN_TRANSITO' && (
                      <button onClick={() => advanceTo('ADUANA')} disabled={busy} className="btn-primary text-sm">En aduana</button>
                    )}
                    {selected.status === 'ADUANA' && (
                      <button onClick={() => advanceTo('EN_IMPORTADOR_PAGAR')} disabled={busy} className="btn-primary text-sm">
                        Importador por pagar
                      </button>
                    )}
                    {selected.status === 'EN_IMPORTADOR_PAGAR' && (
                      <>
                        <input type="number" step="0.01" value={shippingInput} onKeyDown={blockNumberKeys} onChange={e => setShippingInput(e.target.value)}
                          placeholder="Costo envío $" className="border border-linea-control rounded px-2 py-1 text-sm w-32" />
                        <input type="number" value={boxCountInput} onKeyDown={blockIntKeys} onChange={e => setBoxCountInput(e.target.value)}
                          placeholder="# cajas" className="border border-linea-control rounded px-2 py-1 text-sm w-24" />
                        <button onClick={openEnCaminoVisibility} disabled={busy} className="btn-primary text-sm">
                          En camino
                        </button>
                      </>
                    )}
                    {selected.status === 'EN_CAMINO' && (
                      <button onClick={openReceive} className="btn-primary text-sm">Recibir mercancía</button>
                    )}
                    {selected.status === 'RECIBIDA' && (
                      <>
                        <button onClick={() => finalize('FINALIZADA')} disabled={busy} className="btn-primary text-sm">Finalizar</button>
                        <button onClick={() => setShowIncNote(true)} className="btn-secondary text-sm">Inconsistente</button>
                      </>
                    )}
                    {selected.status === 'PARCIAL' && (
                      <>
                        <button onClick={openReceive} className="btn-primary text-sm">Recibir más</button>
                        <button onClick={() => finalize('FINALIZADA')} disabled={busy} className="btn-secondary text-sm">Finalizar</button>
                      </>
                    )}
                    {/* Un paso atrás en cada estado (24-10): sin borrar datos; el de abajo es reabrir desde cero. */}
                    {selected.status !== 'PENDIENTE' && (
                      <button onClick={undoLast} disabled={busy} className="btn-secondary text-sm">↩ Volver al paso anterior</button>
                    )}
                    {['PAGADA','ESPERANDO_FOTOS','EN_TRANSITO','ADUANA','EN_IMPORTADOR_PAGAR','EN_CAMINO','RECIBIDA','PARCIAL','FINALIZADA','INCONSISTENTE'].includes(selected.status) && (
                      <button onClick={reopen} disabled={busy} className="btn-warning text-sm" title="Vuelve a PENDIENTE y borra pagos, envío e inventario cargado">Reabrir orden desde cero</button>
                    )}
                  </div>
                </div>
              )}

              {/* Acciones de recepción — usuario normal */}
              {!isAdmin && !historyMode && (
                <div className="bg-tarjeta rounded-lg border border-linea shadow-sm p-4">
                  <div className="text-xs text-texto-tenue mb-2">Recepción</div>
                  <div className="flex flex-wrap gap-2">
                    {selected.status === 'EN_CAMINO' && (
                      <button onClick={openReceive} className="btn-primary text-sm">Recibir mercancía</button>
                    )}
                    {selected.status === 'PARCIAL' && (
                      <button onClick={openReceive} className="btn-primary text-sm">Recibir más</button>
                    )}
                    {['RECIBIDA','PARCIAL'].includes(selected.status) && (
                      <button onClick={finalizeReception} disabled={busy} className="btn-primary text-sm">
                        ✓ Finalizar y cargar al inventario
                      </button>
                    )}
                    {['PARCIAL','RECIBIDA','FINALIZADA','INCONSISTENTE'].includes(selected.status) && (
                      <>
                        <button onClick={undoLast} disabled={busy} className="btn-secondary text-sm">↩ Deshacer último</button>
                        <button onClick={resetReception} disabled={busy} className="btn-warning text-sm">Reabrir recepción</button>
                      </>
                    )}
                    {!['EN_CAMINO','PARCIAL','RECIBIDA','FINALIZADA','INCONSISTENTE'].includes(selected.status) && (
                      <span className="text-xs text-texto-apagado">Esta orden aún no está lista para recepción.</span>
                    )}
                  </div>
                </div>
              )}

              {/* En Historial el usuario normal puede reabrir una importación finalizada
                  (vuelve a EN CAMINO y reaparece en su lista activa). */}
              {!isAdmin && historyMode && ['FINALIZADA','INCONSISTENTE'].includes(selected.status) && (
                <div className="bg-tarjeta rounded-lg border border-linea shadow-sm p-4">
                  <div className="text-xs text-texto-tenue mb-2">Recepción</div>
                  <button onClick={resetReception} disabled={busy} className="btn-warning text-sm">Reabrir recepción</button>
                </div>
              )}
              {isAdmin && historyMode && ['FINALIZADA','INCONSISTENTE'].includes(selected.status) && (
                <div className="bg-tarjeta rounded-lg border border-linea shadow-sm p-4">
                  <div className="text-xs text-texto-tenue mb-2">Recepción</div>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={undoLast} disabled={busy} className="btn-secondary text-sm">↩ Volver al paso anterior</button>
                    <button onClick={reopen} disabled={busy} className="btn-warning text-sm" title="Vuelve a PENDIENTE y borra pagos, envío e inventario cargado">Reabrir orden desde cero</button>
                  </div>
                </div>
              )}

              {/* Files panel */}
              <ImportFiles orderId={selected.id} canEdit={isAdmin} onChange={reload} />

              {/* Notes editor — oculto en historial (solo lectura) */}
              {!historyMode ? (
                <div className="bg-tarjeta rounded-lg border border-linea shadow-sm p-4">
                  <div className="text-xs text-texto-tenue mb-2">Notas (guardar sin cambiar estado)</div>
                  <textarea value={notesInput} onChange={e => setNotesInput(e.target.value)}
                    rows={3}
                    className="w-full border border-linea-control rounded px-3 py-2 text-sm text-texto-tenue italic" />
                  <div className="mt-2 flex justify-end">
                    <button onClick={saveNotes} disabled={busy} className="btn-secondary text-sm">Guardar notas</button>
                  </div>
                </div>
              ) : selected.notes ? (
                <div className="bg-tarjeta rounded-lg border border-linea shadow-sm p-4">
                  <div className="text-xs text-texto-tenue mb-1">Notas</div>
                  <div className="text-sm text-texto-tenue italic whitespace-pre-line">{selected.notes}</div>
                </div>
              ) : null}

              {/* Items */}
              <div className="bg-tarjeta rounded-lg border border-linea shadow-sm overflow-hidden">
                <div className="px-4 py-2 border-b border-linea bg-suave text-xs text-texto-tenue">
                  Productos ({selected.items.length})
                </div>
                <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-suave text-xs text-texto-tenue">
                    <tr>
                      <th className="px-2 sm:px-3 py-2 text-left">Producto</th>
                      <th className="px-2 sm:px-3 py-2 text-right">Cant.</th>
                      {verCostos && <th className="hidden sm:table-cell px-3 py-2 text-right">$/u</th>}
                      {verCostos && <th className="px-2 sm:px-3 py-2 text-right">Total</th>}
                      <th className="px-2 sm:px-3 py-2 text-right">Recibido</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.items.map(i => (
                      <tr key={i.id} className="border-t border-linea-suave">
                        <td className="px-2 sm:px-3 py-2">
                          <div className="flex items-center gap-2"><FotoProducto id={i.product_id} nombre={i.product_name} tam="xs" /><span>
                          <span className="block sm:inline font-mono text-xs text-texto-apagado sm:mr-2">{i.product_code}</span>
                          {i.product_name}
                          </span></div>
                        </td>
                        <td className="px-2 sm:px-3 py-2 text-right">{i.quantity}</td>
                        {verCostos && <td className="hidden sm:table-cell px-3 py-2 text-right whitespace-nowrap">${fmt(i.unit_cost_usd)}</td>}
                        {verCostos && <td className="px-2 sm:px-3 py-2 text-right whitespace-nowrap">${fmt(i.total_cost_usd)}</td>}
                        <td className="px-2 sm:px-3 py-2 text-right">
                          {/* Una FINALIZADA está recibida al 100%, aunque el dato venga 0 (legacy/vía completa) */}
                          {i.total_received_qty || i.received_qty ||
                            (selected.status === 'FINALIZADA' ? i.quantity : 0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Receive modal */}
      {showReceive && (
        <div className="fixed inset-0 bg-velo/40 z-50 flex items-end sm:items-center justify-center sm:p-4">
          {/* 20-11: lista desplazable y botones siempre a la vista (en el celular sale desde abajo). */}
          <div className="bg-tarjeta rounded-t-2xl sm:rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col">
            <div className="p-4 border-b border-linea flex items-start justify-between gap-3 shrink-0">
              <h2 className="font-semibold">Recibir mercancía</h2>
              <button onClick={() => setShowReceive(false)} aria-label="Cerrar" className="-mr-2 -mt-2 p-2 text-texto-apagado hover:text-texto-medio text-xl leading-none">×</button>
            </div>
            <div className="p-2 sm:p-4 flex-1 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="bg-suave text-xs text-texto-tenue">
                  <tr>
                    <th className="px-2 sm:px-3 py-2 text-left">Producto</th>
                    <th className="px-2 sm:px-3 py-2 text-right">Pedido</th>
                    <th className="hidden sm:table-cell px-3 py-2 text-right">Ya recibido</th>
                    <th className="px-2 sm:px-3 py-2 text-right">A recibir</th>
                  </tr>
                </thead>
                <tbody>
                  {recvItems.map((it, idx) => (
                    <tr key={it.product_id} className="border-t border-linea-suave">
                      <td className="px-2 sm:px-3 py-2">
                        <div className="flex items-center gap-2"><FotoProducto id={it.product_id} nombre={it.product_name} /><span>
                        <span className="block sm:inline font-mono text-xs text-texto-apagado sm:mr-2">{it.product_code}</span>
                        {it.product_name}
                        {it.already_received > 0 && <span className="sm:hidden ml-1 text-xs text-atencion-texto-suave">(ya {it.already_received})</span>}
                        </span></div>
                      </td>
                      <td className="px-2 sm:px-3 py-2 text-right">{it.expected}</td>
                      <td className="hidden sm:table-cell px-3 py-2 text-right text-texto-tenue">{it.already_received}</td>
                      <td className="px-2 sm:px-3 py-2 text-right">
                        <NumberInput int min={0} value={it.received_qty}
                          onValueChange={n => {
                            const next = [...recvItems]
                            next[idx].received_qty = n
                            setRecvItems(next)
                          }}
                          className="w-20 border border-linea rounded px-2 py-1 text-sm text-right" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={`px-4 py-2 text-xs shrink-0 ${recvPartial && recvTotal > 0 ? 'text-atencion-texto-medio' : 'text-texto-tenue'}`}>
              {recvTotal === 0 ? 'Pon las cantidades que llegaron.'
                : recvPartial ? `Faltan ${recvFaltan} por llegar: lo recibido entra ya al inventario y la orden queda Parcial para recibir el resto (o Finalizar si no llega más).`
                : 'Llegó todo lo esperado: queda finalizada y se carga al inventario.'}
            </p>
            <div className="p-4 border-t border-linea flex flex-wrap justify-end gap-2 bg-suave shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-4">
              <button onClick={() => setShowReceive(false)} className="btn-secondary text-sm">Cancelar</button>
              <button onClick={submitReceive} disabled={busy} className="btn-primary text-sm">{recibeTodo ? 'Recibir y finalizar' : recvPartial && recvTotal > 0 ? `Recibir ${recvTotal} de ${recvPend}` : 'Confirmar recepción'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Payment modal — el monto se calcula solo desde el total (no se pide) */}
      {showPay && selected && (
        <div className="fixed inset-0 bg-velo/40 z-50 flex items-center justify-center p-4">
          <div className="bg-tarjeta rounded-lg shadow-xl w-full max-w-md">
            <div className="p-4 border-b border-linea">
              <h2 className="font-semibold">Registrar pago {showPay}%</h2>
            </div>
            <div className="p-4">
              <div className="rounded-lg border border-linea bg-suave p-3 flex items-baseline justify-between">
                <span className="text-xs text-texto-tenue">
                  {showPay === '50' ? 'Pago 50% (mitad del total)'
                    : selected.paid_50_done ? 'Pago 100% (lo que falta)' : 'Pago 100% (total)'}
                </span>
                <span className="text-xl font-bold text-texto-fuerte">${fmt(calcPay(showPay))}</span>
              </div>
              <p className="mt-2 text-[11px] text-texto-tenue leading-relaxed">
                {showPay === '50'
                  ? <>Mitad del total (${fmt(selected.total_usd)}). Es la plata que sale ahora; va a Finanzas, no cambia el costo del producto.</>
                  : selected.paid_50_done
                    ? <>Lo que falta: ${fmt(selected.total_usd)} total − ${fmt(selected.paid_50_amount)} ya pagado. Finanzas suma ambos pagos.</>
                    : <>El total (${fmt(selected.total_usd)}), porque no hubo pago del 50%. Va a Finanzas como la plata que sale.</>}
              </p>
            </div>
            <div className="p-4 border-t border-linea flex justify-end gap-2 bg-suave">
              <button onClick={closePay} className="btn-secondary text-sm">Cancelar</button>
              <button onClick={submitPayment} disabled={busy} className="btn-primary text-sm">Confirmar pago</button>
            </div>
          </div>
        </div>
      )}

      {/* Inconsistente note modal */}
      {showIncNote && (
        <div className="fixed inset-0 bg-velo/40 z-50 flex items-center justify-center p-4">
          <div className="bg-tarjeta rounded-lg shadow-xl w-full max-w-md">
            <div className="p-4 border-b border-linea">
              <h2 className="font-semibold">Marcar inconsistente</h2>
            </div>
            <div className="p-4">
              <label className="text-xs text-texto-tenue">Nota (qué llegó incorrecto)</label>
              <textarea value={incNote} onChange={e => setIncNote(e.target.value)}
                rows={3} autoFocus
                className="mt-1 w-full border border-linea-control rounded px-3 py-2 text-sm" />
            </div>
            <div className="p-4 border-t border-linea flex justify-end gap-2 bg-suave">
              <button onClick={() => { setShowIncNote(false); setIncNote('') }} className="btn-secondary text-sm">Cancelar</button>
              <button onClick={() => finalize('INCONSISTENTE')} disabled={busy || !incNote.trim()} className="btn-danger text-sm">
                Confirmar inconsistente
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fotos visibles al usuario — al pasar a EN_CAMINO */}
      {showVisModal && (
        <div className="fixed inset-0 bg-velo/40 z-50 flex items-center justify-center p-4">
          <div className="bg-tarjeta rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col">
            <div className="p-4 border-b border-linea">
              <h2 className="font-semibold">¿Qué fotos verá el usuario?</h2>
              <p className="text-xs text-texto-tenue mt-1">
                Marcá solo las fotos de la mercancía que el usuario normal debe ver en la recepción.
                Las de pagos u otras internas dejalas sin marcar. Podés cambiarlo después con el 👁 en cada foto.
              </p>
            </div>
            <div className="p-4 overflow-y-auto">
              {visFiles.length === 0 ? (
                <div className="text-sm text-texto-apagado py-6 text-center">Esta orden no tiene archivos.</div>
              ) : (
                <>
                  <div className="flex items-center justify-between mb-3 text-xs">
                    <span className="text-texto-tenue">{visSel.size} de {visFiles.length} seleccionadas</span>
                    <div className="flex gap-2">
                      <button onClick={() => setVisSel(new Set(visFiles.map(f => f.id)))} className="text-texto-medio underline underline-offset-2 hover:text-texto-fuerte">Todas</button>
                      <button onClick={() => setVisSel(new Set())} className="text-texto-tenue hover:underline">Ninguna</button>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {visFiles.map(f => {
                      const on  = visSel.has(f.id)
                      const img = (f.file_type || '').startsWith('image/')
                      const src = `/api/imports/${selected?.id}/files/${f.id}/download`
                      return (
                        <button key={f.id} type="button"
                          onClick={() => setVisSel(prev => { const n = new Set(prev); n.has(f.id) ? n.delete(f.id) : n.add(f.id); return n })}
                          className={`relative rounded-lg overflow-hidden aspect-square border-2 transition ${on ? 'border-listo-solido ring-2 ring-listo-linea' : 'border-linea opacity-70 hover:opacity-100'}`}>
                          {img ? (
                            <img src={src} alt={f.file_name} loading="lazy" className="w-full h-full object-cover" />
                          ) : (
                            <span className="w-full h-full flex flex-col items-center justify-center p-1 bg-suave">
                              <span className="text-2xl">📄</span>
                              <span className="text-[9px] text-texto-suave truncate w-full text-center">{f.file_name}</span>
                            </span>
                          )}
                          <span className={`absolute top-1 left-1 rounded-full w-5 h-5 text-[11px] font-bold flex items-center justify-center ${on ? 'bg-listo-solido text-sobre-color' : 'bg-velo/40 text-sobre-oscuro'}`}>
                            {on ? '✓' : ''}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </>
              )}
            </div>
            <div className="p-4 border-t border-linea flex justify-end gap-2 bg-suave">
              <button onClick={() => setShowVisModal(false)} className="btn-secondary text-sm">Cancelar</button>
              <button onClick={confirmEnCamino} disabled={busy} className="btn-primary text-sm">
                Pasar a En camino
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Form modal */}
      {showForm && (
        <ImportsForm
          editing={editing}
          suppliers={suppliers}
          carriers={carrierNames}
          onClose={() => { setShowForm(false); setEditing(null) }}
          onSaved={() => { setShowForm(false); setEditing(null); reload() }}
          onReload={reload}
          onContinue={async (oid) => {
            setShowForm(false); setEditing(null)
            const list: ImportOrder[] = await fetch('/api/imports').then(x => x.json())
            setOrders(list)
            const fresh = list.find(o => o.id === oid)
            if (fresh) setSelected(fresh)
          }}
        />
      )}
    </div>
  )
}
