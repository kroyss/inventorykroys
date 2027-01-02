'use client'
import { AvisoEnEspera, BotonEnEspera, PanelEnEspera, useEnEspera, type Apartado } from '@/components/despachos/EnEspera'
import { PanelRetiros } from '@/components/despachos/Retiros'
import PrimeraJornada from '@/components/despachos/PrimeraJornada'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { usePrimera } from '@/lib/primera'
import Link from '@/components/ui/Link'
import { EmptyState } from '@/components/ui'
import { EncabezadoInfo } from '@/components/ui/Info'
import { Nuevo } from '@/components/ui/Nuevo'
import { IconoLista } from '@/components/despachos/PasarLista'
import { useAvisos } from '@/components/layout/Avisos'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { BotonManifiestos, manifiestosDe, type TransportistaManifiesto } from '@/components/despachos/Manifiestos'

// ── Tipos de la API ─────────────────────────────────────────────────────────
type Estado =
  | 'OK' | 'REIMPRESION' | 'ERROR_PDF' | 'NO_ETIQUETA' | 'SIN_VENTA'
  | 'ESTADO' | 'SIN_PRODUCTOS' | 'DUPLICADA' | 'YA_IMPRESA' | 'PAGO'

interface Etiqueta {
  id: number
  original_name: string
  carrier: 'ZOOM' | 'TEALCA' | 'AGENCIA'
  agencia?: string | null   // «Otra agencia» (29-11): MRW, DOMESA…
  venta: string | null
  guia: string | null
  remitente: string | null
  destinatario: string | null
  incluida: boolean
  apartado?: 'espera' | 'cancelado' | 'enviada' | null   // en "En espera" (mig. 107)
  sale_status: string | null
  sale_notes: string | null
  customer_name?: string | null
  comprador_nombre?: string | null   // sin inventario: nombre real (customer_name es el apodo de ML)
  // Sin inventario: nota de la venta en ML y la escrita aquí (manda si no es null; '' = sin nota)
  nota_ml?: string | null
  nota_despacho?: string | null
  items: { product_name: string; quantity: number; notes: string | null }[]
  // Pagos MercadoEnvíos (solo la empresa de la plataforma): pago traído del portal
  pago?: { verificacion: 'pendiente' | 'valido' | 'invalido'; forzado_por: string | null } | null
  /** Con las ventas de ML: si la venta está registrada en Ventas (22-11: con inventario, si no, no se descontó del stock). */
  registrada?: boolean
  reimprimir?: boolean        // 12-11: «Reimprimir igual» pedido (la guía ya salió en otro lote)
  impresa?: boolean
  estado: Estado
  detalle: string | null
}
interface LoteDetalle {
  id: number
  status: string
  created_at: string
  created_by: string | null
  imprimibles: number
  etiquetas: Etiqueta[]
}
interface LoteGenerado { id: number; generated_at: string; label_count: number; page_count: number; generated_by: string | null
  ya_impreso: boolean; apartados: number
  apartados_det?: { venta: string | null; tipo: 'espera' | 'cancelado' | 'enviada'; quien: string | null }[] }   // ya_impreso: "Sale en el próximo manifiesto" de un apartado de otra jornada (sin PDF)
interface Overview {
  jornada: { id: number; opened_at: string; opened_by: string | null; lotes: LoteGenerado[]; total_envios: number
    /** 18-12 (mig. 229): «Pasar lista»: paquetes que salen hoy, empacados y con falta. */
    lista?: { total: number; ok: number; falta: number } } | null
  pendientes: { id: number; created_at: string; created_by: string | null; etiquetas: number }[]
  cerradas: {
    id: number; opened_at: string; closed_at: string; total_envios: number; lotes: number
    tiene_manifiesto: boolean; tiene_manifiesto_tealca: boolean; manifiestos_agencias?: string[]
    closed_by: string | null; bot_csv_at: string | null; reimpresiones: number
    a_reportar: number; enviados: number; sin_chat: number; con_problema: number; por_csv: number; tealca_sin_guia: number
  }[]
}
interface Falla { etiqueta_id: number; original_name: string; venta: string | null; detalle: string }

const IMPRIMIBLE: Record<Estado, boolean> = {
  OK: true, REIMPRESION: true, ERROR_PDF: false, NO_ETIQUETA: false, SIN_VENTA: false,
  ESTADO: false, SIN_PRODUCTOS: false, DUPLICADA: false, YA_IMPRESA: false, PAGO: false,
}
const ESTADO_UI: Record<Estado, { label: string; cls: string }> = {
  OK:            { label: 'Lista',            cls: 'bg-listo-fondo-fuerte text-listo-texto-medio' },
  REIMPRESION:   { label: 'Reimpresión',      cls: 'bg-atencion-fondo-fuerte text-atencion-texto-medio' },
  ERROR_PDF:     { label: 'PDF dañado',       cls: 'bg-problema-fondo-fuerte text-problema-texto-medio' },
  NO_ETIQUETA:   { label: 'No es etiqueta',   cls: 'bg-problema-fondo-fuerte text-problema-texto-medio' },
  SIN_VENTA:     { label: 'Venta no cargada', cls: 'bg-problema-fondo-fuerte text-problema-texto-medio' },
  ESTADO:        { label: 'Venta sin procesar', cls: 'bg-problema-fondo-fuerte text-problema-texto-medio' },
  SIN_PRODUCTOS: { label: 'Sin productos',    cls: 'bg-problema-fondo-fuerte text-problema-texto-medio' },
  DUPLICADA:     { label: 'Duplicada',        cls: 'bg-problema-fondo-fuerte text-problema-texto-medio' },
  YA_IMPRESA:    { label: 'Ya impresa',       cls: 'bg-problema-fondo-fuerte text-problema-texto-medio' },
  PAGO:          { label: 'Falta confirmar el pago', cls: 'bg-atencion-fondo-fuerte text-atencion-texto-medio' },
}

// Sin inventario las ventas salen de MercadoLibre: los mismos estados, dichos para ese caso.
const ESTADO_UI_ML: Partial<Record<Estado, { label: string; cls: string }>> = {
  SIN_VENTA: { label: 'Venta no encontrada', cls: 'bg-problema-fondo-fuerte text-problema-texto-medio' },
  ESTADO:    { label: 'Venta cancelada',     cls: 'bg-problema-fondo-fuerte text-problema-texto-medio' },
}

const fechaHora = (s: string) => new Date(s).toLocaleString('es-VE', {
  timeZone: 'America/Caracas', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
})
const hora = (s: string) => new Date(s).toLocaleTimeString('es-VE', {
  timeZone: 'America/Caracas', hour: '2-digit', minute: '2-digit',
})

function descargar(href: string) {
  const a = document.createElement('a')
  a.href = href
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
}

interface ApiBody { error?: string; fallas?: Falla[]; rechazados?: string[]; ya_estaban?: number; ya_impresas?: string[]; subidas?: number; pendientes?: number; lote_id?: number; jornada_id?: number; reportando?: number; manifiestos?: string[]; agencias?: string[] }

// Respuestas que no son JSON las corta el proxy (nginx) antes de llegar a la app.
async function errorDe(res: Response): Promise<ApiBody> {
  try { return (await res.json()) as ApiBody }
  catch {
    if (res.status === 413) return { error: 'El servidor rechazó el envío por tamaño. Sube los PDFs en tandas más chicas.' }
    if (res.status === 504) return { error: 'El servidor tardó demasiado en responder. Recarga para ver si se completó.' }
    return { error: `Error ${res.status}` }
  }
}

const TANDA = 60  // PDFs por envío al servidor (MAX_PDFS_POR_SUBIDA)

// Solo PDF (el servidor igual lo revisa por contenido, no por nombre).
const esPdf = (f: File) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')

// ── Pantalla ────────────────────────────────────────────────────────────────
/** 12-11 (rapidez): lo de la primera carga que viene en el HTML (cada parte null = la pide el navegador). */
export interface DespachosInicial { ov: Overview | null; lotes: LoteDetalle[] | null; espera: Apartado[] | null; primera: { hoy: string; envios: never[] } | null }

export default function DespachosClient({ isAdmin, reportador, desdeML = false, conInventario = false, inicial = null }: { isAdmin: boolean; reportador: boolean; desdeML?: boolean; conInventario?: boolean; inicial?: DespachosInicial | null }) {
  const confirm = useConfirm()
  const router = useRouter()
  const [data, setData]         = useState<Overview | null>(null)
  const [lotes, setLotes]       = useState<Record<number, LoteDetalle>>({})
  const [busy, setBusy]         = useState<string | null>(null)
  const [error, setError]       = useState<string | null>(null)
  const [aviso, setAviso]       = useState<string | null>(null)
  // Manifiestos de la jornada recién cerrada (29-11: ya no se bajan solos): quedan a un clic en el aviso
  // y en el historial.
  const [recienCerrada, setRecienCerrada] = useState<{ id: number; transportistas: TransportistaManifiesto[] } | null>(null)
  const [fallas, setFallas]     = useState<Falla[]>([])
  // En espera (apartados, mig. 107): botón junto a Historial, línea de aviso y panel al costado.
  const espera = useEnEspera(inicial?.espera ?? null)
  const [panelEspera, setPanelEspera] = useState<{ pre: Apartado | null } | null>(null)

  const primeraCarga = usePrimera(inicial?.ov ? inicial : null)
  const cargar = useCallback(async () => {
    const pre = primeraCarga()
    let ov: Overview
    if (pre?.ov) ov = pre.ov
    else {
      const res = await fetch('/api/despachos')
      if (!res.ok) { setError((await errorDe(res)).error ?? 'Error'); return }
      ov = await res.json()
    }
    const yaTraidos = new Map((pre?.lotes ?? []).map(l => [l.id, l]))
    const detalles = await Promise.all(ov.pendientes.map(p => yaTraidos.get(p.id) ??
      fetch(`/api/despachos/lotes/${p.id}`).then(r => r.ok ? r.json() as Promise<LoteDetalle> : null)))
    setData(ov)
    setLotes(Object.fromEntries(detalles.filter((d): d is LoteDetalle => !!d).map(d => [d.id, d])))
  }, [primeraCarga])

  useEffect(() => { cargar() }, [cargar])

  // Destino de lo que se suelta/pega en la zona principal: el lote pendiente si hay
  // uno solo (se va armando de a poco), si no un lote nuevo.
  const loteDestino = data?.pendientes.length === 1 ? data.pendientes[0].id : undefined

  // Ctrl+V: pegar PDFs copiados (Ctrl+C) desde el explorador de archivos. El handler
  // vive en un ref para que el listener (montado una vez) use siempre el estado actual.
  const pegarRef = useRef<(files: File[]) => void>(() => {})
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? [])
      if (files.length === 0) return
      e.preventDefault()
      pegarRef.current(files)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [])

  // Muchos PDFs se mandan en tandas: la primera crea el lote y las demás se le agregan.
  const subir = async (todos: File[], loteId?: number) => {
    const files = todos.filter(esPdf)
    const ignorados = todos.filter(f => !esPdf(f)).map(f => `${f.name || 'archivo'}: solo se aceptan PDF`)
    if (files.length === 0) {
      if (ignorados.length) { setError(`Solo se aceptan PDF. ${ignorados.join(' · ')}`); setAviso(null) }
      return
    }
    setBusy('subir'); setError(null); setAviso(null); setFallas([])
    let lote = loteId
    const rechazados: string[] = [...ignorados]
    let yaEstaban = 0, subidas = 0
    const yaImpresas: string[] = []
    for (let i = 0; i < files.length; i += TANDA) {
      const fd = new FormData()
      files.slice(i, i + TANDA).forEach(f => fd.append('files', f))
      if (lote) fd.append('lote_id', String(lote))
      const res = await fetch('/api/despachos/lotes', { method: 'POST', body: fd })
      const body = await errorDe(res)
      rechazados.push(...(body.rechazados ?? []))
      if (!res.ok) {
        const subidos = i > 0 ? ` (se subieron los primeros ${i})` : ''
        setError([`${body.error}${subidos}`, ...rechazados].join(' · '))
        setBusy(null); cargar(); return
      }
      lote = body.lote_id ?? lote
      yaEstaban += body.ya_estaban ?? 0
      subidas += body.subidas ?? 0
      yaImpresas.push(...(body.ya_impresas ?? []))
    }
    setBusy(null)
    const avisos = [
      yaEstaban > 0 && `${yaEstaban} guía${yaEstaban === 1 ? '' : 's'} ya estaba${yaEstaban === 1 ? '' : 'n'} en el lote (entraron solas desde Pagos ME o se subieron antes): no se agregaron de nuevo. Se agregaron ${subidas}.`,
      yaImpresas.length > 0 && `${yaImpresas.length === 1 ? '1 guía ya se había impreso' : `${yaImpresas.length} guías ya se habían impreso`} en otro lote: ${yaImpresas.join(', ')}. Quedan marcadas «Ya impresa» y no se imprimen; quítalas del lote o toca «Reimprimir igual».`,
      rechazados.length > 0 && `No se tomaron: ${rechazados.join(' · ')}`,
    ].filter(Boolean)
    if (avisos.length) setAviso(avisos.join(' '))
    cargar()
  }

  useEffect(() => {
    pegarRef.current = (files: File[]) => { if (!busy) subir(files, loteDestino) }
  })

  // Marcar/desmarcar y la nota se ven al instante y se guardan de fondo (recargar el lote entero
  // revalida todo y, sin inventario, consulta ML: era lento en cada clic). "Despachar igual"
  // cambia el estado de la etiqueta, así que ese sí recarga el lote.
  const patchEtiqueta = async (loteId: number, e: Etiqueta, body: { incluida?: boolean; forzar_pago?: boolean; reimprimir?: boolean; nota?: string | null }) => {
    const local = body.forzar_pago === undefined && body.reimprimir === undefined
    const aplicar = (cambio: (x: Etiqueta) => Etiqueta) => setLotes(prev => {
      const l = prev[loteId]
      if (!l) return prev
      const etiquetas = l.etiquetas.map(x => (x.id === e.id || (body.nota !== undefined && e.venta && x.venta === e.venta)) ? cambio(x) : x)
      return { ...prev, [loteId]: { ...l, etiquetas, imprimibles: etiquetas.filter(x => x.incluida && IMPRIMIBLE[x.estado]).length } }
    })
    const antes = { incluida: e.incluida, nota_despacho: e.nota_despacho ?? null, sale_notes: e.sale_notes }
    if (local) aplicar(x => ({
      ...x,
      ...(body.incluida !== undefined ? { incluida: body.incluida } : {}),
      ...(body.nota !== undefined ? { nota_despacho: body.nota, sale_notes: body.nota ?? x.nota_ml ?? null } : {}),
    }))
    const r = await fetch(`/api/despachos/lotes/${loteId}/etiquetas/${e.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => null)
    if (local && r?.ok) {
      // Nota (01-11): con texto se guarda también en ML. Si quedó allí, la etiqueta muestra la de ML (sin ✎);
      // si ML falló, queda solo en la etiqueta y se avisa.
      if (body.nota) {
        const d = await r.json().catch(() => ({})) as { ml?: boolean | null; aviso?: string }
        if (d.ml) aplicar(x => ({ ...x, nota_despacho: null, nota_ml: body.nota, sale_notes: body.nota ?? null }))
        if (d.aviso) setAviso(d.aviso)
      }
      return
    }
    if (local) {
      aplicar(x => ({ ...x, ...(body.incluida !== undefined ? { incluida: antes.incluida } : {}),
        ...(body.nota !== undefined ? { nota_despacho: antes.nota_despacho, sale_notes: antes.sale_notes } : {}) }))
      setError('No se pudo guardar el cambio. Revisa tu conexión y vuelve a intentar.')
      return
    }
    const d = await fetch(`/api/despachos/lotes/${loteId}`).then(r => r.json())
    setLotes(prev => ({ ...prev, [loteId]: d }))
  }

  // «Quitar del lote» (12-11): la fila sale al instante; si falla, vuelve.
  const quitarEtiqueta = async (loteId: number, e: Etiqueta) => {
    const antes = lotes[loteId]
    setLotes(prev => {
      const l = prev[loteId]
      if (!l) return prev
      const etiquetas = l.etiquetas.filter(x => x.id !== e.id)
      return { ...prev, [loteId]: { ...l, etiquetas, imprimibles: etiquetas.filter(x => x.incluida && !x.apartado && IMPRIMIBLE[x.estado]).length } }
    })
    const r = await fetch(`/api/despachos/lotes/${loteId}/etiquetas/${e.id}`, { method: 'DELETE' }).catch(() => null)
    if (!r?.ok) {
      if (antes) setLotes(prev => ({ ...prev, [loteId]: antes }))
      setError('No se pudo quitar la guía del lote. Vuelve a intentar.')
    }
  }

  // Sin inventario: imprimir o no el título y la nota en la etiqueta (opción de la empresa, admin).
  const [impresion, setImpresion] = useState<Impresion>({ sin_titulo: false, sin_nota: false })
  // 19-11 (el dueño): hoja A4 (4 por hoja) o térmica 10x15 (1 por etiqueta). Se recuerda en ESTE navegador:
  // la impresora es de cada PC (una puede tener la térmica y otra la láser).
  const [formato, setFormatoEstado] = useState<Formato>('a4')
  useEffect(() => {
    try { if (localStorage.getItem(CLAVE_FORMATO) === 'termica') setFormatoEstado('termica') } catch {}
  }, [])
  const setFormato = (f: Formato) => {
    setFormatoEstado(f)
    try { localStorage.setItem(CLAVE_FORMATO, f) } catch {}
  }
  useEffect(() => {
    if (!desdeML) return
    fetch('/api/despachos/config').then(r => (r.ok ? r.json() : null)).then(d => { if (d) setImpresion(d) }).catch(() => {})
  }, [desdeML])
  const cambiarImpresion = async (cambio: Partial<Impresion>) => {
    setImpresion(prev => ({ ...prev, ...cambio }))
    const r = await fetch('/api/despachos/config', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cambio),
    })
    const d = await r.json().catch(() => null)
    if (r.ok && d) setImpresion(d)
    else { setImpresion(prev => ({ ...prev, ...Object.fromEntries(Object.entries(cambio).map(([k, v]) => [k, !v])) })); setError('No se pudo guardar la opción de impresión') }
  }

  const generar = async (lote: LoteDetalle) => {
    setBusy(`generar-${lote.id}`); setError(null); setAviso(null); setFallas([])
    const res = await fetch(`/api/despachos/lotes/${lote.id}/generar`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ formato }),
    })
    const body = await errorDe(res)
    setBusy(null)
    if (!res.ok) { setError(body.error ?? 'Error'); setFallas(body.fallas ?? []); cargar(); return }
    descargar(`/api/despachos/lotes/${lote.id}/pdf`)
    const pasaron = (body as { pasaron?: number }).pasaron ?? 0
    setAviso((formato === 'termica'
      ? 'PDF generado y verificado (1 etiqueta por página, 10 × 15 cm). En la impresora térmica elige papel 100 × 150 mm (4 × 6"), «Tamaño real» (100 %) y márgenes «Ninguno».'
      : 'PDF generado y verificado. Ábrelo con tu visor de PDF e imprime a "Tamaño real" (100%), no "Ajustar a la página".')
      + (pasaron ? ` ${pasaron} guía${pasaron === 1 ? '' : 's'} que no se imprimi${pasaron === 1 ? 'ó' : 'eron'} (pago sin verificar o destildada${pasaron === 1 ? '' : 's'}) ${pasaron === 1 ? 'pasó' : 'pasaron'} al lote pendiente.` : ''))
    cargar()
  }

  const descartar = async (lote: LoteDetalle) => {
    if (!await confirm({ title: 'Descartar lote', message: `¿Descartar este lote de ${lote.etiquetas.length} etiqueta(s)? Ojo: el lote descartado no queda en ninguna pantalla y no se puede recuperar. Las ventas no cambian (su pago y su envío siguen igual). Si solo quieres sacar una etiqueta, usa «Quitar del lote».`, confirmText: 'Descartar', danger: true })) return
    await fetch(`/api/despachos/lotes/${lote.id}`, { method: 'DELETE' })
    cargar()
  }

  const cerrarJornada = async (forzar = false): Promise<void> => {
    // 18-12 (mig. 229): si usaron «Pasar lista» y quedó algo sin marcar o con falta, se avisa antes (no bloquea).
    const lista = data?.jornada?.lista
    if (!forzar && lista && lista.ok + lista.falta > 0 && (lista.ok < lista.total)) {
      const sinMarcar = lista.total - lista.ok - lista.falta
      const partes = [
        sinMarcar > 0 ? `${sinMarcar} paquete${sinMarcar === 1 ? '' : 's'} sin marcar` : null,
        lista.falta > 0 ? `${lista.falta} con novedad` : null,
      ].filter(Boolean).join(' y ')
      const ir = await confirm({
        title: 'La lista no está completa',
        message: `En «Pasar lista» hay ${partes}. ¿Los revisas antes de cerrar? Si cierras igual, salen en el manifiesto como cualquier otro.`,
        confirmText: 'Revisar la lista', cancelText: 'Cerrar igual',
      })
      if (ir) { router.push('/despachos/lista'); return }
    }
    if (!forzar && !await confirm({
      title: 'Cerrar jornada',
      message: `Se genera el manifiesto (uno por transportista: Zoom / Tealca / cada agencia) con los ${data?.jornada?.total_envios ?? 0} envíos de la jornada y se cierra. No se baja nada solo: los manifiestos quedan guardados y los bajas con «Manifiestos» cuando los necesites.`,
      confirmText: 'Generar manifiesto',
    })) return
    setBusy('cerrar'); setError(null); setAviso(null); setRecienCerrada(null)
    const res = await fetch('/api/despachos/jornadas/cerrar', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ forzar }),
    })
    const body = await errorDe(res)
    setBusy(null)
    if (res.status === 409) {
      if (await confirm({ title: 'Hay lotes sin generar', message: `${body.error} ¿Cerrar la jornada de todas formas?`, confirmText: 'Cerrar igual' })) {
        return cerrarJornada(true)
      }
      return
    }
    if (!res.ok) { setError(body.error ?? 'Error'); cargar(); return }
    // Un manifiesto por transportista (van a lugares distintos). 29-11: no se bajan solos; quedan en el aviso.
    const transportistas: TransportistaManifiesto[] = [
      ...(body.manifiestos ?? []).filter((t): t is 'ZOOM' | 'TEALCA' => t === 'ZOOM' || t === 'TEALCA'),
      ...(body.agencias ?? []).map(a => `AG:${a}` as const),   // 29-11: uno por agencia («Otra agencia»)
    ]
    if (transportistas.length > 0 && body.jornada_id) setRecienCerrada({ id: body.jornada_id, transportistas })
    setAviso((body.reportando ?? 0) > 0
      ? 'Jornada cerrada. El Reportador empieza solo a escribirle a los compradores: sigue el avance abajo, en Reportador.'
      : 'Jornada cerrada. Sus envíos ya están en la cola del Reportador: toca "▶ Reportar" abajo, en Reportador.')
    cargar()
  }

  // Respaldo: CSV para el Reportador VIEJO. Lo que se baja queda a su cargo y el
  // Reportador conectado ya no lo toma (si no, el comprador recibiría dos mensajes).
  const bajarCsv = async (j: Overview['cerradas'][number]) => {
    const partes = [
      `Solo si vas a usar el Reportador VIEJO (el .exe con CSV). Los ${j.a_reportar} envío(s) pendientes pasan a ese programa y el Reportador conectado ya no los va a tomar.`,
      j.reimpresiones > 0
        ? `${j.reimpresiones} reimpresión(es) no van en el CSV: es la misma guía impresa otra vez, se reporta una sola vez.`
        : '',
    ].filter(Boolean)
    if (!await confirm({
      title: 'CSV para el Reportador viejo', message: partes.join(' '), confirmText: 'Bajar CSV', danger: true,
    })) return
    descargar(`/api/despachos/jornadas/${j.id}/bot-csv`)
    setTimeout(cargar, 1500)
  }

  if (!data) return <p className="text-sm text-texto-apagado">{error ?? 'Cargando…'}</p>

  const pendientes = data.pendientes.map(p => lotes[p.id]).filter(Boolean)

  return (
    <div className="space-y-5">
      {/* 18-11 (el dueño): el paso a paso en la ⓘ. */}
      <EncabezadoInfo
        title="Despachos"
        info={<>
          <li>Arrastra los PDFs de MercadoEnvíos (o entran solos desde Pagos ME): forman un <b className="font-medium text-texto">lote</b>.</li>
          <li>Revisa cada etiqueta (venta, productos y nota; la nota se guarda también en MercadoLibre) y toca <b className="font-medium text-texto">Generar PDF</b>: 4 por hoja A4, o 1 por página en <b className="font-medium text-texto">Térmica 10×15</b> si tienes impresora de etiquetas (se elige junto al botón y se recuerda en este equipo).</li>
          <li>Imprime a <b className="font-medium text-texto">«Tamaño real» (100 %)</b>, no «Ajustar a la página».</li>
          <li>¿El comprador quiere <b className="font-medium text-texto">MRW u otra agencia</b>? Se crea en Mensajes con <b className="font-medium text-texto">Otra agencia</b> y entra aquí con su etiqueta y su manifiesto.</li>
          <li>Una guía ya impresa no sale dos veces: entra en rojo «Ya impresa». Si una no debe salir todavía, apártala (<b className="font-medium text-texto">En espera</b>).</li>
          <li>Al final del día: <b className="font-medium text-texto">Cerrar jornada → Manifiesto</b>, uno por transportista. No se baja solo: quedan guardados y los bajas con <b className="font-medium text-texto">Manifiestos</b> (en el aviso y en el historial de cada jornada). Si usas el Reportador, ahí entran a su cola.</li>
        </>}
        subtitle={data.jornada
          ? `Jornada abierta desde ${fechaHora(data.jornada.opened_at)} · ${data.jornada.total_envios} envío(s)`
          : 'Sin jornada abierta: se abre sola al generar el primer lote'}
        actions={<div className="flex flex-wrap gap-2">
          {/* 16-12 (mig. 227): estado en ZOOM de las guías ya impresas; se consulta al abrirlo, sin avisos. */}
          <BotonEstadoZoom />
          <BotonEnEspera lista={espera.lista} onAbrir={() => setPanelEspera({ pre: null })} />
          <Link href="/despachos/historial" className="btn-secondary text-sm">Historial</Link>
        </div>}
      />

      <AvisoEnEspera lista={espera.lista} onAbrir={() => setPanelEspera({ pre: null })} />
      {/* 01-12 (mig 203): retiros personales (el comprador pasa a buscar): etiqueta y Entregado / No retiró. */}
      <PanelRetiros onCambio={() => { void cargar() }} />
      <PrimeraJornada inicial={inicial?.primera ?? null} onCambio={msg => { setAviso(msg); setError(null); espera.recargar(); cargar() }} />
      {panelEspera && (
        <PanelEnEspera lista={espera.lista} preseleccion={panelEspera.pre} onCerrar={() => setPanelEspera(null)} conInventario={!desdeML}
          onCambio={msg => { setAviso(msg); setError(null); espera.recargar(); cargar() }} />
      )}

      {error && (
        <div className="bg-problema-fondo border border-problema-linea text-problema-texto px-4 py-2 rounded text-sm">
          {error}
          {fallas.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {fallas.map(f => <li key={f.etiqueta_id}>{f.venta ?? f.original_name}: {f.detalle}</li>)}
            </ul>
          )}
        </div>
      )}
      {aviso && <div className="bg-suave border border-linea text-texto-medio px-4 py-2 rounded text-sm">{aviso}</div>}
      {recienCerrada && (
        <div className="bg-info-fondo border border-info-linea text-info-texto-fuerte px-4 py-2.5 rounded text-sm flex flex-wrap items-center gap-2">
          <span className="mr-auto">Manifiestos guardados. Bájalos cuando los necesites; también quedan en el historial de la jornada.</span>
          <BotonManifiestos jornadaId={recienCerrada.id} transportistas={recienCerrada.transportistas} />
        </div>
      )}

      <Dropzone onFiles={f => subir(f, loteDestino)} busy={busy === 'subir'} agregaALote={loteDestino} />

      {pendientes.map(l => (
        <LotePendiente key={l.id} lote={l} busy={busy} desdeML={desdeML} conInventario={conInventario}
          impresion={impresion} onImpresion={isAdmin ? cambiarImpresion : undefined}
          formato={formato} onFormato={setFormato}
          onNota={(e, nota) => patchEtiqueta(l.id, e, { nota })}
          onToggle={e => patchEtiqueta(l.id, e, { incluida: !e.incluida })}
          onForzarPago={(e, v) => patchEtiqueta(l.id, e, { forzar_pago: v })}
          onReimprimir={(e, v) => patchEtiqueta(l.id, e, { reimprimir: v })}
          onQuitar={e => quitarEtiqueta(l.id, e)}
          onApartar={e => setPanelEspera({ pre: {
            id: e.id, venta: e.venta, guia_ver: e.guia, carrier: e.carrier, destinatario: e.comprador_nombre ?? e.destinatario,
            remitente: e.remitente, impresa: false, apartado: null, apartado_nota: null, apartado_at: null, apartado_por: null, etapa: 'sin_imprimir',
          } })}
          onRevalidar={cargar}
          onAgregar={f => subir(f, l.id)}
          onGenerar={() => generar(l)}
          onDescartar={() => descartar(l)} />
      ))}

      {/* Jornada abierta */}
      <section className="bg-tarjeta rounded-xl border border-linea shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-linea-suave">
          <h2 className="text-sm font-semibold text-texto">Lotes impresos de la jornada</h2>
          {/* 18-12 (el dueño): sin jornada en curso, el ícono lleva a la lista de la última cerrada (se puede seguir marcando). */}
          {!(data.jornada && data.jornada.lotes.length > 0) && data.cerradas[0] && (
            <BotonPasarLista href={`/despachos/lista?jornada=${data.cerradas[0].id}`} />
          )}
          {data.jornada && data.jornada.lotes.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {/* 18-12 (mig. 229): entre imprimir y cerrar se pasa lista de los paquetes (opcional). */}
              <BotonPasarLista lista={data.jornada.lista} />
              <button data-uso="desp_cerrar_jornada" onClick={() => cerrarJornada()} disabled={busy === 'cerrar'} className="btn-primary text-sm">
                {busy === 'cerrar' ? 'Generando…' : `Cerrar jornada → Manifiesto (${data.jornada.total_envios})`}
              </button>
            </div>
          )}
        </div>
        {!data.jornada || data.jornada.lotes.length === 0
          ? <EmptyState message="Todavía no se imprimió ningún lote en esta jornada." />
          : (
            <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-suave text-xs text-texto-tenue">
                <tr><th className="px-4 py-2 text-left">Lote</th><th className="px-4 py-2 text-left">Hora</th>
                  <th className="px-4 py-2 text-right">Etiquetas</th><th className="px-4 py-2 text-right">Hojas</th>
                  <th className="px-4 py-2 text-left">Por</th><th /></tr>
              </thead>
              <tbody>
                {data.jornada.lotes.map((l, i) => (
                  <tr key={l.id} className="border-t border-linea-suave">
                    <td className="px-4 py-2">Lote {i + 1} <span className="text-texto-apagado">#{l.id}</span></td>
                    <td className="px-4 py-2">{fechaHora(l.generated_at)}</td>
                    <td className="px-4 py-2 text-right">{l.label_count}</td>
                    <td className="px-4 py-2 text-right">{l.page_count}</td>
                    <td className="px-4 py-2 text-texto-tenue">{l.generated_by ?? '—'}</td>
                    <td className="px-4 py-2 text-right">
                      {l.ya_impreso
                        ? <span className="text-xs text-texto-tenue" title="Estaba en espera y se liberó: su etiqueta ya estaba impresa">venía en espera · ya impresa</span>
                        : <button onClick={() => descargar(`/api/despachos/lotes/${l.id}/pdf`)} className="btn-secondary text-xs">↓ PDF</button>}
                      <ApartadosDelLote total={l.apartados} det={l.apartados_det} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
      </section>

      {/* Jornadas cerradas */}
      {data.cerradas.length > 0 && (
        <section className="bg-tarjeta rounded-xl border border-linea shadow-sm">
          <h2 className="px-4 py-3 border-b border-linea-suave text-sm font-semibold text-texto">Jornadas cerradas</h2>
          <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-suave text-xs text-texto-tenue">
              <tr><th className="px-4 py-2 text-left">Cierre</th><th className="px-4 py-2 text-right">Envíos</th>
                <th className="px-4 py-2 text-left">Reporte a compradores</th>
                <th className="px-4 py-2 text-left">Por</th><th /></tr>
            </thead>
            <tbody>
              {data.cerradas.map(j => (
                <FilaJornada key={j.id} j={j} onCsv={() => bajarCsv(j)} />
              ))}
            </tbody>
          </table>
          </div>
        </section>
      )}
    </div>
  )
}

// ── Jornada cerrada + resumen del reporte (el detalle vive en Reportador → Historial) ──
// Botón "CSV viejo" (Reportador .exe con CSV): oculto desde el 07-10-2026, ya no se usa (está la API y el
// programa conectado). La lógica sigue (bajarCsv y /api/despachos/jornadas/[id]/bot-csv): para volver a
// mostrarlo, poner esto en true.
const MOSTRAR_CSV_VIEJO = false

function FilaJornada({ j, onCsv }: { j: Overview['cerradas'][number]; onCsv: () => void }) {
  const partes = [
    j.enviados     ? <span key="e" className="text-listo-texto">✓ {j.enviados} enviado(s)</span> : null,
    j.a_reportar   ? <span key="p" className="text-info-texto">{j.a_reportar} pendiente(s)</span> : null,
    j.con_problema ? <span key="x" className="text-problema-texto">⚠ {j.con_problema} con problema</span> : null,
    j.sin_chat     ? <span key="s" className="text-texto-tenue">{j.sin_chat} sin chat</span> : null,
    j.por_csv      ? <span key="c" className="text-texto-tenue">{j.por_csv} por CSV</span> : null,
    j.tealca_sin_guia ? <span key="t" className="text-atencion-texto">{j.tealca_sin_guia} sin guía (Tealca o agencia)</span> : null,
  ].filter(Boolean)

  return (
    <tr className="border-t border-linea-suave">
      <td className="px-4 py-2">{fechaHora(j.closed_at)}</td>
      <td className="px-4 py-2 text-right">{j.total_envios}</td>
      <td className="px-4 py-2 text-xs">
        {partes.length
          ? <span className="space-x-2">{partes}</span>
          : <span className="text-texto-apagado">{j.reimpresiones ? 'Solo reimpresiones: nada que reportar' : '—'}</span>}
        {MOSTRAR_CSV_VIEJO && j.a_reportar > 0 && (
          <button data-uso="desp_csv_viejo" onClick={onCsv} className="ml-2 text-texto-apagado underline" title="Solo para usar el Reportador viejo (.exe con CSV)">CSV viejo</button>
        )}
      </td>
      <td className="px-4 py-2 text-texto-tenue">{j.closed_by ?? '—'}</td>
      <td className="px-4 py-2">
        <div className="flex flex-wrap justify-end gap-2">
        <Link href={`/reportador?vista=historial&jornada=${j.id}`} className="btn-secondary text-xs">Ver reporte</Link>
        <BotonManifiestos jornadaId={j.id} transportistas={manifiestosDe(j)} />
        </div>
      </td>
    </tr>
  )
}

// ── Subida ──────────────────────────────────────────────────────────────────
function Dropzone({ onFiles, busy, compact, agregaALote }: {
  onFiles: (f: File[]) => void; busy: boolean; compact?: boolean; agregaALote?: number
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  return (
    <div
      onDragOver={e => { e.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={e => { e.preventDefault(); setOver(false); onFiles(Array.from(e.dataTransfer.files)) }}
      onClick={() => !busy && inputRef.current?.click()}
      className={`rounded-xl border-2 border-dashed text-center cursor-pointer transition-colors ${
        compact ? 'px-3 py-2' : 'px-4 py-8'
      } ${over ? 'border-foco bg-relleno' : 'border-linea-control bg-tarjeta hover:border-linea-intensa'}`}>
      <input ref={inputRef} type="file" accept="application/pdf,.pdf" multiple className="hidden"
        onChange={e => { onFiles(Array.from(e.target.files ?? [])); e.target.value = '' }} />
      {busy
        ? <p className="text-sm text-texto-suave">Leyendo etiquetas…</p>
        : compact
          ? <p className="text-xs text-texto-suave">+ Agregar PDFs a este lote</p>
          : <>
              <p className="text-sm font-medium text-texto">
                Arrastra aquí los PDFs de Mercado Envíos, pégalos con <kbd className="px-1 border border-linea-control rounded text-xs">Ctrl</kbd>+<kbd className="px-1 border border-linea-control rounded text-xs">V</kbd> o haz clic para elegirlos
              </p>
              <p className="text-xs text-texto-tenue mt-1">
                Solo PDF, tal cual se descargan (sin convertir ni imprimir a PDF). Se pueden mezclar cuentas.
                {agregaALote && <> Se agregan al lote pendiente #{agregaALote}.</>}
              </p>
            </>}
    </div>
  )
}

// ── Qué se imprime en la etiqueta (sin inventario) ─────────────────────────
type Formato = 'a4' | 'termica'
const CLAVE_FORMATO = 'despachos_formato'
const FORMATOS: { id: Formato; texto: string; ayuda: string }[] = [
  { id: 'a4', texto: 'Hoja A4', ayuda: '4 guías por hoja A4 · impresora común. Se recuerda en este equipo.' },
  { id: 'termica', texto: 'Térmica 10×15', ayuda: '1 guía por etiqueta de 100 × 150 mm · impresora de etiquetas. Se recuerda en este equipo.' },
]

type Impresion = { sin_titulo: boolean; sin_nota: boolean }

/** Interruptor ON/OFF en el encabezado de la columna. Sin onChange (no admin) se ve pero no se mueve. */
function Interruptor({ on, onChange, ayuda }: { on: boolean; onChange?: (v: boolean) => void; ayuda: [string, string] }) {
  const titulo = `${on ? ayuda[0] : ayuda[1]}${onChange ? '' : ' (lo cambia un administrador)'}`
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={titulo} title={titulo}
      onClick={() => onChange?.(!on)} disabled={!onChange}
      className={`inline-flex items-center gap-1.5 rounded-full pl-0.5 pr-2 py-0.5 text-[11px] font-semibold normal-case transition-colors ${
        on ? 'bg-bien-fondo-fuerte text-bien-texto-medio' : 'bg-relleno-fuerte text-texto-tenue'} ${onChange ? 'cursor-pointer hover:brightness-95' : 'cursor-default opacity-80'}`}>
      <span className={`relative inline-block w-7 h-4 rounded-full transition-colors ${on ? 'bg-bien-vivo' : 'bg-punto'}`}>
        <span className={`absolute top-0.5 left-0.5 w-3 h-3 rounded-full bg-perilla shadow transition-transform ${on ? 'translate-x-3' : ''}`} />
      </span>
      {on ? 'Se imprime' : 'No se imprime'}
    </button>
  )
}

// ── Nota del paquete (sin inventario) ───────────────────────────────────────
// La de ML viene precargada; un clic la edita o agrega y se guarda también en MercadoLibre (01-11). Si ML
// no la aceptó, queda solo aquí (✎) y se puede volver a la de ML. Vacía = sin nota en la etiqueta (ML no
// se toca). Enter guarda, Esc cancela.
function NotaEditable({ e, onGuardar }: { e: Etiqueta; onGuardar: (nota: string | null) => void }) {
  const actual = e.nota_despacho ?? e.nota_ml ?? ''
  const editada = e.nota_despacho != null
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState(actual)
  if (editando) {
    const guardar = () => { setEditando(false); if (texto.trim() !== actual) onGuardar(texto.trim()) }
    return (
      <div className="space-y-1 min-w-[12rem]">
        <input autoFocus value={texto} maxLength={300} onChange={ev => setTexto(ev.target.value)}
          onKeyDown={ev => { if (ev.key === 'Enter') guardar(); if (ev.key === 'Escape') { setTexto(actual); setEditando(false) } }}
          onBlur={guardar} placeholder="Ej.: lleva el NEGRO, no el azul"
          className="w-full border border-linea-control rounded px-2 py-1 text-xs" />
        {editada && (
          <button onMouseDown={ev => { ev.preventDefault(); setEditando(false); onGuardar(null) }} className="text-texto-apagado hover:text-texto-medio underline">
            volver a la nota de MercadoLibre
          </button>
        )}
      </div>
    )
  }
  return (
    <button onClick={() => { setTexto(actual); setEditando(true) }} className="text-left w-full group"
      title={editada ? 'Nota solo de esta etiqueta (no quedó en MercadoLibre). Clic para cambiarla' : 'Clic para escribir o corregir la nota: se guarda también en MercadoLibre'}>
      {actual
        ? <span>{editada && <span className="text-info-texto mr-1">✎</span>}{actual}</span>
        : <span className="text-texto-minimo group-hover:text-texto-tenue">+ nota</span>}
    </button>
  )
}

// ── Lote pendiente (revisión antes de generar) ──────────────────────────────
function LotePendiente({ lote, busy, desdeML, conInventario, impresion, onImpresion, formato, onFormato, onNota, onToggle, onForzarPago, onReimprimir, onQuitar, onApartar, onRevalidar, onAgregar, onGenerar, onDescartar }: {
  lote: LoteDetalle
  desdeML: boolean
  /** 22-11: lleva inventario (con las ventas de ML avisa las que no se registraron = no se descontaron del stock). */
  conInventario: boolean
  impresion: Impresion
  onImpresion?: (cambio: Partial<Impresion>) => void
  formato: Formato
  onFormato: (f: Formato) => void
  onNota: (e: Etiqueta, nota: string | null) => void
  busy: string | null
  onToggle: (e: Etiqueta) => void
  onForzarPago: (e: Etiqueta, forzar: boolean) => void
  onReimprimir: (e: Etiqueta, si: boolean) => void
  onQuitar: (e: Etiqueta) => void
  onApartar: (e: Etiqueta) => void
  onRevalidar: () => void
  onAgregar: (f: File[]) => void
  onGenerar: () => void
  onDescartar: () => void
}) {
  const conProblema = lote.etiquetas.filter(e => !IMPRIMIBLE[e.estado]).length
  const [quitando, setQuitando] = useState<number | null>(null)
  const generando = busy === `generar-${lote.id}`
  return (
    <section className="bg-tarjeta rounded-xl border border-linea shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-linea-suave">
        <div>
          <h2 className="text-sm font-semibold text-texto">
            Lote pendiente <span className="text-texto-apagado">#{lote.id}</span>
          </h2>
          <p className="text-xs text-texto-tenue">
            {lote.etiquetas.length} etiqueta(s) · <span className="text-listo-texto">{lote.imprimibles} lista(s)</span>
            {conProblema > 0 && <> · <span className="text-problema-texto">{conProblema} con problema</span></>}
            {' '}· subido {hora(lote.created_at)}{lote.created_by ? ` por ${lote.created_by}` : ''}
          </p>

        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button data-uso="desp_revalidar" onClick={onRevalidar} className="btn-secondary h-9 py-0" title={desdeML ? 'Volver a buscar las ventas y las notas en MercadoLibre' : 'Volver a cruzar con las ventas (p.ej. después de cargar una venta que faltaba)'}>↻ Revalidar</button>
          <button data-uso="desp_descartar_lote" onClick={onDescartar} title="Tira todo el lote: no se imprime y no queda en ninguna pantalla" className="btn-secondary h-9 py-0">Descartar</button>
          <div role="radiogroup" aria-label="Formato del PDF" className="inline-flex h-9 overflow-hidden rounded-lg border border-linea-control bg-tarjeta text-sm shadow-sm">
              {FORMATOS.map(f => (
                <button key={f.id} type="button" role="radio" aria-checked={formato === f.id} disabled={generando}
                  onClick={() => onFormato(f.id)} title={f.ayuda}
                  className={`px-3.5 font-medium whitespace-nowrap transition-colors disabled:opacity-60 ${f.id === 'termica' ? 'border-l border-linea-control' : ''} ${
                    formato === f.id ? 'bg-principal text-sobre-principal' : 'text-texto-suave hover:bg-suave'}`}>
                  {f.texto}
                </button>
              ))}
          </div>
          <button data-uso="desp_generar" onClick={onGenerar} disabled={generando || lote.imprimibles === 0} className="btn-primary h-9 py-0">
            {generando ? 'Generando y verificando…' : `Generar PDF (${lote.imprimibles})`}
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-suave text-xs text-texto-tenue">
            <tr>
              <th className="px-3 py-2 w-8" title="Incluir en el PDF" />
              <th className="px-3 py-2 text-left">Venta</th>
              <th className="px-3 py-2 text-left">Guía</th>
              <th className="px-3 py-2 text-left">Remitente</th>
              <th className="px-3 py-2 text-left">
                {desdeML ? (
                  <span className="inline-flex items-center gap-2">
                    Productos (de MercadoLibre)
                    <Interruptor on={!impresion.sin_titulo} onChange={onImpresion && (v => onImpresion({ sin_titulo: !v }))}
                      ayuda={['Se imprime el título de la publicación en la etiqueta', 'El título NO se imprime: la etiqueta lleva la cantidad y la nota']} />
                  </span>
                ) : 'Productos (del sistema)'}
              </th>
              <th className="px-3 py-2 text-left">
                {desdeML ? (
                  <span className="inline-flex items-center gap-2">
                    Nota
                    <Interruptor on={!impresion.sin_nota} onChange={onImpresion && (v => onImpresion({ sin_nota: !v }))}
                      ayuda={['Se imprime la nota en la etiqueta', 'La nota NO se imprime en la etiqueta']} />
                  </span>
                ) : 'Nota'}
              </th>
              <th className="px-3 py-2 text-left">Estado</th>
            </tr>
          </thead>
          <tbody>
            {lote.etiquetas.map(e => {
              const ui = (desdeML && ESTADO_UI_ML[e.estado]) || ESTADO_UI[e.estado]
              const nota = e.sale_notes || e.items.find(i => i.notes)?.notes || ''
              return (
                <tr key={e.id} className={`border-t border-linea-suave align-top ${!e.incluida ? 'opacity-50' : ''}`}>
                  <td className="px-3 py-2 text-center">
                    {IMPRIMIBLE[e.estado] && !e.apartado && (
                      <input type="checkbox" checked={e.incluida} onChange={() => onToggle(e)} title="Incluir en el PDF" />
                    )}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">
                    {e.venta ?? <span className="text-texto-apagado">{e.original_name}</span>}
                    {desdeML
                      ? (e.comprador_nombre
                        ? <div className="font-sans text-texto-tenue" title={e.customer_name ? `@${e.customer_name} en MercadoLibre` : undefined}>{e.comprador_nombre}</div>
                        : e.customer_name && <div className="font-sans text-texto-apagado" title="Apodo del comprador en MercadoLibre">@{e.customer_name}</div>)
                      : e.customer_name && <div className="font-sans text-texto-tenue">{e.customer_name}</div>}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">
                    {e.carrier === 'AGENCIA'
                      ? <span className="font-sans text-texto-tenue" title={e.agencia === 'ENTREGA PERSONAL' ? 'Entrega personal: el comprador ya pagó y pasa a buscarlo' : 'Otra agencia: la guía la da la agencia al despachar'}>{e.agencia === 'ENTREGA PERSONAL' ? 'la retira' : 'sin guía ME'}</span>
                      : (e.guia ?? '—')}
                    {e.carrier === 'TEALCA' && <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-info-fondo-fuerte text-info-texto-medio font-sans">Tealca</span>}
                    {/* 01-12 (mig 205): la entrega personal ya pagada se imprime aquí con las demás, pero no va a manifiestos. */}
                    {e.carrier === 'AGENCIA' && (e.agencia === 'ENTREGA PERSONAL'
                      ? <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-atencion-fondo-fuerte text-atencion-texto-fuerte font-sans" title="Entrega personal (pagó antes): no va a manifiestos">Entrega personal</span>
                      : <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-especial-fondo-fuerte text-especial-texto-medio font-sans" title="Otra agencia">{e.agencia ?? 'Otra agencia'}</span>)}
                  </td>
                  <td className="px-3 py-2 text-xs">{e.remitente?.slice(0, 22) ?? '—'}</td>
                  <td className={`px-3 py-2 text-xs ${desdeML && impresion.sin_titulo ? 'text-texto-apagado' : ''}`}
                    title={desdeML && impresion.sin_titulo ? 'El título no se imprime: en la etiqueta va la cantidad y la nota' : undefined}>
                    {e.items.length === 0 ? '—' : e.items.map((i, k) => <div key={k}>{i.quantity} - {i.product_name}</div>)}
                  </td>
                  <td className={`px-3 py-2 text-xs ${desdeML && impresion.sin_nota ? 'text-texto-apagado' : 'text-texto-suave'}`}
                    title={desdeML && impresion.sin_nota ? 'La nota no se imprime en la etiqueta' : undefined}>
                    {desdeML && e.venta ? <NotaEditable e={e} onGuardar={n => onNota(e, n)} /> : nota}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {e.apartado
                      ? <span className="inline-block rounded-full bg-atencion-fondo-fuerte px-2 py-0.5 text-atencion-texto-fuerte">{e.apartado === 'espera' ? '⏸ En espera' : e.apartado === 'enviada' ? '✓ Ya enviada' : '✕ Cancelado'}</span>
                      : <span className={`inline-block px-2 py-0.5 rounded-full ${ui.cls}`}>{ui.label}</span>}
                    {e.detalle && !e.apartado && <div className="text-texto-tenue mt-0.5">{e.detalle}</div>}
                    {!e.apartado && e.venta && (
                      <button data-uso="desp_apartar" onClick={() => onApartar(e)} className="mt-1 block text-texto-tenue underline hover:text-texto" title="Sacarlo de este despacho sin perderlo">
                        Apartar…
                      </button>
                    )}
                    {/* Corregir antes del PDF (22-10): venta procesada → Ventas abre DIRECTO "Corregir pedido" (no se reabre; el stock
                        se ajusta por la diferencia); en borrador → "Editar venta". La etiqueta lee la venta en vivo: al guardar, este
                        lote ya muestra lo corregido. Solo con inventario. */}
                    {!desdeML && !e.apartado && e.venta && e.sale_status && (
                      <a href={`/ventas?venta=${encodeURIComponent(e.venta)}&editar=1`}
                        className="mt-1 block font-medium text-info-texto hover:underline"
                        title="Volver a la venta para corregir productos, cantidades o la nota">
                        Editar venta →
                      </a>
                    )}
                    {/* 22-11 (bug SHOPIT_VE): decir DÓNDE se confirma el pago. Con las ventas de ML, la lista de Pagos ME
                        (Automatiza); con las registradas, Ventas → Por confirmar. Abre la lista ya filtrada por la venta. */}
                    {e.estado === 'PAGO' && e.venta && (
                      <a href={desdeML ? `/pagos-me?buscar=${encodeURIComponent(e.venta)}` : `/ventas?vista=confirmar&buscar=${encodeURIComponent(e.venta)}`}
                        className="mt-1 block font-medium text-info-texto hover:underline" title="Revisar el pago y marcarlo como correcto">
                        Confirmar pago →
                      </a>
                    )}
                    {/* 22-11: con inventario y las ventas de ML se imprime sin registrar la venta: avisar que no se descontó. */}
                    {desdeML && conInventario && e.registrada === false && !e.impresa && !e.apartado && e.venta && (
                      <div className="mt-0.5 text-texto-tenue" title="Regístrala desde Pagos ME o Ventas → Por confirmar para que se descuente del inventario">
                        Venta no registrada: no se descontó del stock
                      </div>
                    )}
                    {/* Pagos ME: despachar con el pago sin verificar queda registrado (quién). */}
                    {e.estado === 'PAGO' && (
                      <button data-uso="desp_validacion_manual" onClick={() => onForzarPago(e, true)} className="mt-1 block text-atencion-texto-medio underline hover:text-atencion-texto-intenso">
                        Despachar igual
                      </button>
                    )}
                    {e.pago?.forzado_por && (
                      <div className="mt-0.5 text-atencion-texto">
                        Pago sin verificar: despacha {e.pago.forzado_por}{' '}
                        <button data-uso="desp_validacion_deshacer" onClick={() => onForzarPago(e, false)} className="underline">deshacer</button>
                      </div>
                    )}
                    {e.pago?.verificacion === 'valido' && <div className="mt-0.5 text-listo-texto">✓ Pago verificado</div>}
                    {/* 12-11: guía que ya salió en otro lote → reimprimirla a propósito, o deshacerlo. */}
                    {!e.apartado && e.estado === 'YA_IMPRESA' && (
                      <button data-uso="desp_reimprimir" onClick={() => onReimprimir(e, true)} className="mt-1 block text-atencion-texto-medio underline hover:text-atencion-texto-intenso"
                        title="Se imprimió mal o se dañó la etiqueta: imprimirla otra vez en este lote">
                        Reimprimir igual
                      </button>
                    )}
                    {!e.apartado && e.reimprimir && (
                      <button onClick={() => onReimprimir(e, false)} className="mt-1 block text-texto-tenue underline hover:text-texto">
                        No reimprimir
                      </button>
                    )}
                    {/* «Quitar del lote» en las que no se imprimen (ya impresa, duplicada, con error…). */}
                    {!e.apartado && !IMPRIMIBLE[e.estado] && (quitando === e.id ? (
                      <span className="mt-1 flex items-center gap-2">
                        <span className="text-texto-suave">¿Quitar del lote?</span>
                        <button data-uso="desp_quitar" onClick={() => { setQuitando(null); onQuitar(e) }} className="font-medium text-problema-texto underline">Sí, quitar</button>
                        <button onClick={() => setQuitando(null)} className="text-texto-tenue underline">No</button>
                      </span>
                    ) : (
                      <button onClick={() => setQuitando(e.id)} className="mt-1 block text-problema-texto underline hover:text-problema-texto-fuerte"
                        title="Sacar esta guía de la lista (no toca la que ya se imprimió)">
                        Quitar del lote
                      </button>
                    ))}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="p-3 border-t border-linea-suave">
        <Dropzone onFiles={onAgregar} busy={busy === 'subir'} compact />
      </div>
    </section>
  )
}

/** 02-12 (el dueño): lo apartado de un lote YA IMPRESO, por tipo. La cancelada va en rojo y con su venta: el papel ya
 *  salió, así que quien arma los paquetes tiene que sacar ese paquete (antes todo decía «en espera (no sale)»). */
function ApartadosDelLote({ total, det }: { total: number; det?: { venta: string | null; tipo: 'espera' | 'cancelado' | 'enviada'; quien: string | null }[] }) {
  if (!total) return null
  // Versión anterior de la API (sin detalle): como antes.
  if (!det) return <div className="mt-0.5 text-[11px] text-atencion-texto">{total} apartada{total === 1 ? '' : 's'} (no sale{total === 1 ? '' : 'n'})</div>
  const de = (t: string) => det.filter(x => x.tipo === t)
  const canc = de('cancelado'), esp = de('espera'), env = de('enviada')
  const s = (n: number) => (n === 1 ? '' : 's')
  return (
    <div className="mt-0.5 space-y-0.5 text-[11px] leading-snug">
      {canc.length > 0 && (
        <div className="font-medium text-problema-texto" title="Su etiqueta ya está impresa: saca ese paquete, no lo despaches">
          ✕ {canc.length} cancelada{s(canc.length)}: no la{s(canc.length)} despaches
          {canc.map(x => <span key={`${x.venta}-c`} className="block font-normal">venta {x.venta ?? '—'}{x.quien ? ` · ${x.quien}` : ''}</span>)}
        </div>
      )}
      {esp.length > 0 && <div className="text-atencion-texto">⏸ {esp.length} en espera (no sale{esp.length === 1 ? '' : 'n'} hasta liberarla{s(esp.length)})</div>}
      {env.length > 0 && <div className="text-texto-tenue">{env.length} ya enviada{s(env.length)} por fuera</div>}
    </div>
  )
}

/** «Pasar lista» (18-12, mig. 229): marca cada paquete Empacado / Falta algo antes de cerrar la jornada.
 *  18-12 (el dueño): solo el ícono, sin texto (más sencillo); el avance va en el título al pasar el mouse. */
function BotonPasarLista({ lista, href = '/despachos/lista' }: { lista?: { total: number; ok: number; falta: number }; href?: string }) {
  const l = lista ?? { total: 0, ok: 0, falta: 0 }
  const usada = l.ok + l.falta > 0
  const completa = usada && l.ok === l.total
  const titulo = href !== '/despachos/lista' ? 'Lista de la jornada anterior (ya cerrada): ver y marcar' : usada
    ? `Pasar lista: ${l.ok} de ${l.total} empacados${l.falta ? `, ${l.falta} con novedad` : ''}`
    : 'Pasar lista: marca cada paquete antes de cerrar la jornada'
  return (
    <Link href={href} title={titulo} aria-label={titulo}
      className={`btn-secondary relative inline-flex items-center gap-1.5 px-2.5 text-sm ${completa ? '!border-marca-linea-media !text-marca-texto-medio' : ''}`}>
      <IconoLista />
      <Nuevo clave="pasar_lista" />
      {l.falta > 0 && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-alerta-solido-apagado ring-2 ring-tarjeta" />}
    </Link>
  )
}

/** Botón «👁 ZOOM» = Estado ZOOM (16-12, mig. 228): punto rojo si hay devoluciones, naranja si solo hay novedades (sin ignorar). */
function BotonEstadoZoom() {
  const { zoom_devueltos: d, zoom_novedades: n } = useAvisos()
  const punto = d > 0 ? { c: 'bg-problema-vivo', t: `${d} devolución${d === 1 ? '' : 'es'} en ZOOM` }
    : n > 0 ? { c: 'bg-alerta-solido-apagado', t: `${n} novedad${n === 1 ? '' : 'es'} en ZOOM` } : null
  const titulo = `Estado ZOOM de tus guías${punto ? `: ${punto.t}` : ''}`
  return (
    <Link href="/despachos/rastreo" className="btn-secondary relative inline-flex items-center gap-1.5 text-sm" title={titulo} aria-label={titulo}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]">
        <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
      ZOOM<Nuevo clave="zoom_despachos" />
      {punto && <span className={`absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full ring-2 ring-tarjeta ${punto.c}`} />}
    </Link>
  )
}
