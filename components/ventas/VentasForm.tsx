'use client'
import { FotoProducto } from '@/components/ui/FotoProducto'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import { tieneModulo } from '@/lib/modulos'
import type { Sale, InventoryItem, Country } from '@/lib/types'
import { Combobox, type ComboOption } from '@/components/ui/Combobox'
import { digitsOnly } from '@/lib/inputGuards'
import NumberInput from '@/components/ui/NumberInput'
import { matchTokens } from '@/lib/search'
import { orderLenLabel, mlOrderError } from '@/lib/orderNumber'
import type { PagoME } from '@/lib/pagosMEComun'
import { PagoDeVenta, LoQueSeHablo } from './PagoYContexto'
import { NotasVenta } from '@/components/preguntas/MensajesClient'
import { Nuevo, vistoNuevo } from '@/components/ui/Nuevo'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import type { CadenaForm } from './CadenaVentas'
import { AbrirFicha } from '@/components/preguntas/FichaPublicacion'

interface FormItem {
  product_id: number
  product_name: string
  product_code: string
  quantity: number
  unit_price: number
  notes?: string
}

interface Props {
  editing: Sale | null
  products: InventoryItem[]
  country: Country
  onClose: () => void
  /** guardar + cerrar panel (o pasar a la siguiente, en cadena) */
  onSaved: (v?: { id: number; procesada: boolean }) => void
  onContinue?: (id: number) => void   // guardar y abrir el detalle para avanzar estados
  numeroInicial?: string              // desde "Por confirmar": la venta de ML a registrar
  /** 01-01-2027: registrar una tras otra desde Por confirmar (components/ventas/CadenaVentas.tsx). */
  cadena?: CadenaForm
  procesaDirecto?: boolean            // VE sin "verificar_pagos" (Inventario simple): se crea y se procesa
}

// 21-12 [CO]: nombre de cada tipo de envío de ML.
const ENVIO_ML: Record<string, string> = { self_service: 'Flex', fulfillment: 'Full', drop_off: 'Drop-off', xd_drop_off: 'Drop-off', cross_docking: 'Colecta' }

interface MlVenta {
  cuenta: string
  /** 21-12 [CO]: tipo de envío en ML (self_service = Flex, fulfillment = Full, drop_off…). En VE siempre null. */
  envio?: string | null
  comprador: { nombre: string | null; nick: string | null }
  fecha?: string | null
  items: {
    itemId: string; titulo: string; cantidad: number; variante?: string | null; imagen?: string | null
    producto: { id: number; code: string; name: string } | null   // solo si el código ML está en UN producto
    opciones?: { id: number; code: string; name: string }[]        // todos los productos con ese código
    unidades?: number                                                // pack/combo: «trae N u.» (Stock en ML, 26-10)
    kit?: { id: number; code: string; name: string; unidades: number }[] | null   // 24-11: trae TODOS estos productos
  }[]
}

// En cadena, la venta siguiente se pide a ML mientras se revisa la actual (se usa una vez y vale 2 minutos).
const previas = new Map<string, { at: number; venta: Promise<MlVenta | null> }>()
const pedirOrden = (numero: string): Promise<MlVenta | null> =>
  fetch(`/api/sales/ml-orden?numero=${encodeURIComponent(numero)}`).then(r => (r.ok ? r.json() : null))
const tomarOrden = (numero: string) => {
  const p = previas.get(numero)
  previas.delete(numero)
  return p && Date.now() - p.at < 120_000 ? p.venta.then(v => v ?? pedirOrden(numero)) : pedirOrden(numero)
}

const money = (n: number) =>
  Number(n).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export default function VentasForm({ editing, products, country, onClose, onSaved, onContinue, numeroInicial, procesaDirecto = false, cadena }: Props) {
  const [orderNumber, setOrderNumber] = useState(editing?.ml_order_number ?? numeroInicial ?? '')
  const [customer,    setCustomer]    = useState(editing?.customer_name ?? '')
  const [discount,    setDiscount]    = useState(editing?.discount_percent ?? 0)
  const [notes,       setNotes]       = useState(editing?.notes ?? '')
  const [items, setItems] = useState<FormItem[]>(
    editing?.items.map(i => ({
      product_id:   i.product_id,
      product_name: i.product_name,
      product_code: i.product_code,
      quantity:     i.quantity,
      unit_price:   i.unit_price,
      notes:        i.notes ?? '',
    })) ?? []
  )
  const [search, setSearch] = useState('')
  const [customers, setCustomers] = useState<ComboOption[]>([])
  useEffect(() => { fetch('/api/sales/customers').then(r => r.json()).then(setCustomers).catch(() => {}) }, [])

  // VE: tasa para calcular el precio REAL (paralelo) que va a la venta.
  const [veRate, setVeRate] = useState<{ official: number; parallel: number } | null>(null)
  const [tasaLista, setTasaLista] = useState(country !== 'VE')   // los productos entran solos recién con la tasa: el precio sale de ella
  useEffect(() => {
    if (country !== 'VE') return
    fetch('/api/rates/latest').then(r => r.json())
      .then(d => { if (d?.official_rate > 0 && d?.parallel_rate > 0) setVeRate({ official: d.official_rate, parallel: d.parallel_rate }) })
      .catch(() => {})
      .finally(() => setTasaLista(true))
  }, [country])
  const [busy,   setBusy]   = useState(false)
  const [error,  setError]  = useState<string | null>(null)
  const [isLocal, setIsLocal] = useState(editing?.ml_order_number.startsWith('LOCAL-') ?? false)
  const [isFlex, setIsFlex] = useState(editing?.is_flex ?? false)  // CO: venta FLEX
  // Retiros fase 2 (01-12, mig 204): venta LOCAL que el cliente pasa a buscar después: queda en borrador y la mercancía
  // apartada; se cierra en Despachos → Retiros (Entregado = cobra y descuenta / No retiró = se borra el borrador).
  const { data: sesion } = useSession()
  const puedeApartar = !editing && isLocal && country === 'VE' && tieneModulo(sesion?.user, 'despachos')
  const [apartar, setApartar] = useState(false)
  const [diasApartado, setDiasApartado] = useState(3)
  const aparta = puedeApartar && apartar
  // En cadena, de la segunda en adelante la ventana ya está abierta: no vuelve a entrar deslizándose.
  const [mounted, setMounted] = useState(!!cadena?.ultima)

  // Chequeo EN VIVO de número de orden duplicado (debounced), igual que el combobox de Cliente.
  const [orderDup, setOrderDup] = useState<{ id: number; status: string; customer_name: string | null } | null>(null)
  const [checkingOrder, setCheckingOrder] = useState(false)
  useEffect(() => {
    const num = orderNumber.trim()
    if (!num || isLocal) { setOrderDup(null); setCheckingOrder(false); return }
    if (editing && num === editing.ml_order_number) { setOrderDup(null); setCheckingOrder(false); return }
    setCheckingOrder(true)
    const t = setTimeout(() => {
      const qs = new URLSearchParams({ number: num, ...(editing ? { exclude: String(editing.id) } : {}) })
      fetch(`/api/sales/check-order?${qs}`).then(r => r.json())
        .then(d => setOrderDup(d.exists ? d.sale : null))
        .catch(() => {})
        .finally(() => setCheckingOrder(false))
    }, num === numeroInicial ? 0 : 400)
    return () => clearTimeout(t)
  }, [orderNumber, isLocal, editing, numeroInicial])

  // Venta de MercadoLibre: con el número completo se trae el comprador (llena el Cliente si está
  // vacío) y lo que compró (con botón para agregar los productos que tienen su código ML cargado).
  // Sin cuentas conectadas la API responde 404 y no se muestra nada: todo sigue manual.
  const [ml, setMl] = useState<{ numero: string; venta: MlVenta | null; buscando: boolean } | null>(null)
  const flexSolo = country === 'CO' && !editing   // 21-12 [CO]: venta nueva de Colombia: Flex lo dice ML
  const numeroCompleto = !isLocal && orderNumber.trim() !== '' && !mlOrderError(country, orderNumber)
  useEffect(() => {
    if (!numeroCompleto) return
    const numero = orderNumber.trim()
    let vivo = true
    const t = setTimeout(() => {
      setMl({ numero, venta: null, buscando: true })
      tomarOrden(numero)
        .then((d: MlVenta | null) => {
          if (!vivo) return
          setMl({ numero, venta: d, buscando: false })
          const nombre = d?.comprador.nombre ?? d?.comprador.nick
          if (nombre) setCustomer(c => (c.trim() ? c : nombre))
          // 21-12 [CO]: Flex se marca solo con lo que dice ML (se puede cambiar a mano). VE no trae `envio`.
          if (flexSolo && d?.envio) setIsFlex(d.envio === 'self_service')
        })
        .catch(() => { if (vivo) setMl({ numero, venta: null, buscando: false }) })
    }, numero === numeroInicial ? 0 : 500)
    return () => { vivo = false; clearTimeout(t) }
  }, [numeroCompleto, orderNumber, flexSolo, numeroInicial])
  // Pagos MercadoEnvíos (módulo pagos_me): el pago que trajo el vigilante para este número, lo
  // busca <PagoDeVenta> (sin el módulo no muestra nada). "✓ Pago correcto" (2026-10-11): al guardar,
  // el pago queda válido, la venta PROCESADA (descuenta stock) y su guía entra a Despachos.
  const numeroActual = orderNumber.trim()
  const [pagoME, setPagoME] = useState<{ numero: string; pago: PagoME | null } | null>(null)
  const [pagoOkDe, setPagoOkDe] = useState<string | null>(null)   // número de orden marcado como "pago correcto"
  const alPago = useCallback((p: PagoME | null) => setPagoME({ numero: numeroActual, pago: p }), [numeroActual])
  const pagoActual = numeroCompleto && pagoME?.numero === numeroActual ? pagoME.pago : null
  // 20-10: un pago YA verificado (a mano o con "Comprobar con el banco") viene marcado; se puede desmarcar ("no:<número>").
  const pagoOk = !!pagoActual && pagoActual.verificacion !== 'invalido'
    && (pagoActual.verificacion === 'valido' ? pagoOkDe !== `no:${numeroActual}` : pagoOkDe === numeroActual)
  const puedeVerificar = !editing || editing.status === 'BORRADOR'

  // Solo vale lo encontrado para el número que está escrito ahora.
  const mlActual = numeroCompleto && ml?.numero === orderNumber.trim() ? ml : null
  const mlVenta = mlActual?.venta ?? null
  const buscandoMl = !!mlActual?.buscando
  const siguiente = cadena?.siguiente ?? null
  const actualLista = !!mlVenta
  useEffect(() => {
    if (!siguiente || !actualLista || previas.has(siguiente)) return
    previas.clear()
    previas.set(siguiente, { at: Date.now(), venta: pedirOrden(siguiente).catch(() => null) })
  }, [siguiente, actualLista])

  // slide-in on mount
  useEffect(() => { setMounted(true) }, [])

  // Auto-generate LOCAL number
  useEffect(() => {
    if (!editing && isLocal && !orderNumber.startsWith('LOCAL-')) {
      fetch('/api/sales/next-local-number').then(r => r.json()).then(d => setOrderNumber(d.next_local))
    }
    if (!editing && !isLocal && orderNumber.startsWith('LOCAL-')) {
      setOrderNumber('')
    }
  }, [isLocal, editing, orderNumber])

  // Los ya agregados no vuelven a salir en la búsqueda (solo hacen ruido).
  const filtered = products.filter(p => !items.some(i => i.product_id === p.product_id) && matchTokens(search, p.name, p.code)).slice(0, 20)

  // Stock disponible en vivo por producto (para avisar de falta de stock al tipear
  // la cantidad, en vez de recién al procesar la venta).
  const stockOf = (productId: number) => products.find(p => p.product_id === productId)?.quantity ?? 0
  const hasInsufficientStock = items.some(i => i.quantity > stockOf(i.product_id))
  // Cantidad vacía o en 0: el campo se puede borrar (queda en 0), así que hay
  // que frenar el guardado en vez de forzar un 1 silencioso.
  const hasInvalidQty = items.some(i => !(i.quantity >= 1))

  // Integridad del número de orden ML (no-LOCAL): solo dígitos, largo válido del
  // país. Se muestra en vivo y bloquea el guardado (mismo chequeo que el servidor).
  const orderLenText = orderLenLabel(country)
  const orderNumErr = isLocal ? null : (orderNumber.trim() ? mlOrderError(country, orderNumber) : null)

  // El cliente es obligatorio (el servidor también lo exige, al crear/editar y
  // al avanzar de estado).
  const noCustomer = !customer.trim()

  // VE: el monto que va a la venta es el precio REAL que recibís (oficial→paralelo),
  // congelado a la tasa del momento (snapshot). CO: el precio en pesos. Fallback al base.
  const defaultPrice = (p: InventoryItem) => {
    if (country === 'VE' && veRate && veRate.parallel > 0 && p.final_price_usd > 0) {
      return Math.round(p.final_price_usd * veRate.official / veRate.parallel * 100) / 100
    }
    return p.sale_price || p.final_price_usd
  }

  const addItem = (p: InventoryItem) => {
    if (items.some(i => i.product_id === p.product_id)) return
    setItems([...items, {
      product_id:   p.product_id,
      product_name: p.name,
      product_code: p.code,
      quantity:     1,
      unit_price:   defaultPrice(p),
    }])
    setSearch('')
  }

  // Agrega los productos de la venta de ML que tienen su código cargado (con la cantidad comprada).
  // Si el código está en varios productos, se agrega el que la persona elige (`elegido`).
  const agregarDeMl = (lista: MlVenta['items'], elegido?: number) => {
    const nuevos: FormItem[] = []
    for (const i of lista) {
      // 24-11 Kit: entran todos sus productos (lo comprado × lo que trae de cada uno); los ya agregados no se repiten.
      if (i.kit?.length && elegido == null) {
        for (const c of i.kit) {
          const p = products.find(x => x.product_id === c.id)
          if (!p || items.some(x => x.product_id === p.product_id)) continue
          const q = i.cantidad * Math.max(1, c.unidades)
          const ya = nuevos.find(x => x.product_id === p.product_id)
          if (ya) ya.quantity += q
          else nuevos.push({ product_id: p.product_id, product_name: p.name, product_code: p.code, quantity: q, unit_price: defaultPrice(p) })
        }
        continue
      }
      const id = elegido ?? i.producto?.id
      const p = id != null && products.find(x => x.product_id === id)
      if (!p || items.some(x => x.product_id === p.product_id) || nuevos.some(x => x.product_id === p.product_id)) continue
      nuevos.push({ product_id: p.product_id, product_name: p.name, product_code: p.code, quantity: i.cantidad * Math.max(1, i.unidades ?? 1), unit_price: defaultPrice(p) })
    }
    if (nuevos.length) setItems([...items, ...nuevos])
  }

  // Desde "Por confirmar": los productos con su código ML vinculado entran solos, una vez.
  const autoAgregado = useRef(false)
  useEffect(() => {
    if (!tasaLista || !numeroInicial || autoAgregado.current || !mlVenta || orderNumber.trim() !== numeroInicial) return
    autoAgregado.current = true
    agregarDeMl(mlVenta.items.filter(i => i.producto || i.kit?.length))
  })

  // "Esta publicación siempre es este producto" (2026-10-12): queda vinculada para las próximas ventas.
  const [vinculando, setVinculando] = useState<string | null>(null)
  const vincularMl = async (itemId: string, it: FormItem) => {
    if (!mlVenta) return
    setVinculando(itemId)
    try {
      const r = await fetch('/api/sales/vincular-ml', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: it.product_id, cuenta: mlVenta.cuenta, item_id: itemId }),
      })
      if (!r.ok) { await aviso('No se pudo vincular', (await r.json().catch(() => null))?.error ?? 'Intenta de nuevo.'); return }
      previas.clear()   // la siguiente pudo pedirse antes de este vínculo: se vuelve a pedir
      const producto = { id: it.product_id, code: it.product_code, name: it.product_name }
      setMl(m => m?.venta ? { ...m, venta: { ...m.venta, items: m.venta.items.map(i =>
        i.itemId === itemId ? { ...i, producto, opciones: [producto] } : i) } } : m)
    } finally { setVinculando(null) }
  }

  // 10-12 (el dueño): «sin vincular» era texto gris; ahora «Vincular →» abre un buscador en la misma fila. Al elegir,
  // el producto entra a la venta (con la cantidad comprada) y la publicación queda vinculada para las próximas.
  // Sin escribir nada sugiere los productos que más palabras comparten con el título de la publicación.
  const [buscaVinc, setBuscaVinc] = useState<{ itemId: string; texto: string } | null>(null)
  const sinTildes = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const candidatosVinc = (titulo: string, texto: string) => {
    const libres = products.filter(p => !items.some(i => i.product_id === p.product_id))
    if (texto.trim()) return libres.filter(p => matchTokens(texto, p.name, p.code)).slice(0, 8)
    const palabras = [...new Set(sinTildes(titulo).split(/[^a-z0-9]+/).filter(w => w.length >= 3))]
    return libres.map(p => { const n = sinTildes(p.name); return { p, puntos: palabras.filter(w => n.includes(w)).length } })
      .filter(x => x.puntos >= 2).sort((a, b) => b.puntos - a.puntos).slice(0, 6).map(x => x.p)
  }
  const vincularYAgregar = async (i: MlVenta['items'][number], p: InventoryItem) => {
    const it: FormItem = { product_id: p.product_id, product_name: p.name, product_code: p.code,
      quantity: i.cantidad * Math.max(1, i.unidades ?? 1), unit_price: defaultPrice(p) }
    setItems(prev => prev.some(x => x.product_id === p.product_id) ? prev : [...prev, it])
    setBuscaVinc(null)
    await vincularMl(i.itemId, it)
  }

  const updateItem = (idx: number, patch: Partial<FormItem>) => {
    const next = [...items]
    next[idx] = { ...next[idx], ...patch }
    setItems(next)
  }

  const removeItem = (idx: number) => setItems(items.filter((_, i) => i !== idx))

  // 29-10 (LOCAL-000631: se cargó el precio de la factura, $20 en vez de $106, y bajó el bono): en una venta LOCAL,
  // un precio (con el descuento) más de 30% por debajo del de inventario avisa. Solo avisa: si el descuento es real, se guarda.
  const precioBajo = (it: FormItem) => {
    if (!isLocal) return null
    const p = products.find(x => x.product_id === it.product_id)
    const ref = p ? defaultPrice(p) : 0
    if (!(ref > 0) || !(it.unit_price > 0)) return null
    const pct = Math.round((1 - it.unit_price * (1 - discount / 100) / ref) * 100)
    return pct > 30 ? { pct, ref } : null
  }
  const subtotal = items.reduce((s, i) => s + i.quantity * i.unit_price, 0)
  const totalQty = items.reduce((s, i) => s + i.quantity, 0)
  const total    = discount > 0 ? subtotal * (1 - discount / 100) : subtotal

  // ── En cadena (01-01-2027) ──
  // Líneas de ML sin producto en la venta. Lo agregado a mano sin vincular cubre una línea cada uno.
  const sinProducto = (() => {
    if (!mlVenta) return []
    const esta = (id: number) => items.some(x => x.product_id === id)
    const deMl = new Set(mlVenta.items.flatMap(i => [i.producto?.id, ...(i.opciones ?? []).map(o => o.id), ...(i.kit ?? []).map(k => k.id)]))
    const sueltos = items.filter(i => !deMl.has(i.product_id)).length
    return mlVenta.items.filter(i => i.kit?.length ? i.kit.some(k => !esta(k.id)) : i.producto ? !esta(i.producto.id) : !(i.opciones ?? []).some(o => esta(o.id)))
      .slice(sueltos)
  })()
  const [avisoFalta, setAvisoFalta] = useState(false)   // ya se avisó: el segundo toque procesa así
  const procesarCadena = () => {
    if (sinProducto.length && !avisoFalta) {
      setAvisoFalta(true)
      setError(`En MercadoLibre compró también «${sinProducto[0].titulo}»${sinProducto.length > 1 ? ` y ${sinProducto.length - 1} más` : ''}, y no está en esta venta. Agrégalo; si es a propósito, toca otra vez para procesarla así.`)
      return
    }
    vistoNuevo('ventas_cadena')
    save(pagoOk ? 'close' : 'procesar')
  }
  // Con un pago por verificar, primero «✓ Pago correcto». Sin pago en el sistema (cobro en destino, pagó en mano), como siempre.
  const faltaPago = !!cadena && country === 'VE' && !procesaDirecto && !pagoOk && ['pendiente', 'valido'].includes((pagoActual ?? cadena.fila.pago)?.verificacion ?? '')
  const procesaAqui = !!cadena && !isLocal && (country === 'CO' || procesaDirecto || pagoOk || faltaPago)
  // Lo que pide mirar dos veces antes de procesar.
  const unidadesMl = mlVenta?.items.reduce((s, i) => s + i.cantidad, 0) ?? 0
  const fijate = !cadena || !mlVenta ? [] : [
    unidadesMl > 1 && `${unidadesMl} unidades`,
    mlVenta.items.length > 1 && `${mlVenta.items.length} publicaciones distintas`,
    mlVenta.items.some(i => (i.unidades ?? 1) > 1) && 'es un pack',
    mlVenta.items.some(i => i.kit?.length) && 'es un kit',
    mlVenta.items.some(i => i.variante) && `variante: ${[...new Set(mlVenta.items.map(i => i.variante).filter(Boolean))].join(', ')}`,
    cadena.fila.nota && 'tiene nota',
    cadena.fila.escribio.length > 0 && 'el comprador escribió',
  ].filter((x): x is string => !!x)

  const close = () => {
    setMounted(false)
    setTimeout(onClose, 180)  // let slide-out play
  }

  // mode: 'close' = guardar y cerrar | 'continue' = guardar y abrir detalle para avanzar estados
  // Un guardado a la vez: dos toques en el mismo instante creaban la venta dos veces (el botón aún no estaba apagado).
  const enviando = useRef(false)
  const confirm = useConfirm()
  const aviso = (title: string, message: string) => confirm({ title, message, confirmText: 'Entendido', cancelText: '' })
  const save = async (mode: 'close' | 'continue' | 'procesar' = 'close') => {
    if (enviando.current) return
    enviando.current = true
    try { await guardar(mode) }
    catch { setBusy(false); setError('Sin conexión: no se sabe si se guardó. Mira en la lista de Ventas antes de repetir.') }
    finally { enviando.current = false }
  }
  const guardar = async (mode: 'close' | 'continue' | 'procesar') => {
    if (!orderNumber.trim()) { setError('Número de orden requerido'); return }
    if (!customer.trim())    { setError('El nombre del cliente es obligatorio'); return }
    if (items.length === 0)  { setError('Agrega al menos un producto'); return }
    if (hasInvalidQty)       { setError('Hay productos con cantidad vacía o en 0'); return }
    const bajos = items.filter(i => precioBajo(i))
    if (bajos.length && !await confirm({ title: 'Precio por debajo del inventario', confirmText: 'Guardar igual', cancelText: 'Volver y revisar', message:
      `${bajos.map(i => `${i.product_name}: ${precioBajo(i)!.pct}% por debajo del precio de inventario ($${money(precioBajo(i)!.ref)})`).join('\n')}\n\n` +
      'La venta debe llevar lo que REALMENTE se cobró: cuenta para el bono y la ganancia. ' +
      'Si el precio más bajo es para la factura, cámbialo en la factura (sus precios se editan), no en la venta.\n\n' +
      'Guarda igual solo si el descuento es real.' })) return

    setBusy(true); setError(null)
    const body = {
      ml_order_number:  orderNumber.trim(),
      customer_name:    customer.trim(),
      discount_percent: discount,
      notes:            notes.trim(),
      // FLEX solo aplica en CO y en ventas no-LOCAL
      ...(country === 'CO' ? { is_flex: isFlex && !isLocal } : {}),
      ...(aparta ? { apartar_dias: diasApartado } : {}),
      items: items.map(i => ({
        product_id: i.product_id,
        quantity:   i.quantity,
        unit_price: i.unit_price,
        notes:      i.notes ?? '',
      })),
    }
    const res = editing
      ? await fetch(`/api/sales/${editing.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      : await fetch('/api/sales',                { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setBusy(false)
      setError(data.error ?? 'Error')
      return
    }
    const saleId: number | undefined = editing?.id ?? data.id
    if (pagoActual && pagoOk && saleId) {
      // Pago correcto: el pago queda válido (la venta pasa a Pago verificado y su guía entra al lote)
      // y la venta se PROCESA (descuenta stock). Si no se puede procesar (p. ej. sin stock), queda en
      // Pago verificado y se abre su detalle para resolverlo.
      const verif = pagoActual.verificacion === 'valido'
        ? await fetch('/api/pagos-me/vincular', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ venta: numeroActual }) }).catch(() => null)
        : await fetch('/api/pagos-me/verificar', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: [pagoActual.id], verificacion: 'valido' }) }).catch(() => null)
      const proc = verif?.ok
        ? await fetch(`/api/sales/${saleId}/status`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'PROCESADA' }) }).catch(() => null)
        : null
      setBusy(false)
      if (!proc?.ok) {
        const d = proc ? await proc.json().catch(() => ({})) : {}
        await aviso(verif?.ok ? 'No se pudo procesar' : 'Falta verificar el pago', verif?.ok
          ? `La venta se guardó con el pago verificado, pero no se pudo procesar: ${d.error ?? 'error'}.
Revísala en el detalle que se abre ahora.`
          : 'La venta se guardó, pero no se pudo marcar el pago como verificado. Revísala en el detalle que se abre ahora.')
        if (onContinue) onContinue(saleId); else onSaved({ id: saleId, procesada: false })
        return
      }
    } else if (pagoActual) {
      // Sin marcar: la guía entra al lote (y si el pago ya estaba verificado, la venta pasa a Pago verificado).
      await fetch('/api/pagos-me/vincular', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ venta: numeroActual }),
      }).catch(() => {})
    }
    if (mode === 'procesar' && saleId && !(pagoActual && pagoOk)) {
      // Inventario simple: se procesa ya (descuenta el stock). LOCAL: "entregar" (PAGO_VERIFICADO la
      // pasa directo a entregada). Si no se puede (p. ej. sin stock), queda en borrador y se abre su detalle.
      const local = orderNumber.trim().startsWith('LOCAL-')
      const proc = await fetch(`/api/sales/${saleId}/status`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        // CO (01-01-2027, igual que en el detalle): Flex → Procesada (espera el Excel); las demás → Descargada.
        body: JSON.stringify({ status: local ? 'PAGO_VERIFICADO' : country === 'CO' && !isFlex ? 'DESCARGADA' : 'PROCESADA' }),
      }).catch(() => null)
      if (!proc?.ok) {
        const d = proc ? await proc.json().catch(() => ({})) : {}
        setBusy(false)
        await aviso('Quedó en borrador', `La venta se guardó como borrador, pero no se pudo procesar: ${d.error ?? 'error'}.
Revísala en el detalle que se abre ahora.`)
        if (onContinue) onContinue(saleId); else onSaved({ id: saleId, procesada: false })
        return
      }
    }
    setBusy(false)
    if (mode === 'continue') {
      const targetId = editing?.id ?? data.id
      if (targetId && onContinue) onContinue(targetId)
      else onSaved()
    } else {
      onSaved(saleId ? { id: saleId, procesada: mode === 'procesar' || (!!pagoActual && pagoOk) } : undefined)
    }
  }

  return (
    <div className="fixed inset-0 z-50">
      {/* overlay */}
      <div
        className={`absolute inset-0 bg-velo/30 transition-opacity duration-200 ${mounted ? 'opacity-100' : 'opacity-0'}`}
        onClick={close}
      />
      {/* slide-over panel */}
      <div className={`absolute right-0 top-0 h-full w-full max-w-xl bg-tarjeta shadow-2xl flex flex-col transition-transform duration-200 ${mounted ? 'translate-x-0' : 'translate-x-full'}`}>
        {/* header */}
        <div className="px-5 py-4 border-b border-linea flex items-center justify-between shrink-0">
          {cadena ? (
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="font-semibold text-lg">Registrar venta</h2>
              {cadena.total > 1 && <>
                <button type="button" onClick={cadena.onAnterior ?? undefined} disabled={busy || !cadena.onAnterior} aria-label="Venta anterior" title="Anterior" className="btn-ghost !px-2 !py-1 disabled:opacity-30">←</button>
                <span className="num whitespace-nowrap text-sm text-texto-tenue">{cadena.pos} de {cadena.total}</span>
                <button type="button" data-uso="ventas_cadena_saltar" onClick={cadena.onSaltar} disabled={busy || !cadena.siguiente} aria-label="Saltar a la siguiente" title="Saltar: queda en la lista para después" className="btn-ghost !px-2 !py-1 disabled:opacity-30">→</button>
                <Nuevo clave="ventas_cadena" />
              </>}
            </div>
          ) : <h2 className="font-semibold text-lg">{editing ? 'Editar venta' : 'Nueva venta'}</h2>}
          <button onClick={close} className="text-texto-apagado hover:text-texto-medio text-xl leading-none">✕</button>
        </div>

        {/* scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {cadena?.ultima && (
            <p role="status" className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs ${cadena.ultima.procesada ? 'border-bien-linea bg-bien-fondo text-bien-texto-medio' : 'border-atencion-linea bg-atencion-fondo text-atencion-texto-fuerte'}`}>
              <span className="min-w-0 flex-1 truncate">{cadena.ultima.procesada ? '✓ Registrada' : 'Guardada en borrador'} la venta <span className="num">…{cadena.ultima.numero.slice(-6)}</span></span>
              {cadena.onVer && <button type="button" onClick={() => cadena.onVer!(cadena.ultima!.id)} disabled={busy} className="shrink-0 font-medium underline underline-offset-2">Ver</button>}
            </p>
          )}
          {fijate.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-atencion-texto-fuerte">
              <b className="font-medium">Fíjate:</b>
              {fijate.map(t => <span key={t} className="rounded-full border border-atencion-linea-media bg-atencion-fondo px-2 py-0.5 font-medium">{t}</span>)}
            </div>
          )}
          {error && <div role="alert" className="bg-problema-fondo border border-problema-linea text-problema-texto px-3 py-2 rounded text-sm">{error}</div>}

          {(cadena ? country === 'CO' : !editing || (country === 'CO' && !isLocal)) && (
            <div className="flex gap-2">
              {!editing && !cadena && (
                <label className={`flex-1 flex items-center gap-2 text-sm rounded-lg border px-3 py-2 cursor-pointer transition-colors font-medium ${
                  isLocal
                    ? 'bg-atencion-vivo border-atencion-vivo text-sobre-color'
                    : 'bg-atencion-fondo border-atencion-linea-media text-atencion-texto hover:bg-atencion-fondo-fuerte'
                }`}>
                  <input type="checkbox" checked={isLocal}
                    onChange={e => { setIsLocal(e.target.checked); if (e.target.checked) setIsFlex(false) }}
                    className="accent-atencion-solido w-4 h-4" />
                  Venta LOCAL
                </label>
              )}
              {country === 'CO' && !isLocal && (
                <label className={`flex items-center gap-2 text-sm rounded-lg border px-3 py-2 cursor-pointer transition-colors font-medium whitespace-nowrap ${
                  isFlex
                    ? 'bg-listo-vivo border-listo-vivo text-sobre-color'
                    : 'bg-listo-fondo border-listo-linea-media text-listo-texto hover:bg-listo-fondo-fuerte'
                }`}>
                  <input type="checkbox" checked={isFlex} onChange={e => setIsFlex(e.target.checked)} className="accent-listo-solido w-4 h-4" />
                  Venta FLEX
                </label>
              )}
            </div>
          )}
          {country === 'CO' && !isLocal && ml?.venta?.envio && (
            <p className="-mt-1 text-xs text-texto-tenue">
              Detectado en MercadoLibre: <b>{ENVIO_ML[ml.venta.envio] ?? ml.venta.envio}</b>
              {(ml.venta.envio === 'self_service') !== isFlex && <span className="text-atencion-texto"> · lo cambiaste a mano</span>}
            </p>
          )}

          {puedeApartar && (
            <div className={`rounded-lg border px-3 py-2 text-sm transition-colors ${apartar ? 'border-atencion-linea-fuerte bg-atencion-fondo' : 'border-linea bg-tarjeta'}`}>
              <label className="flex cursor-pointer items-start gap-2">
                <input type="checkbox" checked={apartar} onChange={e => setApartar(e.target.checked)} className="mt-0.5 h-4 w-4 accent-atencion-solido" />
                <span>
                  <b className="font-medium text-texto-fuerte">Pasa a buscarlo después: apartar</b>
                  <span className="block text-xs text-texto-suave">Queda en borrador con la mercancía apartada (no se vende por ML) y su etiqueta sale en Despachos → Retiros. Cuando venga: «Entregado» (cobra y descuenta del inventario).</span>
                </span>
              </label>
              {apartar && (
                <label className="mt-2 flex flex-wrap items-center gap-2 pl-6 text-xs text-texto-medio">
                  Guardar hasta
                  <select value={diasApartado} onChange={e => setDiasApartado(Number(e.target.value))}
                    className="rounded-md border border-linea-control bg-tarjeta px-2 py-1 text-sm">
                    {[1, 2, 3, 5, 7, 15].map(d => <option key={d} value={d}>{d === 1 ? 'mañana' : `${d} días`}</option>)}
                  </select>
                  <span className="text-texto-tenue">Vencido no se libera solo: queda en rojo para que decidas.</span>
                </label>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-texto-tenue">Número de orden ML</label>
              <input value={orderNumber} onChange={e => setOrderNumber(digitsOnly(e.target.value))}
                disabled={isLocal || !!cadena} inputMode="numeric"
                className={`mt-1 w-full border rounded px-3 py-2 text-sm ${(orderDup || orderNumErr) ? 'border-problema-linea-fuerte focus:ring-problema-linea-fuerte' : 'border-linea-control'}`}
                placeholder={orderLenText} />
              {!isLocal && !orderNumErr && orderNumber.trim() === '' && (
                <p className="text-[11px] text-texto-apagado mt-1">Debe tener {orderLenText}.</p>
              )}
              {orderNumErr && (
                <p className="text-[11px] text-problema-texto-suave mt-1">⚠️ {orderNumErr}</p>
              )}
              {checkingOrder && (
                <p className="text-[11px] text-texto-apagado mt-1">Verificando…</p>
              )}
              {!checkingOrder && orderDup && (
                <p className="text-[11px] text-problema-texto-suave mt-1">
                  ⚠️ Ya existe una venta con este número (#{orderDup.id} · {orderDup.status}
                  {orderDup.customer_name ? ` · ${orderDup.customer_name}` : ''})
                </p>
              )}
            </div>
            <div>
              <label className="text-xs text-texto-tenue">Cliente <span className="text-problema-texto-claro">*</span></label>
              <div className="mt-1">
                <Combobox
                  value={customer}
                  options={customers}
                  placeholder="Escribe o busca el cliente…"
                  onChange={name => setCustomer(name)}
                />
              </div>
              {buscandoMl && <p className="text-[11px] text-texto-apagado mt-1">Buscando en MercadoLibre…</p>}
              {!buscandoMl && mlVenta && (
                <p className="text-[11px] text-texto-tenue mt-1">
                  En MercadoLibre ({mlVenta.cuenta}): <b className="text-texto-medio">{mlVenta.comprador.nombre ?? '—'}</b>
                  {mlVenta.comprador.nick && <span className="text-texto-apagado"> · @{mlVenta.comprador.nick}</span>}
                  {(() => {
                    const n = mlVenta.comprador.nombre ?? mlVenta.comprador.nick
                    return n && n !== customer.trim()
                      ? <button type="button" onClick={() => setCustomer(n)} className="ml-1.5 underline underline-offset-2 text-info-texto">usar</button>
                      : null
                  })()}
                </p>
              )}
              {noCustomer && !mlVenta && (
                <p className="text-[11px] text-texto-apagado mt-1">Obligatorio: sin cliente la venta no puede avanzar.</p>
              )}
            </div>
          </div>

          {numeroCompleto && country === 'VE' && (
            <PagoDeVenta key={`pago-${numeroActual}`} numero={numeroActual} compraAt={mlVenta?.fecha ?? null} onPago={alPago} puedeVerificar={puedeVerificar}
              pagoOk={pagoOk} onPagoOk={v => setPagoOkDe(v ? numeroActual : pagoActual?.verificacion === 'valido' ? `no:${numeroActual}` : null)} />
          )}

          {/* Lo que compró en MercadoLibre */}
          {mlVenta && mlVenta.items.length > 0 && (() => {
            const faltaKit = (i: MlVenta['items'][number]) => !!i.kit?.some(c => !items.some(x => x.product_id === c.id))
            const faltan = mlVenta.items.filter(i => (i.producto && !items.some(x => x.product_id === i.producto!.id)) || faltaKit(i))
            return (
              <div className="rounded-lg border border-info-linea bg-info-fondo/60 px-3 py-2 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-info-texto-fuerte">Compró en MercadoLibre</span>
                  {faltan.length > 1 && (
                    <button type="button" onClick={() => agregarDeMl(faltan)} className="underline underline-offset-2 text-info-texto">Agregar todos</button>
                  )}
                </div>
                {mlVenta.items.map((i, k) => {
                  const ya = i.producto && items.some(x => x.product_id === i.producto!.id)
                  const varios = !i.producto && (i.opciones?.length ?? 0) > 1 ? i.opciones! : null
                  const elegido = varios?.find(o => items.some(x => x.product_id === o.id))
                  return (
                    <div key={k} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        {/* Foto de lo que compró (su variante): toca para ver la publicación completa. */}
                        {i.imagen && (
                          <AbrirFicha item={i.itemId} title="Ver la publicación" className="h-10 w-10 shrink-0 overflow-hidden rounded-md border border-info-linea bg-foto hover:border-info-linea-fuerte">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={i.imagen} alt="" className="h-full w-full object-contain" />
                          </AbrirFicha>
                        )}
                        <span className="text-texto-medio min-w-0 flex-1 truncate" title={i.variante ? `${i.titulo} · ${i.variante}` : i.titulo}>
                          {i.cantidad} ×{' '}
                          {i.variante && <span className="mr-1 inline-block rounded-full bg-info-fondo px-1.5 py-px text-[11px] font-medium text-info-texto-medio ring-1 ring-inset ring-info-linea align-middle">{i.variante}</span>}
                          {i.titulo}
                        </span>
                        {(i.unidades ?? 1) > 1 && (
                          <span className="shrink-0 rounded-full bg-atencion-fondo-fuerte px-2 py-0.5 text-[11px] font-medium text-atencion-texto-fuerte"
                            title="Pack o combo: lo marcó una persona en Stock en ML. La cantidad del producto ya viene multiplicada; cámbiala si no corresponde">
                            📦 trae {i.unidades} u. → {i.cantidad * i.unidades!} del producto
                          </span>
                        )}
                        {i.kit?.length ? (faltaKit(i)
                          ? <button type="button" onClick={() => agregarDeMl([i])} className="shrink-0 underline underline-offset-2 text-info-texto"
                              title={i.kit.map(c => `${c.code} ×${i.cantidad * c.unidades}`).join(' + ')}>+ Kit ({i.kit.length} productos)</button>
                          : <span className="shrink-0 text-bien-texto">✓ Kit</span>)
                        : i.producto ? (ya
                          ? <span className="shrink-0 text-bien-texto">✓ {i.producto.code}</span>
                          : <button type="button" onClick={() => agregarDeMl([i])} className="shrink-0 underline underline-offset-2 text-info-texto">+ {i.producto.code}</button>)
                          : varios ? (elegido
                            ? <span className="shrink-0 text-bien-texto">✓ {elegido.code}</span>
                            : <span className="shrink-0 rounded-full bg-atencion-fondo-fuerte px-2 py-0.5 text-[11px] font-medium text-atencion-texto-medio">Elige el producto</span>)
                          : <button type="button" onClick={() => setBuscaVinc(b => b?.itemId === i.itemId ? null : { itemId: i.itemId, texto: '' })}
                              className="shrink-0 rounded-md border border-info-linea-media bg-tarjeta px-2 py-0.5 font-medium text-info-texto-medio hover:bg-info-fondo-fuerte"
                              title="Elige el producto de tu inventario: se agrega a esta venta y la publicación queda vinculada para las próximas">
                              {buscaVinc?.itemId === i.itemId ? 'Cerrar' : 'Vincular →'}</button>}
                      </div>
                      {i.kit?.length ? (
                        <p className="pl-3 text-[11px] text-especial-texto-medio">📦 Kit: trae {i.kit.map(c => `${c.code}${c.unidades > 1 ? ` ×${c.unidades}` : ''}`).join(' + ')} · se descuenta cada uno</p>
                      ) : null}
                      {buscaVinc?.itemId === i.itemId && !i.producto && !varios && !i.kit?.length && (() => {
                        const lista = candidatosVinc(i.titulo, buscaVinc.texto)
                        return (
                          <div className="ml-3 rounded-md border border-info-linea bg-tarjeta p-2">
                            <input autoFocus value={buscaVinc.texto} onChange={e => setBuscaVinc({ itemId: i.itemId, texto: e.target.value })}
                              placeholder="¿Qué producto de tu inventario es? Busca por código o nombre…"
                              className="w-full rounded border border-linea-control px-2 py-1.5 text-xs" />
                            {!buscaVinc.texto.trim() && lista.length > 0 && <p className="mt-1.5 text-[11px] text-texto-tenue">Parecidos al título:</p>}
                            <div className="mt-1 max-h-48 overflow-y-auto">
                              {lista.map(p => (
                                <button key={p.product_id} type="button" disabled={vinculando === i.itemId} onClick={() => vincularYAgregar(i, p)}
                                  className="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-info-fondo disabled:opacity-50">
                                  <span className="flex min-w-0 items-center gap-2"><FotoProducto id={p.product_id} nombre={p.name} tam="xs" />
                                    <span className="truncate"><span className="mr-1.5 font-mono text-texto-apagado">{p.code}</span>{p.name}</span></span>
                                  <span className="shrink-0 text-texto-tenue">stock {p.quantity}</span>
                                </button>
                              ))}
                              {lista.length === 0 && <p className="px-2 py-2 text-[11px] text-texto-tenue">
                                {buscaVinc.texto.trim() ? 'Ningún producto coincide.' : 'Escribe para buscar el producto.'}</p>}
                            </div>
                            <p className="mt-1 text-[11px] text-texto-apagado">Se agrega a esta venta y la publicación queda vinculada para las próximas.</p>
                          </div>
                        )
                      })()}
                      {!i.producto && !varios && !i.kit?.length && buscaVinc?.itemId !== i.itemId && (() => {
                        // Productos de la venta que no salen de otra publicación: candidatos a "es este".
                        const usados = new Set(mlVenta.items.flatMap(x => (x.opciones ?? []).map(o => o.id)))
                        const libres = items.filter(it => !usados.has(it.product_id))
                        if (!libres.length) return null
                        return (
                          <div className="flex flex-wrap items-center gap-1 pl-3 text-[11px] text-texto-tenue">
                            <span>¿Esta publicación siempre es</span>
                            {libres.map(it => (
                              <button key={it.product_id} type="button" disabled={vinculando === i.itemId}
                                onClick={() => vincularMl(i.itemId, it)} title={`Vincular ${i.itemId} a ${it.product_name}`}
                                className="rounded-md border border-info-linea-media bg-tarjeta px-1.5 py-0.5 text-info-texto-medio hover:bg-info-fondo-fuerte disabled:opacity-50">
                                <span className="font-mono">{it.product_code}</span>?
                              </button>
                            ))}
                            <span className="text-texto-apagado">· queda vinculada para las próximas</span>
                          </div>
                        )
                      })()}
                      {varios && !elegido && (
                        <div className="rounded-md border border-atencion-linea bg-atencion-fondo px-2 py-1.5">
                          <p className="text-[11px] text-atencion-texto-medio">Esta publicación está en {varios.length} productos. ¿Cuál vendiste?</p>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {varios.map(o => (
                              <button key={o.id} type="button" onClick={() => agregarDeMl([i], o.id)} title={o.name}
                                className="max-w-full truncate rounded-md border border-atencion-linea-media bg-tarjeta px-2 py-0.5 text-[11px] text-texto-medio hover:border-atencion-vivo hover:bg-atencion-fondo-fuerte">
                                <span className="font-mono text-texto-tenue">{o.code}</span> {o.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )
          })()}

          {/* Items */}
          <div>
            <label className="text-xs text-texto-tenue">Productos</label>
            <input value={search} onChange={e => setSearch(e.target.value)}
              className="mt-1 w-full border border-linea-control rounded px-3 py-2 text-sm" placeholder="Buscar por código o nombre…" />
            {search && (
              <div className="border border-linea rounded mt-1 max-h-48 overflow-y-auto bg-tarjeta shadow-sm">
                {filtered.map(p => (
                  <div key={p.product_id} onClick={() => addItem(p)}
                    className="px-3 py-2 hover:bg-info-fondo cursor-pointer text-sm flex justify-between border-b border-linea-suave last:border-0">
                    <div className="flex min-w-0 items-center gap-2"><FotoProducto id={p.product_id} nombre={p.name} tam="xs" /><span>
                      <span className="font-mono text-xs text-texto-apagado mr-2">{p.code}</span>
                      {p.name}
                    </span></div>
                    <div className="text-texto-tenue text-xs">
                      stock {p.quantity} · ${money(p.sale_price || p.final_price_usd)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {items.length > 0 && (
            <div className="border border-linea rounded overflow-x-auto">
              <table className="w-full text-sm min-w-[26rem]">
                <thead className="bg-suave text-xs text-texto-tenue">
                  <tr>
                    <th className="px-3 py-2 text-left">Producto</th>
                    <th className="px-3 py-2 w-20">Cant.</th>
                    <th className="px-3 py-2 w-24">Precio</th>
                    <th className="px-3 py-2 w-24 text-right">Subtotal</th>
                    <th className="px-3 py-2 w-8"></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it, idx) => {
                    const stock = stockOf(it.product_id)
                    const short = it.quantity > stock
                    return (
                    <tr key={idx} className="border-t border-linea-suave">
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2"><FotoProducto id={it.product_id} nombre={it.product_name} tam="xs" /><div className="min-w-0">
                        <div className="text-xs text-texto-apagado font-mono">{it.product_code}</div>
                        <div>{it.product_name}</div>
                        </div></div>
                      </td>
                      <td className="px-2 py-1 align-top">
                        <NumberInput int min={1} value={it.quantity}
                          onValueChange={n => updateItem(idx, { quantity: n })}
                          className={`w-full border rounded px-2 py-1 text-sm ${short ? 'border-problema-linea-fuerte focus:ring-1 focus:ring-problema-linea-fuerte' : 'border-linea-control'}`} />
                        {short && (
                          <p className="text-[10px] text-problema-texto-suave mt-0.5 leading-tight whitespace-nowrap">
                            ⚠️ Sin stock. Disp: {stock}
                          </p>
                        )}
                      </td>
                      <td className="px-2 py-1 align-top">
                        <NumberInput step="0.01" min={0} value={it.unit_price}
                          onValueChange={n => updateItem(idx, { unit_price: n })}
                          className="w-full border border-linea-control rounded px-2 py-1 text-sm" />
                        {precioBajo(it) && (
                          <p className="text-[10px] text-atencion-texto mt-0.5 leading-tight" title="La venta lleva lo que realmente se cobró (bono y ganancia). Para la factura, cambia el precio en la factura.">
                            ⚠️ {precioBajo(it)!.pct}% bajo inventario (${money(precioBajo(it)!.ref)})
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">${money(it.quantity * it.unit_price)}</td>
                      <td className="px-2 py-1 align-top">
                        <button onClick={() => removeItem(idx)} className="text-problema-texto-claro hover:text-problema-texto">✕</button>
                      </td>
                    </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {country === 'VE' && veRate && items.length > 0 && (
            <p className="text-[11px] text-texto-apagado -mt-1">
              El precio es <b>lo que recibes al paralelo</b> (real, ya descontado el cambiario), congelado a la tasa de hoy. Editable por línea.
            </p>
          )}

          {/* Cierre en una sola franja (2026-10-13): notas, descuento, cantidad y total. */}
          {/* Venta de ML: sus notas de MercadoLibre (las mismas de Mensajes, se guardan al instante y se
              imprimen en Despachos). LOCAL u otra: el campo de texto de siempre. */}
          {mlVenta && (
            <div className="border-t border-linea-suave pt-3">
              <NotasVenta key={`notas-${numeroActual}`} pack={numeroActual} onCambio={() => {}} onNotas={t => setNotes(t)} />
            </div>
          )}
          <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 ${mlVenta ? '' : 'border-t border-linea-suave pt-3'}`}>
            {!mlVenta && (
              <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Notas (opcional)" aria-label="Notas"
                className="flex-1 min-w-[12rem] border border-linea-control rounded px-3 py-1.5 text-sm" />
            )}
            <label className="flex items-center gap-1.5 text-xs text-texto-tenue">
              Desc.
              <NumberInput min={0} max={100} step="0.01" value={discount}
                onValueChange={setDiscount}
                className="w-14 border border-linea-control rounded px-1.5 py-1.5 text-sm text-center" />
              %
            </label>
            <span className="text-xs text-texto-tenue">Cant. <b className="text-sm text-texto-fuerte num">{totalQty}</b></span>
            <span className="ml-auto text-right leading-tight">
              <span className="text-xs text-texto-tenue mr-1.5">Total</span>
              <span className="text-xl font-bold num">${money(total)}</span>
              {discount > 0 && <span className="block text-[11px] text-texto-apagado">Subtotal: ${money(subtotal)}</span>}
            </span>
          </div>

          {/* Lo que se habló, al final: primero lo de la venta (pago, productos, total), después la conversación.
              Claves distintas a las de PagoDeVenta: son hermanos (con la misma clave React los confunde). */}
          {mlVenta && <LoQueSeHablo key={`hablo-${numeroActual}`} numero={numeroActual} />}
        </div>

        {/* sticky footer */}
        <div className="px-5 py-4 border-t border-linea flex flex-wrap justify-end gap-2 bg-suave shrink-0">
          {faltaPago && <span className="mr-auto self-center text-xs text-atencion-texto-medio">Revisa el pago y marca «✓ Pago correcto»</span>}
          <button onClick={close} className="btn-secondary text-sm">{cadena ? 'Salir' : 'Cancelar'}</button>
          {editing ? (
            <button onClick={() => save('close')} disabled={busy || noCustomer || !!orderDup || !!orderNumErr || hasInsufficientStock || hasInvalidQty} className="btn-primary text-sm">
              {busy ? 'Guardando…' : pagoOk ? 'Actualizar y procesar' : 'Actualizar'}
            </button>
          ) : (
            <>
              {/* Con "Pago correcto" un solo botón (verifica, procesa y manda la guía). Sin él (cobro en
                  destino, pago por WhatsApp u otro medio): borrador o seguir en el detalle, como siempre. */}
              {aparta ? (
                <button onClick={() => save('close')} disabled={busy || noCustomer || items.length === 0 || hasInsufficientStock || hasInvalidQty} className="btn-primary text-sm">
                  {busy ? 'Apartando…' : 'Apartar'}
                </button>
              ) : <>
              {!(procesaAqui && pagoOk) && <button onClick={() => save('close')} disabled={busy || noCustomer || items.length === 0 || !!orderDup || !!orderNumErr || hasInsufficientStock || hasInvalidQty} className={pagoOk ? 'btn-primary text-sm' : 'btn-secondary text-sm'}>
                {busy ? 'Guardando…' : pagoOk ? 'Crear y procesar' : 'Guardar borrador'}
              </button>}
              {!pagoOk && procesaDirecto && !procesaAqui && (
                <button data-uso="ventas_crear_procesar" onClick={() => save('procesar')} disabled={busy || noCustomer || items.length === 0 || !!orderDup || !!orderNumErr || hasInsufficientStock || hasInvalidQty} className="btn-primary text-sm">
                  {busy ? 'Guardando…' : 'Crear y procesar'}
                </button>
              )}
              {!pagoOk && !procesaDirecto && !procesaAqui && (
                <button onClick={() => save('continue')} disabled={busy || noCustomer || items.length === 0 || !!orderDup || !!orderNumErr || hasInsufficientStock || hasInvalidQty} className="btn-primary text-sm">
                  {busy ? 'Guardando…' : 'Crear y continuar'}
                </button>
              )}
              {procesaAqui && (
                <button data-uso="ventas_cadena_procesar" onClick={procesarCadena}
                  disabled={busy || faltaPago || buscandoMl || noCustomer || items.length === 0 || !!orderDup || !!orderNumErr || hasInsufficientStock || hasInvalidQty} className="btn-primary text-sm">
                  {busy ? 'Procesando…' : cadena?.siguiente ? 'Procesar y siguiente →' : 'Procesar'}
                </button>
              )}
              </>}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
