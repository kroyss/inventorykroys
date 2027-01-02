'use client'
import MiIA from '@/components/miia/MiIA'
import { DatosProductos } from './DatosProducto'
import { Nuevo, vistoNuevo, useNuevo } from '@/components/ui/Nuevo'
import { conDatosDeEjemplo, rellenarVariables } from '@/lib/variablesTexto'
import { AyudaVariables } from './AyudaVariables'
import MensajesIAPrueba from '@/components/preguntas/MensajesIAPrueba'
import { CorregirIA } from '@/components/ia/CorregirIA'
import SituacionChip, { type Situacion } from './SituacionChip'
import AvisoPesos from './AvisoPesos'
import type { ConflictoPesos } from '@/lib/mlShipping'
import TextoConPublicaciones from './TextoConPublicaciones'
import { BotonEditar, BotonEliminar } from './BotonesEdicion'
import { AbrirFicha } from './FichaPublicacion'
import VerPagoYGuia from '@/components/pagosme/VerPagoYGuia'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePrimera } from '@/lib/primera'
import { PreguntasPrevias } from '@/components/preguntas/PreguntasPrevias'
import type { PreguntaPrevia } from '@/lib/preguntasComprador'
import { Tabs, EmptyState, Cargando, Pagination } from '@/components/ui'
import { EncabezadoInfo } from '@/components/ui/Info'
import { problemasDelTexto, revisarTexto } from '@/lib/preguntasTexto'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { Ventana } from '@/components/ui/Ventana'
import { CREDITOS_TXT, Sugerencias, UsoIA, avisarUsoIA, type Sugerencia } from '@/components/preguntas/AyudaIA'
import type { MensajeRapido } from '@/lib/mensajesRapidos'
import RecordatoriosPago from '@/components/preguntas/RecordatoriosPago'
import MensajeAlComprar from '@/components/preguntas/MensajeAlComprar'
import PedirCalificacion from '@/components/preguntas/PedirCalificacion'
import ChipCalificar from '@/components/preguntas/ChipCalificar'
import { EnvioPorFueraEnCabecera } from '@/components/despachos/EnvioPorFuera'
import { ChipsSeguimiento, ListaSeguimiento, type DatosSeg, type FiltroSeg } from '@/components/preguntas/Seguimiento'

/** Chip solo (sin texto afuera); el texto completo se lee pasando el cursor. */
function ChipTexto({ etiqueta, texto, chip, ayuda }: { etiqueta: string; texto: string; chip: string; ayuda: string }) {
  return <span title={`${ayuda}

${texto}`} className={`shrink-0 cursor-help rounded px-1.5 py-0.5 font-semibold ${chip}`}>{etiqueta}</span>
}

export interface Conversacion {
  pack_id: string; sin_leer: number; ultimo_texto: string | null; ultimo_de_comprador: boolean | null
  ultimo_at: string | null; productos: string | null; cuenta: string; despachada_at: string | null; cancelada: boolean | null; con_despachos: boolean; notas: string | null; imagen?: string | null
  coincide?: string | null   // buscando: el mensaje de la conversación que coincidió
  pendiente_ia?: string | null   // 24-11: la IA respondió sola y dejó esto para el equipo (sigue en Por atender)
  comprador_nick: string | null; comprador_nombre: string | null
}
interface Adjunto { archivo: string; nombre: string; tipo: string | null }
interface Mensaje { propio: boolean; texto: string; fecha: string; leido: string | null; moderacion: string | null; adjuntos: Adjunto[]
  autor?: string | null }   // quién del equipo lo mandó (lib/mensajesAutor.ts)

function hace(fecha: string | null) {
  if (!fecha) return ''
  const min = Math.round((Date.now() - new Date(fecha).getTime()) / 60000)
  if (min < 1) return 'recién'
  if (min < 60) return `hace ${min} min`
  const h = Math.round(min / 60)
  return h < 48 ? `hace ${h} h` : `hace ${Math.round(h / 24)} días`
}

/** Bandeja de mensajes post-venta de todas las cuentas de MercadoLibre de la empresa. */
export default function MensajesClient({ pack: packPedido = null, miIA = false, iaPrueba = false, inicial = null }: { pack?: string | null; miIA?: boolean; iaPrueba?: boolean
  /** 12-11 (rapidez): Por atender y los contadores del seguimiento, ya en el HTML. */
  inicial?: { lista: unknown; seg: unknown } | null }) {
  // 28-11: marcas «Nuevo» de Modo Total (ui/Nuevo.tsx): entrar a Mensajes quita la del menú.
  useEffect(() => { vistoNuevo('modo_total_menu') }, [])
  const nuevoTotalConfig = useNuevo('modo_total_config')
  const nuevoTotalMiIA = useNuevo('modo_total_mi_ia')
  const [vista, setVista] = useState<'sin_leer' | 'todas' | 'pedir' | 'recordatorios' | 'config'>(packPedido ? 'todas' : 'sin_leer')
  // 22-11 (el dueño, igual que Preguntas): Al recibir compra, Mi IA, Respuestas rápidas, Datos de productos e IA en prueba
  // van dentro de «Configuración».
  const [subConfig, setSubConfig] = useState<'al_comprar' | 'mi_ia' | 'rapidas' | 'datos' | 'ia_prueba'>(miIA ? 'mi_ia' : 'al_comprar')   // Mi IA primero, como en Preguntas
  const abrirConfig = (k: typeof subConfig) => { setSubConfig(k); setVista('config'); setAbierta(null) }
  const [pedir, setPedir] = useState<number | undefined>(undefined)     // "Pedir calificación": cuántas hay hoy
  const [rapidas, setRapidas] = useState<{ lista: MensajeRapido[]; esAdmin: boolean; sugeridas: MensajeRapido[] }>({ lista: [], esAdmin: false, sugeridas: [] })
  const [conRecordatorios, setConRecordatorios] = useState(false)
  const [lista, setLista] = useState<Conversacion[] | null>(null)
  const [cont, setCont] = useState<{ conversaciones: number; mensajes: number; con_nota: number } | null>(null)
  const [abierta, setAbierta] = useState<Conversacion | null>(null)
  // 22-11: «Abrir conversación» desde IA en prueba abre la conversación en una ventana, sin salir de la revisión.
  const [enVentana, setEnVentana] = useState<Conversacion | null>(null)
  const abrirEnVentana = (pack: string) => {
    fetch(`/api/mensajes/de-venta?numero=${pack}`).then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.conversacion) setEnVentana(d.conversacion); else setError('No se pudo abrir la conversación') })
      .catch(() => setError('No se pudo abrir la conversación'))
  }
  const [error, setError] = useState<string | null>(null)
  // Atendidas: por páginas de 10 (Anterior / Siguiente, "11–20 de 340") y buscador (busca en todas
  // las conversaciones, no solo la página).
  const [pagina, setPagina] = useState(1)
  const [pag, setPag] = useState<{ total: number; por: number } | null>(null)
  const [buscar, setBuscar] = useState('')
  const [q, setQ] = useState('')
  useEffect(() => { const t = setTimeout(() => { setQ(buscar.trim()); setPagina(1) }, 300); return () => clearTimeout(t) }, [buscar])
  const listaRef = useRef<HTMLDivElement>(null)
  const irA = (p: number) => {
    setPagina(p)
    const top = listaRef.current?.getBoundingClientRect().top
    if (top !== undefined && top < 0) listaRef.current?.scrollIntoView({ block: 'start' })
  }

  // Solo vale la respuesta del ÚLTIMO pedido (2026-10-16): al cambiar rápido de pestaña, la respuesta lenta
  // de la anterior llegaba después y pisaba la lista (en el celular la pestaña "se quedaba pegada").
  const ultimoPedido = useRef(0)
  const primera = usePrimera(inicial?.lista as Record<string, any> | null | undefined)
  const cargar = useCallback(async () => {
    const id = ++ultimoPedido.current
    const v = vista === 'recordatorios' || vista === 'pedir' || vista === 'config' ? 'sin_leer' : vista
    const pre = primera()
    let d: Record<string, any>
    if (pre && v === 'sin_leer' && pagina === 1) d = pre
    else {
      const r = await fetch(`/api/mensajes?vista=${v}&pagina=${pagina}${v === 'todas' && q ? `&q=${encodeURIComponent(q)}` : ''}`).catch(() => null)
      if (id !== ultimoPedido.current) return
      if (!r) { setError('Sin conexión: no se pudo cargar'); return }
      d = await r.json().catch(() => ({}))
      if (id !== ultimoPedido.current) return
      if (!r.ok) { setError(d.error ?? 'No se pudo cargar'); return }
    }
    setError(null)
    setLista(d.conversaciones); setPag(d.total != null ? { total: d.total, por: d.por_pagina } : null); setCont(d.sin_leer)
    setRapidas({ lista: d.rapidas ?? [], esAdmin: !!d.esAdmin, sugeridas: d.sugeridas ?? [] })
    setConRecordatorios(!!d.recordatorios)
    setPedir(typeof d.pedir === 'number' ? d.pedir : undefined)
  }, [vista, pagina, q, primera])
  useEffect(() => { cargar() }, [cargar])
  useEffect(() => { const t = setInterval(cargar, 60_000); return () => clearInterval(t) }, [cargar])

  // Seguimiento (11-11; 12-11 pasó a Por atender, pedido del dueño): chips Sin respuesta (la lista de siempre) · Sin guía ·
  // Sin mensaje. Sin chip activo solo trae los contadores.
  const [seg, setSeg] = useState<FiltroSeg>('todas')
  const [segHoras, setSegHoras] = useState<12 | 24>(12)
  const [segPagina, setSegPagina] = useState(1)
  const [segDatos, setSegDatos] = useState<DatosSeg | null>(null)
  useEffect(() => { try { if (localStorage.getItem('seguimiento:horas') === '24') setSegHoras(24) } catch { /* sin almacenamiento */ } }, [])
  const segPedido = useRef(0)
  const primeraSeg = usePrimera(inicial?.seg as DatosSeg | null | undefined)
  const cargarSeg = useCallback(async () => {
    if (vista !== 'sin_leer') return
    const id = ++segPedido.current
    const pre = primeraSeg()
    if (pre && segHoras === 12 && segPagina === 1 && seg === 'todas') { setSegDatos(pre); return }
    const d = await fetch(`/api/mensajes/seguimiento?horas=${segHoras}&pagina=${segPagina}${seg !== 'todas' ? `&filtro=${seg}` : ''}`)
      .then(r => r.ok ? r.json() : null).catch(() => null)
    if (id === segPedido.current && d) setSegDatos(d)
  }, [vista, seg, segHoras, segPagina, primeraSeg])
  useEffect(() => { cargarSeg() }, [cargarSeg])
  useEffect(() => { const t = setInterval(cargarSeg, 60_000); return () => clearInterval(t) }, [cargarSeg])
  const cambiarSeg = (f: FiltroSeg) => {
    setSeg(f); setSegPagina(1); setAbierta(null)
    if (f !== 'todas') setSegDatos(d => d ? { ...d, lista: undefined } : d)
  }
  const abrirVenta = (pack: string) => {
    fetch(`/api/mensajes/de-venta?numero=${pack}`).then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.conversacion) { setAbierta(d.conversacion); if (window.innerWidth < 1024) window.scrollTo({ top: 0 }) } })
      .catch(() => setError('No se pudo abrir la conversación'))
  }
  // 02-12 (QA): tras Quitar / Cambió a ME / No retiró, la cabecera de la conversación abierta («· despachada …») se
  // vuelve a leer: venía de la lista y quedaba vieja hasta recargar la página.
  const refrescarConv = (pack: string) => {
    fetch(`/api/mensajes/de-venta?numero=${pack}`).then(r => r.ok ? r.json() : null)
      .then(d => {
        const n = d?.conversacion as Conversacion | undefined
        if (!n || n.pack_id !== pack) return
        setAbierta(a => a?.pack_id === pack ? { ...a, ...n } : a)
        setEnVentana(a => a?.pack_id === pack ? { ...a, ...n } : a)
      }).catch(() => {})
  }
  const enSeg = vista === 'sin_leer' && seg !== 'todas' && !!segDatos?.senal
  // Link directo a una conversación (/mensajes?pack=…, p. ej. desde Calificaciones → "Escribirle"): abre
  // Atendidas con esa conversación (si no está en la lista, la pide sola) y la trae a la vista en el celular.
  const pedidoHecho = useRef(false)
  const hiloRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!packPedido || !lista || pedidoHecho.current) return
    pedidoHecho.current = true
    const c = lista.find(x => x.pack_id === packPedido)
    if (c) { setAbierta(c); return }
    fetch(`/api/mensajes/de-venta?numero=${packPedido}`).then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.conversacion) setAbierta(d.conversacion) }).catch(() => {})
  }, [packPedido, lista])
  useEffect(() => {
    if (packPedido && abierta?.pack_id === packPedido) hiloRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [packPedido, abierta])

  return (
    <div className="space-y-4">
      {/* 18-11 (el dueño): la nota de «leído» y el resto de cómo funciona van en la ⓘ. */}
      <EncabezadoInfo title="Mensajes" subtitle="Los mensajes de tus ventas en MercadoLibre, de todas tus cuentas"
        info={<>
          <li>Leer un mensaje aquí <b className="font-medium text-texto">no lo marca como leído</b> en MercadoLibre: se marca cuando respondes o tocas el sobre.</li>
          <li><b className="font-medium text-texto">Por atender</b>: Responder (mensajes sin contestar), Pedir pago (ventas sin señal de pago dentro de tu plazo) y Escribirle (más de 12 h sin mensajes).</li>
          <li><b className="font-medium text-texto">Atendidas</b>: las conversaciones ya respondidas, con buscador.</li>
          <li><b className="font-medium text-texto">Calificar</b> (junto al comprador, en la conversación): califica esa venta ahí mismo: concretada, no concretada o «sin problema» (compra duplicada).</li>
          <li><b className="font-medium text-texto">✗ Corregir a la IA</b> (junto a «Respondió la IA», en la conversación): escribe cómo la hubieras respondido y la IA aprende para las próximas.</li>
          <li><b className="font-medium text-texto">Recordatorios</b> y <b className="font-medium text-texto">Pedir calificación</b>: los mensajes de cada momento de la venta.</li>
          <li><b className="font-medium text-texto">Configuración</b>: Al recibir compra (hasta 2 mensajes a cada comprador nuevo), Mi IA, Respuestas rápidas y Datos de productos (Mi IA y Datos de productos son los mismos que en Preguntas).</li>
        </>}
        actions={<UsoIA />} />
      {error && <div className="bg-problema-fondo border border-problema-linea text-problema-texto px-4 py-2.5 rounded-lg text-sm">{error}</div>}
      {/* Cada conversación está en UNA: con mensajes sin responder → Por atender; si no → Atendidas. */}
      <Tabs value={vista} onChange={v => {
        // Pestaña de lista nueva: "cargando" en vez de la lista de la anterior mientras llega.
        const lista_ = (x: string) => x === 'todas' ? 'todas' : 'sin_leer'
        if (lista_(v) !== lista_(vista)) setLista(null)
        if (v === 'config') { vistoNuevo('config_mensajes'); vistoNuevo('modo_total_config') }
        setVista(v); setAbierta(null); setPagina(1); setSeg('todas')
      }} items={[
        { value: 'sin_leer', label: 'Por atender', count: cont?.conversaciones },
        { value: 'todas', label: 'Atendidas' },
        ...(conRecordatorios ? [{ value: 'recordatorios' as const, label: 'Recordatorios' }] : []),
        { value: 'pedir', label: 'Pedir calificación', count: pedir },
        { value: 'config' as const, label: <>Configuración<Nuevo clave={miIA && nuevoTotalConfig ? 'modo_total_config' : 'config_mensajes'} /></> },
      ]} />
      {vista === 'config' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {/* «IA en prueba» solo la organización de la plataforma (iaPrueba), al final. Mi IA y Datos de productos son
                los mismos de Preguntas; las Respuestas rápidas de Mensajes son otras (llevan {nombre}, {precio_bs}…). */}
            {([['mi_ia', 'Mi IA', miIA], ['al_comprar', 'Al recibir compra', true], ['rapidas', 'Respuestas rápidas', rapidas.esAdmin],
               ['datos', 'Datos de productos', rapidas.esAdmin], ['ia_prueba', 'IA en prueba', iaPrueba]] as const).filter(x => x[2]).map(([k, t]) => (
              <button key={k} type="button" onClick={() => { setSubConfig(k); if (k === 'mi_ia') vistoNuevo('modo_total_mi_ia') }}
                className={`px-3 py-1.5 rounded-full text-sm border ${subConfig === k ? 'bg-principal text-sobre-principal border-principal' : 'bg-tarjeta border-linea text-texto-suave hover:border-linea-control'}`}>
                {t}{k === 'mi_ia' && <Nuevo clave={nuevoTotalMiIA ? 'modo_total_mi_ia' : 'mi_ia'} />}</button>
            ))}
          </div>
          {subConfig === 'al_comprar' && <MensajeAlComprar />}
          {subConfig === 'mi_ia' && miIA && <MiIA />}
          {subConfig === 'rapidas' && rapidas.esAdmin && <EditorRapidos key={JSON.stringify(rapidas.lista)} iniciales={rapidas.lista} sugeridas={rapidas.sugeridas} onGuardado={cargar} />}
          {subConfig === 'datos' && rapidas.esAdmin && <><p className="text-xs text-texto-tenue">Son los mismos datos que en Preguntas: lo que guardes aquí lo usan las dos IA.</p><DatosProductos /></>}
          {enVentana && (
            <Ventana ancha titulo={`Conversación con ${enVentana.comprador_nombre || enVentana.comprador_nick || 'el comprador'}`} onCerrar={() => setEnVentana(null)}>
              <Hilo key={enVentana.pack_id} c={enVentana} rapidas={rapidas.lista} onCambio={() => { cargar(); cargarSeg() }} onEnvio={() => refrescarConv(enVentana.pack_id)} />
            </Ventana>
          )}
          {subConfig === 'ia_prueba' && iaPrueba && <MensajesIAPrueba onAbrir={abrirEnVentana} onMiIA={miIA ? () => abrirConfig('mi_ia') : undefined} />}
        </div>
      ) : vista === 'pedir' ? <PedirCalificacion onCambio={cargar} /> : vista === 'recordatorios' ? <RecordatoriosPago /> : !lista ? <Cargando /> : (
        // Celular: una sola columna que no se ensancha con el contenido (minmax(0,1fr): antes un texto largo
        // de la conversación estiraba la página y todo se corría de lado), y lista O conversación, no las dos.
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start">
          <div ref={listaRef} className={`scroll-mt-4 space-y-2 min-w-0 ${abierta ? 'hidden lg:block' : ''}`}>
          {vista === 'sin_leer' && <ChipsSeguimiento datos={segDatos} valor={seg} onCambio={cambiarSeg} sinRespuesta={cont?.conversaciones} />}
          {vista === 'todas' && (
            <div className="relative">
              <svg viewBox="0 0 16 16" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-texto-apagado" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.5" /><path d="M10.5 10.5L14 14" /></svg>
              <input value={buscar} onChange={e => setBuscar(e.target.value)} type="search"
                placeholder="Buscar comprador, nº de venta, producto o algo que se habló…" aria-label="Buscar conversación"
                className="w-full rounded-lg border border-linea-control bg-tarjeta py-2 pl-9 pr-3 text-sm" />
            </div>
          )}
          {enSeg ? (
            <ListaSeguimiento datos={segDatos} filtro={seg as Exclude<FiltroSeg, 'todas'>} horas={segHoras}
              onHoras={h => { setSegHoras(h); setSegPagina(1); setSegDatos(d => d ? { ...d, lista: undefined } : d); try { localStorage.setItem('seguimiento:horas', String(h)) } catch { /* sin almacenamiento */ } }}
              pagina={segPagina} onPagina={p => { setSegPagina(p); setSegDatos(d => d ? { ...d, lista: undefined } : d); listaRef.current?.scrollIntoView({ block: 'start' }) }}
              abierta={abierta?.pack_id ?? null} onAbrir={abrirVenta} onRecargar={cargarSeg} />
          ) : (
          <div className="bg-tarjeta rounded-xl border border-linea shadow-sm divide-y divide-linea-suave overflow-hidden">
            {lista.length === 0 ? (
              <EmptyState message={vista === 'sin_leer' ? 'Nada por atender. Todo al día.' : q ? `Nada encontrado con «${q}».` : 'Todavía no hay conversaciones atendidas.'} />
            ) : lista.map(c => (
              <button key={c.pack_id} onClick={() => { setAbierta(c); if (window.innerWidth < 1024) window.scrollTo({ top: 0 }) }}
                className={`w-full text-left px-4 py-3 flex gap-3 transition-colors ${abierta?.pack_id === c.pack_id ? 'bg-marca-fondo/70' : 'hover:bg-suave'}`}>
                {c.imagen
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={c.imagen} alt="" loading="lazy" className="mt-0.5 h-11 w-11 shrink-0 rounded-md border border-linea bg-foto object-contain" />
                  : <span className="mt-0.5 h-11 w-11 shrink-0 rounded-md bg-relleno" />}
                <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 text-xs text-texto-tenue">
                  <span className="font-semibold text-texto-medio bg-relleno rounded-full px-2 py-0.5">{c.cuenta}</span>
                  <Comprador nick={c.comprador_nick} nombre={c.comprador_nombre} />
                  {c.sin_leer > 0 && <span className="bg-problema-vivo text-sobre-color rounded-full px-1.5 py-0.5 text-[11px] font-semibold num">{c.sin_leer}</span>}
                  <span className="ml-auto whitespace-nowrap">{hace(c.ultimo_at)}</span>
                </div>
                <p className="text-sm font-medium text-texto-fuerte truncate">{c.productos ?? `Venta ${c.pack_id}`}</p>
                <p className={`text-sm truncate ${c.sin_leer > 0 ? 'text-texto-fuerte' : 'text-texto-tenue'}`}>
                  {c.ultimo_de_comprador === false && <span className="text-texto-apagado">Tú: </span>}{c.ultimo_texto ? sinEtiquetas(c.ultimo_texto) : '—'}
                </p>
                {c.coincide && q && (
                  <p className="text-xs text-texto-suave line-clamp-2 rounded bg-resaltado-fondo px-1.5 py-1" title="Mensaje de la conversación que coincide con tu búsqueda">
                    <span className="font-medium text-texto-tenue">Se habló: </span><Resaltar texto={recorte(sinEtiquetas(c.coincide), q)} q={q} />
                  </p>
                )}
                {/* 24-11 (el dueño): solo los chips IA y Nota, uno al lado del otro; el texto se lee pasando el cursor o adentro. */}
                {(c.pendiente_ia || c.notas) && (
                  <p className="flex items-center gap-1.5 text-xs">
                    {c.pendiente_ia && <ChipTexto etiqueta="IA" texto={c.pendiente_ia} chip="bg-especial-fondo-fuerte text-especial-texto-fuerte"
                      ayuda="Pendiente de la IA: respondió sola y dejó esto para el equipo. Sale de aquí cuando alguien escribe en la conversación o tocas el ícono IA (junto al sobre) adentro" />}
                    {c.notas && <ChipTexto etiqueta="Nota" texto={c.notas} chip="bg-atencion-fondo-fuerte text-atencion-texto-fuerte" ayuda="Nota de la venta en MercadoLibre" />}
                  </p>
                )}
                </div>
              </button>
            ))}
            {vista === 'todas' && pag && pag.total > pag.por && (
              <Pagination total={pag.total} page={pagina} pageSize={pag.por} onChange={irA} />
            )}
          </div>
          )}
          </div>
          {abierta
            ? <div ref={hiloRef} className="scroll-mt-4 min-w-0 space-y-2">
                <button type="button" onClick={() => setAbierta(null)}
                  className="lg:hidden inline-flex items-center gap-1.5 rounded-full border border-linea-control bg-tarjeta px-3 h-8 text-xs font-medium text-texto-medio">
                  <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 3L5 8l5 5" /></svg>
                  Volver a la lista
                </button>
                <Hilo key={abierta.pack_id} c={abierta} rapidas={rapidas.lista} onCambio={() => { cargar(); cargarSeg() }} onEnvio={() => refrescarConv(abierta.pack_id)} />
              </div>
            : <div className="hidden lg:block bg-tarjeta rounded-xl border border-dashed border-linea p-10 text-center text-sm text-texto-apagado">Elige una conversación</div>}
        </div>
      )}
    </div>
  )
}

/** La conversación de una venta. La usan la bandeja y Ventas → Nueva venta ("Lo que se habló", 2026-10-12).
 *  soloLectura: sin permiso de Mensajes se lee (y se ven las notas) pero no se responde. */
/** Monto de una venta de ML: USD con 2 decimales, pesos (COP) sin decimales. Formato de-DE (1.234,56). */
const dinero = (n: number, moneda?: string | null) =>
  `${moneda === 'COP' ? '$' : moneda === 'VES' ? 'Bs' : 'US$'} ${n.toLocaleString('de-DE', moneda === 'COP' ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** Un trozo del mensaje alrededor de lo buscado (mensajes largos: que se vea la parte que coincide). */
function recorte(t: string, q: string) {
  const i = t.toLowerCase().indexOf(q.toLowerCase())
  if (i < 60) return t
  return '…' + t.slice(i - 40)
}
function Resaltar({ texto, q }: { texto: string; q: string }) {
  const i = texto.toLowerCase().indexOf(q.toLowerCase())
  if (i < 0) return <>{texto}</>
  return <>{texto.slice(0, i)}<mark className="bg-resaltado-fondo-intenso text-sobre-marca-medio rounded-sm">{texto.slice(i, i + q.length)}</mark>{texto.slice(i + q.length)}</>
}

/** Lo que escribió el comprador justo antes del mensaje `i` (los seguidos, juntos). */
function compradorAntes(ms: { propio: boolean; texto: string }[], i: number) {
  const antes: string[] = []
  for (let k = i - 1; k >= 0 && !ms[k].propio; k--) antes.unshift(ms[k].texto)
  return antes.join(' ').slice(0, 1000) || '(sin texto)'
}

/** Venta en bolívares con su precio en dólares (si la moneda ya es USD no se repite). */
const conUsd = (it: { usd?: number | null; moneda?: string | null }) => it.usd != null && it.moneda !== 'USD'

export function Hilo({ c, rapidas, onCambio, onEnvio, soloLectura = false, sinNotas = false }: { c: Conversacion; rapidas: MensajeRapido[]; onCambio: () => void; /** Cambió el envío por fuera: releer la cabecera. */ onEnvio?: () => void; soloLectura?: boolean; sinNotas?: boolean }) {
  const [mensajes, setMensajes] = useState<Mensaje[] | null>(null)
  const [corregirIA, setCorregirIA] = useState(false)   // 28-11: «Corregir a la IA» (permiso de Mi IA)
  const [comprador, setComprador] = useState<{ nick: string | null; nombre: string | null } | null>(null)
  const [tasa, setTasa] = useState<number | null>(null)   // BCV del día, para {precio_bs}/{tasa_bcv}
  const [items, setItems] = useState<{ id: string; titulo: string; variante?: string | null; cantidad: number; precio?: number | null; moneda?: string | null; usd?: number | null; usd_aprox?: boolean; link: string | null; imagen?: string | null
    envio?: { estado: 'ambas' | 'tealca' | 'destino' | 'sin_peso'; texto: string; conflicto?: ConflictoPesos | null } | null; situacion?: Situacion; disponible?: number | null; variacion?: number | null }[] | null>(null)
  const [previas, setPrevias] = useState<PreguntaPrevia[]>([])
  const [recordatorio, setRecordatorio] = useState<{ enviados: number; detenido: string | null } | null>(null)
  // 24-11: ícono IA junto al sobre (null = la IA no intervino; pendiente = texto de lo que dejó sin revisar).
  const [ia, setIa] = useState<{ pendiente: string | null } | null>(null)
  const [texto, setTexto] = useState('')
  // De dónde salió el texto (se guarda al enviar, migración 062).
  const [origen, setOrigen] = useState<{ fuente: 'ia' | 'parecida' | 'rapida' | 'propia'; base: string }>({ fuente: 'propia', base: '' })
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [archivos, setArchivos] = useState<File[]>([])
  // 16-12 (mig. 227): «#guia» / «Rastreo» → consulta la guía de la venta en ZOOM y PRECARGA el texto (no envía).
  // El aviso es solo para el vendedor (guía sin procesar en origen, novedad, devuelto, otra venta en la guía…).
  const [rastreo, setRastreo] = useState<{ cargando?: boolean; listo?: boolean; aviso?: string | null; textoEspera?: string | null
    link?: string | null; partes?: { antes: string; despues: string } } | null>(null)
  useEffect(() => { setRastreo(null) }, [c.pack_id])
  /** Pone el texto del rastreo donde estaba el «#guia» (o al final). false = no cabe en 350: se avisa, no se recorta. */
  const ponerRastreo = (t: string, partes?: { antes: string; despues: string }) => {
    const antes = partes ? partes.antes : texto.trim() ? `${texto.replace(/\s+$/, '')} ` : ''
    const despues = partes ? partes.despues : ''
    const nuevo = antes + t + despues
    if (nuevo.length > 350) {
      console.warn('[rastreo mensajes] no cabe', c.pack_id, nuevo.length)
      return false
    }
    setTexto(nuevo); setOrigen({ fuente: 'propia', base: '' }); setMeta(null)
    return true
  }
  const pedirRastreo = async (partes?: { antes: string; despues: string }) => {
    vistoNuevo('rastreo_mensajes')
    setRastreo({ cargando: true })
    try {
      const r = await fetch(`/api/mensajes/${c.pack_id}/rastreo`, { cache: 'no-store' })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setRastreo({ aviso: d.error ?? 'No se pudo consultar el rastreo' }); return }
      let aviso: string | null = d.aviso ?? null
      let listo = false
      if (d.texto) {
        listo = ponerRastreo(d.texto, partes)
        if (!listo) aviso = 'El texto del rastreo no cabe con lo que ya escribiste (pasaría de 350 caracteres). Borra un poco y vuelve a tocar Rastreo.'
      }
      setRastreo({ listo, aviso, textoEspera: d.texto_espera ?? null, link: d.link ?? null, partes })
    } catch {
      setRastreo({ aviso: 'Sin conexión: no se pudo consultar el rastreo' })
    }
  }
  // Lo recién enviado se muestra con la copia local hasta que ML termina de procesar el adjunto
  // (justo después de enviar, el mensaje puede volver sin él); se relee la conversación en unos segundos.
  const [recienEnviados, setRecienEnviados] = useState<{ url: string | null; nombre: string }[]>([])
  const [ampliada, setAmpliada] = useState<{ url: string; nombre: string } | null>(null)
  const [sugerencias, setSugerencias] = useState<Sugerencia[]>([])
  const [pensando, setPensando] = useState(false)
  const [meta, setMeta] = useState<{ confianza: 'alta' | 'media' | 'baja'; falta: string | null } | null>(null)
  // Sugerencias gratis: se piden cuando la conversación ya se leyó (y quedó guardada).
  const leida = mensajes !== null
  const ultimoEsComprador = !!mensajes?.length && !mensajes[mensajes.length - 1].propio
  useEffect(() => {
    if (!leida) return
    let vivo = true
    fetch(`/api/mensajes/${c.pack_id}/sugerencias`).then(r => r.ok ? r.json() : null).then(d => { if (vivo && d) setSugerencias(d.sugerencias) })
    return () => { vivo = false }
  }, [leida, ultimoEsComprador, c.pack_id])
  // IA en prueba (mig 145): el borrador que dejó la IA para el último mensaje del comprador se ofrece como una opción más
  // (con «Usar»), junto a las parecidas y las rápidas: el cuadro queda vacío como siempre.
  const [dePrueba, setDePrueba] = useState<{ respuesta: string; confianza: 'alta' | 'media' | 'baja'; falta_dato: string | null; decision: string | null; motivos: string[] | null } | null>(null)
  useEffect(() => {
    if (!leida || !ultimoEsComprador) return
    let vivo = true
    fetch(`/api/mensajes/${c.pack_id}/borrador`).then(r => r.ok ? r.json() : null).then(d => {
      const b = d?.borrador
      if (!vivo || !b?.respuesta) return
      setDePrueba(b)
    })
    return () => { vivo = false }
  }, [leida, ultimoEsComprador, c.pack_id])
  const proponer = async () => {
    setPensando(true); setError(null)
    try {
      const r = await fetch(`/api/mensajes/${c.pack_id}/borrador`, { method: 'POST' })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setError(d.error ?? 'La IA no respondió'); return }
      setTexto(d.borrador.respuesta); setOrigen({ fuente: 'ia', base: d.borrador.respuesta })
      setMeta({ confianza: d.borrador.confianza, falta: d.borrador.falta_dato })
      avisarUsoIA()
    } finally { setPensando(false) }
  }
  const fin = useRef<HTMLDivElement>(null)
  const elegir = useRef<HTMLInputElement>(null)

  // Fotos/PDF para mandar: con el clip o pegando (Ctrl+V) una captura en el cuadro de texto.
  const agregar = (lista: File[]) => {
    setError(null)
    const malos = lista.filter(f => !TIPOS_OK.test(f.type) || f.size > MAX_MB * 1024 * 1024)
    if (malos.length) setError(`"${malos[0].name}": solo fotos JPG/PNG o PDF de hasta ${MAX_MB} MB`)
    const buenos = lista.filter(f => !malos.includes(f)).map(nombrar)
    setArchivos(a => [...a, ...buenos].slice(0, 5))
  }
  const pegar = (e: React.ClipboardEvent) => {
    const imgs = [...e.clipboardData.files].filter(f => f.type.startsWith('image/'))
    if (!imgs.length) return
    e.preventDefault()
    agregar(imgs)
  }

  const leer = useCallback(async (marcar = false) => {
    const r = await fetch(`/api/mensajes/${c.pack_id}${marcar ? '?leida=1' : ''}`)
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setError(d.error ?? 'No se pudo leer'); return }
    setMensajes(d.mensajes)
    setCorregirIA(d.corregir_ia === true)
    if (d.items) setItems(d.items)
    if (d.comprador) setComprador(d.comprador)
    if (Array.isArray(d.preguntas)) setPrevias(d.preguntas)
    setRecordatorio(d.recordatorio ?? null)
    setIa(d.ia ?? null)
    setTasa(typeof d.tasa_bcv === 'number' ? d.tasa_bcv : null)
    if (marcar) onCambio()
  }, [c.pack_id, onCambio])
  useEffect(() => { leer() }, [leer])
  useEffect(() => { fin.current?.scrollIntoView({ block: 'end' }) }, [mensajes])

  const problemas = texto.trim() ? problemasDelTexto(texto, 'mensaje') : []
  const avisosTexto = texto.trim() ? revisarTexto(texto, 'mensaje').avisos : []
  const enviar = async () => {
    setEnviando(true); setError(null)
    try {
      let init: RequestInit
      if (archivos.length) {
        const form = new FormData()
        form.append('texto', texto)
        form.append('fuente', origen.fuente)
        form.append('base', origen.base)
        archivos.forEach(f => form.append('archivo', f, f.name))
        init = { method: 'POST', body: form }
      } else {
        init = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texto, ...origen }) }
      }
      const r = await fetch(`/api/mensajes/${c.pack_id}`, init)
      const d = await r.json().catch(() => ({}))
      if (!r.ok) {
        setError([d.error, ...(d.problemas ?? [])].filter(Boolean).join(' · ') + (d.detalleML ? `\n(Detalle de MercadoLibre: ${d.detalleML})` : ''))
        return
      }
      if (archivos.length) {
        setRecienEnviados(archivos.map(f => ({ url: f.type.startsWith('image/') ? URL.createObjectURL(f) : null, nombre: f.name })))
        for (const ms of [4000, 12000]) setTimeout(() => { leer() }, ms)
      }
      setMensajes(d.mensajes); setTexto(''); setOrigen({ fuente: 'propia', base: '' }); setArchivos([]); setMeta(null); setSugerencias([]); setRastreo(null); onCambio()
      const ultimo = (d.mensajes as Mensaje[]).filter(m => m.propio).pop()
      if (ultimo?.moderacion && ultimo.moderacion !== 'clean') setError(`MercadoLibre moderó el mensaje (${ultimo.moderacion})`)
    } finally { setEnviando(false) }
  }

  // Sin alto máximo del cuadro (antes 75vh): con cabecera y respuesta altas, el pie se salía del cuadro y se
  // montaba sobre el "© derechos reservados". El que tiene tope y scroll propio es la lista de mensajes.
  return (
    <section className="bg-tarjeta rounded-xl border border-linea shadow-sm flex flex-col">
      {ampliada && <VisorFoto {...ampliada} onCerrar={() => setAmpliada(null)} />}
      <header className="px-4 py-3 border-b border-linea-suave space-y-1">
        {/* 29-11 (el dueño): color solo para lo que avisa (pausada, sin stock, envío solo TEALCA / sin envío gratis,
            IA pendiente). Cuenta, color del producto, stock normal, envío gratis, Ver ME y Calificar van como texto. */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-texto-tenue">
          <span className="font-semibold text-texto-medio">{c.cuenta}</span>
          <Comprador nick={comprador?.nick ?? c.comprador_nick} nombre={comprador?.nombre ?? c.comprador_nombre} grande />
          <span className="font-mono">{c.pack_id}</span>
          {/* 09-12: «Ver ME» cambia a «Ver pago y guía» si ya los trajimos (Venezuela con Pagos ME). */}
          <VerPagoYGuia orden={c.pack_id} />
          {/* 23-11: calificar la venta desde aquí (estado + botón; solo quien ve Calificaciones). */}
          {!soloLectura && <ChipCalificar pack={c.pack_id} comprador={comprador?.nombre ?? c.comprador_nombre ?? comprador?.nick ?? c.comprador_nick} />}
          {/* 01-12: «Envío por fuera» = una sola entrada → Otra agencia (mig 200: MRW, Domesa…) o Retiro personal (mig 203).
              Ya elegido, su estado. Solo VE con Despachos. */}
          {!soloLectura && <EnvioPorFueraEnCabecera pack={String(c.pack_id)}
            adjuntos={(mensajes ?? []).filter(m => !m.propio).flatMap(m => m.adjuntos)} onCambio={() => { onCambio(); onEnvio?.() }} />}
          {/* Informativo (sin protagonismo): si su guía ya salió en Despachos. Pudo despacharse sin registrarlo aquí. */}
          {c.cancelada
            ? <span className="text-texto-apagado">· cancelada en ML</span>
            : c.con_despachos && (c.despachada_at
              ? <span className="text-texto-tenue" title="Su guía salió impresa en Despachos">· despachada {new Date(c.despachada_at).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit' })}</span>
              // 09-12 (el dueño): «sin despachar en sistema» ocupaba la línea; sin «despachada» ya se entiende.
              : null)}
          {/* 24-11 (el dueño): IA junto al sobre. Morado = la IA respondió sola y dejó algo sin revisar (clic = revisado);
              gris = la IA intervino en esta conversación. */}
          <span className="ml-auto inline-flex shrink-0 items-center gap-2">
          {ia && (ia.pendiente !== null && !soloLectura ? (
            <button type="button" onClick={async () => {
                setIa({ pendiente: null })
                await fetch('/api/mensajes/pendiente-ia', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pack_id: c.pack_id }) }).catch(() => {})
                onCambio()
              }}
              title={`La IA respondió sola y dejó esto para revisar:
${ia.pendiente}

Clic = ya lo revisé (sale de Por atender)`} aria-label="Marcar como revisado lo que dejó la IA"
              className="inline-flex h-6 items-center justify-center rounded-full bg-especial-solido px-1.5 text-[10px] font-bold text-sobre-color hover:bg-especial-solido-fuerte transition-colors">IA</button>
          ) : (
            <span title="La IA intervino en esta conversación" aria-label="La IA intervino"
              className="inline-flex h-6 items-center justify-center rounded-full bg-relleno px-1.5 text-[10px] font-bold text-texto-apagado">IA</span>
          ))}
          {/* Como ML: sobre cerrado y en color = sin leer (clic la marca leída); abierto y gris = leída. */}
          {c.sin_leer > 0 ? (
            <button onClick={() => leer(true)} title="Marcar como leída" aria-label="Marcar como leída"
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-info-texto-suave hover:bg-info-fondo hover:text-info-texto transition-colors`}>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
                <path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h13A2.5 2.5 0 0 1 21 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-11Zm2.3-.2 6.1 4.6a1 1 0 0 0 1.2 0l6.1-4.6A.5.5 0 0 0 18.5 6h-13a.5.5 0 0 0-.2.3Z" />
              </svg>
            </button>
          ) : (
            <span title="Leída" aria-label="Leída" className={`inline-flex h-8 w-8 items-center justify-center text-texto-minimo`}>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
                <path d="M3.5 10 12 4l8.5 6v8.5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5V10Z" />
                <path d="m3.5 10 8.5 6 8.5-6" />
              </svg>
            </span>
          )}
          </span>
        </div>
        {items?.length ? (
          <div className="flex items-start gap-2.5">
          {items.filter(it => it.imagen).slice(0, 3).map((it, i) => (
            <AbrirFicha key={it.id + i} item={it.id} marcar={it.variacion ? { id: it.variacion, texto: 'Esta compró', tono: 'verde' } : null} className="h-12 w-12 shrink-0 overflow-hidden rounded-md border border-linea bg-tarjeta hover:border-linea-fuerte">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={it.imagen!} alt="" className="h-full w-full object-contain" />
            </AbrirFicha>
          ))}
          <div className="min-w-0 space-y-1.5">
            {items.map((it, i) => (
              <div key={it.id + i}>
                <p className="text-sm font-medium text-texto-fuerte">
                  {/^[A-Z]{3}\d+$/.test(it.id)
                    ? <AbrirFicha item={it.id} marcar={it.variacion ? { id: it.variacion, texto: 'Esta compró', tono: 'verde' } : null} className="hover:underline underline-offset-2">{it.titulo}</AbrirFicha>
                    : it.titulo}
                  {it.variante && (
                    <span className="ml-1.5 align-middle text-xs font-medium text-texto-medio"><span className="text-texto-minimo">·</span> {it.variante}</span>
                  )}
                  {it.situacion && <span className="ml-1.5 inline-block align-middle"><SituacionChip s={it.situacion} disp={it.disponible} item={/^[A-Z]{3}\d+$/.test(it.id) ? it.id : null} variante={it.variacion != null ? String(it.variacion) : null} origen="mensajes" discreto /></span>}
                </p>
                {/* Cantidad × precio = total (ML muestra "6 x precio" sin el total). En bolívares, también
                    el dólar al que se vendió (con el descuento): "2 × US$ 12,50 · Bs 2.300,00 = US$ 25,00 · Bs 4.600,00". */}
                <p className="text-xs text-texto-tenue tabular-nums">
                  {it.cantidad} × {it.precio == null ? 'precio no disponible' : <>
                    {conUsd(it) && <span className="text-texto-medio" title={it.usd_aprox ? 'Aproximado: Bs ÷ tasa BCV del día de la venta' : 'Precio en dólares al que se vendió (con descuento)'}>{it.usd_aprox ? '≈ ' : ''}{dinero(it.usd!, 'USD')} · </span>}
                    {dinero(it.precio, it.moneda)}
                    {' = '}<b className="font-semibold text-texto-fuerte">{conUsd(it) && <>{dinero(it.usd! * it.cantidad, 'USD')} · </>}{dinero(it.precio * it.cantidad, it.moneda)}</b>
                  </>}
                  {/* Envío gratis de esta compra (precio pagado y peso del portal): para responder por ZOOM o TEALCA. */}
                  {it.envio && (
                    <span title={it.envio.texto} className={`ml-2 text-[11px] whitespace-nowrap ${
                      it.envio.estado === 'ambas' ? 'text-texto-suave'
                        : it.envio.estado === 'tealca' ? 'rounded-full px-2 py-0.5 ring-1 ring-inset text-atencion-texto-fuerte bg-atencion-fondo-fuerte ring-atencion-linea-media font-semibold'
                        : it.envio.estado === 'sin_peso' ? 'text-texto-apagado' : 'rounded-full px-2 py-0.5 ring-1 ring-inset text-problema-texto bg-problema-fondo ring-problema-linea font-semibold'}`}>
                      {it.envio.estado === 'ambas' && <span className="text-texto-minimo">· </span>}
                      {it.envio.estado === 'ambas' ? 'Gratis ZOOM y TEALCA' : it.envio.estado === 'tealca' ? '⚠ SOLO TEALCA'
                        : it.envio.estado === 'sin_peso' ? 'Envío: sin peso' : '⚠ Sin envío gratis'}
                    </span>
                  )}
                  {it.envio?.conflicto && <span className="ml-1"><AvisoPesos c={it.envio.conflicto} /></span>}
                </p>
              </div>
            ))}
            {items.length > 1 && items.every(it => it.precio != null) && (
              <p className="text-xs text-texto-tenue tabular-nums border-t border-linea-suave pt-1">
                Total de la venta: <b className="font-semibold text-texto-fuerte">
                  {items.every(conUsd) && <>{dinero(items.reduce((a, it) => a + it.usd! * it.cantidad, 0), 'USD')} · </>}
                  {dinero(items.reduce((a, it) => a + it.precio! * it.cantidad, 0), items[0].moneda)}</b>
              </p>
            )}
          </div>
          </div>
        ) : c.productos && <p className="text-sm font-medium text-texto-fuerte">{c.productos}</p>}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <PreguntasPrevias n={previas.length} lista={previas} etiqueta="Preguntó antes de comprar" destacado />
        </div>
        {/* En Ventas las notas van junto a los productos (VentasForm): aquí no se repiten. */}
        {!sinNotas && <NotasVenta pack={c.pack_id} onCambio={onCambio} />}
        {recordatorio && !soloLectura && <RecordatorioVenta pack={c.pack_id} r={recordatorio} onCambio={setRecordatorio} />}
      </header>
      <div className="overflow-y-auto px-4 py-3 space-y-2 min-h-[10rem] max-h-[50vh] md:max-h-[55vh]">
        {!mensajes ? <p className="text-sm text-texto-apagado">Cargando…</p> : mensajes.map((m, i) => {
          const ultimoPropio = m.propio && !mensajes.slice(i + 1).some(x => x.propio)
          const locales = ultimoPropio && m.adjuntos.length === 0 ? recienEnviados : []
          return (
          <div key={i} className={`text-sm rounded-lg px-3 py-2 max-w-[85%] whitespace-pre-line ${m.propio ? 'ml-auto bg-oscuro text-sobre-oscuro' : 'bg-relleno text-texto-fuerte'}`}>
            <TextoConLinks texto={m.texto} />
            {m.adjuntos.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {m.adjuntos.map(a => {
                  const url = `/api/mensajes/${c.pack_id}/adjunto?f=${encodeURIComponent(a.archivo)}`
                  const imagen = a.tipo?.startsWith('image/') || /\.(jpe?g|png|gif|webp)$/i.test(a.archivo)
                  return imagen ? (
                    <button key={a.archivo} type="button" onClick={() => setAmpliada({ url, nombre: a.nombre })} title="Ampliar">
                      <ImagenAdjunto url={url} nombre={a.nombre} />
                    </button>
                  ) : (
                    <a key={a.archivo} href={url} target="_blank" rel="noreferrer"
                      className="text-xs underline underline-offset-2 opacity-80 hover:opacity-100">📎 {a.nombre}</a>
                  )
                })}
              </div>
            )}
            {locales.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {locales.map((a, k) => a.url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img key={k} src={a.url} alt={a.nombre} title="Enviada (MercadoLibre la está procesando)"
                    className="max-h-48 max-w-full rounded-md border border-velo/10 bg-tarjeta" />
                ) : <span key={k} className="text-xs opacity-80">📎 {a.nombre}</span>)}
              </div>
            )}
            <div className={`text-[11px] mt-1 ${m.propio ? 'text-sobre-oscuro-tenue' : 'text-texto-tenue'}`}>
              {new Date(m.fecha).toLocaleString('es-VE')}
              {m.propio && m.autor ? ` · ${m.autor}` : ''}
              {m.propio && m.moderacion && m.moderacion !== 'clean' ? ` · ${m.moderacion}` : ''}
              {!m.propio && !m.leido ? ' · sin leer' : ''}
              {/* 28-11 (el dueño): corregir a la IA desde la conversación, igual que en Preguntas. Lo que escribió el comprador
                  justo antes va como «mensaje»; con un solo producto en la venta, lo aprendido puede quedar en esa publicación. */}
              {corregirIA && !soloLectura && m.propio && m.autor?.startsWith('Respondió la IA') && <>
                {' · '}
                <CorregirIA tipo="mensajes" className="text-sobre-oscuro-atencion hover:text-sobre-oscuro-atencion-claro"
                  itemId={items?.length === 1 ? items[0].id : null} producto={items?.length === 1 ? items[0].titulo : c.productos}
                  texto={compradorAntes(mensajes, i)} ia={m.texto} />
              </>}
            </div>
          </div>
          )
        })}
        <div ref={fin} />
      </div>
      {soloLectura ? (
        <p className="border-t border-linea-suave px-4 py-2.5 text-xs text-texto-apagado">Para responder desde aquí hace falta el permiso de Mensajes.</p>
      ) : <footer className="border-t border-linea-suave p-3 space-y-2">
        {ultimoEsComprador && !texto.trim() && dePrueba && (
          <div className="flex items-start gap-2 rounded-lg bg-info-fondo px-3 py-2 text-xs ring-1 ring-inset ring-info-linea">
            <div className="min-w-0 flex-1">
              <p className="text-info-texto-medio">Borrador de la IA (no se mandó) · {dePrueba.decision === 'sola' ? 'saldría sola' : `iría a revisión${dePrueba.motivos?.length ? `: ${dePrueba.motivos.join(' · ')}` : ''}`}</p>
              <p className="mt-0.5 text-texto">{dePrueba.respuesta}</p>
            </div>
            <button type="button" className="shrink-0 rounded-full px-2.5 py-1 ring-1 ring-inset ring-info-linea-media text-info-texto-medio hover:bg-info-fondo-fuerte"
              onClick={() => { setTexto(dePrueba.respuesta); setOrigen({ fuente: 'ia', base: dePrueba.respuesta }); setMeta({ confianza: dePrueba.confianza, falta: dePrueba.falta_dato }) }}>Usar</button>
          </div>
        )}
        {ultimoEsComprador && !texto.trim() && (
          <Sugerencias lista={sugerencias} etiqueta="Parecidas:" onUsar={t => { setTexto(t); setOrigen({ fuente: 'parecida', base: t }); setMeta(null) }} />
        )}
        {/* En celular una sola línea que se desliza con el dedo (en computadora, varias: ahí la rueda no la mueve) y solo con el
            cuadro vacío: al elegir una o empezar a escribir, se esconde. */}
        {rapidas.length > 0 && mensajes && !texto.trim() && (
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-xs text-texto-apagado shrink-0">Rápidas:</span>
            <div className="flex gap-1.5 min-w-0 overflow-x-auto [scrollbar-width:none] md:flex-wrap md:overflow-visible">
              {rapidas.map((rp, i) => (
                <button key={i} type="button" title={rp.texto}
                  onClick={() => {
                    // Variables (lib/variablesTexto.ts): con una sola compra van su producto y precio en $; con varias, no.
                    const it = items?.length === 1 ? items[0] : null
                    const t = rellenarVariables(rp.texto, { nombre: comprador?.nombre ?? c.comprador_nombre, producto: it?.titulo,
                      precio: it ? (it.moneda === 'USD' ? it.precio : it.usd) ?? null : null, tasa }).texto.slice(0, 350)
                    setTexto(t); setOrigen({ fuente: 'rapida', base: t }); setMeta(null) }}
                  className="shrink-0 whitespace-nowrap max-w-[12rem] truncate text-xs rounded-full px-2.5 py-1 ring-1 ring-inset ring-linea-control text-texto-medio hover:bg-relleno">
                  {rp.titulo}
                </button>
              ))}
            </div>
          </div>
        )}
        <TextoConPublicaciones value={texto} onTexto={setTexto} cuenta={c.cuenta} rows={2} maxLength={350}
          onRastreo={c.con_despachos ? partes => { void pedirRastreo(partes) } : undefined}
          onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && texto.trim() && !problemas.length) enviar() }}
          onPaste={pegar}
          placeholder="Escribe la respuesta… (Ctrl+V pega una foto · Ctrl+Enter para enviar)"
          className="w-full border border-linea-control rounded-lg px-3 py-2 text-sm resize-y" />
        {archivos.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {archivos.map((f, i) => <Previa key={i} f={f} onQuitar={() => setArchivos(a => a.filter((_, j) => j !== i))} />)}
          </div>
        )}
        {rastreo?.cargando && <p className="flex items-center gap-1.5 text-xs text-texto-tenue"><IconoPaquete />Consultando la guía en ZOOM…</p>}
        {rastreo && !rastreo.cargando && (rastreo.aviso || rastreo.textoEspera || rastreo.listo) && (
          <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border px-2.5 py-1.5 text-xs ${rastreo.aviso
            ? 'border-atencion-linea bg-atencion-fondo text-atencion-texto-fuerte' : 'border-marca-linea bg-marca-fondo text-marca-texto-fuerte'}`}>
            <IconoPaquete />
            <span className="min-w-0 flex-1">{rastreo.aviso ?? 'Texto del rastreo listo: revísalo y toca Responder.'}</span>
            {rastreo.textoEspera && (
              <button type="button" className="btn-secondary px-2 py-0.5 text-xs"
                onClick={() => {
                  if (ponerRastreo(rastreo.textoEspera!, rastreo.partes)) setRastreo(r => r && { ...r, textoEspera: null, listo: true, aviso: null })
                  else setRastreo(r => r && { ...r, aviso: 'El texto no cabe con lo que ya escribiste (pasaría de 350 caracteres). Borra un poco y vuelve a intentar.' })
                }}>Usar texto de espera</button>
            )}
            {rastreo.link && <a href={rastreo.link} target="_blank" rel="noopener noreferrer" className="underline">Ver en ZOOM ↗</a>}
            <button type="button" onClick={() => setRastreo(null)} className="px-1 text-texto-apagado hover:text-texto-medio" aria-label="Cerrar aviso">✕</button>
          </div>
        )}
        {problemas.length > 0 && <p className="text-xs text-problema-texto-suave">MercadoLibre lo rechazaría: {problemas.join(' · ')}</p>}
        {avisosTexto.length > 0 && <p className="text-xs text-atencion-texto">Ojo: {avisosTexto.join(' · ')}. Puedes publicar igual; al publicar se verifica si quedó.</p>}
        {meta && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className={`rounded-full px-2 py-0.5 ring-1 ring-inset ${meta.confianza === 'alta' ? 'bg-bien-fondo text-bien-texto ring-bien-linea'
              : meta.confianza === 'media' ? 'bg-atencion-fondo text-atencion-texto ring-atencion-linea' : 'bg-problema-fondo text-problema-texto ring-problema-linea'}`}>Confianza {meta.confianza}</span>
            {meta.falta && <span className="text-texto-suave">No encontré: <b>{meta.falta}</b></span>}
            {dePrueba && origen.fuente === 'ia' && origen.base === dePrueba.respuesta && <span className="rounded-full bg-info-fondo px-2 py-0.5 text-info-texto-medio ring-1 ring-inset ring-info-linea">
              Borrador de la IA (no se mandó) · {dePrueba.decision === 'sola' ? 'saldría sola' : `iría a revisión${dePrueba.motivos?.length ? `: ${dePrueba.motivos.join(' · ')}` : ''}`}</span>}
          </div>
        )}
        {error && <p className="text-xs text-problema-texto-suave whitespace-pre-line">{error}</p>}
        {/* flex-wrap: en celular "Proponer con IA" y "Responder" bajan de línea en vez de ensanchar la página. */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => elegir.current?.click()} disabled={archivos.length >= 5}
              className="btn-secondary gap-1.5 px-2.5 py-1 text-xs" title="Adjuntar fotos o PDF (también puedes pegarlas con Ctrl+V)"><IconoClip />Adjuntar</button>
            <input ref={elegir} type="file" multiple accept="image/jpeg,image/png,application/pdf" className="hidden"
              onChange={e => { agregar([...(e.target.files ?? [])]); e.target.value = '' }} />
            {c.con_despachos && (
              <button type="button" onClick={() => { void pedirRastreo() }} disabled={rastreo?.cargando}
                className="btn-secondary gap-1.5 px-2.5 py-1 text-xs" title="Consulta guía ZOOM y deja texto con resumen. También se activa con #guia">
                <IconoPaquete />Rastreo<Nuevo clave="rastreo_mensajes" />
              </button>
            )}
            <span className="text-xs text-texto-apagado">{texto.length}/350</span>
          </div>
          <button type="button" onClick={proponer} disabled={pensando || !mensajes?.length} className="btn-secondary text-sm ml-auto"
            title="La IA lee la conversación, la nota y la venta, y propone una respuesta (no envía nada)">
            {pensando ? 'Pensando…' : texto ? 'Proponer otra' : 'Proponer con IA'}
            {!pensando && <span className="ml-1.5 text-xs font-normal text-texto-apagado">· {CREDITOS_TXT}</span>}
          </button>
          <button onClick={enviar} disabled={enviando || (!texto.trim() && archivos.length === 0) || problemas.length > 0} className="btn-primary text-sm">
            {enviando ? 'Enviando…' : 'Responder'}
          </button>
        </div>
      </footer>}
    </section>
  )
}

// ── Respuestas rápidas (editor, solo admin) ───────────────────────────────
function EditorRapidos({ iniciales, sugeridas, onGuardado }: { iniciales: MensajeRapido[]; sugeridas: MensajeRapido[]; onGuardado: () => void }) {
  const [lista, setLista] = useState<MensajeRapido[]>(iniciales)
  const [guardando, setGuardando] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  // Como en Preguntas: cerradas se ve solo el nombre y el comienzo del texto; "Editar" abre una.
  const [abiertas, setAbiertas] = useState<Set<number>>(new Set())
  const alternar = (i: number) => setAbiertas(s => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n })
  const cambiar = (i: number, c: Partial<MensajeRapido>) => { setLista(l => l.map((p, j) => j === i ? { ...p, ...c } : p)); setMsg(null) }

  const guardar = async (nueva: MensajeRapido[] = lista) => {
    const limpias = nueva.map(p => ({ titulo: p.titulo.trim(), texto: p.texto.trim() })).filter(p => p.titulo && p.texto)
    const malas = limpias.filter(p => problemasDelTexto(conDatosDeEjemplo(p.texto), 'mensaje').length)
    if (malas.length) { setMsg({ ok: false, t: `"${malas[0].titulo}": ${problemasDelTexto(conDatosDeEjemplo(malas[0].texto), 'mensaje').join(', ')}` }); return }
    setGuardando(true)
    const r = await fetch('/api/settings', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mensajes_plantillas: JSON.stringify(limpias) }),
    })
    setGuardando(false)
    if (!r.ok) { setMsg({ ok: false, t: 'No se pudo guardar' }); return }
    setLista(limpias); setAbiertas(new Set()); setMsg({ ok: true, t: 'Guardadas' }); onGuardado()
  }
  const agregar = () => { setAbiertas(s => new Set(s).add(lista.length)); setLista(l => [...l, { titulo: '', texto: '' }]) }
  // Eliminar se guarda al momento (el aviso ya dijo que no hay vuelta atrás).
  const eliminar = (i: number) => {
    const nueva = lista.filter((_, j) => j !== i)
    setAbiertas(new Set())
    if (lista[i].titulo.trim() && lista[i].texto.trim()) guardar(nueva); else setLista(nueva)
  }

  return (
    <section className="bg-tarjeta rounded-xl border border-linea shadow-sm p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold text-texto-fuerte">Respuestas rápidas de mensajes</h2>
          <p className="text-xs text-texto-tenue">Salen como botones en cada conversación: un clic pone el texto y lo puedes retocar antes de enviar.</p>
        </div>
        <button onClick={agregar} className="btn-secondary text-sm whitespace-nowrap">+ Agregar</button>
      </div>
      {lista.length === 0 && (
        <div className="rounded-lg border border-enlace-linea bg-enlace-fondo px-3 py-2.5 text-sm text-enlace-texto-fuerte space-y-2">
          <p>Todavía no tienes respuestas rápidas. ¿Empiezas con estos ejemplos? Los puedes cambiar antes de guardar.</p>
          <ul className="text-xs text-enlace-texto-medio list-disc pl-5 space-y-0.5">{sugeridas.map(x => <li key={x.titulo}><b>{x.titulo}:</b> {x.texto}</li>)}</ul>
          <button onClick={() => setLista(sugeridas)} className="btn-primary text-xs px-3 py-1">Usar estos ejemplos</button>
        </div>
      )}
      {lista.length > 0 && (
        <div className="divide-y divide-linea-suave border border-linea rounded-lg">
          {lista.map((p, i) => {
            const n = p.texto.length
            const abierta = abiertas.has(i)
            return (
              <div key={i} className="p-3 space-y-2">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-texto-fuerte truncate">{p.titulo || <span className="text-texto-apagado">Nueva respuesta</span>}</p>
                    {!abierta && p.texto && <p className="text-xs text-texto-tenue truncate">{p.texto}</p>}
                  </div>
                  <BotonEditar abierta={abierta} onClick={() => alternar(i)} />
                </div>
                {abierta && (
                  <div className="space-y-2 pt-1">
                    <input value={p.titulo} onChange={e => cambiar(i, { titulo: e.target.value })} placeholder="Nombre corto del botón (ej. Ya salió)" maxLength={25}
                      className="w-full border border-linea-control rounded-lg px-3 py-1.5 text-sm font-medium" />
                    <textarea value={p.texto} onChange={e => cambiar(i, { texto: e.target.value })} rows={6} maxLength={350}
                      placeholder="Texto del mensaje (ej. ¡Hola! Gracias por tu compra, ya estamos preparando tu pedido)"
                      className="w-full border border-linea-control rounded-lg px-3 py-2 text-sm leading-relaxed resize-y" />
                    <AyudaVariables conNombre onAgregar={v => cambiar(i, { texto: `${p.texto}${p.texto && !p.texto.endsWith(' ') ? ' ' : ''}${v}` })} />
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[11px] ${n >= 350 ? 'text-problema-texto-suave font-medium' : 'text-texto-apagado'}`}>{n}/350{n >= 350 ? ' · llegó al límite de MercadoLibre' : ''}</span>
                      <BotonEliminar nombre={p.titulo} onEliminar={() => eliminar(i)} />
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
      <div className="flex items-center justify-end gap-3">
        {msg && <span className={`text-xs ${msg.ok ? 'text-bien-texto' : 'text-problema-texto-suave'}`}>{msg.t}</span>}
        <button onClick={() => guardar()} disabled={guardando} className="btn-primary text-sm">{guardando ? 'Guardando…' : 'Guardar respuestas rápidas'}</button>
      </div>
    </section>
  )
}


// Adjuntos que se pueden mandar (ML acepta JPG, PNG, PDF y TXT; nginx corta en 20 MB).
const MAX_MB = 15
const TIPOS_OK = /^(image\/(jpeg|png)|application\/pdf)$/
// Una captura pegada llega como "image.png": se le pone un nombre con fecha para no repetir.
function nombrar(f: File) {
  if (f.name && f.name !== 'image.png') return f
  const ext = f.type === 'image/jpeg' ? 'jpg' : 'png'
  return new File([f], `captura-${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}-${Math.random().toString(36).slice(2, 6)}.${ext}`, { type: f.type })
}

/** Foto de la conversación: si ML todavía no la tiene lista (recién enviada), reintenta unas veces. */
function ImagenAdjunto({ url, nombre }: { url: string; nombre: string }) {
  const [intento, setIntento] = useState(0)
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={intento ? `${url}&r=${intento}` : url} alt={nombre}
      onError={() => { if (intento < 4) setTimeout(() => setIntento(n => n + 1), 3000) }}
      className="max-h-48 max-w-full rounded-md border border-velo/10 bg-tarjeta cursor-zoom-in" />
  )
}

function Previa({ f, onQuitar }: { f: File; onQuitar: () => void }) {
  const url = useMemo(() => (f.type.startsWith('image/') ? URL.createObjectURL(f) : null), [f])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  return (
    <div className="relative group">
      {url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={url} alt={f.name} className="h-16 w-16 object-cover rounded-md border border-linea" />
        : <div className="h-16 w-28 rounded-md border border-linea bg-suave text-[11px] text-texto-suave p-1.5 break-all overflow-hidden">📄 {f.name}</div>}
      <button type="button" onClick={onQuitar} title="Quitar"
        className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-principal text-sobre-principal text-xs leading-5 text-center">×</button>
    </div>
  )
}

// Los mensajes de ML traen los links como <a href="…">texto</a>: se muestran como links.
const LINK = /<a\s[^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gi
const BR = /<br\s*\/?>/gi
const sinEtiquetas = (t: string) => t.replace(BR, ' ').replace(LINK, '$2').replace(/<[^>]+>/g, '')

function TextoConLinks({ texto: crudo }: { texto: string }) {
  const texto = crudo.replace(BR, '\n')
  const partes: React.ReactNode[] = []
  let desde = 0
  for (const m of texto.matchAll(LINK)) {
    partes.push(texto.slice(desde, m.index).replace(/<[^>]+>/g, ''))
    partes.push(<a key={m.index} href={m[1]} target="_blank" rel="noreferrer" className="underline underline-offset-2">{m[2]}</a>)
    desde = m.index + m[0].length
  }
  partes.push(texto.slice(desde).replace(/<[^>]+>/g, ''))
  return <>{partes}</>
}

interface NotaML { id: string; texto: string; fecha: string; fuente: 'orden' | 'pack' }

/** Notas de la venta en MercadoLibre: se ven, se agregan, se cambian y se borran (el
 *  comprador no las ve). */
const unir = (notas: NotaML[]) => notas.map(n => n.texto.trim()).filter(Boolean).join(' · ')   // = unirNotas (lib/notasML)

/** Notas de la venta en MercadoLibre (las mismas en Mensajes y en Ventas): se guardan al instante en ML.
 *  `onNotas`: el texto de todas juntas cada vez que cambian (Ventas lo usa como nota de la venta). */
/** `directo` (01-11, pedido de un cliente para Pagos ME): abre ya escribiendo (la nota que haya, o una nueva) y llama
 *  `onListo` al guardar o cancelar, para cerrar la ventanita. En todas: Enter guarda (la nota sale corrida en la guía). */
export function NotasVenta({ pack, onCambio, onNotas, directo, onListo }: {
  pack: string; onCambio: () => void; onNotas?: (texto: string) => void; directo?: boolean; onListo?: () => void
}) {
  const [datos, setDatos] = useState<{ notas: NotaML[]; error: string | null; pendiente?: boolean } | null>(null)
  const [editando, setEditando] = useState<{ id: string | null; texto: string } | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [guardada, setGuardada] = useState(false)   // "✓ guardada" un momento, para que no quede la duda
  // 20-12: en cuentas donde ML solo deja crear, se guardó como nota nueva (o se quitó solo del sistema): se avisa.
  const [aviso, setAviso] = useState<string | null>(null)
  // ML todavía no mostraba el cambio (pendiente): se vuelve a leer sola a los pocos segundos.
  useEffect(() => {
    if (!datos?.pendiente) return
    let vivo = true
    const t = setTimeout(() => {
      fetch(`/api/mensajes/${pack}/notas`).then(r => r.ok ? r.json() : null).then(d => { if (vivo && d && !d.error) setDatos(d) }).catch(() => {})
    }, 5000)
    return () => { vivo = false; clearTimeout(t) }
  }, [datos, pack])
  useEffect(() => {
    if (!guardada) return
    const t = setTimeout(() => setGuardada(false), 2500)
    return () => clearTimeout(t)
  }, [guardada])
  const confirm = useConfirm()

  useEffect(() => {
    let vivo = true
    // Al abrir, si ML no tiene notas no se pisa la que ya tenía la venta.
    fetch(`/api/mensajes/${pack}/notas`).then(r => r.ok ? r.json() : null).then(d => {
      if (!vivo) return
      setDatos(d)
      if (d && !d.error && unir(d.notas)) onNotas?.(unir(d.notas))
      if (directo && d) {
        const n = (d.notas ?? []).find((x: NotaML) => x.id !== 'pendiente')
        setEditando(n ? { id: n.id, texto: n.texto } : { id: null, texto: '' })
      }
    })
    return () => { vivo = false }
  }, [pack])

  const enviar = async (method: 'POST' | 'PUT' | 'DELETE', body: object) => {
    setGuardando(true); setError(null); setAviso(null)
    try {
      const r = await fetch(`/api/mensajes/${pack}/notas`, {
        method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setError(d.error ?? 'No se pudo guardar la nota'); return }
      setDatos(d); setEditando(null); setGuardada(true); onCambio(); onNotas?.(unir(d.notas))
      // Con aviso no se cierra la ventanita (Pagos ME / Por confirmar): que se lea.
      if (d.aviso) setAviso(d.aviso)
      else onListo?.()
    } finally { setGuardando(false) }
  }
  const guardar = () => {
    if (!editando) return
    const n = datos?.notas.find(x => x.id === editando.id)
    if (n) enviar('PUT', { id: n.id, fuente: n.fuente, texto: editando.texto })
    else enviar('POST', { texto: editando.texto })
  }
  const borrar = async (n: NotaML) => {
    if (!await confirm({ title: 'Borrar nota', message: `Se borra de la venta en MercadoLibre: “${n.texto}”`, confirmText: 'Borrar', danger: true })) return
    enviar('DELETE', { id: n.id, fuente: n.fuente })
  }

  if (!datos) return null
  const editor = editando && (
    <div className="space-y-2">
      <textarea value={editando.texto} rows={2} maxLength={300} autoFocus
        // Sin saltos de línea (en la guía se imprime corrida): Enter guarda; lo pegado con saltos queda en una línea.
        onChange={e => setEditando({ ...editando, texto: e.target.value.replace(/\s*\n\s*/g, ' ') })}
        onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); if (!guardando && editando.texto.trim()) guardar() } }}
        placeholder="Ej.: el comprador cambia a la talla L · garantía, espera fotos…"
        className="w-full border border-linea-control rounded-lg px-3 py-2 text-sm bg-tarjeta resize-y focus:outline-none focus:ring-2 focus:ring-atencion-linea focus:border-atencion-linea-media" />
      <div className="flex items-center gap-2">
        <span className="text-[11px] text-texto-apagado">{editando.texto.length}/300 · Enter guarda · el comprador no la ve</span>
        {/* 12-11 (el dueño): en la ventanita de Pagos ME / Por confirmar no había cómo borrarla. */}
        {(() => { const n = datos?.notas.find(x => x.id === editando.id && x.id !== 'pendiente'); return n && (
          <button onClick={() => borrar(n)} disabled={guardando} className="ml-auto btn-ghost text-xs px-2.5 py-1 !text-problema-texto-suave hover:!bg-problema-fondo">Borrar</button>) })()}
        <button onClick={() => { setEditando(null); onListo?.() }} className={`${datos?.notas.some(x => x.id === editando.id && x.id !== 'pendiente') ? '' : 'ml-auto '}btn-ghost text-xs px-2.5 py-1`}>Cancelar</button>
        <button onClick={guardar} disabled={guardando || !editando.texto.trim()} className="btn-primary text-xs px-3 py-1">
          {guardando ? 'Guardando…' : 'Guardar en ML'}
        </button>
      </div>
    </div>
  )

  // Sin notas: solo un botón discreto (no un renglón de texto vacío).
  if (!datos.notas.length && !editando) return (
    <div className="flex items-center gap-2">
      <button onClick={() => setEditando({ id: null, texto: '' })}
        className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-linea-control px-2.5 py-1 text-xs text-texto-suave hover:border-atencion-linea-fuerte hover:text-atencion-texto-medio hover:bg-atencion-fondo transition-colors">
        <IconoNota /> + Nota
      </button>
      {datos.error && <span className="text-[11px] text-texto-apagado">No se pudieron leer las notas ({datos.error})</span>}
      {error && <span className="text-xs text-problema-texto-suave">{error}</span>}
      {aviso && <span className="text-xs text-atencion-texto-medio" role="status">{aviso}</span>}
    </div>
  )

  // Una sola nota por venta (como en ML, que la deja editar pero no agregar otra), en una línea.
  if (editando) return (
    <div className="rounded-lg border border-atencion-linea bg-atencion-fondo/70 px-3 py-2.5 space-y-2">
      <div className="flex items-center gap-1.5 text-atencion-texto-medio">
        <IconoNota />
        <p className="text-[11px] font-semibold uppercase tracking-wide">Nota de la venta</p>
        <span className="text-[11px] text-atencion-texto/60">· en MercadoLibre, el comprador no la ve</span>
      </div>
      {editor}
      {error && <p className="text-xs text-problema-texto-suave">{error}</p>}
    </div>
  )
  return (
    <div className="space-y-1">
      {datos.notas.map(n => (
        <div key={n.id} title="Nota de la venta en MercadoLibre: el comprador no la ve"
          className="group flex items-center gap-2 rounded-lg border border-atencion-linea bg-atencion-fondo/70 px-2.5 py-1.5">
          <span className="flex shrink-0 items-center gap-1 text-atencion-texto-medio">
            <IconoNota />
            <span className="text-[11px] font-semibold uppercase tracking-wide">Nota</span>
          </span>
          <p className="min-w-0 flex-1 truncate text-sm text-texto" title={n.texto}>{n.texto}</p>
          {datos.pendiente
            ? <span className="shrink-0 text-[11px] font-medium text-atencion-texto" title="Ya se mandó a MercadoLibre; en unos segundos se confirma sola">guardando en ML…</span>
            : guardada
            ? <span className="shrink-0 text-[11px] font-medium text-bien-texto">✓ guardada</span>
            : <span className="shrink-0 text-[11px] text-texto-apagado">{new Date(n.fecha).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit' })}</span>}
          {n.id !== 'pendiente' && <span className="flex shrink-0 gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
            <button onClick={() => setEditando({ id: n.id, texto: n.texto })} className="rounded px-1.5 text-[11px] text-texto-tenue hover:bg-atencion-fondo-fuerte hover:text-texto-fuerte">Editar</button>
            <button onClick={() => borrar(n)} className="rounded px-1.5 text-[11px] text-texto-apagado hover:bg-problema-fondo hover:text-problema-texto-suave">Borrar</button>
          </span>}
        </div>
      ))}
      {aviso && <p className="flex items-start gap-1.5 rounded-md bg-atencion-fondo border border-atencion-linea px-2 py-1.5 text-xs text-atencion-texto-fuerte" role="status">
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 mt-px shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M12 8v4M12 16h.01" /></svg>
        <span>{aviso}</span></p>}
      {error && <p className="text-xs text-problema-texto-suave">{error}</p>}
    </div>
  )
}

function IconoNota() {
  return (
    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6M8 13h8M8 17h5" />
    </svg>
  )
}

/** Comprador: nombre (si ML lo da) y nick. */
/** 09-12 (el dueño): en el encabezado de la conversación, un nombre de 4 palabras o más queda en primer nombre + primer
 *  apellido («Julio Javier Gonzalez Sanchez» → «Julio Gonzalez»; «María de los Ángeles Pérez Gil» → «María Pérez»).
 *  Con 3 o menos queda entero (no se sabe si son dos nombres o dos apellidos). El completo sigue al pasar el cursor. */
const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'da', 'do', 'dos', 'van', 'von'])
function nombreCorto(nombre: string): string {
  const palabras = nombre.trim().split(/\s+/)
  const llenas = palabras.filter(w => !PARTICULAS.has(w.toLowerCase()))
  if (palabras.length < 4 || llenas.length < 4) return nombre.trim()
  return `${llenas[0]} ${llenas[llenas.length - 2]}`
}

function Comprador({ nick, nombre, grande = false }: { nick: string | null; nombre: string | null; grande?: boolean }) {
  if (!nick && !nombre) return null
  return (
    <span className={`truncate min-w-0 ${grande ? 'text-texto' : 'text-texto-suave'} ${grande && nombre && nick ? 'cursor-help' : ''}`} title={[nombre, nick].filter(Boolean).join(' · ')}>
      {nombre && <span className="font-medium">{grande ? nombreCorto(nombre) : nombre}</span>}
      {/* 29-11 (el dueño): dentro de la conversación el usuario de ML solo al pasar el cursor (corría la línea);
          en la bandeja sigue a la vista. */}
      {nick && !(grande && nombre) && <span className="text-texto-apagado">{nombre ? ' · ' : ''}{nick}</span>}
    </span>
  )
}

/** Foto ampliada en la misma página: se cierra con la ✕, con Escape o tocando afuera. */
function VisorFoto({ url, nombre, onCerrar }: { url: string; nombre: string; onCerrar: () => void }) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', tecla)
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', tecla); document.body.style.overflow = antes }
  }, [onCerrar])
  return (
    <div className="fixed inset-0 z-50 bg-velo/85 flex items-center justify-center p-4" onClick={onCerrar} role="dialog" aria-label={nombre}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={nombre} onClick={e => e.stopPropagation()}
        className="max-h-[90vh] max-w-[95vw] object-contain rounded-lg shadow-2xl bg-tarjeta" />
      <button type="button" onClick={onCerrar} title="Cerrar (Esc)"
        className="absolute top-4 right-4 h-10 w-10 rounded-full bg-sobre-oscuro/15 hover:bg-sobre-oscuro/30 text-sobre-oscuro text-2xl leading-10 text-center">×</button>
      <a href={url} download={nombre} onClick={e => e.stopPropagation()}
        className="absolute bottom-4 right-4 text-xs text-sobre-oscuro/80 hover:text-sobre-oscuro underline underline-offset-2">Descargar</a>
    </div>
  )
}

/** Recordatorios de pago de esta venta (lib/recordatoriosPago.ts): "Ya pagó, no recordar" o deshacerlo. */
function RecordatorioVenta({ pack, r, onCambio }: {
  pack: string; r: { enviados: number; detenido: string | null }; onCambio: (r: { enviados: number; detenido: string | null }) => void
}) {
  const [ocupado, setOcupado] = useState(false)
  const cambiar = async (detener: boolean) => {
    setOcupado(true)
    const res = await fetch('/api/mensajes/recordatorios', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pack, detener }) })
    if (res.ok) onCambio({ ...r, detenido: detener ? 'manual' : null })
    setOcupado(false)
  }
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-texto-suave">
      <span>Recordatorios de pago: {r.enviados} {r.enviados === 1 ? 'enviado' : 'enviados'}{r.detenido ? ' · detenidos' : ''}</span>
      {r.detenido === 'manual'
        ? <button onClick={() => cambiar(false)} disabled={ocupado} className="btn-secondary text-xs">Volver a recordar</button>
        : !r.detenido && <button onClick={() => cambiar(true)} disabled={ocupado} className="btn-secondary text-xs">Ya pagó, no recordar</button>}
    </div>
  )
}

// Íconos de trazo como los del sistema (16-12): adjuntar y rastreo en la caja de respuesta de Mensajes.
function IconoClip() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0">
      <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
    </svg>
  )
}
function IconoPaquete() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0">
      <path d="M21 8l-9-5-9 5v8l9 5 9-5V8z" />
      <path d="M3 8l9 5 9-5" />
      <path d="M12 13v8" />
      <path d="M7.5 5.5l9 5" />
    </svg>
  )
}
