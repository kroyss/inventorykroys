'use client'
import SituacionChip, { type Situacion } from './SituacionChip'
import { usePrimera } from '@/lib/primera'
import { rellenarVariables } from '@/lib/variablesTexto'
import CambiarStock from './CambiarStock'
import TextoConPublicaciones from './TextoConPublicaciones'
import { AbrirFicha } from './FichaPublicacion'
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { DatosProductos } from './DatosProducto'
import MiIA from '@/components/miia/MiIA'
import { Nuevo } from '@/components/ui/Nuevo'
import { RespuestasRapidas, LoAprendido } from './RespuestasRapidas'
import { IaAutomatica } from './IaAutomatica'
import { BotonDatos, CorregirIA } from '@/components/ia/CorregirIA'
import { useSearchParams } from 'next/navigation'
import { Tabs, Pagination, EmptyState, Cargando, StatusBadge } from '@/components/ui'
import { EncabezadoInfo } from '@/components/ui/Info'
import { CREDITOS_TXT, Sugerencias, UsoIA, avisarUsoIA, type Sugerencia } from '@/components/preguntas/AyudaIA'
import { PreguntasPrevias } from '@/components/preguntas/PreguntasPrevias'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { problemasDelTexto, revisarTexto, plantillaAplica, condicionPlantilla, idPlantilla, type Plantilla } from '@/lib/preguntasTexto'
import { conflictoPesos, envioGratisAhora, huecoVariasUnidades, textoHueco, type PesoVinculado, type TablasEnvio } from '@/lib/mlShipping'
import AvisoPesos from './AvisoPesos'
import { useAlActualizar } from '@/lib/useAlActualizar'

interface Pregunta {
  id: string; item_id: string; item_titulo: string | null; item_permalink: string | null; item_estado: string | null; item_imagen?: string | null; item_variantes?: number | null; datos_guardados?: number
  texto: string; estado: string; fecha: string
  respuesta: string | null; respuesta_estado: string | null; respuesta_fecha: string | null
  borrador: string | null; borrador_confianza: 'alta' | 'media' | 'baja' | null; borrador_falta: string | null
  borrador_web: boolean; borrador_at: string | null
  /** Respuesta rápida que el sistema eligió (sin IA, probada en el historial): lib/sugerenciasServidor.ts */
  sugerida?: { plantilla: string; titulo: string; texto: string; respaldo: number; sin_confirmar: boolean; por_palabras?: string[]; revisada?: boolean; agregado?: boolean } | null
  probable?: string | null      // sin sugerida: el botón más probable (se resalta)
  cuenta: string; respondida_por: string | null; por_ia?: boolean; por_ia_total?: boolean; por_escape?: boolean; escape_motivos?: string | null
  producto_code: string | null; producto_nombre: string | null; producto_stock: number | null
  producto_precio: number | null
  comprador_id: string | null; previas: number
  item_precio: number | null; item_precio_original: number | null; item_moneda: string | null
  item_peso?: number | null    // peso del portal de MercadoEnvíos o del producto (para el envío gratis por transportista)
  item_pesos?: PesoVinculado[] | null   // vinculada a varios productos de distinto peso (21-10): ver AvisoPesos
  envio_activo?: boolean       // la empresa tiene Promociones: se muestra el envío gratis (o que falta el peso)
  item_situacion?: Situacion   // activa / agotada / pausada (catálogo de ML)
  item_disponible?: number | null   // unidades disponibles en ML (suma de variantes)
}

// Precio para decidir (regla de los $3, respuesta rápida en verde): SOLO el de MercadoLibre
// (el que ve el comprador, con la promoción). El del inventario no aplica aquí.
function precioUSD(p: Pregunta) {
  return p.item_precio && (p.item_moneda ?? 'USD') === 'USD' ? p.item_precio : null
}

// Link a la publicación: el que trajo ML o, si ML no dejó leerla, armado con el código.
function linkPublicacion(p: Pregunta) {
  if (p.item_permalink) return p.item_permalink
  const m = /^(ML[A-Z]|MCO)(\d+)$/.exec(p.item_id)
  if (!m) return null
  const dominio = m[1] === 'MCO' ? 'com.co' : 'com.ve'
  return `https://articulo.mercadolibre.${dominio}/${m[1]}-${m[2]}-_JM`
}

/** Miniatura de la publicación (como en ML): títulos parecidos se distinguen de un vistazo. Abre su ficha encima. */
function Foto({ p, chica = false }: { p: Pregunta; chica?: boolean }) {
  const link = linkPublicacion(p)
  const tam = chica ? 'w-10 h-10' : 'w-12 h-12 sm:w-14 sm:h-14'
  const caja = `${tam} shrink-0 rounded-lg border border-linea bg-foto overflow-hidden flex items-center justify-center`
  const img = p.item_imagen
    ? <img src={p.item_imagen} alt="" loading="lazy" className="w-full h-full object-contain" />
    : <svg viewBox="0 0 24 24" className="w-5 h-5 text-texto-minimo" fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="M21 17l-5-5-9 8" /></svg>
  return link
    ? <AbrirFicha item={p.item_id} className={`${caja} hover:border-linea-fuerte`}>{img}</AbrirFicha>
    : <div className={caja}>{img}</div>
}

/** Producto de la pregunta: nombre del sistema (o título de ML) + código + stock. */
// Límite de precio de las respuestas rápidas (p. ej. "menos de $3 → mínimo 2 unidades"):
// debajo de él el precio se resalta para responder con la regla correcta.
function umbralDe(plantillas: Plantilla[]) {
  const h = plantillas.map(p => p.precio_hasta).filter((x): x is number => typeof x === 'number' && x > 0)
  return h.length ? Math.min(...h) : null
}
const usd = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function Producto({ p, umbral = null }: { p: Pregunta; umbral?: number | null }) {
  const nombre = p.producto_nombre ?? p.item_titulo
  const link = linkPublicacion(p)
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
      {link
        ? <AbrirFicha item={p.item_id}
            className={`line-clamp-2 sm:truncate max-w-[30rem] hover:underline underline-offset-2 ${nombre ? 'font-medium text-texto' : 'text-texto-tenue'}`}>
            {nombre ?? 'Publicación sin vincular a un producto'}
          </AbrirFicha>
        : nombre
          ? <span className="font-medium text-texto line-clamp-2 sm:truncate max-w-[30rem]">{nombre}</span>
          : <span className="text-texto-tenue">Publicación sin vincular a un producto</span>}
      {p.producto_code && <span className="hidden sm:inline font-mono text-texto-apagado">{p.producto_code}</span>}
      <SituacionChip s={p.item_situacion} disp={p.item_disponible} item={p.item_id} origen="preguntas" />
      <Precio p={p} umbral={umbral} />
      {p.producto_stock !== null && (
        <span className={p.producto_stock > 0 ? 'text-bien-texto' : 'text-problema-texto-suave'} title="Stock del sistema (tu inventario), no el de la publicación">
          {p.producto_stock > 0 ? `${p.producto_stock} en stock` : 'Sin stock'}
        </span>
      )}
      {!!p.item_variantes && <VerVariantes item={p.item_id} n={p.item_variantes} />}
      <span className="hidden sm:inline font-mono text-texto-apagado">{p.item_id}</span>
    </span>
  )
}

/** "Ver variantes" (como en ML): ventana con cada combinación y su stock, leído de ML al abrirla. */
function VerVariantes({ item, n }: { item: string; n: number }) {
  const [abierta, setAbierta] = useState(false)
  const [datos, setDatos] = useState<{ atributos: string[]; filas: { valores: string[]; stock: number }[] } | { error: string } | null>(null)
  const abrir = async () => {
    setAbierta(true); setDatos(null)
    const r = await fetch(`/api/preguntas/variantes?item=${item}`)
    const d = await r.json().catch(() => ({ error: 'No se pudo leer' }))
    setDatos(r.ok ? d : { error: d.error ?? 'No se pudo leer' })
  }
  useEffect(() => {
    if (!abierta) return
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierta(false) }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [abierta])
  return <>
    <button type="button" onClick={abrir} className="text-info-texto hover:underline underline-offset-2 font-medium">Ver variantes ({n})</button>
    {abierta && (
      <div className="fixed inset-0 z-50 bg-velo/40 flex items-center justify-center p-4" onClick={() => setAbierta(false)} role="dialog" aria-label="Stock por variante">
        <div className="bg-tarjeta rounded-xl shadow-2xl w-full max-w-md max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-linea-suave">
            <h3 className="text-base font-semibold text-texto-fuerte">Stock por variante</h3>
            <button onClick={() => setAbierta(false)} className="text-texto-apagado hover:text-texto-medio text-xl leading-none" aria-label="Cerrar">✕</button>
          </div>
          <div className="overflow-y-auto">
            {!datos ? <p className="px-5 py-6 text-sm text-texto-apagado">Leyendo de MercadoLibre…</p>
              : 'error' in datos ? <p className="px-5 py-6 text-sm text-problema-texto-suave">{datos.error}</p>
              : datos.filas.length === 0 ? <p className="px-5 py-6 text-sm text-texto-tenue">Esta publicación ya no tiene variantes.</p>
              : (
                <table className="w-full text-sm">
                  <thead className="bg-suave text-xs text-texto-tenue sticky top-0">
                    <tr>
                      {datos.atributos.map(a => <th key={a} className="px-5 py-2 text-left font-medium">{a}</th>)}
                      <th className="px-5 py-2 text-right font-medium">Stock</th>
                    </tr>
                  </thead>
                  <tbody>
                    {datos.filas.map((f, i) => (
                      <tr key={i} className="border-t border-linea-suave">
                        {f.valores.map((v, j) => <td key={j} className="px-5 py-2.5 text-texto">{v}</td>)}
                        <td className={`px-5 py-2.5 text-right num ${f.stock > 0 ? 'text-texto' : 'text-problema-texto-suave'}`}>{f.stock} u.</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
          </div>
        </div>
      </div>
    )}
  </>
}
/** Precio en MercadoLibre ahora (con la promoción; el anterior, tachado). */
function Precio({ p, umbral }: { p: Pregunta; umbral: number | null }) {
  if (!p.item_precio) return null
  const simbolo = (p.item_moneda ?? 'USD') === 'USD' ? '$' : `${p.item_moneda} `
  const ref = precioUSD(p)
  const bajo = umbral !== null && ref !== null && ref < umbral
  return (
    <span className="inline-flex max-w-full min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5" title="Precio en MercadoLibre ahora (con la promoción, si hay)">
      <span className={`font-semibold num ${bajo ? 'text-atencion-texto-medio bg-atencion-fondo ring-1 ring-inset ring-atencion-linea rounded-full px-2 py-0.5' : 'text-texto'}`}>
        {simbolo}{usd(p.item_precio)}{bajo && ` · menos de $${umbral}`}
      </span>
      {p.item_precio_original && <span className="text-xs text-texto-apagado line-through num">{simbolo}{usd(p.item_precio_original)}</span>}
      <EnvioGratis p={p} />
    </span>
  )
}

/** Envío gratis AL PRECIO DE AHORA (con la promo, si hay): por ZOOM y TEALCA, solo TEALCA o cobro a destino.
 *  Cuando la promoción termina el precio vuelve (se relee cada 30 min) y esto cambia solo. */
// Tablas ZOOM y TEALCA de Ajustes (19-10): llegan con la lista; sin ellas, las de respaldo.
const TablasEnvioCtx = createContext<TablasEnvio | undefined>(undefined)

function EnvioGratis({ p }: { p: Pregunta }) {
  const tablas = useContext(TablasEnvioCtx)
  const e = envioGratisAhora(p.item_peso, precioUSD(p), p.item_precio_original, tablas)
  // Con la promo, 1 unidad sigue gratis pero 2 o 3 no (24-10): el comprador que lleva varios se queda sin envío gratis.
  const hueco = e ? huecoVariasUnidades(p.item_peso, precioUSD(p), p.item_precio_original, tablas, p.item_disponible) : null
  if (!e) return p.envio_activo && precioUSD(p) ? (
    <span className="text-[11px] rounded-full px-2 py-0.5 ring-1 ring-inset ring-linea text-texto-apagado whitespace-nowrap"
      title="Esta publicación no tiene peso: no está en el portal de MercadoEnvíos (pausada o sin envío configurado) ni vinculada a un producto con peso">
      Envío: sin peso
    </span>) : null
  const estilo = e.estado === 'ambas' ? 'text-bien-texto-medio bg-bien-fondo ring-bien-linea'
    : e.estado === 'tealca' ? 'text-atencion-texto-fuerte bg-atencion-fondo-fuerte ring-atencion-linea-media font-semibold' : 'text-problema-texto bg-problema-fondo ring-problema-linea font-semibold'
  const txt = e.estado === 'ambas' ? 'Gratis ZOOM y TEALCA' : e.estado === 'tealca' ? '⚠ SOLO TEALCA' : '⚠ Sin envío gratis'
  return (
    <>
      <span className={`text-[11px] rounded-full px-2 py-0.5 ring-1 ring-inset whitespace-nowrap ${estilo}`}
        title={`${e.texto}${e.porPromo ? ' — por la promoción: al terminar vuelve a su envío normal' : ''} · mínimos para su peso: ZOOM $${e.minZoom} · TEALCA $${e.minTealca}`}>
        {/* 13-11 (el dueño): corto; «por la promo» queda en el texto al pasar el mouse. */}
        {txt}
      </span>
      <AvisoPesos c={conflictoPesos(p.item_pesos, precioUSD(p), tablas)} />
      {hueco && (
        <span className="max-w-full text-[11px] rounded-full px-2 py-0.5 ring-1 ring-inset sm:whitespace-nowrap text-problema-texto bg-problema-fondo ring-problema-linea font-semibold"
          title={`${textoHueco(hueco)}. Si pregunta por llevar varios, avísale o baja la promo.`}>
          ⚠ Comprando {hueco.unidades}: sin envío gratis
        </span>
      )}
    </>
  )
}

interface Cuenta { id: number; nickname: string; estado: string; ultima_sync: string | null; ultimo_error: string | null }
interface Datos {
  preguntas: Pregunta[]; total: number; page: number; tam: number
  contadores: { pendientes: number; respondidas: number; cerradas_sin_respuesta: number }
  cuentas: Cuenta[]; configuracion: { ml: boolean; ia: boolean }
  tablasEnvio?: TablasEnvio | null
  plantillas: Plantilla[]
  tasa_bcv?: number | null
}
type Vista = 'pendientes' | 'respondidas' | 'cuentas'

function hace(fecha: string) {
  const min = Math.round((Date.now() - new Date(fecha).getTime()) / 60000)
  if (min < 1) return 'recién'
  if (min < 60) return `hace ${min} min`
  const h = Math.round(min / 60)
  if (h < 48) return `hace ${h} h`
  return `hace ${Math.round(h / 24)} días`
}

const ESTADO_RESP: Record<string, { status: string; label: string }> = {
  ANSWERED: { status: 'FINALIZADA', label: 'Respondida' },
  CLOSED_UNANSWERED: { status: 'INCONSISTENTE', label: 'Cerrada sin respuesta' },
  BANNED: { status: 'INCONSISTENTE', label: 'Bloqueada por ML' },
  DELETED: { status: 'INACTIVO', label: 'Eliminada' },
  DISABLED: { status: 'INACTIVO', label: 'Deshabilitada' },
  UNDER_REVIEW: { status: 'PAGO_VERIFICADO', label: 'En revisión de ML' },
}

// isAdmin = "Configurar automatizaciones" (pestaña Configuración); conectar cuentas y reponer stock
// son permisos aparte (lib/permisos.ts).
export default function PreguntasClient({ isAdmin, puedeCuentas, puedeReponer, iaAutomatica = false, verAvisosInternos = false, miIA = false, envioPorPeso = false, inicial = null }: { isAdmin: boolean; puedeCuentas: boolean; puedeReponer: boolean; iaAutomatica?: boolean; miIA?: boolean
  /** 12-11 (rapidez): la primera página de Sin responder, ya en el HTML. */
  inicial?: unknown
  /** 08-11: con pesos cargados el envío gratis sale del cálculo por peso: «Lo aprendido» (envío sí/no) no se muestra. */
  envioPorPeso?: boolean
  /** Solo la organización dueña de la plataforma (22-10): "envío gratis sin confirmar" confundía a los Fundadores. */
  verAvisosInternos?: boolean }) {
  // ?vista=cuentas abre Políticas y respuestas rápidas (las cuentas de ML están en /cuentas-ml).
  const pedida = useSearchParams().get('vista')
  const [vista, setVista] = useState<Vista>(isAdmin && pedida === 'cuentas' ? 'cuentas' : 'pendientes')
  const [subConfig, setSubConfig] = useState<'mi_ia' | 'respuestas' | 'aprendido' | 'ia' | 'ia_auto'>(miIA ? 'mi_ia' : 'respuestas')
  const [page, setPage] = useState(1)
  const [q, setQ] = useState('')
  const [datos, setDatos] = useState<Datos | null>(null)
  // Sugeridas cuyo cuadro se cambió (no entran en "Enviar las sugeridas") y el envío en lote.
  const [editadas, setEditadas] = useState<Set<string>>(new Set())
  const [enviandoLote, setEnviandoLote] = useState<{ hechas: number; total: number } | null>(null)
  const confirmar = useConfirm()
  // De qué pestaña son los `datos` que hay en pantalla. Al pasar de Historial a Sin responder,
  // durante el viaje al servidor seguían los del Historial (ya respondidas) dibujados como
  // tarjetas pendientes. Mientras no coincida, se muestra "Cargando".
  const [datosDe, setDatosDe] = useState<string | null>(null)
  const ultimoPedido = useRef(0)
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)

  const primera = usePrimera(inicial as Datos | null)
  const cargar = useCallback(async () => {
    const v = vista === 'respondidas' ? 'respondidas' : 'pendientes'
    const n = ++ultimoPedido.current
    const pre = primera()
    if (pre && v === 'pendientes' && page === 1 && !q) { setDatos(pre); setDatosDe(v); return }
    const r = await fetch(`/api/preguntas?vista=${v}&page=${page}&q=${encodeURIComponent(q)}`)
    const d = await r.json().catch(() => ({}))
    // Una respuesta vieja (de la pestaña o página anterior) que llega tarde no pisa la actual.
    if (n !== ultimoPedido.current) return
    if (!r.ok) { setAviso({ tipo: 'error', texto: d.error ?? 'No se pudo cargar' }); return }
    setDatos(d)
    setDatosDe(v)
  }, [vista, page, q, primera])

  useEffect(() => { cargar() }, [cargar])
  // Refresco suave cada minuto (el cron trae lo nuevo de ML).
  useEffect(() => { const t = setInterval(cargar, 60_000); return () => clearInterval(t) }, [cargar])

  // 18-11: «Actualizar ahora» pasó a la central de actualización (botón de arriba): al terminar, se relee.
  useAlActualizar(['preguntas'], () => { cargar() })

  // Vuelta del OAuth de MercadoLibre (?conectada= / ?ml_error=)
  useEffect(() => {
    const p = new URLSearchParams(window.location.search)
    const ok = p.get('conectada'), err = p.get('ml_error')
    if (ok || err) {
      setAviso(ok ? { tipo: 'ok', texto: `Cuenta ${ok} conectada. Trayendo sus preguntas…` } : { tipo: 'error', texto: err! })
      window.history.replaceState(null, '', '/preguntas')
      // Cuenta recién conectada: se traen sus preguntas ya (sin esperar a la central de actualización).
      if (ok) { setVista('pendientes'); fetch('/api/preguntas/sincronizar', { method: 'POST' }).catch(() => null).then(() => cargar()) }
      else setVista('cuentas')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const sinCuentas = datos && datos.cuentas.filter(c => c.estado === 'activa').length === 0
  const cont = datos?.contadores

  return (
    <TablasEnvioCtx.Provider value={datos?.tablasEnvio ?? undefined}>
    <div className="space-y-4">
      {/* 18-11 (el dueño, como en Stock y Calificaciones): cómo funciona va en la ⓘ. */}
      <EncabezadoInfo title="Preguntas" subtitle="Las preguntas de todas tus cuentas de MercadoLibre en una bandeja"
        info={<>
          <li>Abre una pregunta: ves la publicación y lo que ese comprador preguntó antes.</li>
          <li>Responde escribiendo, con una <b className="font-medium text-texto">respuesta rápida</b> o con <b className="font-medium text-texto">Proponer con IA</b>: lo que propone no sale sin que lo revises.</li>
          <li>Si la IA no encuentra un dato en la publicación o en tus políticas, la propuesta sale con <b className="font-medium text-texto">confianza baja</b> y te dice qué revisar.</li>
          <li><b className="font-medium text-texto">Historial</b>: lo ya respondido.{isAdmin ? <> <b className="font-medium text-texto">Configuración</b>: Mi IA, datos de cada producto y respuestas rápidas.</> : null}</li>
        </>}
        actions={<>
          <UsoIA />
        </>} />

      {datos && (!datos.configuracion.ml || !datos.configuracion.ia) && (
        <div className="bg-atencion-fondo border border-atencion-linea text-atencion-texto-medio px-4 py-2.5 rounded-lg text-sm">
          Falta configurar en el servidor:{' '}
          {[!datos.configuracion.ml && 'la app de MercadoLibre', !datos.configuracion.ia && 'la clave de la IA'].filter(Boolean).join(' y ')}.
        </div>
      )}
      {aviso && (
        <div className={`px-4 py-2.5 rounded-lg text-sm border flex items-start gap-3 ${aviso.tipo === 'ok' ? 'bg-bien-fondo border-bien-linea text-bien-texto-medio' : 'bg-problema-fondo border-problema-linea text-problema-texto'}`}>
          <span className="flex-1">{aviso.texto}</span>
          <button onClick={() => setAviso(null)} className="opacity-60 hover:opacity-100" aria-label="Cerrar">✕</button>
        </div>
      )}

      <Tabs value={vista} onChange={v => { setVista(v); setPage(1) }} items={[
        { value: 'pendientes', label: 'Sin responder', count: cont?.pendientes },
        { value: 'respondidas', label: 'Historial', count: cont?.respondidas },
        ...(isAdmin ? [{ value: 'cuentas' as const, label: <>Configuración{miIA && <Nuevo clave="mi_ia" />}</> }] : []),
      ]} />

      {vista === 'cuentas' ? (
        datos ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {/* 10-11 (el dueño): Mi IA, Datos de productos, Respuestas rápidas; «IA en prueba» (22-11, antes «Respuesta automática con IA») solo la plataforma. */}
              {([['mi_ia', 'Mi IA'], ['ia', 'Políticas para la IA'], ['aprendido', 'Datos de productos'], ['respuestas', 'Respuestas rápidas'], ['ia_auto', 'IA en prueba']] as const).filter(([k]) => (k !== 'ia_auto' || verAvisosInternos) && (k !== 'mi_ia' || miIA) && k !== 'ia').map(([k, t]) => (
                <button key={k} onClick={() => setSubConfig(k)}
                  className={`px-3 py-1.5 rounded-full text-sm border ${subConfig === k ? 'bg-principal text-sobre-principal border-principal' : 'bg-tarjeta border-linea text-texto-suave hover:border-linea-control'}`}>{t}{k === 'mi_ia' && <Nuevo clave="mi_ia" />}</button>
              ))}
            </div>
            {subConfig === 'mi_ia' && miIA && <MiIA />}
            {subConfig === 'respuestas' && <RespuestasRapidas iniciales={datos.plantillas} onGuardado={cargar} />}
            {subConfig === 'aprendido' && <>{!envioPorPeso && <LoAprendido />}<DatosProductos /></>}
            {/* 12-11: «Políticas para la IA» (texto libre) eliminada: la reemplaza Mi IA. */}
            {subConfig === 'ia_auto' && iaAutomatica && verAvisosInternos && <IaAutomatica interno={verAvisosInternos} onMiIA={miIA ? () => setSubConfig('mi_ia') : undefined} />}
            {subConfig === 'ia_auto' && !iaAutomatica && verAvisosInternos && (
              <div className="max-w-xl rounded-xl border border-linea bg-tarjeta p-5 shadow-sm space-y-2">
                <h2 className="font-semibold text-texto-fuerte">Respuesta automática con IA</h2>
                <p className="text-sm text-texto-suave">La IA contesta sola las preguntas y los mensajes en que está segura, a toda hora; lo delicado queda escrito para tu equipo.</p>
                <p className="text-sm text-texto-suave">Disponible en los planes <b>Automatizaciones</b> y <b>Completo</b>, con créditos de IA incluidos cada mes.</p>
                <a href="/mi-plan" className="inline-block px-4 py-2 rounded-lg bg-principal text-sobre-principal text-sm">Ver Mi plan</a>
              </div>
            )}
          </div>
        ) : <Cargando />
      ) : !datos || datosDe !== (vista === 'respondidas' ? 'respondidas' : 'pendientes') ? <Cargando /> : sinCuentas && datos.total === 0 ? (
        <div className="bg-tarjeta rounded-xl border border-linea shadow-sm">
          <EmptyState message="Aquí llegan las preguntas de todas tus cuentas de MercadoLibre, y la IA te propone cada respuesta para que solo la revises y publiques. Conecta tu cuenta para empezar: nunca se publica nada sin que tú lo revises."
            cta={puedeCuentas
              ? <a href="/conectar" className="btn-primary text-sm">Conectar ahora</a>
              : <span className="text-xs text-texto-apagado">Pídele a un administrador que conecte las cuentas.</span>} />
        </div>
      ) : (
        <>
          {vista === 'respondidas' && (
            <input type="search" value={q} onChange={e => { setQ(e.target.value); setPage(1) }}
              placeholder="Buscar en preguntas, respuestas o publicaciones…"
              className="border border-linea-control rounded-lg px-3 py-2 text-sm w-full md:w-96" />
          )}
          {datos.preguntas.length === 0 ? (
            <div className="bg-tarjeta rounded-xl border border-linea shadow-sm">
              <EmptyState message={vista === 'pendientes' ? 'No hay preguntas sin responder. Todo al día.' : 'Sin resultados.'} />
            </div>
          ) : vista === 'pendientes' ? (
            <div className="space-y-3">
              {(() => {
                const listas = datos.preguntas.filter(p => !p.borrador && p.sugerida && !p.sugerida.agregado && !editadas.has(p.id))
                if (!listas.length && !enviandoLote) return null
                const enviarLote = async () => {
                  const ok = await confirmar({
                    title: `Enviar ${listas.length} respuesta${listas.length === 1 ? '' : 's'} sugerida${listas.length === 1 ? '' : 's'}`,
                    message: 'Se publican tal cual en MercadoLibre (no se pueden editar después):\n\n' +
                      listas.slice(0, 12).map(p => `• "${p.texto.slice(0, 60)}" → ${p.sugerida!.titulo}`).join('\n') +
                      (listas.length > 12 ? `\n… y ${listas.length - 12} más` : ''),
                    confirmText: `Enviar ${listas.length}`,
                  })
                  if (!ok) return
                  let publicadas = 0
                  const fallas: string[] = []
                  setEnviandoLote({ hechas: 0, total: listas.length })
                  for (const [i, p] of listas.entries()) {
                    const s = p.sugerida!
                    const r = await fetch(`/api/preguntas/${p.id}/responder`, {
                      method: 'POST', headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ texto: s.texto, fuente: 'sugerida', base: s.texto, plantilla: s.plantilla }),
                    }).catch(() => null)
                    const d = r ? await r.json().catch(() => ({})) : {}
                    if (r?.ok && d.publicada) publicadas++
                    else fallas.push(`"${p.texto.slice(0, 40)}": ${d.error ?? d.aviso ?? 'no se pudo'}`)
                    setEnviandoLote({ hechas: i + 1, total: listas.length })
                  }
                  setEnviandoLote(null)
                  setAviso(fallas.length
                    ? { tipo: 'error', texto: `${publicadas} publicadas · ${fallas.length} con problema: ${fallas.join(' · ')}` }
                    : { tipo: 'ok', texto: `${publicadas} respuestas sugeridas publicadas.` })
                  cargar()
                }
                return (
                  <div className="rounded-xl border border-info-linea bg-info-fondo px-4 py-3 flex flex-wrap items-center gap-3 text-sm text-info-texto-fuerte">
                    <span className="flex-1 min-w-[14rem]">
                      {enviandoLote
                        ? <>Publicando {enviandoLote.hechas} de {enviandoLote.total}…</>
                        : <><b>{listas.length}</b> pregunta{listas.length === 1 ? '' : 's'} con respuesta sugerida, ya escrita abajo. Revísalas de un vistazo; las que cambies no entran.</>}
                    </span>
                    <button data-uso="preg_enviar_lote" onClick={enviarLote} disabled={!!enviandoLote || !listas.length} className="btn-primary text-sm whitespace-nowrap">
                      Enviar las {listas.length} sugeridas
                    </button>
                  </div>
                )
              })()}
              {datos.preguntas.map(p => (
                <TarjetaPendiente key={p.id} p={p} esAdmin={puedeReponer} verAvisosInternos={verAvisosInternos} iaLista={datos.configuracion.ia} plantillas={datos.plantillas} tasa={datos.tasa_bcv ?? null}
                  onRespondida={msg => { setAviso(msg); cargar() }}
                  onCambioSugerida={(id, intacta) => setEditadas(e => { const n = new Set(e); if (intacta) n.delete(id); else n.add(id); return n })} />
              ))}
            </div>
          ) : (
            <div className="bg-tarjeta rounded-xl border border-linea shadow-sm divide-y divide-linea-suave">
              {datos.preguntas.map(p => <FilaHistorial key={p.id} p={p} />)}
            </div>
          )}
          <div className="bg-tarjeta rounded-xl border border-linea overflow-hidden">
            <Pagination total={datos.total} page={page} pageSize={datos.tam} onChange={setPage} />
          </div>
        </>
      )}
    </div>
    </TablasEnvioCtx.Provider>
  )
}

// ── Pregunta sin responder ─────────────────────────────────────────────────
function TarjetaPendiente({ p, esAdmin, verAvisosInternos, iaLista, plantillas, tasa, onRespondida, onCambioSugerida }: {
  p: Pregunta; esAdmin: boolean; verAvisosInternos: boolean; iaLista: boolean; plantillas: Plantilla[]; tasa: number | null; onRespondida: (a: { tipo: 'ok' | 'error'; texto: string }) => void
  /** Avisa si el cuadro sigue con la sugerida sin cambios (entra en "Enviar las sugeridas"). */
  onCambioSugerida?: (id: string, intacta: boolean) => void
}) {
  const confirm = useConfirm()
  // Sin borrador de la IA, la sugerida (respuesta rápida elegida por el sistema) viene ya escrita.
  const sug = !p.borrador ? p.sugerida ?? null : null
  const [texto, setTextoCrudo] = useState(p.borrador ?? sug?.texto ?? '')
  // De dónde salió el texto (se guarda al publicar, migración 062): IA, parecida, rápida, sugerida o propia.
  const [origen, setOrigen] = useState<{ fuente: 'ia' | 'parecida' | 'rapida' | 'sugerida' | 'propia'; base: string; plantilla?: string }>(
    p.borrador ? { fuente: 'ia', base: p.borrador }
    : sug ? { fuente: 'sugerida', base: sug.texto, plantilla: sug.plantilla }
    : { fuente: 'propia', base: '' })
  const setTexto = (t: string) => {
    setTextoCrudo(t)
    if (sug) onCambioSugerida?.(p.id, t.trim() === sug.texto.trim())
  }
  const usar = (t: string, fuente: 'ia' | 'parecida' | 'rapida', plantilla?: string) => { setTexto(t); setOrigen({ fuente, base: t, plantilla }) }
  const [eliminando, setEliminando] = useState(false)
  const [meta, setMeta] = useState({ confianza: p.borrador_confianza, falta: p.borrador_falta, web: p.borrador_web })
  const [pidiendo, setPidiendo] = useState<null | 'normal' | 'web'>(null)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [nota, setNota] = useState<string | null>(null)
  const [notasNuevas, setNotasNuevas] = useState(0)   // avisa a DatosDeItem que se anotó uno
  const [sugerencias, setSugerencias] = useState<Sugerencia[]>([])
  useEffect(() => {
    let vivo = true
    fetch(`/api/preguntas/${p.id}/sugerencias`).then(r => r.ok ? r.json() : null).then(d => { if (vivo && d) setSugerencias(d.sugerencias) })
    return () => { vivo = false }
  }, [p.id])
  const problemas = texto.trim() ? problemasDelTexto(texto) : []
  const avisosTexto = texto.trim() ? revisarTexto(texto).avisos : []
  const [estadoItem, setEstadoItem] = useState(p.item_estado)
  const pausada = !!estadoItem && estadoItem !== 'active'

  const proponer = async (web: boolean) => {
    setPidiendo(web ? 'web' : 'normal'); setError(null)
    try {
      const r = await fetch(`/api/preguntas/${p.id}/borrador`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ web }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setError(d.error ?? 'La IA no respondió'); return }
      usar(d.borrador.respuesta, 'ia')
      setMeta({ confianza: d.borrador.confianza, falta: d.borrador.falta_dato, web: d.borrador.web })
      avisarUsoIA()
    } finally { setPidiendo(null) }
  }

  // Sin confirmación (07-10-2026, pedido del dueño): el texto ya está a la vista y revisado en la
  // tarjeta; "Publicar respuesta" publica directo para responder más rápido.
  const enviar = async () => {
    if (enviando) return
    setEnviando(true); setError(null)
    try {
      const r = await fetch(`/api/preguntas/${p.id}/responder`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texto, ...origen }),
      })
      const d = await r.json().catch(() => ({}))
      if (d.codigo === 'item_inactivo') setEstadoItem('paused')
      // Ya estaba respondida (en ML, el celular u otra persona): no es un error, sale de la lista con el aviso.
      if (d.codigo === 'ya_respondida') { onRespondida({ tipo: 'ok', texto: d.error }); return }
      if (!r.ok) { setError([d.error, ...(d.problemas ?? [])].filter(Boolean).join(' · ')); return }
      onRespondida(d.publicada
        ? { tipo: 'ok', texto: `Respuesta publicada en ${p.cuenta}.` }
        : { tipo: 'error', texto: d.aviso ?? 'MercadoLibre no confirmó la publicación' })
    } finally { setEnviando(false) }
  }

  const eliminar = async () => {
    const ok = await confirm({
      title: 'Eliminar pregunta',
      message: `Se eliminará de la publicación en MercadoLibre (cuenta ${p.cuenta}). No se puede deshacer.

"${p.texto}"`,
      confirmText: 'Eliminar', danger: true,
    })
    if (!ok) return
    setEliminando(true); setError(null)
    try {
      const r = await fetch(`/api/preguntas/${p.id}`, { method: 'DELETE' })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setError(d.error ?? 'No se pudo eliminar'); return }
      onRespondida({ tipo: 'ok', texto: `Pregunta eliminada de ${p.cuenta}.` })
    } finally { setEliminando(false) }
  }

  const guardarNota = async () => {
    if (!nota?.trim()) return
    const r = await fetch('/api/preguntas/notas', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ item_id: p.item_id, texto: nota }),
    })
    if (r.ok) { setNota(null); setNotasNuevas(v => v + 1) } else { setError('No se pudo guardar el dato') }
  }

  const tonoConfianza = meta.confianza === 'alta' ? 'bg-bien-fondo text-bien-texto ring-bien-linea'
    : meta.confianza === 'media' ? 'bg-atencion-fondo text-atencion-texto ring-atencion-linea' : 'bg-problema-fondo text-problema-texto ring-problema-linea'

  return (
    <article className="bg-tarjeta rounded-xl border border-linea shadow-sm p-4 space-y-3">
      <header className="flex gap-3 text-xs text-texto-tenue">
        <Foto p={p} />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold text-texto-medio bg-relleno rounded-full px-2 py-0.5">{p.cuenta}</span>
            {pausada && <span className="text-atencion-texto bg-atencion-fondo ring-1 ring-atencion-linea rounded-full px-2 py-0.5">Publicación {estadoItem === 'paused' ? 'pausada' : estadoItem} · no se puede responder</span>}
            <span className="ml-auto whitespace-nowrap" title={new Date(p.fecha).toLocaleString('es-VE')}>{hace(p.fecha)}</span>
            {p.comprador_id && (
              <PreguntasPrevias n={p.previas} cargar={() =>
                fetch(`/api/preguntas/comprador?id=${p.comprador_id}&excluir=${p.id}`).then(r => (r.ok ? r.json() : []))} />
            )}
          </div>
          <Producto p={p} umbral={umbralDe(plantillas)} />
        </div>
      </header>

      <p className="text-base text-texto-fuerte [overflow-wrap:anywhere]">{p.texto}</p>

      <div className="space-y-2">
        {sug && texto.trim() === sug.texto.trim() && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full px-2 py-0.5 ring-1 ring-inset bg-info-fondo text-info-texto-medio ring-info-linea"
              title={sug.por_palabras?.length
                ? 'El sistema aprendió de tus respuestas que, cuando preguntan con esta palabra, eliges esta respuesta rápida.'
                : 'El sistema eligió esta respuesta rápida: con tus respuestas anteriores a preguntas así, coincidió este porcentaje de las veces.'}>
              Sugerida: {sug.titulo} · {sug.por_palabras?.length ? <>por «{sug.por_palabras.join('», «')}»</> : <>coincidió {sug.respaldo}% en tu historial</>}
            </span>
            {sug.agregado && (
              <span className="rounded-full px-2 py-0.5 ring-1 ring-inset bg-atencion-fondo text-atencion-texto-medio ring-atencion-linea"
                title="La pregunta traía otra parte. La IA le agregó una frase con un dato de la publicación: léela antes de enviar.">
                + frase agregada por la IA · revísala
              </span>
            )}
            {sug.sin_confirmar && verAvisosInternos && (
              <span className="text-atencion-texto" title="Cuando la envíes sin cambios, el sistema aprende que este producto tiene envío gratis.">
                envío gratis sin confirmar en este producto
              </span>
            )}
          </div>
        )}
        <TextoConPublicaciones value={texto} onTexto={setTexto} cuenta={p.cuenta} rows={3} maxLength={2000}
          placeholder="Escribe la respuesta o pídele una propuesta a la IA…"
          className="w-full border border-linea-control rounded-lg px-3 py-2 text-sm resize-y" />
        {(meta.confianza || meta.falta || meta.web) && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {meta.confianza && <span className={`rounded-full px-2 py-0.5 ring-1 ring-inset ${tonoConfianza}`}>Confianza {meta.confianza}</span>}
            {meta.web && <span className="rounded-full px-2 py-0.5 ring-1 ring-inset bg-atencion-fondo text-atencion-texto-medio ring-atencion-linea">Con datos de internet: verificar antes de enviar</span>}
            {meta.falta && <span className="text-texto-suave">No encontré: <b>{meta.falta}</b></span>}
          </div>
        )}
        {problemas.length > 0 && <p className="text-xs text-problema-texto-suave">MercadoLibre la rechazaría: {problemas.join(' · ')}</p>}
        {avisosTexto.length > 0 && <p className="text-xs text-atencion-texto">Ojo: {avisosTexto.join(' · ')}. Puedes publicar igual; al publicar se verifica si quedó.</p>}
        {error && <p className="text-xs text-problema-texto-suave">{error}</p>}
        {pausada && (
          <Reponer item={p.item_id} esAdmin={esAdmin} hayTexto={!!texto.trim() && problemas.length === 0}
            onRepuesta={(estado, publicar) => { setEstadoItem(estado); setError(null); if (publicar && estado === 'active') enviar() }} />
        )}
      </div>

      <Sugerencias lista={sugerencias} etiqueta="Parecidas:"
        onUsar={t => { usar(t, 'parecida'); setMeta({ confianza: null, falta: null, web: false }) }} />

      {plantillas.length > 0 && (
        <div className="flex items-center gap-1.5 min-w-0">
          {/* En celular una sola línea que se desliza con el dedo (antes ocupaba media pantalla); en computadora, varias. */}
          <span className="text-xs text-texto-apagado shrink-0">Rápidas:</span>
          <div className="flex gap-1.5 min-w-0 overflow-x-auto [scrollbar-width:none] md:flex-wrap md:overflow-visible">
          {/* Orden (27-10, pedido del dueño): la recomendada (★ azul: la más probable, o la sugerida ya escrita),
              luego las que aplican por precio (✓ verde), las demás, y al final las que no aplican a este precio. */}
          {plantillas.map((pl, i) => {
            const aplica = plantillaAplica(pl, precioUSD(p))
            const condicionada = pl.precio_desde != null || pl.precio_hasta != null
            const probable = sug ? idPlantilla(pl) === sug.plantilla : !!p.probable && pl.id === p.probable
            return { pl, i, aplica, condicionada, probable, grupo: probable ? 0 : aplica && condicionada ? 1 : aplica ? 2 : 3 }
          }).sort((a, b) => a.grupo - b.grupo || a.i - b.i).map(({ pl, i, aplica, condicionada, probable }) => {
            return (
              <button key={pl.id ?? i} type="button" data-uso="preg_rapida" onClick={() => { usar(rellenarVariables(pl.texto, { producto: p.item_titulo, precio: precioUSD(p), tasa }).texto, 'rapida', pl.id); setMeta({ confianza: null, falta: null, web: false }) }}
                title={`${probable ? (sug ? 'Es la sugerida que ya está escrita en el cuadro.\n\n' : 'La más probable para esta pregunta, según tus respuestas anteriores.\n\n') : ''}${pl.texto}\n\nPara ${condicionPlantilla(pl)}`}
                className={`shrink-0 whitespace-nowrap max-w-[12rem] truncate px-2.5 py-1 text-xs rounded-full border transition-colors ${
                  probable ? 'bg-info-fondo border-info-linea-fuerte text-info-texto-fuerte ring-2 ring-info-linea-suave font-medium hover:bg-info-fondo-fuerte'
                  : aplica && condicionada ? 'bg-marca-fondo border-marca-linea-media text-marca-texto-fuerte hover:bg-marca-fondo-fuerte'
                  : aplica ? 'bg-tarjeta border-linea-control text-texto-medio hover:border-linea-intensa'
                  : 'bg-tarjeta border-linea text-texto-apagado hover:text-texto-suave'}`}>
                {probable ? '★ ' : aplica && condicionada && '✓ '}{pl.titulo}
              </button>
            )
          })}
          </div>
        </div>
      )}

      <footer className="flex flex-wrap items-center gap-2">
        <button onClick={() => proponer(false)} disabled={!iaLista || !!pidiendo} className="btn-secondary text-sm">
          {pidiendo === 'normal' ? 'Pensando…' : texto ? 'Proponer otra' : 'Proponer con IA'}
          {pidiendo !== 'normal' && <span className="ml-1.5 text-xs font-normal text-texto-apagado">· {CREDITOS_TXT}</span>}
        </button>
        <button onClick={() => setNota(nota === null ? '' : null)} className="btn-ghost text-sm"
          title="Un dato de esta publicación que la IA debe saber la próxima vez">
          Anotar dato del producto
        </button>
        <BotonDatos itemId={p.item_id} titulo={p.item_titulo} n={(p.datos_guardados ?? 0) + notasNuevas} className="btn-ghost text-sm !text-info-texto" />
        <button onClick={eliminar} disabled={eliminando} className="btn-ghost text-sm !text-problema-texto-suave hover:!text-problema-texto"
          title="Para preguntas imprudentes u ofensivas: la quita de la publicación en MercadoLibre">
          {eliminando ? 'Eliminando…' : 'Eliminar'}
        </button>
        <button data-uso="preg_enviar" onClick={enviar} disabled={enviando || !texto.trim() || problemas.length > 0} className="btn-primary text-sm ml-auto">
          {enviando ? 'Publicando…' : 'Publicar respuesta'}
        </button>
      </footer>

      {nota !== null && (
        <div className="flex gap-2">
          <input value={nota} onChange={e => setNota(e.target.value)} maxLength={500} autoFocus
            placeholder="p. ej. Mide 30 × 20 cm y funciona con 110 V"
            className="flex-1 border border-linea-control rounded-lg px-3 py-2 text-sm" />
          <button onClick={guardarNota} className="btn-secondary text-sm">Guardar dato</button>
        </div>
      )}
    </article>
  )
}

// ── Historial ──────────────────────────────────────────────────────────────
function FilaHistorial({ p }: { p: Pregunta }) {
  const e = ESTADO_RESP[p.estado] ?? { status: 'INACTIVO', label: p.estado }
  return (
    <div className="px-4 py-3 text-sm flex gap-3">
      <Foto p={p} chica />
      <div className="min-w-0 flex-1 space-y-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-texto-tenue">
        <span className="font-semibold text-texto-medio">{p.cuenta}</span>
        <Producto p={p} />
        <span className="ml-auto whitespace-nowrap">{new Date(p.respuesta_fecha ?? p.fecha).toLocaleString('es-VE',
          { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
        <StatusBadge status={e.status} label={e.label} />
      </div>
      <p className="text-texto-fuerte [overflow-wrap:anywhere]">{p.texto}</p>
      {p.respuesta && (
        <p className="text-texto-suave pl-3 border-l-2 border-linea [overflow-wrap:anywhere]">
          {p.respuesta}
          <span className="text-xs text-texto-apagado"> · {p.por_ia ? <span className="text-info-texto">Respondió la IA{p.por_ia_total ? ' (Modo Total)' : ''}</span>
            : p.por_escape && !p.respondida_por ? <span className="text-especial-texto" title={p.escape_motivos ? `La IA se frenó: ${p.escape_motivos}` : undefined}>Frase de escape de la IA</span>
            : p.respondida_por ?? 'desde MercadoLibre'}</span>
          {/* 12-11 (el dueño): corregir a la IA en la misma línea (otro color), abre una ventana. Lo aprendido va al dato
              del producto o a la regla, y la respuesta queda marcada como Mal (cuenta en el acierto de la IA). */}
          {(p.por_ia || (p.por_escape && !p.respondida_por)) && <>
            <span className="text-xs text-texto-minimo"> · </span>
            <CorregirIA tipo="preguntas" itemId={p.item_id} producto={p.item_titulo} texto={p.texto} ia={p.respuesta}
              onGuardado={() => { if (p.por_ia) fetch('/api/preguntas/ia-auto', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ accion: 'marcar', id: p.id, marca: 'mal' }) }).catch(() => {}) }} />
            <span className="text-xs text-texto-minimo"> · </span>
            <BotonDatos itemId={p.item_id} titulo={p.item_titulo} n={p.datos_guardados ?? 0} />
          </>}
        </p>
      )}
      </div>
    </div>
  )
}

// ── Cuentas conectadas + políticas para la IA ──────────────────────────────
// Las cuentas de ML viven en su pantalla (/cuentas-ml); aquí quedan las políticas para la IA.
/** Publicación pausada (sin stock): MercadoLibre no deja responder. Reponer la cantidad desde aquí
 *  (admin) y, si ya hay respuesta escrita, publicarla en el mismo paso. */
// Publicación pausada: ML no deja responder. Se queda el aviso; el stock se cambia en la ventana única
// (CambiarStock, 21-10): todas las variantes, la gemela de la otra cuenta, reactivar si estaba pausada a mano y
// "Publicar mi respuesta al guardar" (antes "Reponer y publicar respuesta").
function Reponer({ item, esAdmin, hayTexto, onRepuesta }: {
  item: string; esAdmin: boolean; hayTexto: boolean; onRepuesta: (estado: string, publicar: boolean) => void
}) {
  const [abierta, setAbierta] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="rounded-lg bg-atencion-fondo border border-atencion-linea p-3 space-y-2 text-sm">
      <p className="text-atencion-texto-fuerte">
        <b>MercadoLibre no deja responder:</b> la publicación está pausada, casi siempre porque se quedó sin stock.
        {esAdmin ? ' Si tienes unidades, repónlas y se reactiva. Si no, elimina la pregunta.' : ' Pídele a un administrador que reponga el stock, o elimina la pregunta.'}
      </p>
      {esAdmin && (
        <button type="button" onClick={() => { setError(null); setAbierta(true) }} className="btn-secondary text-sm">Reponer stock…</button>
      )}
      {error && <p className="text-xs text-problema-texto-suave">{error}</p>}
      {abierta && (
        <CambiarStock item={item} origen="preguntas" publicar={hayTexto} onCerrar={() => setAbierta(false)}
          onGuardado={(res, publicar) => {
            const estado = [...res].reverse().find(r => r.item_id === item)?.estado ?? 'paused'
            if (estado !== 'active') { setError('Se guardó, pero MercadoLibre todavía la muestra pausada: revísala en MercadoLibre.'); return }
            onRepuesta(estado, publicar)
          }} />
      )}
    </div>
  )
}
