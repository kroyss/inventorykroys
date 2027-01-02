'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Ventana } from '@/components/ui/Ventana'
import Link from '@/components/ui/Link'
import { useRouter } from 'next/navigation'
import { EmptyState, Pagination, chipCls } from '@/components/ui'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { useTraidaME } from '@/components/pagosme/useTraidaME'
import {
  envioPorTransportista, topeDescuento, MAX_CANTIDAD, unidadesParaGratis, huecoVariasUnidades, textoHueco, tierFor, parseShippingTable, tablasEnvio, type TablasEnvio, type EstadoEnvio,
} from '@/lib/mlShipping'
import { mlNetFor, type VeRate } from '@/lib/pricingVE'
import { ventaACosto } from '@/lib/salud'
import type { CampanaML, PromoDeItem } from '@/lib/promocionesML'
import { EncabezadoInfo } from '@/components/ui/Info'
import { listaCodigos, numeroItem, avisoNoEncontrados } from '@/lib/listaCodigos'

// Promociones de MercadoLibre (migraciones 094 y 097).
//  Fase 1: ver campañas, envío gratis por transportista, descuento máximo y unidades para el envío gratis.
//  Fase 2: agregar publicaciones a una campaña (de ML o propia) o sacarlas, crear y borrar campañas propias;
//          siempre con vista previa (precio, envío, unidades, margen) y registro de quién hizo qué.
//  Fase 3: rentabilidad (sobre costo) al precio de la promoción y sugerencias por campaña.

export interface CampanaVista extends CampanaML { conexionId: number; cuentas: string[]; adentro: number; candidatas: number
  pctDefecto?: number | null   // campañas propias: el % que se propone al agregar (se elige al crearla)
  // Campañas de ML: entre qué % sugiere ML (cada producto tiene el suyo, max_discounted_price; 08-11).
  pctML?: { min: number; max: number } | null
}
export interface FilaPromo {
  id: string; conexionId: number; cuenta: string; titulo: string; precio: number; producto: string | null; costo: number | null
  foto?: string | null   // miniatura de ML (ml_catalogo, 14-11)
  peso: number | null; pesoFuente: 'portal' | 'producto' | null
  promos: (PromoDeItem & { nombre: string })[]
  programadas: { nombre: string; precio: number; inicio: string | null }[]
}
export interface AccionHecha {
  id: number; conexion_id: number; accion: string; campana_nombre: string | null; item_id: string | null
  precio: number | null; precio_antes: number | null; resultado: 'ok' | 'error'; detalle: string | null; creado_at: string; usuario: string | null
}

type Filtro = 'todas' | 'doble' | 'adentro' | 'sin_promo' | 'candidatas' | 'quita' | 'margen' | 'tealca' | 'destino' | 'sin_peso' | 'revisar'
// 22-11 (el dueño: «muchos chips que ni sé para qué»): fila corta Todas · En promoción · Sin promoción · ⚠ Para revisar;
// los problemas van dentro de «Para revisar» (solo los que tienen algo, del más urgente al menos) con su explicación.
const PROBLEMAS: { k: Filtro; t: string; title: string }[] = [
  { k: 'quita', t: 'La promo quita el envío', title: 'Con el precio de la promo deja de tener envío gratis (o lo pierde comprando varias)' },
  { k: 'destino', t: 'Cobro a destino', title: 'A su precio de hoy ya no tiene envío gratis' },
  { k: 'tealca', t: 'La promo quita ZOOM', title: 'Con la promo sigue gratis solo por TEALCA' },
  { k: 'margen', t: 'Rentabilidad baja', title: 'Al precio de la promo te queda menos que la rentabilidad mínima (arriba a la derecha)' },
  { k: 'doble', t: 'Más del doble de lo habitual', title: 'Descuento mucho mayor que el que suele tener: revisa que no sea un error' },
  { k: 'sin_peso', t: 'Sin peso', title: 'Falta el peso: no se puede saber si mantiene el envío gratis' },
]
type Modal =
  // pausa (11-11): al terminar bien, se olvida la pausa de esa campaña (Reanudar / Renovar).
  | { tipo: 'agregar'; claves: string[]; campana: string; pct: number; pausa?: { conexionId: number; id: string } }
  | { tipo: 'renovar'; campana: CampanaVista }
  | { tipo: 'nueva' }
  | { tipo: 'editar'; campana: CampanaVista }
  | null
const POR_PAGINA = 50
// Botón chico de las tarjetas de campaña (11-11: antes eran links subrayados que casi no se veían).
const BTN = 'inline-flex items-center gap-1 rounded-lg border border-linea-control bg-tarjeta px-2.5 py-1 text-xs font-medium text-texto-medio hover:bg-suave disabled:opacity-50'
const RANGO: Record<EstadoEnvio, number> = { ambas: 2, tealca: 1, destino: 0, sin_peso: -1 }

const usd = (n: number | null | undefined) => n == null ? '—' : `$${n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const pct = (n: number) => `${n.toLocaleString('de-DE', { maximumFractionDigits: 1 })}%`
const fecha = (s: string | null) => s ? new Date(s).toLocaleDateString('es-VE', { timeZone: 'America/Caracas', day: '2-digit', month: '2-digit' }) : '—'
const cuando = (s: string | null) => s ? new Date(s).toLocaleString('es-VE', { timeZone: 'America/Caracas', day: '2-digit', month: '2-digit', hour: 'numeric', minute: '2-digit' }) : 'nunca'
const urlML = (id: string) => `https://articulo.mercadolibre.com.ve/${id.replace(/^MLV/, 'MLV-')}`
const redondear = (n: number) => Math.round(n * 100) / 100
// Piso de MercadoLibre (VE, oct-2026): no se publica ni se promociona por debajo de $2. Con un % que lo
// cruzaría, el precio queda en $2 (el descuento real es menor); publicada en $2 o menos no puede entrar.
const PISO_ML = 2
const precioConPiso = (publicado: number, pct: number) => Math.max(PISO_ML, redondear(publicado * (1 - pct / 100)))
const pctReal = (publicado: number, precio: number) => publicado > 0 ? (1 - precio / publicado) * 100 : 0
// Precio de promo que NO le quita el envío gratis (pedido del dueño 17-10): si con el % pedido bajaría del
// mínimo de TEALCA para su peso, queda justo en ese mínimo = el máximo descuento seguro. Solo para las que
// hoy tienen envío gratis; perder solo ZOOM no se ajusta (es advertencia). `sinMargen`: ya está en el mínimo.
// Desde el 24-10 cuida también 2 y 3 unidades: comprando varias el paquete cambia de rango de peso y el mínimo por
// unidad puede ser mayor (2 × 0,9 kg = 1,8 kg pide $20 → $10 c/u, más que los $7 de 1 unidad).
const precioSeguro = (publicado: number, pct: number, base: { estado: EstadoEnvio; minTealca: number | null },
  peso: number | null, tablas: TablasEnvio) => {
  const pedido = precioConPiso(publicado, pct)
  let min = base.estado === 'ambas' || base.estado === 'tealca' ? base.minTealca : null
  if (min != null && peso != null && peso > 0) {
    // 18-11: todas las cantidades hasta 20 (antes solo 2 y 3): la promo no deja sin envío gratis a quien lleva varias.
    for (let n = 2; n <= MAX_CANTIDAD; n++) {
      const t = tierFor(peso * n, tablas.tealca)
      if (t && publicado * n >= t.minPrice) min = Math.max(min, Math.ceil(t.minPrice / n * 100) / 100)
    }
  }
  if (min == null || pedido >= min) return { precio: pedido, ajustada: false, sinMargen: false }
  if (publicado <= min) return { precio: publicado, ajustada: false, sinMargen: true }
  return { precio: Math.max(PISO_ML, redondear(min)), ajustada: true, sinMargen: false }
}
const hoyMas = (dias: number) => { const d = new Date(); d.setDate(d.getDate() + dias); return d.toLocaleDateString('en-CA', { timeZone: 'America/Caracas' }) }
const clave = (f: { conexionId: number; id: string }) => `${f.conexionId}|${f.id}`
/** Miniatura de la publicación (la de ML ya es chica: carga diferida, sin bloquear la tabla). */
function Miniatura({ src, grande = false }: { src?: string | null; grande?: boolean }) {
  const t = grande ? 'h-14 w-14' : 'h-10 w-10'
  return src
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={src} alt="" loading="lazy" decoding="async" width={grande ? 56 : 40} height={grande ? 56 : 40} className={`${t} shrink-0 rounded-md border border-linea bg-foto object-contain`} />
    : <span className={`${t} shrink-0 rounded-md border border-linea bg-suave`} aria-hidden />
}
// 14-11 (el dueño: una cinta RGB de PIKEKE se vendió con más de 50% por una promo que no correspondía): un descuento
// que pasa del DOBLE del descuento HABITUAL de la cuenta (el más repetido; antes el mínimo, pero unas pocas promos de ML
// en 1-2% lo dejaban en 1,5% y marcaba todo) o de otra promo de la misma publicación se marca y se advierte.
// Ej.: lo habitual 10% → todo lo que pase de 20% (30% = +200% de descuento). Menos de 1% no cuenta como promo.
const DOBLE = 2
export const excesoDescuento = (nuevo: number, ref: number | null | undefined) =>
  ref != null && ref >= 1 && nuevo > ref * DOBLE + 0.05 ? { nuevo, ref, mas: Math.round((nuevo / ref - 1) * 100) } : null
const textoExceso = (e: { nuevo: number; ref: number; mas: number }) =>
  `${pct(e.nuevo)} es +${e.mas}% sobre tu descuento habitual (${pct(e.ref)})`

const ENVIO: Record<EstadoEnvio, { t: string; c: string }> = {
  ambas:    { t: 'ZOOM y TEALCA', c: 'bg-bien-fondo text-bien-texto-medio border-bien-linea' },
  tealca:   { t: 'Solo TEALCA',   c: 'bg-atencion-fondo text-atencion-texto-medio border-atencion-linea' },
  destino:  { t: 'Cobro a destino', c: 'bg-problema-fondo text-problema-texto border-problema-linea' },
  sin_peso: { t: 'Sin peso',      c: 'bg-suave text-texto-tenue border-linea' },
}
const Chip = ({ e }: { e: EstadoEnvio }) => <span className={`inline-block px-2 py-0.5 rounded-full border text-[11px] ${ENVIO[e].c}`}>{ENVIO[e].t}</span>

export default function PromocionesClient({ filas, campanas: campanasBase, vencidas = [], cuentas, pesosAl, conPagosME, historial, pausas = {}, inicialTasa = null, buscarInicial = '', conProductos = true }: {
  conProductos?: boolean   // 02-12: fase 1 del inventario (sin Productos): sin el botón «← Productos»
  buscarInicial?: string   // 18-11: desde «En promo» de Mis publicaciones llega ?buscar=MLV…
  inicialTasa?: import('@/lib/inicial').TasaYAjustes | null   // 12-11: tasa y Ajustes ya vinieron en el HTML
  filas: FilaPromo[]; campanas: CampanaVista[]
  /** 22-11: campañas propias vencidas que ML ya no lista (para volver a crearlas). */
  vencidas?: (CampanaVista & { publicaciones: number })[]
  /** 11-11: campañas propias pausadas → las publicaciones que tenían (clave conexión|campaña). */
  pausas?: Record<string, string[]>
  cuentas: { id: number; nombre: string; actualizado_at: string; error: string | null }[]
  pesosAl: string | null; conPagosME: boolean; historial: AccionHecha[]
}) {
  const router = useRouter()
  const confirmar = useConfirm()
  const [filtro, setFiltro] = useState<Filtro>('todas')
  const [cuenta, setCuenta] = useState('')
  const [campana, setCampana] = useState('')        // conexión|id de la campaña elegida (filtro)
  const [buscar, setBuscar] = useState(buscarInicial)
  const [pagina, setPagina] = useState(1)
  const [busy, setBusy] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [modal, setModal] = useState<Modal>(null)
  const [verPromos, setVerPromos] = useState<string | null>(null)   // clave de la publicación (ventana «Ver sus promos», 14-11)
  // 08-11 (el dueño): lo que sugiere MercadoLibre (su "Nueva propuesta") es POR PRODUCTO (max_discounted_price = el
  // descuento mínimo que pide). En la campaña se muestra el rango; al agregar, cada publicación usa el suyo.
  const campanas = useMemo(() => campanasBase.map(c => {
    if (c.tipo === 'SELLER_CAMPAIGN') return c
    const cuenta = new Map<number, number>()
    for (const f of filas) {
      if (f.conexionId !== c.conexionId || !(f.precio > 0)) continue
      const p = f.promos.find(x => x.campana === c.id && x.estado === 'candidate')
      if (p?.maximo == null || !(p.maximo > 0)) continue
      const pc = Math.ceil((1 - p.maximo / f.precio) * 100 - 0.01)
      if (pc >= 1 && pc <= 80) cuenta.set(pc, (cuenta.get(pc) ?? 0) + 1)
    }
    const ks = [...cuenta.keys()]
    return { ...c, pctML: ks.length ? { min: Math.min(...ks), max: Math.max(...ks) } : null }
  }), [campanasBase, filas])
  const [margenMin, setMargenMin] = useState(20)   // 14-11: rentabilidad mínima SOBRE COSTO (antes 15 % sobre venta)
  const [pctSug, setPctSug] = useState(10)
  // Rentabilidad (Fase 3; sobre costo desde 14-11): tasas y parámetros de ML, como el catálogo.
  const tIni = inicialTasa?.rate
  const [veRate, setVeRate] = useState<VeRate | null>(tIni?.official_rate ? { official: tIni.official_rate, parallel: tIni.parallel_rate, excess: tIni.excess_percentage } : null)
  const [ml, setMl] = useState<Record<string, string>>(inicialTasa?.settings ?? {})
  const conTasa = !!(inicialTasa?.rate && inicialTasa?.settings)
  useEffect(() => {
    let vivo = true
    Promise.all([
      conTasa ? inicialTasa!.rate : fetch('/api/rates/latest').then(r => r.json()).catch(() => null),
      conTasa ? inicialTasa!.settings : fetch('/api/settings').then(r => r.json()).catch(() => ({})),
    ]).then(([r, s]) => {
      if (!vivo) return
      if (r?.official_rate) setVeRate({ official: r.official_rate, parallel: r.parallel_rate, excess: r.excess_percentage })
      setMl(s ?? {})
      try {
        const v = Number(localStorage.getItem('promo_rentab_min'))
        const viejo = Number(localStorage.getItem('promo_margen_min'))   // el de antes, sobre venta → se convierte
        if (v > 0 && v <= 300) setMargenMin(v)
        else if (viejo > 0 && viejo <= 90) setMargenMin(Math.round(ventaACosto(viejo)))
      } catch { /* sin storage */ }
    })
    return () => { vivo = false }
  }, [])
  const shipTable = useMemo(() => parseShippingTable(ml.ml_shipping_table), [ml.ml_shipping_table])
  // ZOOM y TEALCA de Ajustes (19-10: antes fijas en el código).
  const tablas = useMemo(() => tablasEnvio(ml), [ml])

  const margenA = useMemo(() => (f: FilaPromo, precio: number) => {
    if (f.costo == null || !veRate) return null
    const r = mlNetFor('VE', { total_cost: f.costo, profit_percentage: 0, discount_percent: 0, sale_price: precio, weight_kg: f.peso },
      veRate, 0, ml, 0, shipTable, precio)
    return r ? r.rentabilidad : null
  }, [veRate, ml, shipTable])

  const vistas = useMemo(() => filas.map(f => {
    const adentro = f.promos.filter(p => p.estado === 'started' && p.precio != null)
    const enPromo = adentro.length ? adentro.reduce((a, b) => (b.precio! < a.precio! ? b : a)) : null
    const actual = enPromo?.precio ?? f.precio
    const envio = envioPorTransportista(f.peso, actual, tablas)
    const sinPromo = envioPorTransportista(f.peso, f.precio, tablas)
    return {
      ...f, enPromo, actual, envio,
      envioBase: sinPromo,   // al precio publicado: contra esto se mide lo que hace un descuento nuevo
      // Lo que le hace la promo al envío (17-10): sin promo tenía envío gratis y con la promo queda a cobro a
      // destino (quitaEnvio), o tenía ZOOM y queda solo TEALCA (quitaZoom: sigue gratis, es advertencia).
      quitaEnvio: !!enPromo && envio.estado === 'destino' && (sinPromo.estado === 'ambas' || sinPromo.estado === 'tealca'),
      quitaZoom: !!enPromo && sinPromo.estado === 'ambas' && envio.estado === 'tealca',
      // 1 unidad sigue gratis pero comprando 2 o 3 no, por la promo (24-10): cuenta como "le quita el envío gratis".
      hueco: enPromo ? huecoVariasUnidades(f.peso, actual, f.precio, tablas) : null,
      uTealca: envio.estado === 'destino' ? unidadesParaGratis(f.peso, actual, tablas.tealca) : null,
      uZoom: envio.estado === 'destino' || envio.estado === 'tealca' ? unidadesParaGratis(f.peso, actual, tablas.zoom) : null,
      descuento: enPromo && f.precio > 0 ? (1 - actual / f.precio) * 100 : 0,
      candidatas: f.promos.filter(p => p.estado === 'candidate'),
      topeAmbas: topeDescuento(f.precio, envio.minZoom),
      topeTealca: topeDescuento(f.precio, envio.minTealca),
      topePiso: topeDescuento(f.precio, PISO_ML),   // hasta cuánto se puede bajar sin cruzar los $2 de ML
      margen: margenA(f, actual),
    }
  }), [filas, margenA, tablas])
  // Descuento HABITUAL por cuenta (14-11): el % entero más repetido entre las promos vigentes (empate → el menor).
  // Es la referencia contra la que se mide «más del doble».
  const minPorCuenta = useMemo(() => {
    const cuentas: Record<number, Map<number, number>> = {}
    for (const v of vistas) for (const p of v.promos) {
      if (p.estado !== 'started' || p.precio == null || v.precio <= 0) continue
      const d = Math.round(pctReal(v.precio, p.precio))
      if (d < 1) continue
      const m = (cuentas[v.conexionId] ??= new Map())
      m.set(d, (m.get(d) ?? 0) + 1)
    }
    const r: Record<number, number> = {}
    for (const [con, m] of Object.entries(cuentas)) {
      r[Number(con)] = [...m.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]
    }
    return r
  }, [vistas])
  const conExceso = useMemo(() => vistas.map(v => ({ ...v,
    exceso: v.enPromo ? excesoDescuento(v.descuento, minPorCuenta[v.conexionId]) : null })), [vistas, minPorCuenta])
  type Vista = typeof conExceso[number]
  const porClave = useMemo(() => new Map(conExceso.map(v => [clave(v), v])), [conExceso])

  // Sugerencias: las que pueden entrar y que, con el % propuesto, NO pierden el envío gratis (y no quedan
  // bajo el mínimo que acepta ML). De ML: las que ML invita. Propia: las de la cuenta que todavía no están.
  // El margen no filtra (muchas publicaciones no tienen costo): se ve como aviso en la vista previa.
  const pctDe = (c: CampanaVista) => c.pctDefecto ?? pctSug
  const sugeridas = (c: CampanaVista) => vistas.filter(v => {
    if (v.conexionId !== c.conexionId) return false
    const p = v.promos.find(x => x.campana === c.id)
    if (p?.estado === 'started') return false
    if (c.tipo !== 'SELLER_CAMPAIGN' && p?.estado !== 'candidate') return false
    if (v.precio <= PISO_ML) return false
    if (v.envioBase.estado === 'sin_peso') return false
    // Con el máximo seguro: las que no aguantarían el % se proponen ajustadas (si aguantan al menos 1%).
    // Campaña de ML con sugerido: se prueba con el de ESE producto (si para no perder el envío hay que subirle el precio
    // por encima de lo que acepta ML, no entra).
    const pc = c.tipo !== 'SELLER_CAMPAIGN' && p?.maximo != null ? pctReal(v.precio, p.maximo) : pctDe(c)
    const s = precioSeguro(v.precio, pc, v.envioBase, v.peso, tablas)
    if (s.sinMargen || pctReal(v.precio, s.precio) < 1) return false
    if (p?.maximo != null && s.precio > p.maximo + 0.005) return false   // no llega al descuento que pide ML
    return !(p?.minimo != null && s.precio < p.minimo)
  })

  const [campCon, campId] = campana ? campana.split('|') : ['', '']
  const base = conExceso.filter(v => (!cuenta || v.cuenta === cuenta)
    && (!campana || (String(v.conexionId) === campCon && v.promos.some(p => p.campana === campId))))
  const cuenta_ = (fn: (v: Vista) => boolean) => base.filter(fn).length
  const filtros: Record<Filtro, (v: Vista) => boolean> = {
    todas: () => true,
    doble: v => !!v.exceso,
    adentro: v => !!v.enPromo,
    sin_promo: v => !v.enPromo,
    revisar: v => PROBLEMAS.some(p => filtros[p.k](v)),
    candidatas: v => v.candidatas.length > 0,
    quita: v => v.quitaEnvio || !!v.hueco,
    margen: v => v.margen != null && v.margen < margenMin,
    tealca: v => v.quitaZoom,
    destino: v => v.envio.estado === 'destino',
    sin_peso: v => v.envio.estado === 'sin_peso',
  }
  const q = buscar.trim().toLowerCase()
  // 22-11 (Precio vs sistema → «Por restaurar»): varios códigos MLV… separados por coma o espacio = esas publicaciones.
  // 15-12 (el dueño): también los números solos, como salen de Reponer (lib/listaCodigos.ts).
  const pedidos = listaCodigos(q)
  const varios = pedidos ? new Set(pedidos) : null
  const noEncontrados = pedidos ? (() => { const hay = new Set(base.map(v => numeroItem(v.id))); return pedidos.filter(x => !hay.has(x)) })() : []
  const lista = base.filter(filtros[filtro]).filter(v => !q || (varios ? varios.has(numeroItem(v.id))
    : v.titulo.toLowerCase().includes(q) || v.id.toLowerCase().includes(q) || (v.producto ?? '').toLowerCase().includes(q)))
  const visibles = lista.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA)
  const toggle = (k: string) => setSel(s => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n })
  // Con una campaña elegida, las que YA están en ella no se seleccionan (no hay nada que agregar).
  const campElegida = campana ? campanas.find(c => `${c.conexionId}|${c.id}` === campana) ?? null : null
  const enCampElegida = (v: Vista) => campElegida ? v.promos.find(p => p.campana === campElegida.id && p.estado === 'started') ?? null : null
  const seleccionables = visibles.filter(v => !enCampElegida(v))
  const todasVisibles = seleccionables.length > 0 && seleccionables.every(v => sel.has(clave(v)))

  const llamar = async (url: string, init: RequestInit, ok: (d: Record<string, unknown>) => string | { error: string }, falla: string) => {
    setError(null); setAviso(null)
    const r = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...init })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setError(d.error ?? falla); return null }
    const m = ok(d)
    if (typeof m === 'string') setAviso(m); else setError(m.error)
    router.refresh()
    return d
  }

  // "Traer ME y ML" (como Traer ME en Por confirmar): la PC de Pagos ME lee los pesos del portal (1-3 min);
  // cuando terminan todos sus perfiles, se lee MercadoLibre. Si la PC no responde en 5 min, solo ML.
  // 17-10: ML se lee ENSEGUIDA (publicaciones nuevas, campañas y precios); los pesos los trae la PC de Pagos ME
  // por su lado (puede tardar varios minutos) y, al llegar, la página se actualiza sola. Antes ML esperaba a la PC
  // y, si la PC tardaba, nunca se leía.
  const [pedidoME, setPedidoME] = useState<{ id: number; desde: number } | null>(null)
  const [estadoPesos, setEstadoPesos] = useState<string | null>(null)
  // 12-11 (el dueño): la traída en curso sale del servidor (también después de recargar). Con pesos: se sigue como si se
  // hubiera pedido aquí. Sin pesos (la de pagos): se avisa que hay que esperar a que termine.
  const tme = useTraidaME(conPagosME)
  const tomada = useRef<number | null>(null)
  useEffect(() => {
    const t = tme.traida
    if (!tme.ocupada || !t || tomada.current === t.id || pedidoME) return
    tomada.current = t.id
    if (t.pesos) { setPedidoME({ id: t.id, desde: new Date(t.pedido_at).getTime() }); setEstadoPesos('trayendo con la PC de Pagos ME…') }
    else setEstadoPesos('hay una traída de pagos en curso (sin pesos): cuando termine, toca ↻ Actualizar arriba para traer los pesos')
  }, [tme.ocupada, tme.traida, pedidoME])
  useEffect(() => {
    // Terminó la de pagos que se estaba esperando: se quita el aviso.
    if (!tme.ocupada && !pedidoME && estadoPesos?.startsWith('hay una traída')) setEstadoPesos(null)
  }, [tme.ocupada, pedidoME, estadoPesos])
  // Pesos de antes de la traída: cuando llegan los nuevos (router.refresh → filas) se cuenta cuántos cambiaron
  // y se avisa (31-10: al terminar solo desaparecía "trayendo…" y no se notaba que ya estaba).
  const filasRef = useRef(filas)
  useEffect(() => { filasRef.current = filas }, [filas])
  const pesosAntes = useRef<Map<string, number | null> | null>(null)
  useEffect(() => {
    if (!pedidoME) return
    let listo = false
    const revisar = async () => {
      if (listo) return
      const r = await fetch(`/api/promociones/pesos?pedido=${pedidoME.id}`, { cache: 'no-store' }).catch(() => null)
      const d = await r?.json().catch(() => null) as { hechos: number; perfiles: number; errores: string[] } | null
      if (listo) return
      const vencido = Date.now() - pedidoME.desde > 15 * 60_000
      if (d && d.hechos < d.perfiles && !vencido) { setEstadoPesos(`trayendo con la PC de Pagos ME… ${d.hechos} de ${d.perfiles} cuentas`); return }
      listo = true
      clearInterval(t)
      setPedidoME(null)
      const noTermino = vencido && (!d || d.hechos < d.perfiles)
      setEstadoPesos(noTermino ? 'la PC de Pagos ME no terminó en 15 min (¿está prendida?)'
        : d?.errores.length ? `con errores: ${d.errores.join(' · ')}` : null)
      if (!noTermino) pesosAntes.current = new Map(filasRef.current.map(f => [`${f.conexionId}|${f.id}`, f.peso]))
      router.refresh()
    }
    const t = setInterval(revisar, 10_000)
    // Chrome frena los relojes de las pestañas en segundo plano (p. ej. mientras se mira el portal de
    // MercadoEnvíos): al volver a esta pestaña se revisa enseguida.
    const alVolver = () => { if (document.visibilityState === 'visible') revisar() }
    document.addEventListener('visibilitychange', alVolver)
    return () => { listo = true; clearInterval(t); document.removeEventListener('visibilitychange', alVolver) }
  }, [pedidoME])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const antes = pesosAntes.current
    if (!antes) return
    pesosAntes.current = null
    const n = filas.filter(f => {
      const k = `${f.conexionId}|${f.id}`
      return antes.has(k) && (antes.get(k) ?? null) !== (f.peso ?? null)
    }).length
    setError(null)
    setAviso(`✓ Pesos del portal actualizados · ${n === 0 ? 'ningún peso cambió'
      : n === 1 ? '1 publicación cambió de peso' : `${n} publicaciones cambiaron de peso`}`)
  }, [filas])
  const sacar = async (v: Vista, p: PromoDeItem & { nombre: string }) => {
    const camp = campanas.find(c => c.conexionId === v.conexionId && c.id === p.campana)
    if (!await confirmar({
      title: 'Quitar promo',
      message: `"${v.titulo}" sale de «${p.nombre}» en MercadoLibre.\n\nVuelve a su precio publicado (${usd(v.precio)}), salvo que esté en otra promoción.`,
      confirmText: 'Quitar promo', danger: true,
    })) return
    setBusy(`sacar-${clave(v)}`)
    await llamar('/api/promociones/acciones', {
      method: 'POST', body: JSON.stringify({ accion: 'quitar', conexionId: v.conexionId, campana: { id: p.campana, tipo: camp?.tipo ?? 'DEAL', nombre: p.nombre }, items: [{ id: v.id }] }),
    }, d => d.error
      ? { error: `"${v.titulo}" no salió de «${p.nombre}»: ${((d.resultados as { error?: string }[])?.[0]?.error) ?? 'MercadoLibre no lo aceptó'}` }
      : (d.resultados as { precioTarda?: boolean }[])?.[0]?.precioTarda
        ? `"${v.titulo}" salió de «${p.nombre}». MercadoLibre tarda unos minutos en volver a mostrar su precio normal.`
        : `"${v.titulo}" salió de «${p.nombre}» y se comprobó en MercadoLibre.`,
      `No se pudo sacar "${v.titulo}" de «${p.nombre}».`)
    setBusy(null)
  }
  const borrarCampana = async (c: CampanaVista) => {
    if (!await confirmar({
      title: 'Borrar campaña',
      message: `Se borra «${c.nombre}» de MercadoLibre (${c.cuentas.join(', ')}).\n\nAntes se saca cada publicación que tiene (${c.adentro}) para que vuelva a su precio. No se puede deshacer.`,
      confirmText: 'Borrar campaña', danger: true,
    })) return
    setBusy(`borrar-${c.id}`)
    await llamar(`/api/promociones/campanas?conexion=${c.conexionId}&id=${encodeURIComponent(c.id)}&nombre=${encodeURIComponent(c.nombre)}`,
      { method: 'DELETE' }, () => `Campaña «${c.nombre}» borrada en MercadoLibre; sus publicaciones volvieron a su precio.`,
      `No se pudo borrar la campaña «${c.nombre}».`)
    setBusy(null)
  }
  // ── Pausar / Reanudar / Renovar (11-11, pedido del dueño) ──
  const [ahora] = useState(() => Date.now())
  const [pendiente, setPendiente] = useState<Extract<Modal, { tipo: 'agregar' }> | null>(null)
  // Renovar: la campaña nueva aparece en la lista al recargar; recién ahí se abre la ventana de agregar.
  useEffect(() => {
    if (!pendiente || !campanas.some(c => `${c.conexionId}|${c.id}` === pendiente.campana)) return
    setModal(pendiente); setPendiente(null)   // eslint-disable-line react-hooks/set-state-in-effect
  }, [pendiente, campanas])
  const venceProntoOVencio = (c: CampanaVista) => c.estado === 'finished' || (!!c.fin && Date.parse(c.fin) - ahora < 3 * 864e5)
  const pausar = async (c: CampanaVista) => {
    if (!await confirmar({
      title: 'Pausar campaña',
      message: `Se les quita el descuento a las ${c.adentro} publicaciones de «${c.nombre}» (vuelven a su precio). La campaña no se borra y el sistema recuerda cuáles eran: con «Reanudar» vuelven con el mismo % mientras la campaña siga vigente.`,
      confirmText: 'Pausar', danger: true,
    })) return
    setBusy(`pausar-${c.id}`); setError(null); setAviso('Leyendo las publicaciones de la campaña…')
    try {
      const r = await fetch(`/api/promociones/pausa?conexion=${c.conexionId}&id=${encodeURIComponent(c.id)}`)
      const d = await r.json().catch(() => ({}))
      const items: string[] = d.items ?? []
      if (!r.ok || !items.length) { setAviso(null); setError(d.error ?? 'No se encontraron publicaciones en la campaña.'); return }
      const g = await fetch('/api/promociones/pausa', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conexionId: c.conexionId, id: c.id, items }) })
      if (!g.ok) { setAviso(null); setError('No se pudo guardar la pausa; no se tocó nada.'); return }
      // 11-11: a la cola de MercadoLibre (lib/colaML.ts): el servidor las saca solo, se puede seguir trabajando o pausar otra.
      const q = await fetch('/api/promociones/cola', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ campanas: [{ conexionId: c.conexionId, campana: { id: c.id, tipo: 'SELLER_CAMPAIGN', nombre: c.nombre } }],
          items: items.map(id => ({ id, conexionId: c.conexionId, quitar: true })) }) })
      const j = await q.json().catch(() => ({}))
      if (!q.ok) { setAviso(null); setError(j.error ?? 'No se pudo poner en la cola.'); return }
      setAviso(`✓ «${c.nombre}»: ${items.length} publicaciones en la cola para pausar (unas ${Math.max(1, Math.ceil(items.length / 60))} min). Puedes seguir trabajando o pausar otra; el avance se ve en Publicaciones → Tareas.`)
    } finally { setBusy(null); router.refresh() }
  }
  const reanudar = (c: CampanaVista) => {
    const k = `${c.conexionId}|${c.id}`
    setModal({ tipo: 'agregar', campana: k, pct: pctDe(c), pausa: { conexionId: c.conexionId, id: c.id },
      claves: (pausas[k] ?? []).map(id => `${c.conexionId}|${id}`).filter(x => porClave.has(x)) })
  }
  // 22-11: «Quitar de la lista» de una campaña propia vencida (no toca ML).
  const quitarVencida = async (c: CampanaVista) => {
    setBusy(`vencida-${c.id}`); setError(null)
    try {
      const r = await fetch('/api/promociones/vencidas', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conexionId: c.conexionId, id: c.id }) })
      if (!r.ok) setError('No se pudo quitar de la lista.')
    } finally { setBusy(null); router.refresh() }
  }
  const guardarMargen = (v: number) => { setMargenMin(v); try { localStorage.setItem('promo_rentab_min', String(v)) } catch { /* sin storage */ } }

  const sinFoto = cuentas.length === 0
  const selVistas = [...sel].map(k => porClave.get(k)).filter(Boolean) as Vista[]

  return (
    <div className="space-y-4">
      {/* 18-11 (el dueño): ⓘ en cada sección. */}
      <EncabezadoInfo info={<><li>Las campañas de MercadoLibre: qué publicaciones pueden entrar y hasta dónde bajar el precio.</li><li>Antes de entrar ves la rentabilidad al precio de la promo y si mantiene el envío gratis por transportista, también para quien lleva varias (cada cantidad hasta 20).</li><li><b className="font-medium text-texto">+ Campaña propia</b>: tu propia promoción, con las publicaciones que elijas.</li><li>Filtros: <b className="font-medium text-texto">Todas · En promoción · Sin promoción · ⚠ Para revisar</b>. «Para revisar» abre debajo solo los problemas que tienen algo (envío, rentabilidad, peso); cada uno explica para qué es al pasar el cursor.</li><li><b className="font-medium text-texto">Tus campañas vencidas</b>: las propias que vencieron y ML ya no muestra. «Volver a crear» arma una nueva con el mismo nombre y % y te propone sus publicaciones; las que borras a mano no salen ahí.</li></>} title="Promociones" subtitle="Campañas de MercadoLibre, envío gratis por transportista y rentabilidad al precio de la promo"
        actions={<>
          {conProductos && <Link href="/productos" className="btn-secondary text-sm whitespace-nowrap">← Productos</Link>}
          <button onClick={() => setModal({ tipo: 'nueva' })} disabled={!!busy || sinFoto} className="btn-secondary text-sm whitespace-nowrap">+ Campaña propia</button>
        </>} />

      <div className="rounded-xl border border-linea bg-tarjeta px-4 py-3 text-xs text-texto-suave flex flex-wrap items-center gap-x-5 gap-y-1">
        {cuentas.map(c => (
          <span key={c.id}>
            <b className="text-texto">{c.nombre}</b> · MercadoLibre {cuando(c.actualizado_at)}
            {c.error && <span className="text-problema-texto"> · error: {c.error}</span>}
          </span>
        ))}
        <span>Pesos del portal: {estadoPesos
          ? <span className={pedidoME ? 'text-info-texto' : 'text-atencion-texto'}>{estadoPesos}</span>
          : <>{cuando(pesosAl)}{conPagosME ? ' (se actualizan con la primera traída de Pagos ME del día)' : ''}</>}</span>
        <label className="ml-auto flex items-center gap-1.5" title="Rentabilidad sobre costo mínima: para las sugerencias y el filtro de rentabilidad baja">
          Rentabilidad mínima
          <input type="number" min={0} max={300} value={margenMin} onChange={e => guardarMargen(Math.max(0, Math.min(300, Number(e.target.value) || 0)))}
            className="w-14 border border-linea-control rounded px-1.5 py-0.5 text-right" />%
        </label>
      </div>

      {error && <div className="rounded-lg bg-problema-fondo border border-problema-linea px-3 py-2 text-sm text-problema-texto">{error}</div>}
      {aviso && <div className="rounded-lg bg-listo-fondo border border-listo-linea px-3 py-2 text-sm text-listo-texto-medio">{aviso}</div>}

      {sinFoto ? (
        <EmptyState message={'Todavía no se leyó nada de MercadoLibre. Toca ↻ Actualizar arriba (junto a la campana), línea Promociones.'} />
      ) : <>
        {campanas.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-texto-tenue">
              <span>Sugerencias con</span>
              <input type="number" min={1} max={80} value={pctSug} onChange={e => setPctSug(Math.max(1, Math.min(80, Number(e.target.value) || 10)))}
                className="w-14 border border-linea-control rounded px-1.5 py-0.5 text-right" />
              <span>% de descuento: las que con ese descuento siguen con envío gratis (si alguna pierde ZOOM se avisa al agregar).</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {campanas.map(c => {
                const k = `${c.conexionId}|${c.id}`
                const propia = c.tipo === 'SELLER_CAMPAIGN'
                const sug = sugeridas(c)
                return (
                  <div key={k} className={`rounded-xl border px-4 py-3 bg-tarjeta ${campana === k ? 'border-bien-vivo ring-1 ring-bien-vivo' : 'border-linea'}`}>
                    <button onClick={() => { setCampana(campana === k ? '' : k); setPagina(1); setSel(new Set()) }} className="w-full text-left">
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-medium text-texto-fuerte">{c.nombre}</div>
                        <span className="text-[11px] text-texto-apagado whitespace-nowrap">{propia ? 'propia' : c.tipo}{c.estado !== 'started' ? ` · ${c.estado}` : ''}</span>
                      </div>
                      <div className="text-xs text-texto-tenue mt-0.5">{propia && c.pctDefecto ? <><b className="text-texto-medio">{c.pctDefecto}%</b> · </> : null}{!propia && c.pctML ? <span className="inline-block rounded-full bg-resaltado-fondo-fuerte text-resaltado-texto-fuerte px-1.5 mr-1">Precio sugerido por ML</span> : null}{fecha(c.inicio)} → {fecha(c.fin)}{!propia && <> · entrar hasta {fecha(c.limite)}</>} · {c.cuentas.join(', ')}</div>
                      <div className="text-sm mt-2"><b>{c.adentro}</b> adentro{!propia && <> · <b>{c.candidatas}</b> pueden entrar</>}</div>
                    </button>
                    <div className="flex flex-wrap items-center gap-3 mt-2 text-xs">
                      {sug.length > 0 && (
                        <button onClick={() => setModal({ tipo: 'agregar', claves: sug.map(clave), campana: k, pct: pctDe(c) })}
                          className="btn-secondary text-xs px-2.5 py-1">Ver {sug.length} sugerida{sug.length === 1 ? '' : 's'}</button>
                      )}
                      {propia && c.adentro > 0 && (
                        <button onClick={() => setModal({ tipo: 'agregar', campana: k, pct: pctDe(c),
                          claves: vistas.filter(v => v.conexionId === c.conexionId && v.promos.some(p => p.campana === c.id && p.estado === 'started')).map(clave) })}
                          disabled={!!busy} className={BTN}
                          title="Cambiar el precio de las que ya están en esta campaña (por ejemplo, de 10% a 15%)">Cambiar % de las {c.adentro}</button>
                      )}
                      {propia && c.estado !== 'finished' && (
                        <button onClick={() => setModal({ tipo: 'editar', campana: c })} disabled={!!busy} className={BTN} title="Cambiar el nombre o la fecha de fin">
                          ✎ Editar
                        </button>
                      )}
                      {/* 11-11: pausar (sacar todas recordando cuáles), reanudar y renovar. */}
                      {propia && c.estado === 'started' && c.adentro > 0 && (
                        <button onClick={() => pausar(c)} disabled={busy === `pausar-${c.id}`} className={`${BTN} hover:border-atencion-linea-media hover:text-atencion-texto-medio`}
                          title="Quitarles el descuento a todas sin borrar la campaña">
                          {busy === `pausar-${c.id}` ? 'Enviando…' : '⏸ Pausar'}
                        </button>
                      )}
                      {propia && c.estado !== 'finished' && (pausas[k]?.length ?? 0) > 0 && (
                        <button onClick={() => reanudar(c)} disabled={!!busy} className={`${BTN} !border-bien-linea-media !text-bien-texto-medio hover:!bg-bien-fondo`}>▶ Reanudar {pausas[k].length}</button>
                      )}
                      {propia && venceProntoOVencio(c) && (
                        <button onClick={() => setModal({ tipo: 'renovar', campana: c })} disabled={!!busy} className={`${BTN} !border-info-linea-media !text-info-texto-medio hover:!bg-info-fondo`}
                          title="Campaña nueva con el mismo nombre y %, desde hoy, con las mismas publicaciones">↻ Renovar</button>
                      )}
                      {propia && (
                        <button onClick={() => borrarCampana(c)} disabled={!!busy} className={`${BTN} ml-auto !text-texto-tenue hover:!border-problema-linea-media hover:!text-problema-texto hover:!bg-problema-fondo`}>
                          {busy === `borrar-${c.id}` ? 'Borrando…' : '🗑 Borrar'}
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {vencidas.length > 0 && (
          <details className="rounded-xl border border-linea bg-tarjeta px-4 py-2">
            <summary className="cursor-pointer text-sm font-medium text-texto-medio">Tus campañas vencidas ({vencidas.length})
              <span className="ml-2 text-xs font-normal text-texto-tenue">ML ya no las muestra: aquí las vuelves a crear con el mismo nombre y %</span></summary>
            <ul className="mt-2 divide-y divide-linea-suave">
              {vencidas.map(c => (
                <li key={`${c.conexionId}|${c.id}`} className="flex flex-col gap-1.5 py-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 text-sm">
                    <p className="font-medium text-texto-fuerte">{c.nombre}</p>
                    <p className="text-xs text-texto-tenue">{c.pctDefecto ? <><b className="text-texto-medio">{c.pctDefecto}%</b> · </> : null}{fecha(c.inicio)} → {fecha(c.fin)} · {c.cuentas.join(', ')}
                      {' · '}{c.publicaciones ? `tenía ${c.publicaciones} publicaci${c.publicaciones === 1 ? 'ón' : 'ones'}` : 'sin publicaciones guardadas'}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button onClick={() => setModal({ tipo: 'renovar', campana: c })} disabled={!!busy} className={`${BTN} !border-info-linea-media !text-info-texto-medio hover:!bg-info-fondo`}
                      title="Campaña nueva con el mismo nombre y %, desde hoy; después eliges cuáles de sus publicaciones entran">↻ Volver a crear</button>
                    <button onClick={() => quitarVencida(c)} disabled={!!busy} className={`${BTN} !text-texto-tenue`}
                      title="Ya no mostrarla aquí (no toca nada en MercadoLibre)">{busy === `vencida-${c.id}` ? 'Quitando…' : 'Quitar de la lista'}</button>
                  </div>
                </li>
              ))}
            </ul>
          </details>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {(() => {
            const cambiar = (v: Filtro) => { setFiltro(v); setPagina(1) }
            const enRevisar = filtro === 'revisar' || PROBLEMAS.some(p => p.k === filtro)
            const chip = (v: Filtro, t: string, n: number, title: string, on = filtro === v) => (
              <button key={v} onClick={() => cambiar(v)} title={title} className={chipCls(on)}>
                {t}<span className={`ml-1 num ${on ? 'text-sobre-principal/60' : 'text-texto-apagado'}`}>{n}</span>
              </button>)
            const problemas = PROBLEMAS.filter(p => cuenta_(filtros[p.k]) > 0 || filtro === p.k)
            return <div className="w-full space-y-1.5">
              <div className="flex flex-wrap gap-1.5">
                {chip('todas', 'Todas', base.length, 'Todas las publicaciones de las cuentas')}
                {chip('adentro', 'En promoción', cuenta_(filtros.adentro), 'Las que hoy están dentro de alguna promoción')}
                {chip('sin_promo', 'Sin promoción', cuenta_(filtros.sin_promo), 'Las que no están en ninguna promoción')}
                {chip('revisar', '⚠ Para revisar', cuenta_(filtros.revisar), 'Las que tienen algún problema con la promo (envío, rentabilidad, peso)', enRevisar)}
              </div>
              {enRevisar && problemas.length > 0 && (
                <div className="flex flex-wrap gap-1.5 border-l-2 border-atencion-linea-media pl-2">
                  {problemas.map(p => chip(p.k, p.k === 'margen' ? `Rentabilidad < ${margenMin}%` : p.t, cuenta_(filtros[p.k]), p.title))}
                </div>
              )}
            </div>
          })()}
          {cuentas.length > 1 && (
            <select value={cuenta} onChange={e => { setCuenta(e.target.value); setPagina(1) }} className="border border-linea-control rounded-lg px-2 py-1 text-sm">
              <option value="">Todas las cuentas</option>
              {cuentas.map(c => <option key={c.id} value={c.nombre}>{c.nombre}</option>)}
            </select>
          )}
          <input value={buscar} onChange={e => { setBuscar(e.target.value); setPagina(1) }} placeholder="Buscar título, MLV o código; pega varios números"
            title="Pega varios números de publicación (con o sin MLV, separados por espacio o coma) para ver exactamente esas"
            className="border border-linea-control rounded-lg px-3 py-1 text-sm ml-auto w-full sm:w-64" />
        </div>
        {pedidos && (
          <p className={`rounded-lg border px-3 py-2 text-sm ${noEncontrados.length ? 'border-atencion-linea-media bg-atencion-fondo text-atencion-texto-fuerte' : 'border-bien-linea bg-bien-fondo text-bien-texto-fuerte'}`}>
            {noEncontrados.length
              ? avisoNoEncontrados(pedidos, noEncontrados, `aquí (otra cuenta${cuenta ? ' elegida arriba' : ''}, pausadas o ya no existen)`)
              : `Las ${pedidos.length} publicaciones que pegaste${lista.length < pedidos.length ? ` (${pedidos.length - lista.length} ocultas por el filtro de arriba)` : ''}.`}
          </p>
        )}

        {sel.size > 0 && (
          <div className="sticky top-16 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-bien-linea-media bg-bien-fondo px-4 py-2 text-sm">
            <b>{sel.size} seleccionada{sel.size === 1 ? '' : 's'}</b>
            <button onClick={() => setModal({ tipo: 'agregar', claves: [...sel], campana: '', pct: pctSug })} className="btn-primary text-sm">Agregar a una campaña…</button>
            <button onClick={() => setSel(new Set())} className="text-xs underline text-texto-tenue">Quitar selección</button>
          </div>
        )}

        {filtro === 'doble' && (
          <p className="rounded-lg border border-problema-linea bg-problema-fondo px-3 py-2 text-sm text-problema-texto-fuerte">
            Publicaciones con <b>más del doble</b> de tu descuento habitual (el que más se repite en esa cuenta)
            ({Object.entries(minPorCuenta).map(([con, m]) => `${cuentas.find(c => c.id === Number(con))?.nombre ?? con}: habitual ${pct(m)} → marca desde ${pct(m * DOBLE)}`).join(' · ') || 'sin promociones'}).
            Usa «Ver sus promos» para ver en cuáles está cada una y quitar las que no correspondan.
            Revisa que de verdad correspondan.
          </p>
        )}
        {lista.length === 0 ? <EmptyState message="Nada con este filtro." /> : (
          <div className="overflow-x-auto rounded-xl border border-linea bg-tarjeta">
            {/* Celular (20-11): cada fila se apila como tarjeta (las mismas celdas, con su nombre); en la computadora, la tabla. */}
            {seleccionables.length > 0 && (
              <label className="md:hidden flex items-center gap-2 border-b border-linea-suave bg-suave px-3 py-2 text-xs text-texto-suave">
                <input type="checkbox" className="h-4 w-4" checked={todasVisibles} onChange={() => setSel(s => {
                  const n = new Set(s)
                  for (const v of seleccionables) { if (todasVisibles) n.delete(clave(v)); else n.add(clave(v)) }
                  return n
                })} />
                Marcar las {seleccionables.length} de esta página
              </label>
            )}
            <table className="w-full text-sm max-md:block">
              <thead className="bg-suave text-xs text-texto-tenue max-md:hidden">
                <tr>
                  <th className="px-3 py-2 w-8">
                    <input type="checkbox" checked={todasVisibles} onChange={() => setSel(s => {
                      const n = new Set(s)
                      for (const v of seleccionables) { if (todasVisibles) n.delete(clave(v)); else n.add(clave(v)) }
                      return n
                    })} />
                  </th>
                  <th className="px-3 py-2 text-left">Publicación</th>
                  <th className="px-3 py-2 text-right">Peso</th>
                  <th className="px-3 py-2 text-right">Publicado</th>
                  <th className="px-3 py-2 text-left">En promoción</th>
                  <th className="px-3 py-2 text-left">Puede entrar</th>
                  <th className="px-3 py-2 text-left">Envío gratis hoy</th>
                  <th className="px-3 py-2 text-right">Rentabilidad</th>
                  <th className="px-3 py-2 text-left">Descuento máximo</th>
                </tr>
              </thead>
              <tbody className="max-md:block">
                {visibles.map(v => {
                  const k = clave(v)
                  const yaEn = enCampElegida(v)
                  return (
                    <tr key={k} className={`border-t border-linea-suave align-top max-md:grid max-md:grid-cols-2 max-md:gap-x-3 max-md:px-1 max-md:py-2 ${sel.has(k) ? 'bg-bien-fondo/60' : ''}`}>
                      <td className="px-3 py-2 text-center max-md:hidden">
                        {yaEn
                          ? <span className="text-bien-texto-suave" title={`Ya está en «${campElegida!.nombre}»`}>✓</span>
                          : <input type="checkbox" checked={sel.has(k)} onChange={() => toggle(k)} />}
                      </td>
                      <td className="px-3 py-2 max-w-[340px] max-md:col-span-2 max-md:max-w-none max-md:px-2">
                        <div className="flex gap-2.5">
                        <span className="md:hidden shrink-0 pt-1">
                          {yaEn
                            ? <span className="text-bien-texto-suave" title={`Ya está en «${campElegida!.nombre}»`}>✓</span>
                            : <input type="checkbox" className="h-4 w-4" checked={sel.has(k)} onChange={() => toggle(k)} aria-label="Marcar" />}
                        </span>
                        <Miniatura src={v.foto} />
                        <div className="min-w-0">
                        <a href={urlML(v.id)} target="_blank" rel="noreferrer" className="text-texto-fuerte hover:underline line-clamp-2">{v.titulo}</a>
                        {campElegida && (yaEn
                          ? <div className="text-[11px] font-medium text-bien-texto">✓ Ya en {campElegida.nombre}{yaEn.precio != null ? ` a ${usd(yaEn.precio)}` : ''}</div>
                          : <div className="text-[11px] font-medium text-info-texto">Puede entrar a {campElegida.nombre}</div>)}
                        <div className="text-[11px] text-texto-apagado">{v.id} · {v.cuenta}{v.producto ? ` · ${v.producto}` : ''}</div>
                        </div>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap max-md:px-2 max-md:py-1 max-md:text-left max-md:text-xs">
                        <span className="md:hidden text-texto-apagado">Peso: </span>
                        {v.peso != null ? <>{v.peso.toLocaleString('de-DE')} kg<div className="text-[11px] text-texto-apagado">{v.pesoFuente === 'portal' ? 'portal' : 'producto'}</div></> : <span className="text-texto-apagado">—</span>}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap max-md:px-2 max-md:py-1 max-md:text-left max-md:text-xs"><span className="md:hidden text-texto-apagado">Publicado: </span>{usd(v.precio)}</td>
                      <td className="px-3 py-2 text-xs max-md:col-span-2 max-md:px-2 max-md:py-1">
                        <div className="md:hidden text-[11px] text-texto-apagado">En promoción</div>
                        {v.enPromo ? <>
                          <div className="font-medium text-texto-fuerte">{usd(v.actual)} <span className={v.exceso ? 'font-bold text-problema-texto' : 'text-bien-texto'}>−{pct(v.descuento)}</span></div>
                          {v.exceso && <div className="mt-0.5 inline-block rounded bg-problema-fondo-fuerte px-1.5 py-0.5 text-[11px] font-semibold text-problema-texto-medio" title="Más del doble del descuento habitual de esta cuenta">⚠ {textoExceso(v.exceso)}</div>}
                          <div className="text-texto-tenue">{v.enPromo.nombre}</div>
                          {v.promos.filter(p => p.estado === 'started' && p.campana !== v.enPromo!.campana).map(p => (
                            <div key={p.campana} className="text-texto-apagado" title="Guardada: se aplica cuando termine la más baja">
                              también: {p.nombre} {usd(p.precio)} (en espera)
                            </div>
                          ))}
                          {v.quitaEnvio && <div className="mt-0.5 text-problema-texto font-medium">⚠ La promo le quita el envío gratis</div>}
                          {!v.quitaEnvio && v.hueco && <div className="mt-0.5 text-problema-texto font-medium">⚠ {textoHueco(v.hueco)}</div>}
                          {v.quitaZoom && <div className="mt-0.5 text-atencion-texto-medio font-medium">⚠ La promo le quita ZOOM (sigue gratis por TEALCA)</div>}
                          {/* Botón chico con borde (antes un enlace gris que se confundía con texto, 2026-10-17). */}
                          <button onClick={() => sacar(v, v.enPromo!)} disabled={!!busy}
                            className="mt-1 inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-linea-control bg-tarjeta px-2 py-0.5 text-[11px] font-medium text-texto-medio shadow-sm transition-colors hover:border-problema-linea-media hover:bg-problema-fondo hover:text-problema-texto disabled:opacity-50">
                            {busy === `sacar-${k}` ? 'Quitando…' : '✕ Quitar promo'}
                          </button>
                          <button onClick={() => setVerPromos(k)}
                            className="mt-1 ml-1.5 inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-linea-control bg-tarjeta px-2 py-0.5 text-[11px] font-medium text-texto-medio shadow-sm hover:bg-suave">
                            Ver sus promos ({v.promos.filter(p => p.estado === 'started').length + v.programadas.length})
                          </button>
                        </> : (!v.programadas.length && <span className="text-texto-apagado">—</span>)}
                        {v.programadas.map(p => (
                          <div key={p.nombre} className="mt-1 text-info-texto-medio">⏱ {p.nombre}: {usd(p.precio)} desde {fecha(p.inicio)}</div>
                        ))}
                      </td>
                      <td className="px-3 py-2 text-xs max-md:px-2 max-md:py-1">
                        <div className="md:hidden text-[11px] text-texto-apagado">Puede entrar</div>
                        {v.candidatas.length ? v.candidatas.map(p => (
                          <div key={p.campana}>{p.nombre}{p.minimo != null && <span className="text-texto-apagado"> · desde {usd(p.minimo)}</span>}</div>
                        )) : <span className="text-texto-apagado">—</span>}
                      </td>
                      <td className="px-3 py-2 text-xs max-md:px-2 max-md:py-1">
                        <div className="md:hidden text-[11px] text-texto-apagado">Envío gratis hoy</div>
                        <Chip e={v.envio.estado} />
                        {v.envio.minZoom != null && <div className="text-[11px] text-texto-apagado mt-0.5">mín. ZOOM {usd(v.envio.minZoom)} · TEALCA {usd(v.envio.minTealca)}</div>}
                        {v.uTealca && <div className="text-[11px] text-bien-texto mt-0.5">Gratis desde <b>{v.uTealca.unidades} u.</b> ({usd(v.uTealca.total)})</div>}
                        {v.uZoom && (!v.uTealca || v.uZoom.unidades !== v.uTealca.unidades) && (
                          <div className="text-[11px] text-bien-texto">ZOOM desde <b>{v.uZoom.unidades} u.</b> ({usd(v.uZoom.total)})</div>
                        )}
                      </td>
                      <td className={`px-3 py-2 text-xs text-right whitespace-nowrap max-md:px-2 max-md:py-1 max-md:text-left ${v.margen == null ? 'text-texto-apagado' : v.margen < 0 ? 'text-problema-texto font-medium' : v.margen < margenMin ? 'text-atencion-texto' : 'text-texto'}`}
                        title={v.costo == null ? 'Sin costo: la publicación no está vinculada a un producto con costo' : 'Rentabilidad sobre costo al precio actual (lo que te queda ÷ lo que te costó)'}>
                        <span className="md:hidden font-normal text-texto-apagado">Rentabilidad: </span>{v.margen == null ? '—' : pct(v.margen)}
                      </td>
                      <td className="px-3 py-2 text-xs whitespace-nowrap max-md:px-2 max-md:py-1 max-md:whitespace-normal">
                        <div className="md:hidden text-[11px] text-texto-apagado">Descuento máximo</div>
                        {/* Piso de $2 de ML: se muestra cuando limita más que el envío gratis. */}
                        {(v.topePiso == null || v.topePiso < (v.topeTealca ?? 100)) && (
                          <div className="text-info-texto">{v.topePiso == null || v.topePiso <= 0 ? 'no entra a promos (≤ $2)' : <>piso $2: hasta <b>{pct(v.topePiso)}</b></>}</div>
                        )}
                        {v.envio.estado === 'sin_peso' ? <span className="text-texto-apagado">falta el peso</span> : <>
                          <div>{v.topeAmbas != null ? <>ambas hasta <b>{pct(v.topeAmbas)}</b></> : <span className="text-texto-apagado">ZOOM no llega</span>}</div>
                          <div>{v.topeTealca != null ? <>TEALCA hasta <b>{pct(v.topeTealca)}</b></> : <span className="text-texto-apagado">TEALCA no llega</span>}</div>
                        </>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <Pagination total={lista.length} page={pagina} pageSize={POR_PAGINA} onChange={setPagina} />
          </div>
        )}

        <Historial historial={historial} />
        <p className="text-xs text-texto-apagado">
          Rentabilidad: lo que te queda al precio de la promoción (después de la comisión, el envío y la pérdida por cambio) ÷ lo que te costó el producto, como en Productos.
          «Desde N u.»: el cliente que compra esa cantidad llega al envío gratis (contando que el paquete pesa más).
        </p>
      </>}

      {verPromos && porClave.get(verPromos) && (() => {
        const v = porClave.get(verPromos)!
        const activas = v.promos.filter(p => p.estado === 'started').sort((a, b) => (a.precio ?? 0) - (b.precio ?? 0))
        return (
          <Ventana titulo="Promociones de la publicación" onCerrar={() => setVerPromos(null)}>
            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-3">
                <Miniatura src={v.foto} grande />
                <div className="min-w-0">
                  <div className="font-medium text-texto-fuerte line-clamp-2">{v.titulo}</div>
                  <div className="text-xs text-texto-tenue">{v.id} · {v.cuenta} · publicado {usd(v.precio)}</div>
                </div>
              </div>
              {activas.length === 0 && !v.programadas.length && <p className="text-texto-tenue">No está en ninguna promoción.</p>}
              <ul className="divide-y divide-linea-suave rounded-lg border border-linea">
                {activas.map((p, i) => {
                  const d = p.precio != null ? pctReal(v.precio, p.precio) : 0
                  const ex = excesoDescuento(d, minPorCuenta[v.conexionId])
                  const camp = campanas.find(c => c.conexionId === v.conexionId && c.id === p.campana)
                  return (
                    <li key={p.campana} className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 ${ex ? 'bg-problema-fondo' : ''}`}>
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-texto-fuerte">{p.nombre}
                          <span className="ml-1.5 text-xs font-normal text-texto-apagado">{camp?.tipo === 'SELLER_CAMPAIGN' ? 'propia' : 'de ML'}</span></div>
                        <div className="text-xs text-texto-tenue">
                          {usd(p.precio)} · <span className={ex ? 'font-bold text-problema-texto' : 'text-bien-texto'}>−{pct(d)}</span>
                          {' · '}{i === 0 ? <b className="text-texto-medio">la que cobra hoy</b> : 'en espera (se aplica si termina la más baja)'}
                        </div>
                        {ex && <div className="text-[11px] font-semibold text-problema-texto-medio">⚠ {textoExceso(ex)}</div>}
                      </div>
                      <button onClick={async () => { await sacar(v, p); setVerPromos(null) }} disabled={!!busy}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-linea-control bg-tarjeta px-2.5 py-1 text-xs font-medium text-texto-medio hover:border-problema-linea-media hover:bg-problema-fondo hover:text-problema-texto disabled:opacity-50">
                        {busy === `sacar-${verPromos}` ? 'Quitando…' : '✕ Quitar de esta'}
                      </button>
                    </li>
                  )
                })}
                {v.programadas.map(p => (
                  <li key={p.nombre} className="px-3 py-2 text-info-texto-medio">⏱ {p.nombre}: {usd(p.precio)} desde {fecha(p.inicio)} <span className="text-xs text-texto-apagado">(programada)</span></li>
                ))}
              </ul>
              <p className="text-xs text-texto-tenue">Si está en varias, MercadoLibre cobra la más baja y las otras quedan en espera. Al quitar una, vuelve a la siguiente (o a su precio publicado).</p>
            </div>
          </Ventana>
        )
      })()}
      {modal?.tipo === 'agregar' && (
        <AgregarModal minPorCuenta={minPorCuenta} modal={modal} setModal={setModal} filas={modal.claves.map(k => porClave.get(k)).filter(Boolean) as Vista[]}
          campanas={campanas} margenA={margenA} margenMin={margenMin} tablas={tablas}
          onHecho={(msg, err) => {
            const pausa = modal.pausa
            setModal(null); if (err) setError(err); else { setAviso(msg); setSel(new Set()) }
            // Reanudada o renovada: se olvida la pausa (si algo falló, queda para reintentar).
            if (!err && pausa) fetch(`/api/promociones/pausa?conexion=${pausa.conexionId}&id=${encodeURIComponent(pausa.id)}`, { method: 'DELETE' }).finally(() => router.refresh())
            else router.refresh()
          }} />
      )}
      {modal?.tipo === 'nueva' && (
        <NuevaCampanaModal cuentas={cuentas} conexionInicial={selVistas[0]?.conexionId ?? cuentas[0]?.id}
          onCerrar={() => setModal(null)}
          onCreada={nombre => { setModal(null); setAviso(`Campaña "${nombre}" creada. Selecciona publicaciones y usa "Agregar a una campaña…".`); router.refresh() }} />
      )}
      {modal?.tipo === 'renovar' && (
        <RenovarModal campana={modal.campana} onCerrar={() => setModal(null)}
          onCreada={(nueva, items, pct, msg) => {
            setModal(null); setAviso(msg)
            const pausa = pausas[`${modal.campana.conexionId}|${modal.campana.id}`] ? { conexionId: modal.campana.conexionId, id: modal.campana.id } : undefined
            if (items.length) setPendiente({ tipo: 'agregar', campana: `${modal.campana.conexionId}|${nueva}`, pct, pausa,
              claves: items.map(id => `${modal.campana.conexionId}|${id}`).filter(x => porClave.has(x)) })
            router.refresh()
          }} />
      )}
      {modal?.tipo === 'editar' && (
        <EditarCampanaModal campana={modal.campana} onCerrar={() => setModal(null)}
          onHecho={msg => { setModal(null); setError(null); setAviso(msg); router.refresh() }} />
      )}
    </div>
  )
}

type VistaModal = FilaPromo & { envio: ReturnType<typeof envioPorTransportista>; envioBase: ReturnType<typeof envioPorTransportista> }

/** Vista previa antes de agregar a una campaña: precio nuevo, envío antes → después, unidades y margen. */
function AgregarModal({ minPorCuenta, modal, setModal, filas, campanas, margenA, margenMin, tablas, onHecho }: {
  minPorCuenta: Record<number, number>
  modal: Extract<Modal, { tipo: 'agregar' }>; setModal: (m: Modal) => void; filas: VistaModal[]
  campanas: CampanaVista[]; margenA: (f: FilaPromo, precio: number) => number | null; margenMin: number; tablas: TablasEnvio
  onHecho: (msg: string, err?: string) => void
}) {
  const confirmarAviso = useConfirm()
  const [enviando, setEnviando] = useState(false)
  // Lo que respondió ML por publicación. Si dijo "no es una rebaja real", se puede reintentar A MANO con otro %.
  const [resultados, setResultados] = useState<Record<string, { ok: boolean; precio?: number; manda?: number | null; error?: string; noCreible?: boolean; porConfirmar?: boolean }>>({})
  const [reintento, setReintento] = useState<Record<string, number>>({})
  // Las que con este % quedan SIN envío gratis quedan fuera, salvo que se pida agregarlas igual.
  // Perder solo ZOOM (sigue gratis por TEALCA) no bloquea: es una advertencia fuerte.
  const [conPierden, setConPierden] = useState(false)
  // 08-11 (el dueño): en campañas de ML, cada publicación con el descuento que sugiere ML para ELLA (viene en la misma
  // lectura de la campaña, sin consultas extra). Apagado = el % de arriba para todas, como antes.
  const [usarML, setUsarML] = useState(true)
  // Varias campañas seguidas (20-10, pedido del dueño): al terminar una, la ventana sigue abierta para agregar las
  // mismas publicaciones a otra. Aquí quedan las ya hechas (los datos de la pantalla no se recargan hasta cerrar).
  const [hechas, setHechas] = useState<{ clave: string; nombre: string; ok: number; mal: number; okIds: string[] }[]>([])
  const conexiones = [...new Set(filas.map(f => f.conexionId))]
  const mezcla = conexiones.length > 1
  // Varias cuentas a la vez (27-10, pedido del dueño): las campañas son de cada cuenta, así que se juntan por
  // tipo + nombre (las propias creadas «en 2 cuentas» y las de ML se llaman igual) y cada publicación va a la de SU cuenta.
  const grupo = (c: CampanaVista) => `${c.tipo}|${c.nombre.trim().toLowerCase()}`
  const vivas = campanas.filter(c => conexiones.includes(c.conexionId) && c.estado !== 'finished')
  const campDeCon = (base: CampanaVista | null, con: number) =>
    !base ? null : base.conexionId === con ? base : vivas.find(c => c.conexionId === con && grupo(c) === grupo(base)) ?? null
  // Solo las campañas donde alguna de las elegidas puede entrar: no está ya adentro y, si es de ML, ML se la ofrece.
  const puedenEntrar = (c: CampanaVista) => filas.filter(f => {
    const cf = campDeCon(c, f.conexionId)
    const p = cf && f.promos.find(x => x.campana === cf.id)
    return !!cf && p?.estado !== 'started' && (cf.tipo === 'SELLER_CAMPAIGN' || p?.estado === 'candidate')
  }).length
  const opciones = vivas.filter((c, i) => vivas.findIndex(x => grupo(x) === grupo(c)) === i)
    .map(c => ({ c, n: puedenEntrar(c), cuentas: [...new Set(vivas.filter(x => grupo(x) === grupo(c)).flatMap(x => x.cuentas))] }))
    .filter(o => (o.n > 0 || `${o.c.conexionId}|${o.c.id}` === modal.campana) && !hechas.some(h => h.clave === `${o.c.conexionId}|${o.c.id}`))
  const camp = campanas.find(c => `${c.conexionId}|${c.id}` === modal.campana) ?? null
  const campDe = (con: number) => campDeCon(camp, con)
  const propia = camp?.tipo === 'SELLER_CAMPAIGN'
  // ML no guarda publicaciones en una campaña que todavía no empezó (responde "ok" pero no queda).
  // El estado guardado puede ser una foto de antes del inicio (27-10): si la fecha ya llegó, se deja intentar
  // (el servidor le pregunta a ML en el momento y frena si de verdad no empezó).
  const noEmpezo = (c: CampanaVista) => c.estado !== 'started' && (!c.inicio || Date.parse(c.inicio) > Date.now())
  const sinEmpezar = !!camp && conexiones.every(con => { const c = campDe(con); return !c || noEmpezo(c) })

  const conSugeridoML = !!camp && !propia && usarML && !!camp.pctML
  const filasPrev = filas.map(f => {
    const cf0 = campDe(f.conexionId)
    const c0 = cf0 ? f.promos.find(p => p.campana === cf0.id) : undefined
    const sugML = conSugeridoML && c0?.estado === 'candidate' && c0.maximo != null ? Math.floor(c0.maximo * 100 + 1e-6) / 100 : null
    const seguro = sugML != null ? { precio: sugML, ajustada: false, sinMargen: false }
      : conPierden ? { precio: precioConPiso(f.precio, modal.pct), ajustada: false, sinMargen: false }
      : precioSeguro(f.precio, modal.pct, f.envioBase, f.peso, tablas)
    const precio = seguro.precio
    const ajustada = seguro.ajustada
    const enPiso = !ajustada && f.precio > PISO_ML && precio === PISO_ML && redondear(f.precio * (1 - modal.pct / 100)) < PISO_ML
    const bajoPiso = f.precio <= PISO_ML
    const cf = campDe(f.conexionId)
    const cand = cf ? f.promos.find(p => p.campana === cf.id) : undefined
    const yaAdentro = cand?.estado === 'started'
    // Ya en una campaña PROPIA a otro precio: se le cambia el precio (de 10% a 15%, 17-10).
    const cambio = yaAdentro && propia && cand?.precio != null && Math.abs(cand.precio - precio) >= 0.011
    const puede = !!cf && (cambio || (!yaAdentro && (propia || cand?.estado === 'candidate')))
    const bajoMin = cand?.minimo != null && precio < cand.minimo
    // 08-11: ML pide un descuento mínimo (su sugerido): con menos, no la acepta.
    const sobreMax = !yaAdentro && cand?.maximo != null && precio > cand.maximo + 0.005
    // Siempre contra el envío AL PRECIO PUBLICADO (no contra el de otra promo que ya le haya bajado el precio).
    const base = f.envioBase
    const despues = envioPorTransportista(f.peso, precio, tablas)
    // Comprando 2 o 3 pierde el envío gratis por la promo (24-10). Sin "agregarlas igual" el precio ya viene ajustado.
    const hueco = huecoVariasUnidades(f.peso, precio, f.precio, tablas)
    const sinGratis = (despues.estado === 'destino' && base.estado !== 'destino' && base.estado !== 'sin_peso') || !!hueco
    const pierdeZoom = base.estado === 'ambas' && despues.estado === 'tealca'
    const pierde = sinGratis || pierdeZoom
    const unidades = despues.estado === 'destino' ? unidadesParaGratis(f.peso, precio, tablas.tealca) : null
    const margen = margenA(f, precio)
    // Hasta qué % aguanta: con ZOOM (mínimo de ZOOM) y con algún envío gratis (mínimo de TEALCA).
    const topeZoom = base.estado === 'ambas' ? topeDescuento(f.precio, base.minZoom) : null
    const tope = base.estado === 'ambas' || base.estado === 'tealca' ? topeDescuento(f.precio, base.minTealca) : null
    const motivo = !camp ? null : !cf ? `${f.cuenta} no tiene «${camp.nombre}»`
      : yaAdentro && !cambio ? `Ya está en la campaña${cand?.precio != null ? ` · ${usd(cand.precio)}` : ''}` : !puede ? 'ML no la invita a esta campaña'
      : bajoPiso ? `Bajo $${PISO_ML}: ML no la acepta` : bajoMin ? `ML acepta desde ${usd(cand!.minimo)}`
      : sobreMax ? `ML pide al menos −${pct(pctReal(f.precio, cand!.maximo!))} (hasta ${usd(cand!.maximo)})`
      : seguro.sinMargen ? 'Sin espacio para descuento: perdería el envío gratis'
      : sugML != null && sinGratis && !pierdeZoom ? 'Pierde envío gratis con el sugerido de ML' : null
    const advertencia = motivo ? null
      : ajustada ? `Ajustada a −${pct(pctReal(f.precio, precio))} (envío gratis)`
      : pierdeZoom ? `⚠ Solo TEALCA${topeZoom ? ` · ZOOM hasta ${pct(topeZoom)}` : ''}`
      : sinGratis ? (hueco && despues.estado !== 'destino' ? `⚠ Comprando ${hueco.unidades}: sin envío gratis` : '⚠ Sin envío gratis')
      : base.estado === 'sin_peso' ? 'Sin peso: envío sin verificar' : null
    // Ya está en OTRA promoción: queda en las dos y ML cobra la más baja.
    const otra = f.promos.find(p => p.estado === 'started' && p.campana !== cf?.id)
      ?? (() => { const h = [...hechas].reverse().find(x => x.okIds.includes(f.id)); return h ? { nombre: h.nombre, precio: null } : undefined })()
    // Más del doble (14-11): contra el mínimo vigente de la cuenta y contra las otras promos de esta publicación.
    const otrasPct = f.promos.filter(p => p.estado === 'started' && p.campana !== cf?.id && p.precio != null).map(p => pctReal(f.precio, p.precio!)).filter(d => d >= 1)
    const ref = [minPorCuenta[f.conexionId], ...otrasPct].filter((d): d is number => d != null)
    const exceso = motivo ? null : excesoDescuento(pctReal(f.precio, precio), ref.length ? Math.min(...ref) : null)
    return { f, precio, enPiso, despues, pierde, sinGratis, pierdeZoom, unidades, margen, motivo, advertencia, otra, tope,
      cambio, antes: cambio ? cand!.precio! : null, ajustada, sugML: sugML != null, exceso }
  })
  const validas = camp ? filasPrev.filter(x => !x.motivo && !resultados[x.f.id]?.ok) : []

  // 08-11 (el dueño): ya no las manda la pantalla. Quedan en la COLA de MercadoLibre (lib/colaML.ts) y el servidor las
  // procesa solo (tope general de 60 por minuto); la ventana se puede cerrar y el aviso de abajo muestra el avance.
  const [avance, setAvance] = useState<{ hechas: number; total: number } | null>(null)
  const [enCola, setEnCola] = useState<Set<string>>(new Set())
  const [loteId, setLoteId] = useState<number | null>(null)
  const enviar = async (items: { id: string; conexionId: number; precio: number; precioAntes: number; cambio?: boolean }[]) => {
    if (!camp || !items.length) return
    const campanasCuenta = [...new Set(items.map(x => x.conexionId))].map(con => ({ con, c: campDe(con) }))
      .filter((x): x is { con: number; c: CampanaVista } => !!x.c)
    setEnviando(true); setEnCola(new Set(items.map(x => x.id))); setAvance({ hechas: 0, total: items.length })
    setResultados(r => { const n = { ...r }; for (const x of items) delete n[x.id]; return n })
    const r = await fetch('/api/promociones/cola', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ campanas: campanasCuenta.map(x => ({ conexionId: x.con, campana: { id: x.c.id, tipo: x.c.tipo, nombre: x.c.nombre } })), items }),
    }).catch(() => null)
    const d = r ? await r.json().catch(() => ({})) : {}
    if (!r?.ok || !d.loteId) {
      setEnviando(false); setAvance(null); setEnCola(new Set())
      return onHecho('', d.error ?? 'No se pudo dejar en la cola. Prueba de nuevo.')
    }
    window.dispatchEvent(new Event('cola-ml'))   // el aviso de abajo empieza a mirar
    setLoteId(d.loteId)
  }
  // Mientras la ventana siga abierta, se mira cómo va cada publicación.
  useEffect(() => {
    if (!loteId) return
    let vivo = true
    const mirar = async () => {
      const d = await fetch(`/api/cola-ml?lote=${loteId}`).then(r => (r.ok ? r.json() : null)).catch(() => null)
      if (!vivo || !d?.lote) return
      const nuevos: typeof resultados = {}
      for (const x of d.items as { item_id: string; estado: string; mensaje: string | null; resultado: { precio?: number; manda?: number | null; noCreible?: boolean } | null; intentos: number }[]) {
        const res = x.resultado ?? {}
        if (x.estado === 'ok' || x.estado === 'sin_cambio') nuevos[x.item_id] = { ok: true, precio: res.precio, manda: res.manda ?? null }
        else if (x.estado === 'error' || x.estado === 'saltada') nuevos[x.item_id] = { ok: false, error: x.mensaje ?? 'No se pudo', noCreible: !!res.noCreible }
        else if (x.intentos > 0) nuevos[x.item_id] = { ok: true, precio: res.precio, porConfirmar: true }
      }
      setResultados(prev => ({ ...prev, ...nuevos }))
      setAvance({ hechas: d.lote.total - d.lote.pendientes, total: d.lote.total })
      if (d.lote.estado !== 'en_curso') {
        vivo = false
        setEnviando(false); setAvance(null); setEnCola(new Set()); setLoteId(null)
        // Queda abierta con el resultado de cada una: «Agregar también a otra…» o «Terminar».
      }
    }
    mirar()
    const t = setInterval(mirar, 3000)
    return () => { vivo = false; clearInterval(t) }
  }, [loteId])
  const cerrar = () => {
    if (enviando) return onHecho('Se están agregando en segundo plano: puedes seguir trabajando. El aviso de abajo muestra el avance.')
    if (hayAlgo) onHecho(resumen()); else setModal(null)
  }
  /** Anota la campaña actual como hecha (con lo que respondió ML) y deja elegir otra. */
  const pasarAOtra = (res: typeof resultados = resultados) => {
    if (!camp) return
    const r = Object.values(res)
    if (r.length) setHechas(h => [...h.filter(x => x.clave !== modal.campana),
      { clave: modal.campana, nombre: camp.nombre, ok: r.filter(x => x.ok).length, mal: r.filter(x => !x.ok).length,
        okIds: Object.entries(res).filter(([, x]) => x.ok).map(([id]) => id) }])
    setResultados({}); setReintento({}); setConPierden(false)
    setModal({ ...modal, campana: '' })
  }
  const confirmar = async () => {
    const sinGratis = validas.filter(x => x.sinGratis).length
    const zoom = validas.filter(x => x.pierdeZoom).length
    const bajos = validas.filter(x => x.margen != null && x.margen < margenMin).length
    const dobles = validas.filter(x => x.exceso)
    const avisos = [dobles.length && `⚠ OJO: ${dobles.length} quedaría${dobles.length === 1 ? '' : 'n'} con MÁS DEL DOBLE de tu descuento habitual (${textoExceso(dobles[0].exceso!)}${dobles.length > 1 ? ', y otras' : ''}). Confirma que es correcto.`,
      sinGratis && `• ${sinGratis} queda${sinGratis === 1 ? '' : 'n'} SIN envío gratis (cobro a destino, con 1 unidad o comprando varias).`,
      zoom && `• ${zoom} pierde${zoom === 1 ? '' : 'n'} ZOOM: solo tendrá${zoom === 1 ? '' : 'n'} envío gratis por TEALCA. En Preguntas y Mensajes se verá así mientras dure la promoción.`,
      bajos && `• ${bajos} queda${bajos === 1 ? '' : 'n'} con rentabilidad menor a ${margenMin}%.`].filter(Boolean).join('\n')
    if (avisos && !await confirmarAviso({
      title: dobles.length ? `⚠ Descuento fuera de lo normal en «${camp!.nombre}»` : `Revisa antes de agregar a «${camp!.nombre}»`,
      message: `${avisos}\n\n¿Agregar las ${validas.length} igual?`,
      confirmText: `Agregar ${validas.length}`, cancelText: 'Volver a revisar',
    })) return
    await enviar(validas.map(x => ({ id: x.f.id, conexionId: x.f.conexionId, precio: x.precio, precioAntes: x.f.precio, cambio: x.cambio })))
  }
  const reintentar = async (f: VistaModal) => {
    const p = reintento[f.id] ?? Math.min(80, modal.pct + 5)
    const precio = precioConPiso(f.precio, p)
    const e = envioPorTransportista(f.peso, precio, tablas).estado
    const aviso = e === 'destino' && f.envioBase.estado !== 'destino' && f.envioBase.estado !== 'sin_peso'
      ? `Con ${p}% (${usd(precio)}) queda SIN envío gratis: cobro a destino.`
      : (() => { const h = huecoVariasUnidades(f.peso, precio, f.precio, tablas); return h ? `Con ${p}% (${usd(precio)}): ${textoHueco(h)}.` : null })()
      ?? (e === 'tealca' && f.envioBase.estado === 'ambas' ? `Con ${p}% (${usd(precio)}) pierde ZOOM: queda solo TEALCA.` : null)
    if (aviso && !await confirmarAviso({ title: 'Revisa el envío antes de reintentar', message: `${aviso}\n\n¿Reintentar igual?`,
      confirmText: `Reintentar con ${p}%`, cancelText: 'Volver' })) return
    await enviar([{ id: f.id, conexionId: f.conexionId, precio, precioAntes: f.precio, cambio: filasPrev.find(x => x.f.id === f.id)?.cambio }])
  }
  const hayResultados = Object.keys(resultados).length > 0
  const hayAlgo = hayResultados || hechas.length > 0
  const resumen = () => {
    const r = Object.values(resultados)
    const todas = [...hechas.filter(h => h.clave !== modal.campana),
      ...(camp && r.length ? [{ nombre: camp.nombre, ok: r.filter(x => x.ok).length, mal: r.filter(x => !x.ok).length }] : [])]
    const mal = todas.reduce((s, h) => s + h.mal, 0)
    return todas.map(h => `«${h.nombre}»: ${h.ok} agregada${h.ok === 1 ? '' : 's'}${h.mal ? ` · ${h.mal} no entr${h.mal === 1 ? 'ó' : 'aron'}` : ''}`).join(' · ')
      + (mal ? ' (el motivo queda en "Cambios hechos desde el sistema").' : '.')
  }

  return (
    <div className="fixed inset-0 z-50 bg-velo/40 flex items-center justify-center p-4" onClick={cerrar}>
      <div className="bg-tarjeta rounded-xl w-full max-w-4xl max-h-[90vh] overflow-auto p-4 space-y-3" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Agregar a una campaña · vista previa</h2>
          <button onClick={cerrar} title={enviando ? 'Sigue en segundo plano' : undefined} className="text-texto-tenue text-sm">Cerrar ✕</button>
        </div>
        {hechas.length > 0 && (
          <div className="rounded-lg border border-bien-linea bg-bien-fondo px-3 py-2 text-sm text-bien-texto-fuerte">
            <div>✓ {hechas.map(h => `«${h.nombre}»: ${h.ok} agregada${h.ok === 1 ? '' : 's'}${h.mal ? ` (${h.mal} no entr${h.mal === 1 ? 'ó' : 'aron'})` : ''}`).join(' · ')}</div>
            {!modal.campana && <div className="mt-0.5 text-xs">¿Agregar también a otra campaña? Elígela abajo. Si no, toca <b>Terminar</b>. Si quedan en varias, MercadoLibre cobra la más baja y las otras esperan.</div>}
          </div>
        )}
        <>
          {mezcla && (
            <p className="text-xs text-texto-tenue">Elegiste publicaciones de {conexiones.length} cuentas: cada una entra a la campaña de <b>su</b> cuenta que se llama igual
              (créala «en 2 cuentas» para que tenga el mismo nombre).</p>
          )}
          <div className="flex flex-wrap items-end gap-3 text-sm">
            <label className="space-y-1"><span className="block text-xs text-texto-tenue">Campaña</span>
              <select value={modal.campana} disabled={enviando} onChange={e => {
                const c = campanas.find(x => `${x.conexionId}|${x.id}` === e.target.value)
                if (hayResultados && camp) {   // lo de la campaña anterior queda anotado arriba
                  const r = Object.values(resultados)
                  setHechas(h => [...h.filter(x => x.clave !== modal.campana), { clave: modal.campana, nombre: camp.nombre, ok: r.filter(x => x.ok).length,
                    mal: r.filter(x => !x.ok).length, okIds: Object.entries(resultados).filter(([, x]) => x.ok).map(([id]) => id) }])
                  setResultados({}); setReintento({}); setConPierden(false)
                }
                setModal({ ...modal, campana: e.target.value, pct: c?.pctDefecto ?? modal.pct })
              }} className={`border rounded-lg px-2 py-1.5 min-w-[240px] ${hechas.length && !modal.campana ? 'border-bien-vivo ring-2 ring-bien-linea' : 'border-linea-control'}`}>
                <option value="">{hechas.length ? 'Elegir otra campaña…' : 'Elegir…'}</option>
                {opciones.map(({ c, n, cuentas }) => <option key={`${c.conexionId}|${c.id}`} value={`${c.conexionId}|${c.id}`}>{c.nombre} {c.tipo === 'SELLER_CAMPAIGN' ? '(propia)' : '(de ML)'}{mezcla ? ` · ${cuentas.join(' + ')}` : ''} · {n} de {filas.length}</option>)}
              </select>
            </label>
            {!opciones.length && (
              <span className="text-xs text-atencion-texto-medio pb-2">Ya están en todas las campañas disponibles, o MercadoLibre no les ofrece ninguna.</span>
            )}
            {conSugeridoML ? (
              <span className="pb-2 text-xs text-texto-medio">Precio <b>sugerido por MercadoLibre</b> en cada producto ·{' '}
                <button type="button" onClick={() => setUsarML(false)} disabled={enviando} className="text-info-texto hover:underline">Usar mi propio %</button>
              </span>
            ) : (
              <label className="space-y-1"><span className="block text-xs text-texto-tenue">Descuento</span>
                <span className="flex items-center gap-1">
                  <input type="number" min={1} max={80} value={modal.pct} onChange={e => setModal({ ...modal, pct: Math.max(1, Math.min(80, Number(e.target.value) || 1)) })}
                    className="w-16 border border-linea-control rounded-lg px-2 py-1.5 text-right" />%
                  {camp?.pctML && !propia && (
                    <button type="button" onClick={() => setUsarML(true)} disabled={enviando} className="ml-2 text-xs text-info-texto hover:underline">Volver al sugerido de ML</button>
                  )}
                </span>
              </label>
            )}
            <span className="text-xs text-texto-tenue pb-2">
              {camp ? `${validas.length} de ${filas.length} se pueden agregar` : 'Elige la campaña'}
            </span>
          </div>
          {enviando && avance && (
            <div className="sticky top-0 z-10 rounded-lg border border-info-linea bg-info-fondo px-3 py-2 text-sm text-info-texto-fuerte">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>Agregando a «{camp?.nombre}»: <b>{avance.hechas} de {avance.total}</b>. Puedes <b>cerrar esta ventana</b>: sigue en segundo plano.</span>
                <span className="text-xs text-info-texto">≈ {Math.max(1, Math.ceil((avance.total - avance.hechas) / 60))} min</span>
              </div>
              <div className="mt-1.5 h-1.5 rounded-full bg-info-fondo-fuerte overflow-hidden">
                <div className="h-full bg-info-solido transition-all" style={{ width: `${Math.round(avance.hechas / Math.max(1, avance.total) * 100)}%` }} />
              </div>
            </div>
          )}
          {camp && !conSugeridoML && filasPrev.some(x => (x.ajustada || x.sinGratis) && !resultados[x.f.id]) && (
            <div className={`rounded-lg border px-3 py-2 text-xs flex flex-wrap items-center gap-x-3 gap-y-1 ${conPierden ? 'bg-problema-fondo border-problema-linea text-problema-texto-medio' : 'bg-bien-fondo border-bien-linea text-bien-texto-fuerte'}`}>
              {conPierden
                ? <span>Con <b>{modal.pct}%</b>, <b>{filasPrev.filter(x => x.sinGratis && !resultados[x.f.id]).length}</b> quedan SIN envío gratis (cobro a destino).</span>
                : <span><b>{filasPrev.filter(x => x.ajustada && !resultados[x.f.id]).length}</b> se ajustan solas al máximo descuento que aguantan sin perder el envío gratis
                    (con {modal.pct}% lo perdían). Lo ves en la columna «Nuevo».</span>}
              <label className="flex items-center gap-1.5 ml-auto">
                <input type="checkbox" checked={conPierden} onChange={e => setConPierden(e.target.checked)} />
                Aplicar el {modal.pct}% completo igual
              </label>
            </div>
          )}
          {camp && filasPrev.some(x => x.pierdeZoom && !x.motivo && !resultados[x.f.id]) && (
            <div className="rounded-lg bg-atencion-fondo border border-atencion-linea-media px-3 py-2 text-xs text-atencion-texto-fuerte">
              ⚠ {conSugeridoML ? 'Con el sugerido de ML' : <>Con <b>{modal.pct}%</b></>}, <b>{filasPrev.filter(x => x.pierdeZoom && !x.motivo && !resultados[x.f.id]).length}</b> pierden ZOOM y
              quedan con envío gratis <b>solo por TEALCA</b>. Se agregan, y mientras dure la promoción Preguntas y Mensajes lo muestran así para responder bien.
            </div>
          )}
          {camp && filasPrev.some(x => x.exceso && !resultados[x.f.id]) && (() => {
            const d = filasPrev.filter(x => x.exceso && !resultados[x.f.id])
            const peor = d.reduce((a, b) => (b.exceso!.mas > a.exceso!.mas ? b : a))
            return (
              <div className="rounded-lg border-2 border-problema-linea-fuerte bg-problema-fondo px-3 py-2.5 text-sm text-problema-texto-fuerte">
                <div className="text-base font-bold">⚠ Ojo: más del doble de descuento</div>
                <div className="mt-0.5"><b>{d.length}</b> publicaci{d.length === 1 ? 'ón quedaría' : 'ones quedarían'} con más del doble del descuento
                  habitual de tus promociones. Ej.: habitual <b>{pct(peor.exceso!.ref)}</b> → esta <b>{pct(peor.exceso!.nuevo)}</b> (+{peor.exceso!.mas}%).
                  Revisa el % antes de agregar: están marcadas en rojo abajo.</div>
              </div>
            )
          })()}
          {sinEmpezar && (
            <p className="rounded-lg bg-info-fondo border border-info-linea px-3 py-2 text-xs text-info-texto-fuerte">
              Esta campaña empieza el <b>{fecha(camp!.inicio)}</b>: las publicaciones quedan <b>programadas</b> y el precio se activa solo ese día.
            </p>
          )}
          <div className="overflow-x-auto border border-linea rounded-lg">
            <table className="w-full text-xs">
              <thead className="bg-suave text-texto-tenue">
                <tr>
                  <th className="px-2 py-1.5 text-left">Publicación</th><th className="px-2 py-1.5 text-right">Publicado</th>
                  <th className="px-2 py-1.5 text-right">Nuevo</th><th className="px-2 py-1.5 text-left">Envío gratis</th>
                  <th className="px-2 py-1.5 text-right">Rentab.</th><th className="px-2 py-1.5 text-left">Nota</th>
                  <th className="px-2 py-1.5 w-6"></th>
                </tr>
              </thead>
              <tbody>
                {filasPrev.map(x => (
                  <tr key={x.f.id} className={`border-t border-linea-suave ${x.motivo ? 'opacity-50' : ''} ${x.exceso && !resultados[x.f.id] ? 'bg-problema-fondo' : ''}`}>
                    <td className="px-2 py-1.5 max-w-[40vw] sm:max-w-[260px] truncate" title={x.f.titulo}>{x.f.titulo}
                      {mezcla && <span className="block text-[11px] text-texto-apagado">{x.f.cuenta}</span>}</td>
                    <td className="px-2 py-1.5 text-right">{usd(x.f.precio)}</td>
                    <td className="px-2 py-1.5 text-right font-medium">{usd(x.precio)}
                      {x.ajustada && <span className="block text-[11px] font-normal text-bien-texto" title="Máximo descuento sin perder el envío gratis">máx. seguro · −{pct(pctReal(x.f.precio, x.precio))}</span>}
                      {x.sugML && <span className="block text-[11px] font-normal text-resaltado-texto-medio">−{pct(pctReal(x.f.precio, x.precio))} · sugerido ML</span>}
                      {x.enPiso && <span className="block text-[11px] font-normal text-info-texto" title={`ML no deja bajar de $${PISO_ML}: queda en el piso`}>piso $2 · −{pct(pctReal(x.f.precio, x.precio))}</span>}
                      {x.exceso && <span className="block text-[11px] font-bold text-problema-texto">⚠ −{pct(x.exceso.nuevo)} · habitual {pct(x.exceso.ref)} (+{x.exceso.mas}%)</span>}
                    </td>
                    <td className="px-2 py-1.5">
                      {x.pierde ? <span className={x.sinGratis ? 'text-problema-texto' : 'text-atencion-texto-medio'}>{ENVIO[x.f.envioBase.estado].t} → <b>{ENVIO[x.despues.estado].t}</b></span> : <Chip e={x.despues.estado} />}
                      {x.unidades && <span className="text-bien-texto"> · gratis desde {x.unidades.unidades} u.</span>}
                    </td>
                    <td className={`px-2 py-1.5 text-right ${x.margen == null ? 'text-texto-apagado' : x.margen < 0 ? 'text-problema-texto font-medium' : x.margen < margenMin ? 'text-atencion-texto' : ''}`}>
                      {x.margen == null ? '—' : pct(x.margen)}
                    </td>
                    <td className="px-2 py-1.5 text-texto-tenue">
                      {enviando && enCola.has(x.f.id) && !resultados[x.f.id] ? <span className="text-info-texto">⏳ en cola…</span>
                        : resultados[x.f.id]?.ok && resultados[x.f.id].porConfirmar ? <span className="text-atencion-texto">{enviando ? '⏳ ML lo está procesando, comprobando…' : 'ML lo aceptó pero todavía no lo muestra. Revisa en unos minutos con ↻ Actualizar (arriba) antes de reintentar.'}</span>
                        : resultados[x.f.id]?.ok ? <span className="text-bien-texto">✓ En la campaña a {usd(resultados[x.f.id].precio)}
                          {resultados[x.f.id].manda != null && <span className="block text-atencion-texto">Hoy manda otra promoción más baja ({usd(resultados[x.f.id].manda)}): esta se aplica cuando aquella termine.</span>}</span>
                        : resultados[x.f.id] ? <span className="text-problema-texto">{resultados[x.f.id].error}
                          {resultados[x.f.id].noCreible && (
                            <span className="mt-1 flex items-center gap-1 text-texto-medio">
                              Reintentar con
                              <input type="number" min={1} max={80} value={reintento[x.f.id] ?? Math.min(80, modal.pct + 5)}
                                onChange={e => setReintento({ ...reintento, [x.f.id]: Math.max(1, Math.min(80, Number(e.target.value) || 1)) })}
                                className="w-12 border border-linea-control rounded px-1 py-0.5 text-right" />%
                              <span className="text-texto-tenue">({usd(precioConPiso(x.f.precio, reintento[x.f.id] ?? Math.min(80, modal.pct + 5)))})</span>
                              <button onClick={() => reintentar(x.f)} disabled={enviando} className="btn-secondary text-[11px] px-2 py-0.5">Reintentar</button>
                            </span>
                          )}</span>
                        : <>{x.motivo ?? (x.cambio ? `${usd(x.antes)} → ${usd(x.precio)}` : x.otra ? <span title={`También en «${x.otra.nombre}»: ML cobra la más baja`}>+ otra promo: {x.otra.precio != null ? usd(x.otra.precio) : `«${x.otra.nombre}» (recién)`}</span> : '')}
                          {x.advertencia && <span className={`block font-medium ${x.ajustada ? 'text-bien-texto' : x.sinGratis ? 'text-problema-texto' : x.pierdeZoom ? 'text-atencion-texto-medio' : 'text-texto-tenue'}`}>{x.advertencia}</span>}</>}
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      {!resultados[x.f.id] && (
                        <button onClick={() => setModal({ ...modal, claves: modal.claves.filter(k => k !== `${x.f.conexionId}|${x.f.id}`) })}
                          className="text-texto-apagado hover:text-problema-texto" title="Quitar de esta lista">✕</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button onClick={() => setModal(null)} className="btn-ghost text-sm">Cancelar</button>
            {hayResultados && camp && <button onClick={() => pasarAOtra()} disabled={enviando} className="btn-secondary text-sm" title="Deja esta campaña como está y elige otra para las mismas publicaciones">Agregar también a otra…</button>}
            {hayAlgo && <button onClick={() => onHecho(resumen())} disabled={enviando} className="btn-secondary text-sm">Terminar</button>}
            <button onClick={confirmar} disabled={!camp || !validas.length || enviando} className="btn-primary text-sm">
              {enviando ? `Agregando… ${avance?.hechas ?? 0} de ${avance?.total ?? validas.length}` : `Agregar ${validas.length} a la campaña`}
            </button>
          </div>
        </>
      </div>
    </div>
  )
}

const MAX_DIAS_CAMPANA = 31   // lib/promocionesML.ts (ML no deja más)
const sumarDias = (f: string, n: number) => { const d = new Date(`${f}T12:00:00`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }

function NuevaCampanaModal({ cuentas, conexionInicial, onCerrar, onCreada }: {
  cuentas: { id: number; nombre: string }[]; conexionInicial?: number; onCerrar: () => void; onCreada: (nombre: string) => void
}) {
  const [f, setF] = useState({ conexionIds: [conexionInicial ?? cuentas[0]?.id].filter(Boolean) as number[], nombre: '', pct: 0, desde: hoyMas(0), hasta: hoyMas(7) })
  const maxHasta = sumarDias(f.desde, MAX_DIAS_CAMPANA - 1)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const crear = async () => {
    setEnviando(true); setError(null)
    const r = await fetch('/api/promociones/campanas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) })
    const d = await r.json().catch(() => ({}))
    setEnviando(false)
    if (!r.ok) { setError(d.error ?? 'MercadoLibre no creó la campaña. Prueba de nuevo en un momento.'); return }
    const malos = (d.resultados as { cuenta: string; ok: boolean; error?: string }[]).filter(x => !x.ok)
    if (malos.length) { setError(`Se creó en algunas cuentas; falló en: ${malos.map(x => `${x.cuenta} (${x.error})`).join(' · ')}`); return }
    onCreada(f.nombre)
  }
  return (
    <div className="fixed inset-0 z-50 bg-velo/40 flex items-center justify-center p-4" onClick={onCerrar}>
      <div className="bg-tarjeta rounded-xl w-full max-w-md p-4 space-y-3 text-sm" onClick={e => e.stopPropagation()}>
        <h2 className="text-base font-semibold">Nueva campaña propia</h2>
        <p className="text-xs text-texto-tenue">Se crea en MercadoLibre con % flexible: después le agregas publicaciones, cada una con su precio.
          Las publicaciones se pueden agregar <b>cuando la campaña ya empezó</b> (antes ML no las guarda): si empieza hoy, las agregas enseguida.</p>
        <div className="space-y-1"><span className="text-xs text-texto-tenue">Cuentas (se crea la misma en cada una)</span>
          <div className="flex flex-wrap gap-3">
            {cuentas.map(c => (
              <label key={c.id} className="flex items-center gap-1.5">
                <input type="checkbox" checked={f.conexionIds.includes(c.id)}
                  onChange={e => setF({ ...f, conexionIds: e.target.checked ? [...f.conexionIds, c.id] : f.conexionIds.filter(x => x !== c.id) })} />
                {c.nombre}
              </label>
            ))}
          </div>
        </div>
        <label className="block space-y-1"><span className="text-xs text-texto-tenue">Nombre (lo ves tú)</span>
          <input value={f.nombre} maxLength={60} onChange={e => setF({ ...f, nombre: e.target.value })} placeholder="Quincena noviembre"
            className="w-full border border-linea-control rounded-lg px-2 py-1.5" />
        </label>
        <label className="block space-y-1"><span className="text-xs text-texto-tenue">Descuento que vas a ofrecer (se propone solo al agregar publicaciones; lo puedes cambiar en cada una)</span>
          <span className="flex items-center gap-1">
            <input type="number" min={1} max={80} value={f.pct || ''} placeholder="15" onChange={e => setF({ ...f, pct: Math.max(0, Math.min(80, Number(e.target.value) || 0)) })}
              className="w-20 border border-linea-control rounded-lg px-2 py-1.5 text-right" />%
          </span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1"><span className="text-xs text-texto-tenue">Desde</span>
            <input type="date" value={f.desde} onChange={e => {
              const desde = e.target.value
              const tope = sumarDias(desde, MAX_DIAS_CAMPANA - 1)
              setF({ ...f, desde, hasta: f.hasta < desde ? desde : f.hasta > tope ? tope : f.hasta })
            }} className="w-full border border-linea-control rounded-lg px-2 py-1.5" />
          </label>
          <label className="space-y-1"><span className="text-xs text-texto-tenue">Hasta</span>
            <input type="date" value={f.hasta} min={f.desde} max={maxHasta} onChange={e => setF({ ...f, hasta: e.target.value })} className="w-full border border-linea-control rounded-lg px-2 py-1.5" />
          </label>
        </div>
        <p className="text-xs text-texto-apagado">MercadoLibre deja que dure como máximo {MAX_DIAS_CAMPANA} días (hasta el {maxHasta.split('-').reverse().slice(0, 2).join('/')}).</p>
        {error && <p className="text-problema-texto text-xs">{error}</p>}
        <div className="flex justify-end gap-2">
          <button onClick={onCerrar} className="btn-ghost text-sm">Cancelar</button>
          <button onClick={crear} disabled={enviando || f.nombre.trim().length < 3 || !f.pct || !f.conexionIds.length || f.hasta > maxHasta} className="btn-primary text-sm">
            {enviando ? 'Creando…' : f.conexionIds.length > 1 ? `Crear en ${f.conexionIds.length} cuentas` : 'Crear en MercadoLibre'}
          </button>
        </div>
      </div>
    </div>
  )
}

/** Fecha YYYY-MM-DD en hora de Venezuela de un instante de ML. */
const diaVE = (s: string | null) => s ? new Date(s).toLocaleDateString('en-CA', { timeZone: 'America/Caracas' }) : hoyMas(0)

/** Renovar (11-11): campaña nueva con el mismo nombre y %, desde HOY (ML no guarda publicaciones en una que no empezó),
 *  y después la ventana de agregar con las publicaciones que tenía la vieja (o las que se pausaron). */
function RenovarModal({ campana, onCerrar, onCreada }: { campana: CampanaVista; onCerrar: () => void
  onCreada: (nuevaId: string, items: string[], pct: number, msg: string) => void }) {
  const duro = campana.inicio && campana.fin ? Math.max(1, Math.round((Date.parse(campana.fin) - Date.parse(campana.inicio)) / 864e5)) : 15
  const [f, setF] = useState({ nombre: campana.nombre, pct: campana.pctDefecto ?? 15, hasta: hoyMas(Math.min(duro, MAX_DIAS_CAMPANA) - 1) })
  const desde = hoyMas(0)
  const maxHasta = sumarDias(desde, MAX_DIAS_CAMPANA - 1)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const renovar = async () => {
    setEnviando(true); setError(null)
    try {
      const li = await fetch(`/api/promociones/pausa?conexion=${campana.conexionId}&id=${encodeURIComponent(campana.id)}`)
      const items: string[] = (await li.json().catch(() => ({}))).items ?? []
      const r = await fetch('/api/promociones/campanas', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conexionIds: [campana.conexionId], nombre: f.nombre, pct: f.pct, desde, hasta: f.hasta }) })
      const d = await r.json().catch(() => ({}))
      const nueva = (d.resultados as { ok: boolean; id?: string }[] | undefined)?.find(x => x.ok && x.id)?.id
      if (!r.ok || !nueva) { setError(d.error ?? 'MercadoLibre no creó la campaña. Prueba de nuevo en un momento.'); return }
      onCreada(nueva, items, f.pct, items.length
        ? `Campaña «${f.nombre}» creada. Revisa y confirma las ${items.length} publicaciones que tenía la anterior.`
        : `Campaña «${f.nombre}» creada. La anterior no tenía publicaciones guardadas: agrégalas con «Agregar a una campaña…».`)
    } finally { setEnviando(false) }
  }
  return (
    <div className="fixed inset-0 z-50 bg-velo/40 flex items-center justify-center p-4" onClick={onCerrar}>
      <div className="bg-tarjeta rounded-xl w-full max-w-md p-4 space-y-3 text-sm" onClick={e => e.stopPropagation()}>
        <h2 className="text-base font-semibold">Renovar · {campana.nombre}</h2>
        <p className="text-xs text-texto-tenue">Se crea una campaña nueva <b>desde hoy</b> en {campana.cuentas.join(', ')} y después eliges cuáles de sus publicaciones
          entran (con las mismas protecciones de envío gratis). {campana.estado !== 'finished' && 'La anterior sigue hasta su fecha de fin.'}</p>
        <label className="block space-y-1"><span className="text-xs text-texto-tenue">Nombre</span>
          <input value={f.nombre} maxLength={60} onChange={e => setF({ ...f, nombre: e.target.value })} className="w-full border border-linea-control rounded-lg px-2 py-1.5" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1"><span className="text-xs text-texto-tenue">Descuento</span>
            <span className="flex items-center gap-1">
              <input type="number" min={1} max={80} value={f.pct || ''} onChange={e => setF({ ...f, pct: Math.max(0, Math.min(80, Number(e.target.value) || 0)) })}
                className="w-20 border border-linea-control rounded-lg px-2 py-1.5 text-right" />%
            </span>
          </label>
          <label className="space-y-1"><span className="text-xs text-texto-tenue">Hasta (máx. {MAX_DIAS_CAMPANA} días)</span>
            <input type="date" value={f.hasta} min={desde} max={maxHasta} onChange={e => setF({ ...f, hasta: e.target.value })} className="w-full border border-linea-control rounded-lg px-2 py-1.5" />
          </label>
        </div>
        {error && <p className="text-problema-texto text-xs">{error}</p>}
        <div className="flex justify-end gap-2">
          <button onClick={onCerrar} className="btn-ghost text-sm">Cancelar</button>
          <button onClick={renovar} disabled={enviando || f.nombre.trim().length < 3 || !f.pct || f.hasta > maxHasta || f.hasta < desde} className="btn-primary text-sm">
            {enviando ? 'Creando…' : 'Renovar desde hoy'}
          </button>
        </div>
      </div>
    </div>
  )
}

/** Campaña propia: cambiar nombre y fechas. Ya empezada, ML solo deja cambiar nombre y fin. */
function EditarCampanaModal({ campana, onCerrar, onHecho }: { campana: CampanaVista; onCerrar: () => void; onHecho: (msg: string) => void }) {
  const empezada = campana.estado === 'started'
  const [f, setF] = useState({ nombre: campana.nombre, pct: campana.pctDefecto ?? 0, desde: diaVE(campana.inicio), hasta: diaVE(campana.fin) })
  const minDesde = hoyMas(0)
  const maxHasta = sumarDias(f.desde, MAX_DIAS_CAMPANA - 1)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const guardar = async () => {
    setEnviando(true); setError(null)
    const r = await fetch('/api/promociones/campanas', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conexionId: campana.conexionId, id: campana.id, nombre: f.nombre, pct: f.pct || null, desde: empezada ? null : f.desde, hasta: f.hasta }),
    })
    const d = await r.json().catch(() => ({}))
    setEnviando(false)
    if (!r.ok) { setError(d.error ?? 'MercadoLibre no guardó los cambios de la campaña. Prueba de nuevo en un momento.'); return }
    onHecho(d.estado === 'started' && !empezada
      ? `Campaña "${f.nombre}" guardada: ya empezó, puedes agregarle publicaciones.`
      : `Campaña "${f.nombre}" guardada en MercadoLibre.`)
  }
  return (
    <div className="fixed inset-0 z-50 bg-velo/40 flex items-center justify-center p-4" onClick={onCerrar}>
      <div className="bg-tarjeta rounded-xl w-full max-w-md p-4 space-y-3 text-sm" onClick={e => e.stopPropagation()}>
        <h2 className="text-base font-semibold">Editar campaña · {campana.cuentas.join(', ')}</h2>
        <p className="text-xs text-texto-tenue">{empezada
          ? 'Ya empezó: MercadoLibre solo deja cambiar el nombre y hasta cuándo dura.'
          : 'Todavía no empezó: si la pones a empezar hoy, arranca ya y puedes agregarle publicaciones.'}</p>
        <label className="block space-y-1"><span className="text-xs text-texto-tenue">Nombre</span>
          <input value={f.nombre} maxLength={60} onChange={e => setF({ ...f, nombre: e.target.value })} className="w-full border border-linea-control rounded-lg px-2 py-1.5" />
        </label>
        <label className="block space-y-1"><span className="text-xs text-texto-tenue">Descuento por defecto (el que se propone al agregar; para cambiar las que ya están, usa «Cambiar %»)</span>
          <span className="flex items-center gap-1">
            <input type="number" min={1} max={80} value={f.pct || ''} placeholder="15" onChange={e => setF({ ...f, pct: Math.max(0, Math.min(80, Number(e.target.value) || 0)) })}
              className="w-20 border border-linea-control rounded-lg px-2 py-1.5 text-right" />%
          </span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1"><span className="text-xs text-texto-tenue">Desde</span>
            <input type="date" value={f.desde} min={empezada ? undefined : minDesde} disabled={empezada} onChange={e => {
              const desde = e.target.value
              const tope = sumarDias(desde, MAX_DIAS_CAMPANA - 1)
              setF({ ...f, desde, hasta: f.hasta < desde ? desde : f.hasta > tope ? tope : f.hasta })
            }} className="w-full border border-linea-control rounded-lg px-2 py-1.5 disabled:bg-relleno disabled:text-texto-tenue" />
          </label>
          <label className="space-y-1"><span className="text-xs text-texto-tenue">Hasta</span>
            <input type="date" value={f.hasta} min={empezada ? minDesde : f.desde} max={maxHasta} onChange={e => setF({ ...f, hasta: e.target.value })}
              className="w-full border border-linea-control rounded-lg px-2 py-1.5" />
          </label>
        </div>
        <p className="text-xs text-texto-apagado">Como máximo {MAX_DIAS_CAMPANA} días desde el inicio (hasta el {maxHasta.split('-').reverse().slice(0, 2).join('/')}).</p>
        {error && <p className="text-problema-texto text-xs">{error}</p>}
        <div className="flex justify-end gap-2">
          <button onClick={onCerrar} className="btn-ghost text-sm">Cancelar</button>
          <button onClick={guardar} disabled={enviando || f.nombre.trim().length < 3 || f.hasta > maxHasta || f.hasta < f.desde || (!empezada && f.desde < minDesde)} className="btn-primary text-sm">
            {enviando ? 'Guardando…' : 'Guardar en MercadoLibre'}
          </button>
        </div>
      </div>
    </div>
  )
}

const ACCION_TXT: Record<string, string> = { crear_campana: 'Creó la campaña', editar_campana: 'Editó la campaña', borrar_campana: 'Borró la campaña', agregar: 'Agregó a', quitar: 'Sacó de' }

/** Lo hecho desde el sistema en ML (quién, cuándo, a qué precio y cómo terminó), plegado. */
function Historial({ historial }: { historial: AccionHecha[] }) {
  const [abierto, setAbierto] = useState(false)
  if (!historial.length) return null
  return (
    <div className="rounded-xl border border-linea bg-tarjeta text-xs">
      <button onClick={() => setAbierto(a => !a)} className="w-full flex items-center gap-2 px-4 py-2 text-texto-suave hover:bg-suave">
        <span className={`transition-transform ${abierto ? 'rotate-90' : ''}`}>▶</span>
        Cambios hechos desde el sistema ({historial.length})
      </button>
      {abierto && (
        <ul className="divide-y divide-linea-suave border-t border-linea-suave">
          {historial.map(a => (
            <li key={a.id} className="px-4 py-1.5 flex flex-wrap gap-x-2">
              <span className="text-texto-apagado">{cuando(a.creado_at)}</span>
              <span className="text-texto-medio">{a.usuario ?? '—'}</span>
              <span>{ACCION_TXT[a.accion] ?? a.accion} <b>{a.campana_nombre ?? ''}</b></span>
              {a.item_id && <span className="text-texto-tenue">{a.item_id}{a.precio != null ? ` · ${usd(a.precio_antes)} → ${usd(a.precio)}` : ''}</span>}
              {a.resultado === 'error' && <span className="text-problema-texto">error: {a.detalle}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
