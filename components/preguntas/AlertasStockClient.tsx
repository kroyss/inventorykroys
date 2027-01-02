'use client'
import { useEffect, useRef, useState } from 'react'
import { PageHeader, Tabs, Cargando } from '@/components/ui'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { AbrirFicha } from './FichaPublicacion'
import CambiarStock from './CambiarStock'
import RepartirStock from './RepartirStock'
import VincularColores from '@/components/inventario/VincularColores'
import Link from '@/components/ui/Link'
import { BotonInfo, PanelInfo } from '@/components/ui/Info'
import { useAvisos } from '@/components/layout/Avisos'
import { useAlActualizar } from '@/lib/useAlActualizar'
import { abrirActualizar } from '@/lib/actualizarGrupos'

/** Botón chico de la columna de la derecha (18-11): una sola acción por fila. */
const CHIP = 'inline-flex items-center rounded-full px-2 py-0.5 font-medium ring-1 ring-inset transition'

interface Fila {
  item_id: string; variante_id: string; titulo: string; variante: string | null; disponible: number; estado: string
  permalink: string | null; imagen: string | null; agotada_desde: string | null; bajo_desde: string | null
  ultima_agotada_at: string | null; cuenta: string
  pausada_desde?: string | null   // migración 101: pausada a mano (con stock)
  sub_status?: string | null      // migración 111: motivo de ML (vacío = la pausó el vendedor)
  /** 09-12 (mig. 218, solo Colombia): en Full el stock lo maneja ML; no se ofrece cambiarlo. */
  en_full?: boolean
  caliente: boolean; descartada_at: string | null   // migración 087: en caliente (suma al aviso) / quitada a mano
  inventario?: number | null      // lo que hay en el inventario del producto vinculado (solo empresas con inventario; 28-10 en las 3 vistas)
  sugerido?: number | null        // 17-11, inventario al día: lo que sugiere Stock en ML para esta publicación (mismo reparto)
  en_otras?: string | null        // 17-11: está en 0 a propósito, lo que hay está en estas publicaciones
  /** 18-11: variante de una publicación vinculada ENTERA (no se sabe qué producto es): sin inventario ni sugerido. */
  entera_variantes?: boolean
  /** 18-11: en cuántas publicaciones (o variantes) está el producto; con más de una, «sugerido» solo del reparto. */
  n_pubs?: number | null
  /** 18-11: qué cantidades quedan sin envío gratis (hasta lo que mostrará ML, máx. 20). Solo con el inventario al día. */
  envio_cantidad?: { pierde: number[]; hasta: number; promo: boolean } | null
  /** 24-11 «Llegó mercancía»: en 0 o pausada y su producto recibió mercancía después (con Inventario). */
  llegada?: boolean; llego_at?: string | null; llego_ref?: string | null
}
export interface Datos {
  filas: Fila[]; contadores: { agotadas: number; bajas: number; pausadas: number }; umbral: number
  revision: { desde: string | null; hasta: string | null; cuentas: number }; esAdmin: boolean; puedeStock: boolean
  /** 17-11 «Mi inventario está al día» (lib/inventarioAlDia.ts): avisa si pones en ML más de lo que hay. */
  alDia?: boolean
  /** 20-11: puede abrir «Vincular por color» en el panel (si no, el enlace a Stock vs inventario). */
  puedeVincular?: boolean
}
type Vista = 'agotadas' | 'bajas' | 'pausadas'

const hace = (s: string | null) => {
  if (!s) return '—'
  const h = (Date.now() - new Date(s).getTime()) / 3_600_000
  if (h < 1) return `hace ${Math.max(1, Math.round(h * 60))} min`   // 18-11 (el dueño): corto, sin «menos de»
  if (h < 24) return `hace ${Math.floor(h)} h`
  const d = Math.floor(h / 24)
  return `hace ${d} día${d === 1 ? '' : 's'}`
}

/** Automatizaciones → Stock: publicaciones (y variantes) de MercadoLibre vendidas en 30 días, agotadas o por agotarse. */
export default function AlertasStockClient({ inicial = null, conInventario = false, vistaInicial = 'agotadas' }: { inicial?: Datos | null; conInventario?: boolean; vistaInicial?: Vista }) {   // 12-11: Agotadas ya vino en el HTML
  const [vista, setVista] = useState<Vista>(vistaInicial)
  const [datos, setDatos] = useState<Datos | null>(inicial)
  const [datosDe, setDatosDe] = useState<Vista | null>(inicial ? vistaInicial : null)   // de qué pestaña son los datos cargados
  const [buscar, setBuscar] = useState('')
  const [umbral, setUmbral] = useState(inicial ? String(inicial.umbral) : '')
  const [guardandoUmbral, setGuardandoUmbral] = useState(false)
  const [editandoUmbral, setEditandoUmbral] = useState(false)
  const [verInfo, setVerInfo] = useState(false)
  const [vez, setVez] = useState(0)
  // Reponer desde aquí (admin): nuevo stock por fila (clave item:variante); solo las marcadas se envían.
  const confirm = useConfirm()
  const { vende_de_mas: vendeDeMas } = useAvisos()   // 16-11: solo cuenta en empresas con inventario
  const [nuevo, setNuevo] = useState<Record<string, string>>({})
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set())
  const [enviando, setEnviando] = useState(false)
  const [resultado, setResultado] = useState<Record<string, { ok: boolean; error?: string }>>({})
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null)
  const clave = (f: Fila) => `${f.item_id}:${f.variante_id}`
  const [verOlvido, setVerOlvido] = useState(false)
  const [verLlegadas, setVerLlegadas] = useState(false)   // 24-11: «Llegó mercancía» empieza cerrado
  const [quitando, setQuitando] = useState<string | null>(null)
  // "No hay, quitar" / "Volver a avisar": se mueve al instante y se recarga detrás.
  const descartar = async (f: Fila, quitar: boolean) => {
    setQuitando(clave(f))
    try {
      const r = await fetch('/api/alertas-stock/descartar', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id: f.item_id, variante_id: f.variante_id, quitar }) })
      if (r.ok) setDatos(d => d && { ...d,
        filas: d.filas.map(x => clave(x) === clave(f) ? { ...x, caliente: !quitar, descartada_at: quitar ? new Date().toISOString() : null } : x),
        contadores: { ...d.contadores, [vista]: Math.max(0, d.contadores[vista] + (quitar ? -1 : 1)) } })
    } finally { setQuitando(null); setVez(n => n + 1) }
  }
  // 24-11 «Llegó mercancía · Ahora no»: sale del grupo hasta la próxima entrada de mercancía de ese producto.
  const ahoraNo = async (f: Fila) => {
    setQuitando(clave(f))
    try {
      const r = await fetch('/api/alertas-stock/descartar', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id: f.item_id, variante_id: f.variante_id, quitar: false, ahora_no: true }) })
      if (r.ok) setDatos(d => d && { ...d, filas: d.filas.filter(x => clave(x) !== clave(f)) })
    } finally { setQuitando(null); setVez(n => n + 1) }
  }

  const saltarPrimera = useRef(!!inicial)
  useEffect(() => {
    if (saltarPrimera.current) { saltarPrimera.current = false; return }
    let vivo = true
    fetch(`/api/alertas-stock?vista=${vista}`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then((d: Datos | null) => { if (vivo && d) { setDatos(d); setDatosDe(vista); setUmbral(u => u || String(d.umbral)) } })
      .catch(() => {})
    return () => { vivo = false }
  }, [vista, vez])

  // 18-11: «Revisar ahora» pasó a la central de actualización (botón de arriba): al terminar, se relee la lista.
  useAlActualizar(['publicaciones'], () => setVez(n => n + 1))
  const guardarUmbral = async () => {
    const n = parseInt(umbral, 10)
    if (!(n >= 1 && n <= 100)) return
    setGuardandoUmbral(true)
    try {
      await fetch('/api/alertas-stock', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ umbral: n }) })
      // Se ve al instante (la lista se recarga detrás).
      setDatos(d => d && { ...d, umbral: n })
      setVez(x => x + 1)
      setEditandoUmbral(false)
    } finally { setGuardandoUmbral(false) }
  }

  // 17-11: solo con el inventario al día y publicación vinculada (inventario != null); sin inventario no avisa nada.
  const pasaInventario = (f: Fila) => !!datos?.alDia && f.inventario != null && (nuevo[clave(f)] ?? '') !== ''
    && parseInt(nuevo[clave(f)], 10) > Math.max(0, f.inventario)
  const escribir = (f: Fila, v: string) => {
    const limpio = v.replace(/\D/g, '').slice(0, 5)
    setNuevo(n => ({ ...n, [clave(f)]: limpio }))
    setMarcadas(m => { const x = new Set(m); if (limpio !== '') x.add(clave(f)); else x.delete(clave(f)); return x })
  }
  const alternar = (f: Fila) => setMarcadas(m => { const x = new Set(m); if (x.has(clave(f))) x.delete(clave(f)); else x.add(clave(f)); return x })

  const enviar = async () => {
    const lista = (datos?.filas ?? []).filter(f => marcadas.has(clave(f)) && (nuevo[clave(f)] ?? '') !== '')
    if (!lista.length) return
    const cuentas = [...new Set(lista.map(f => f.cuenta))].join(', ')
    const mas = lista.filter(f => pasaInventario(f))
    if (!await confirm(mas.length ? { title: 'Más de lo que tienes en inventario', danger: true,
      message: `${mas.slice(0, 5).map(f => `${f.titulo}${f.variante ? ` (${f.variante})` : ''} · ${f.cuenta}: pones ${nuevo[clave(f)]}, tienes ${f.inventario}`).join('\n')}${mas.length > 5 ? `\n… y ${mas.length - 5} más` : ''}\n\nSi se vende de más no vas a poder cumplir.`,
      confirmText: 'Actualizar igual' } : { title: 'Actualizar stock en MercadoLibre',
      message: `Vas a cambiar la cantidad disponible de ${lista.length} publicación${lista.length === 1 ? '' : 'es'} en ${cuentas}. Solo cambia la cantidad, nada más.`,
      confirmText: 'Actualizar' })) return
    setEnviando(true); setAviso(null)
    try {
      const r = await fetch('/api/alertas-stock/actualizar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cambios: lista.map(f => ({ item_id: f.item_id, variante_id: f.variante_id, cantidad: parseInt(nuevo[clave(f)], 10) })) }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setAviso({ ok: false, texto: d.error ?? 'No se pudo actualizar' }); return }
      const res: Record<string, { ok: boolean; error?: string }> = {}
      for (const x of d.resultado as { item_id: string; variante_id: string; ok: boolean; error?: string }[]) res[`${x.item_id}:${x.variante_id}`] = x
      setResultado(res)
      const bien = Object.values(res).filter(x => x.ok).length, mal = Object.values(res).length - bien
      setAviso({ ok: mal === 0, texto: `${bien} actualizada${bien === 1 ? '' : 's'} en MercadoLibre${mal ? ` · ${mal} con error (mira cada fila)` : ''}.` })
      setMarcadas(m => { const x = new Set(m); for (const [k, v] of Object.entries(res)) if (v.ok) x.delete(k); return x })
      setNuevo(n => { const x = { ...n }; for (const [k, v] of Object.entries(res)) if (v.ok) delete x[k]; return x })
      setVez(n => n + 1)
    } finally { setEnviando(false) }
  }
  const cuantas = (datos?.filas ?? []).filter(f => marcadas.has(clave(f)) && (nuevo[clave(f)] ?? '') !== '').length

  // Pausadas (21-10): reactivar desde aquí (una o varias, de a 10) y "✎" para cambiar el stock en la ventana
  // única (CambiarStock). Las que ML frenó (en revisión, infracción…) no se ofrecen: hay que verlas en ML.
  const frenadaPorML = (f: Fila) => /under_review|forbidden|suspended|waiting_for_patch|freezed|banned/.test(f.sub_status ?? '')
  const [selP, setSelP] = useState<Set<string>>(new Set())
  const [reactivando, setReactivando] = useState<{ hechas: number; total: number } | null>(null)
  const [stockDe, setStockDe] = useState<Fila | null>(null)
  // 20-11 (el dueño): «Repartir» abre el panel a la derecha (RepartirStock) en vez de llevar a Stock vs inventario.
  const [repartirDe, setRepartirDe] = useState<Fila | null>(null)
  // 20-11: «Vincular por color» abre el panel (VincularColores) sin ir a Stock vs inventario.
  const [coloresDe, setColoresDe] = useState<Fila | null>(null)
  const alternarP = (f: Fila) => setSelP(m => { const x = new Set(m); if (x.has(clave(f))) x.delete(clave(f)); else x.add(clave(f)); return x })
  const reactivar = async (lista: Fila[]) => {
    if (!lista.length) return
    const cuentas = [...new Set(lista.map(f => f.cuenta))].join(', ')
    if (!await confirm({ title: lista.length === 1 ? 'Reactivar en MercadoLibre' : `Reactivar ${lista.length} publicaciones`,
      message: lista.length === 1 ? `«${lista[0].titulo}» en ${lista[0].cuenta} vuelve a estar a la venta con ${lista[0].disponible} u.`
        : `Vuelven a estar a la venta en ${cuentas}, con el stock que tiene cada una.`,
      confirmText: 'Reactivar' })) return
    setAviso(null)
    const res: Record<string, { ok: boolean; error?: string }> = {}
    setReactivando({ hechas: 0, total: lista.length })
    try {
      for (let i = 0; i < lista.length; i += 10) {
        const lote = lista.slice(i, i + 10)
        const r = await fetch('/api/stock-ml', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cambios: lote.map(f => ({ item_id: f.item_id, variante_id: null, cantidad: null })), reactivar: true, origen: 'pausadas' }) })
        const d = await r.json().catch(() => ({}))
        if (!r.ok) { setAviso({ ok: false, texto: d.error ?? 'No se pudo reactivar' }); break }
        for (const x of d.resultados as { item_id: string; ok: boolean; error?: string }[]) {
          const f = lote.find(y => y.item_id === x.item_id)
          if (f) res[clave(f)] = x
        }
        setReactivando({ hechas: Math.min(i + 10, lista.length), total: lista.length })
      }
    } finally { setReactivando(null) }
    setResultado(r => ({ ...r, ...res }))
    const bien = Object.values(res).filter(x => x.ok).length, mal = Object.values(res).length - bien
    if (Object.keys(res).length) setAviso({ ok: mal === 0, texto: `${bien} reactivada${bien === 1 ? '' : 's'} en MercadoLibre${mal ? ` · ${mal} no se pudo (mira cada fila)` : ''}.` })
    // Las que quedaron activas salen de la lista al momento; el resto se recarga detrás.
    setDatos(d => d && { ...d, filas: d.filas.filter(f => !res[clave(f)]?.ok), contadores: { ...d.contadores, pausadas: Math.max(0, d.contadores.pausadas - bien) } })
    setSelP(new Set())
    setVez(n => n + 1)
  }

  const q = buscar.trim().toLowerCase()
  const filas = (datos?.filas ?? []).filter(f => !q || `${f.titulo} ${f.variante ?? ''} ${f.item_id} ${f.cuenta}`.toLowerCase().includes(q))
  // 24-11: «Llegó mercancía» va primero, aparte (aunque se hubiera quitado con «No hay» o «Quitar»).
  const llegadas = vista === 'bajas' ? [] : filas.filter(f => f.llegada)
  const calientes = filas.filter(f => f.caliente && !llegadas.includes(f))
  const olvido = filas.filter(f => !f.caliente && !llegadas.includes(f))


  // "Color: Azul 2 Rayas · Talla: M" → "Azul 2 Rayas · M" (como lo muestra la ficha).
  const soloValores = (v: string) => v.split(' · ').map(p => p.replace(/^[^:]+:\s*/, '')).join(' · ')
  const marca = (f: Fila) => f.variante && Number(f.variante_id) > 0 && vista !== 'pausadas'
    ? { id: f.variante_id, texto: vista === 'agotadas' ? 'Esta se agotó' : 'Quedan pocas', tono: 'rojo' as const } : null
  const reciente = (f: Fila) => {
    if (vista === 'pausadas') return true   // pausadas: "Volver a la lista" siempre (no vencen a los 7 días)
    const d = vista === 'agotadas' ? f.agotada_desde : f.bajo_desde
    return !!d && Date.now() - new Date(d).getTime() < 7 * 86_400_000
  }
  // Pausada por ML al quedar en 0 (con stock en el inventario): no se reactiva sin poner stock, solo con ✎.
  const sinStockML = (f: Fila) => vista === 'pausadas' && f.estado === 'paused' && f.disponible <= 0
  const fila = (f: Fila) => (
    // Celular: dos líneas (arriba foto, título y estado; abajo casilla, stock nuevo y botón); antes todo en una
    // línea y el estado se salía del margen. Desde sm: una sola línea en el orden del código (sm:order-none).
    <li key={`${f.item_id}-${f.variante_id}`} className="px-4 py-2.5 flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2">
      {datos?.puedeStock && vista === 'pausadas' && (
        <input type="checkbox" checked={selP.has(clave(f))} onChange={() => alternarP(f)} disabled={frenadaPorML(f) || sinStockML(f) || !!f.en_full}
          title={f.en_full ? 'Está en Full: la maneja MercadoLibre' : frenadaPorML(f) ? 'MercadoLibre la frenó: revísala en MercadoLibre' : sinStockML(f) ? 'Tiene 0 en ML: ponle stock con ✎' : 'Marcar para reactivar'}
          className="order-5 sm:order-none w-4 h-4 accent-principal shrink-0" />
      )}
      {datos?.puedeStock && vista !== 'pausadas' && (
        <input type="checkbox" checked={marcadas.has(clave(f))} onChange={() => alternar(f)} disabled={(nuevo[clave(f)] ?? '') === ''}
          title={(nuevo[clave(f)] ?? '') === '' ? 'Escribe primero el stock nuevo' : 'Incluir en la actualización'}
          className="order-5 sm:order-none w-4 h-4 accent-principal shrink-0" />
      )}
      {f.imagen
        ? <AbrirFicha item={f.item_id} marcar={marca(f)} className="order-1 sm:order-none w-11 h-11 shrink-0 overflow-hidden rounded bg-relleno ring-1 ring-transparent hover:ring-linea-fuerte">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f.imagen.replace(/^http:/, 'https:')} alt="" loading="lazy" decoding="async" width={44} height={44} className="h-full w-full object-cover" />
          </AbrirFicha>
        : <span className="order-1 sm:order-none w-11 h-11 rounded bg-relleno shrink-0" />}
      <div className="order-2 sm:order-none min-w-0 flex-1 basis-0 sm:basis-auto">
        <p className="text-sm text-texto-fuerte truncate">
          {/* Abre la ficha de la publicación encima (como en Preguntas y Mensajes); desde ahí, a ML. */}
          <AbrirFicha item={f.item_id} marcar={marca(f)} className="max-w-full truncate align-bottom hover:underline underline-offset-2">{f.titulo}</AbrirFicha>
        </p>
        {/* La variante completa, en su línea (17-10: "Color: Az…" cortado no decía cuál se agotó). */}
        {f.variante && vista !== 'pausadas' && (
          <p className={`text-xs font-semibold ${vista === 'agotadas' ? 'text-problema-texto' : 'text-atencion-texto'}`}>
            {vista === 'agotadas' ? 'Se agotó: ' : 'Quedan pocas: '}{soloValores(f.variante)}
          </p>
        )}
        <p className="text-xs text-texto-tenue truncate">
          {f.cuenta} · {f.item_id}
          {f.estado === 'paused' && <span className="text-atencion-texto"> · pausada por ML{sinStockML(f) ? ' al quedar en 0' : ''}</span>}
          {f.en_full && <span className="ml-1.5 inline-block rounded-full bg-especial-fondo px-1.5 py-px text-[11px] font-medium text-especial-texto-medio ring-1 ring-inset ring-especial-linea align-middle"
            title="El stock de Full lo maneja MercadoLibre (cambia cuando envías mercancía a Full). Lo que escribes aquí es el stock de tu depósito.">📦 En Full</span>}
          {vista === 'pausadas' && frenadaPorML(f) && <span className="text-problema-texto-suave"> · MercadoLibre la frenó (en revisión): revísala en ML</span>}
        </p>
        {resultado[clave(f)] && !resultado[clave(f)].ok && <p className="text-xs text-problema-texto-suave">{resultado[clave(f)].error}</p>}
      </div>
      {/* 12-12: en Full se cambia el stock de TU DEPÓSITO (stock distribuido); el de Full lo maneja ML. */}
      {datos?.puedeStock && vista !== 'pausadas' && (
        <input inputMode="numeric" value={nuevo[clave(f)] ?? ''} onChange={e => escribir(f, e.target.value)} placeholder={f.en_full ? 'Depósito' : 'Nuevo'}
          aria-label={f.en_full ? `Stock de tu depósito de ${f.titulo}` : `Stock nuevo de ${f.titulo}`}
          title={f.en_full ? 'Stock de tu depósito (el de Full lo maneja MercadoLibre)' : pasaInventario(f) ? `Más de lo que tienes en inventario (${f.inventario})` : undefined}
          className={`order-6 sm:order-none w-20 border rounded-lg px-2 py-1 text-sm text-right num shrink-0 ${pasaInventario(f) ? 'border-atencion-linea-fuerte bg-atencion-fondo' : 'border-linea-control'}`} />
      )}
      {/* "Volver a avisar" solo si la quitaron a mano y todavía está dentro de los 7 días (si no, ya es vieja). */}
      {/* Columna de ancho fijo (con o sin botón) para que el stock y el estado queden alineados. */}
      <div className={`order-7 sm:order-none ml-auto sm:ml-0 shrink-0 flex items-center justify-end gap-1.5 ${vista === 'pausadas' && datos?.puedeStock ? 'sm:w-64' : 'sm:w-32'}`}>
        {vista === 'pausadas' && datos?.puedeStock && !frenadaPorML(f) && <>
          <button type="button" onClick={() => setStockDe(f)} title="Cambiar el stock (y reactivar) en MercadoLibre" aria-label="Cambiar stock"
            className={`inline-flex items-center rounded-full border px-2 py-1 text-xs ${sinStockML(f) ? 'border-bien-linea-media font-medium text-bien-texto hover:bg-bien-fondo' : 'border-linea-control text-texto-suave hover:border-linea-intensa'}`}>
            ✎{sinStockML(f) && ' Poner stock'}</button>
          {!sinStockML(f) && <button type="button" onClick={() => reactivar([f])} disabled={!!reactivando}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-bien-linea-media px-2.5 py-1 text-xs font-medium text-bien-texto hover:bg-bien-fondo disabled:opacity-40">
            ▶ Reactivar
          </button>}
        </>}
        {f.llegada && vista !== 'bajas' && <button type="button" onClick={() => ahoraNo(f)} disabled={quitando === clave(f)}
          title="Sale de «Llegó mercancía» hasta que vuelva a entrar mercancía de este producto"
          className="inline-flex items-center whitespace-nowrap rounded-full border border-linea-control px-2.5 py-1 text-xs font-medium text-texto-suave hover:border-linea-intensa disabled:opacity-40">Ahora no</button>}
        {!(f.llegada && vista !== 'bajas') && (f.caliente || (f.descartada_at && reciente(f))) && <button type="button" onClick={() => descartar(f, f.caliente)} disabled={quitando === clave(f)}
          title={vista === 'pausadas' ? (f.caliente ? 'Ya la revisaste: sale de la lista (vuelve si la reactivas y la pausas de nuevo)' : 'Vuelve a la lista')
            : f.caliente ? 'No hay para reponer: deja de avisar hasta que lo repongas y vuelva a agotarse' : 'Vuelve a contar en el aviso'}
          className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-40 ${
            f.caliente ? 'border-linea-control text-texto-suave hover:border-problema-linea-media hover:bg-problema-fondo hover:text-problema-texto'
                       : 'border-linea-control text-texto-suave hover:border-bien-linea-media hover:bg-bien-fondo hover:text-bien-texto'}`}>
          {f.caliente
            ? <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            : <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>}
          {vista === 'pausadas' ? (f.caliente ? 'Quitar' : 'Volver') : f.caliente ? 'No hay, quitar' : 'Volver a avisar'}
        </button>}
      </div>
      <div className="order-3 sm:order-none sm:w-44 text-right shrink-0">
        <p className={`text-sm font-semibold num ${vista === 'pausadas' ? 'text-atencion-texto' : f.disponible <= 0 ? 'text-problema-texto-suave' : f.disponible < (datos?.umbral ?? 3) ? 'text-atencion-texto-suave' : 'text-bien-texto'}`}>
          {vista === 'pausadas' ? `⏸ Pausada · ${f.disponible} u.` : f.disponible <= 0 ? 'Agotada' : `${f.disponible} u.`}
        </p>
        {/* 18-11 (el dueño: «una visión rápida, sin tanto texto»): UNA sola línea, siempre con lo que hay en el inventario;
            «poner X» solo si conviene subir el stock en ML (X = el sugerido de Stock vs inventario si reparte entre
            publicaciones; si no, lo del inventario). Si va en 0 a propósito, dice en qué otra publicación está. */}
        {/* 18-11 (el dueño: «se ven forzados»): UNA línea que siempre empieza igual, «Tienes N», y como mucho UNA acción
            (botón chico); el detalle va al pasar el cursor. Casos: Poner X (sugerido del reparto, o el inventario si está
            en una sola publicación) · Repartir → (varias publicaciones y sin reparto) · en otra publicación · Sin
            inventario · Vincular por color → (variante de una publicación vinculada entera: no se sabe qué producto es). */}
        {f.entera_variantes ? (
          <p className="text-[11px] whitespace-nowrap">
            {datos?.puedeVincular ? (
              <button type="button" onClick={() => setColoresDe(f)}
                title="La publicación está vinculada entera y tiene colores: no se sabe qué producto es cada uno. Elige el producto de cada color sin salir de aquí"
                className={`${CHIP} bg-atencion-fondo text-atencion-texto-medio ring-atencion-linea hover:bg-atencion-fondo-fuerte`}>Vincular por color →</button>
            ) : <Link href={`/inventario/stock-ml?buscar=${encodeURIComponent(f.item_id)}`}
              title="La publicación está vinculada entera y tiene variantes: no se sabe qué producto es esta variante. Ábrela en Stock vs inventario y usa «Vincular por color»"
              className={`${CHIP} bg-atencion-fondo text-atencion-texto-medio ring-atencion-linea hover:bg-atencion-fondo-fuerte`}>Vincular por color →</Link>}
          </p>
        ) : f.inventario != null && (() => {
          const conReparto = vista !== 'pausadas' && !!datos?.alDia && f.sugerido != null
          // Sin reparto y con el producto en varias publicaciones NO se sugiere todo el inventario.
          const varias = (f.n_pubs ?? 1) > 1
          const poner = vista === 'pausadas' ? null : conReparto ? f.sugerido! : varias ? null : f.inventario
          const puedePoner = poner != null && poner > f.disponible && !!datos?.puedeStock
          if (f.inventario <= 0) return <p className="text-[11px] whitespace-nowrap text-texto-apagado">Sin inventario</p>
          return (
            <p className="flex items-center justify-end gap-1.5 text-[11px] whitespace-nowrap text-texto-tenue">
              <span className="num">Tienes {f.inventario}</span>
              {puedePoner ? (
                <button type="button" onClick={() => escribir(f, String(poner))}
                  title={conReparto && poner! < f.inventario! ? `Lo que sugiere Stock vs inventario: reparte las ${f.inventario} u. entre tus publicaciones. Toca para ponerlo en MercadoLibre` : 'Toca para poner este número como stock en MercadoLibre'}
                  className={`${CHIP} bg-bien-fondo text-bien-texto ring-bien-linea hover:bg-bien-fondo-fuerte`}>Poner {poner}</button>
              ) : conReparto && f.sugerido === 0 && f.en_otras ? (
                <span title={`Va en 0 a propósito: lo que hay está en ${f.en_otras}`} className="text-texto-apagado">· en otra publicación</span>
              ) : !conReparto && varias && vista !== 'pausadas' && datos?.puedeStock ? (
                <button type="button" onClick={() => setRepartirDe(f)}
                  title={`Está en ${f.n_pubs} publicaciones: reparte lo que tienes entre todas sin salir de aquí`}
                  className={`${CHIP} bg-info-fondo text-info-texto ring-info-linea hover:bg-info-fondo-fuerte`}>Repartir →</button>
              ) : !conReparto && varias && vista !== 'pausadas' ? (
                <Link href={`/inventario/stock-ml?buscar=${encodeURIComponent(f.item_id)}`}
                  title={`Está en ${f.n_pubs} publicaciones: Stock vs inventario reparte lo que tienes entre todas`}
                  className={`${CHIP} bg-info-fondo text-info-texto ring-info-linea hover:bg-info-fondo-fuerte`}>Repartir →</Link>
              ) : null}
            </p>
          )
        })()}
        {pasaInventario(f) && <p className="text-[11px] font-semibold text-atencion-texto whitespace-nowrap">⚠ más de lo que tienes</p>}
        {/* 18-11 (el dueño: un cliente quería 10 bolsas): comprando varias pierde el envío gratis → aviso corto y el pack
            se arma en Stock vs inventario (con esa publicación ya buscada). No cambia lo sugerido. */}
        {vista !== 'pausadas' && f.envio_cantidad?.pierde.length ? (
          <p className="text-[11px] text-atencion-texto whitespace-nowrap" title={`Comprando ${f.envio_cantidad.pierde.join(', ')} u. queda sin envío gratis${f.envio_cantidad.promo ? ' (precio con la promo)' : ''}`}>
            ⚠ desde {f.envio_cantidad.pierde[0]} u. sin envío gratis ·{' '}
            <Link href={`/inventario/stock-ml?buscar=${encodeURIComponent(f.item_id)}`} className="font-medium text-info-texto underline hover:text-info-texto-fuerte">pack</Link>
          </p>
        ) : null}
        {f.llegada && vista !== 'bajas' && (
          <p className="text-[11px] font-medium text-bien-texto whitespace-nowrap" title={f.llego_ref ? `Entrada: ${f.llego_ref}` : undefined}>
            Llegó mercancía {hace(f.llego_at ?? null)}{f.llego_ref ? ` · ${f.llego_ref.length > 14 ? f.llego_ref.slice(0, 13) + '…' : f.llego_ref}` : ''}
          </p>
        )}
        <p className="text-[11px] text-texto-apagado whitespace-nowrap">
          {hace(vista === 'pausadas' ? f.pausada_desde ?? f.agotada_desde ?? null : vista === 'agotadas' ? f.agotada_desde : f.bajo_desde)}
        </p>
      </div>
      {/* Corte de línea solo en celular (con algo abajo que mostrar). */}
      {(datos?.puedeStock || f.caliente || f.llegada || (f.descartada_at && reciente(f))) && <div className="order-4 basis-full h-0 sm:hidden" />}
    </li>
  )

  return (
    <div className="space-y-4">
      {/* 18-11 (el dueño: «ocupa mucho espacio, mucha info regada»): dos filas. Lo fino va en la ⓘ (se toca, también en
          el celular); «revisado hace…» bajo el botón; el límite de «por agotarse» se cambia en su pestaña; las barras de
          acción aparecen solo cuando hay algo que mandar. */}
      <PageHeader
        title={<span className="inline-flex items-center gap-2">Stock
          <BotonInfo abierto={verInfo} onClick={() => setVerInfo(v => !v)} />
        </span>}
        subtitle="Lo vendido en 30 días que se agotó o se está agotando en MercadoLibre, por variante"
        actions={<>
          {/* 18-11 (el dueño): «revisado hace…» debajo del botón lo descuadraba; va a la izquierda, en la misma línea. */}
          <button type="button" onClick={abrirActualizar} title="Se revisa sola cada hora. Para revisar ya: ↻ Actualizar (arriba)"
            className="text-xs text-texto-apagado whitespace-nowrap hover:text-texto-medio hover:underline">{datos?.revision.hasta ? `revisado ${hace(datos.revision.hasta)}` : 'todavía no se revisó'}</button>
          {conInventario && <Link href="/inventario/stock-ml" className="btn-secondary text-sm whitespace-nowrap"
            title="Compara lo que muestra ML con tu inventario y arréglalo en un clic (Publicaciones → Stock vs inventario)">Comparar con inventario →</Link>}
        </>} />
      {verInfo && (
        <PanelInfo>
            <li>Solo lo que <b className="font-medium text-texto">vendiste en los últimos 30 días</b>: lo que conviene reponer.</li>
            <li>El aviso (y el numerito del menú) cuenta lo de los <b className="font-medium text-texto">últimos 7 días</b>; lo más viejo queda abajo, sin sumar.</li>
            <li>Se revisa sola cada hora; para revisar ya, toca <b className="font-medium text-texto">↻ Actualizar</b> arriba, junto a la campana (como mucho cada 10 minutos).</li>
            <li>El tiempo de cada una cuenta desde que el sistema la vio así (lo que ya estaba agotado al empezar, el 02/10, cuenta desde ese día).</li>
            {conInventario && <li><b className="font-medium text-texto">«⚠ desde N u. sin envío gratis»</b>: comprando varias el paquete pesa más y pierde el envío gratis; «pack» lo arma en Stock vs inventario.</li>}
            {conInventario && <li><b className="font-medium text-texto">«Repartir»</b>: el producto está en varias publicaciones; abre un panel a la derecha con cada una, cuánto tiene hoy en ML y lo que repartiste de tu inventario.</li>}
            {conInventario && <li>Aquí ves <b className="font-medium text-texto">lo que dice MercadoLibre</b>. Para compararlo con tu inventario: <Link href="/inventario/stock-ml" className="underline">Stock vs inventario</Link>.</li>}
        </PanelInfo>
      )}

      {vendeDeMas > 0 && (
        <Link href="/inventario/stock-ml" className="flex items-center justify-between gap-3 rounded-xl border border-linea border-l-4 border-l-problema-linea-fuerte bg-tarjeta px-4 py-2.5 text-sm text-texto-medio hover:bg-suave">
          <span><b className="text-texto-fuerte">{vendeDeMas} producto{vendeDeMas === 1 ? '' : 's'} en 0 sigue{vendeDeMas === 1 ? '' : 'n'} a la venta en MercadoLibre</b>: si alguien compra no vas a poder cumplir.</span>
          <span className="shrink-0 font-medium underline">Ver en Stock en ML →</span>
        </Link>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 max-w-full flex-wrap items-end gap-x-3 gap-y-2">
          <Tabs value={vista} onChange={setVista} items={[
            { value: 'agotadas', label: 'Agotadas', count: datos?.contadores.agotadas },
            { value: 'bajas', label: `Por agotarse (< ${datos?.umbral ?? 3})`, count: datos?.contadores.bajas },
            { value: 'pausadas', label: 'Pausadas', count: datos?.contadores.pausadas },
          ]} />
          {/* El límite se cambia donde se usa: solo en su pestaña (administrador). */}
          {datos?.esAdmin && vista === 'bajas' && (editandoUmbral ? (
            <span className="flex items-center gap-1.5 pb-1.5 text-xs text-texto-suave">
              menos de
              <input type="number" min={1} max={100} value={umbral} onChange={e => setUmbral(e.target.value)} autoFocus
                onKeyDown={e => { if (e.key === 'Enter') guardarUmbral(); if (e.key === 'Escape') { setUmbral(String(datos.umbral)); setEditandoUmbral(false) } }}
                className="w-14 rounded-lg border border-linea-control px-2 py-0.5 text-sm text-texto num" />
              u.
              <button type="button" onClick={guardarUmbral} disabled={guardandoUmbral || umbral === String(datos.umbral)}
                className="btn-primary px-2 py-0.5 text-xs disabled:opacity-40">{guardandoUmbral ? 'Guardando…' : 'Guardar'}</button>
              <button type="button" onClick={() => { setUmbral(String(datos.umbral)); setEditandoUmbral(false) }} className="underline">cancelar</button>
            </span>
          ) : (
            <button type="button" onClick={() => setEditandoUmbral(true)} title="Cambiar desde cuántas unidades es «por agotarse»"
              className="pb-2 text-xs text-texto-tenue underline-offset-2 hover:text-texto hover:underline">✎ cambiar límite</button>
          ))}
        </div>
        <input type="search" value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar publicación, variante o cuenta…"
          className="w-full sm:w-72 border border-linea-control rounded-lg px-3 py-1.5 text-sm" />
      </div>

      {coloresDe && (
        <VincularColores item={coloresDe.item_id} foco={coloresDe.variante_id} imagen={coloresDe.imagen} conStock={!!datos?.puedeStock}
          onCerrar={() => setColoresDe(null)} onHecho={() => setVez(n => n + 1)} />
      )}

      {repartirDe && (
        <RepartirStock item={repartirDe.item_id} variante={repartirDe.variante_id} onCerrar={() => setRepartirDe(null)}
          onGuardado={() => setVez(n => n + 1)} />
      )}

      {stockDe && (
        <CambiarStock item={stockDe.item_id} origen="pausadas" onCerrar={() => setStockDe(null)}
          onGuardado={res => {
            if (res.some(r => r.item_id === stockDe.item_id && r.estado === 'active')) {
              setDatos(d => d && { ...d, filas: d.filas.filter(x => x.item_id !== stockDe.item_id) })
            }
            setVez(n => n + 1)
          }} />
      )}

      {/* 20-11: sin el inventario «al día» no hay reparto sugerido y las de varias publicaciones dicen «Repartir»; marcándolo
          pasan a «Poner X» (un clic). Aviso corto, solo si hay alguna así. */}
      {conInventario && datos && datosDe === vista && !datos.alDia && vista !== 'pausadas'
        && calientes.some(f => (f.n_pubs ?? 1) > 1 && (f.inventario ?? 0) > 0 && !f.entera_variantes) && (
        <p className="rounded-xl border border-info-linea bg-info-fondo px-4 py-2.5 text-sm text-info-texto-fuerte">
          Marca tu inventario «al día» en <Link href="/inventario/stock-ml" className="font-medium underline">Stock vs inventario</Link> y
          te digo cuánto poner en cada publicación (un clic en vez de «Repartir»).
        </p>
      )}

      {/* 24-11 «Llegó mercancía»: en 0 o pausadas cuyo producto recibió mercancía; arriba de todo. */}
      {datos && datosDe === vista && llegadas.length > 0 && (
        <section className="rounded-xl border border-bien-linea bg-tarjeta shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl px-4 py-2.5 text-sm text-bien-texto-fuerte">
            <button type="button" onClick={() => setVerLlegadas(v => !v)} aria-expanded={verLlegadas}
              className="flex min-w-0 flex-1 items-center gap-2 text-left">
              <span className="text-bien-texto-suave" aria-hidden>{verLlegadas ? '▾' : '▸'}</span>
              <span><b>Llegó mercancía · {llegadas.length}</b> {vista === 'pausadas' ? 'pausada' : 'en 0'}{llegadas.length === 1 ? '' : 's'} en
                MercadoLibre que ya tiene{llegadas.length === 1 ? '' : 'n'} inventario</span>
            </button>
            <Link href="/publicaciones?aviso=activar" className="shrink-0 text-xs font-medium text-bien-texto underline-offset-2 hover:underline"
              title="Mis publicaciones con el filtro «Para activar»: cada variante y cada cuenta como está en ML">Ver en Mis publicaciones →</Link>
          </div>
          {verLlegadas && <ul className="divide-y divide-linea-suave border-t border-bien-linea-suave">{llegadas.map(fila)}</ul>}
        </section>
      )}

      {/* Al cambiar de pestaña no se muestra la lista anterior mientras llega la nueva. */}
      {!datos || datosDe !== vista ? <Cargando /> : calientes.length === 0 ? (
        <p className="text-sm text-texto-tenue bg-tarjeta rounded-xl border border-linea p-6 text-center">
          {vista === 'pausadas' ? 'No hay publicaciones pausadas a mano pendientes. 👌'
            : vista === 'agotadas' ? 'Nada nuevo agotado en los últimos 7 días. Todo al día. 👌' : 'Nada nuevo por agotarse en los últimos 7 días.'}
        </p>
      ) : (
        <ul className="bg-tarjeta rounded-xl border border-linea shadow-sm divide-y divide-linea-suave">
          {calientes.map(fila)}
        </ul>
      )}

      {/* Con más de 7 días sin reponer, o quitadas con "No hay, quitar": se ven, pero no suman al aviso. */}
      {datos && datosDe === vista && olvido.length > 0 && (
        <div className="rounded-xl border border-linea bg-tarjeta shadow-sm">
          <button type="button" onClick={() => setVerOlvido(v => !v)}
            className="w-full flex items-center justify-between gap-2 px-4 py-2.5 text-left text-sm text-texto-suave hover:bg-suave rounded-xl">
            <span>{vista === 'pausadas'
              ? <><b className="text-texto">Pausadas ya revisadas</b> (quitadas de la lista) · {olvido.length}. Siguen pausadas en MercadoLibre.</>
              : <><b className="text-texto">{vista === 'agotadas' ? 'Agotadas' : 'Por agotarse'} con más de 7 días</b> sin reponer o quitadas a mano · {olvido.length}. No suman al aviso.</>}</span>
            <span className="text-texto-apagado">{verOlvido ? '▴' : '▾'}</span>
          </button>
          {verOlvido && <ul className="divide-y divide-linea-suave border-t border-linea-suave">{olvido.map(fila)}</ul>}
        </div>
      )}
      {/* Barra de acción (18-11): aparece solo cuando hay algo que mandar o un resultado que mostrar; queda fija abajo. */}
      {datos?.puedeStock && vista !== 'pausadas' && (cuantas > 0 || enviando || aviso) && (
        <div className="sticky bottom-20 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-linea bg-tarjeta px-4 py-2.5 shadow-lg md:bottom-4">
          <p className="text-sm text-texto-suave">
            {aviso && !cuantas ? <span className={aviso.ok ? 'text-bien-texto' : 'text-problema-texto-suave'}>{aviso.ok ? '✓ ' : ''}{aviso.texto}</span>
              : <><b className="text-texto-fuerte tabular-nums">{cuantas}</b> cambio{cuantas === 1 ? '' : 's'} de stock para MercadoLibre</>}
          </p>
          <div className="flex items-center gap-2">
            {aviso && !cuantas && <button type="button" onClick={() => setAviso(null)} className="text-xs text-texto-tenue underline">Ocultar</button>}
            {cuantas > 0 && <button onClick={enviar} disabled={enviando} className="btn-primary text-sm disabled:opacity-40">
              {enviando ? 'Actualizando…' : `Actualizar en MercadoLibre (${cuantas})`}</button>}
          </div>
        </div>
      )}
      {datos?.puedeStock && vista === 'pausadas' && (selP.size > 0 || reactivando || aviso) && (
        <div className="sticky bottom-20 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-linea bg-tarjeta px-4 py-2.5 shadow-lg md:bottom-4">
          <p className="text-sm text-texto-suave">
            {reactivando ? `Reactivando ${reactivando.hechas} de ${reactivando.total}… no cierres esta pantalla.`
              : aviso && !selP.size ? <span className={aviso.ok ? 'text-bien-texto' : 'text-problema-texto-suave'}>{aviso.ok ? '✓ ' : ''}{aviso.texto}</span>
              : <><b className="text-texto-fuerte tabular-nums">{selP.size}</b> marcada{selP.size === 1 ? '' : 's'} para volver a la venta</>}
          </p>
          <div className="flex items-center gap-2">
            {aviso && !selP.size && !reactivando && <button type="button" onClick={() => setAviso(null)} className="text-xs text-texto-tenue underline">Ocultar</button>}
            {selP.size > 0 && <button onClick={() => reactivar((datos?.filas ?? []).filter(f => selP.has(clave(f))))} disabled={!!reactivando}
              className="btn-primary text-sm disabled:opacity-40">
              {reactivando ? 'Reactivando…' : `Reactivar en MercadoLibre (${selP.size})`}</button>}
          </div>
        </div>
      )}
    </div>
  )
}
