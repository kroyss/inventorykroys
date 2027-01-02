'use client'

// Publicaciones → Marketplace → Mensajes (10-12-2026, mig. 222, lib/marketplacePC.ts). Los chats de Marketplace que trae
// la PC de Marketplace (Chrome con la sesión de Facebook + Asistente 0.2) y las respuestas que se escriben aquí: la PC
// las escribe y envía en Facebook en ~30 s y confirma. Nada se envía solo.
// 11-12 (mig. 224, lib/metaMensajes.ts): en la misma bandeja, Instagram y Messenger de la página por la vía oficial de Meta.
// 14-12: el mismo componente es la pantalla «Chats» (modo 'chats', /api/chats, módulo chats): sin la tarjeta de la PC ni
// nada de Marketplace, salvo que la empresa tenga también ese módulo (entonces sus chats aparecen en la lista).
// 14-12 (mig. 226, lib/whatsapp.ts): WhatsApp en Redes (tarjeta para conectar el número + plantillas).
import Link from 'next/link'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { EncabezadoInfo } from '@/components/ui/Info'
import { vistoNuevo } from '@/components/ui/Nuevo'
import { ASISTENTE_VERSION, ZIP_ASISTENTE } from '@/lib/asistenteMarketplace'
import type { MensajesFBRespuesta } from '@/lib/chatsBandeja'
import type { ChatFB, EstadoPC, MensajeFB } from '@/lib/marketplacePC'
import type { EstadoMeta } from '@/lib/metaMensajes'
import { nombreNumero, nombreYNumero } from '@/lib/nombreNumero'
import type { EstadoWA } from '@/lib/whatsapp'
import { TarjetaWA, VentanaCerradaWA } from '@/components/chats/WhatsApp'
import Burbuja, { dia } from '@/components/chats/Burbuja'
import BarraConexiones, { problemasConexion } from '@/components/chats/BarraConexiones'
import RespuestasRedes, { conNombre, type RespuestaRapida } from '@/components/chats/RespuestasRedes'

const CANAL = {
  marketplace: { nombre: 'Marketplace', chip: 'bg-enlace-fondo-fuerte text-enlace-texto-medio' },
  instagram: { nombre: 'Instagram', chip: 'bg-instagram-fondo-fuerte text-instagram-texto-medio' },
  messenger: { nombre: 'Messenger', chip: 'bg-copia-fondo-fuerte text-copia-texto-medio' },
  whatsapp: { nombre: 'WhatsApp', chip: 'bg-bien-fondo-fuerte text-bien-texto-medio' },
} as const

const FUENTE = 'ecd-asistente-marketplace'
// 13-12: 0.2.2 saltaba los chats sin leer (rótulo «No leído»); 0.2.3 no abría chats cuyo nombre cambia en la ventanita;
// 0.2.5 cuenta en qué paso está (línea «Ahora» de la tarjeta, mig. 225); 0.2.6 baja por la lista para encontrar chats viejos.
const VERSION_MINIMA = ASISTENTE_VERSION
const RAPIDO_MS = 4_000   // mientras la PC trabaja (o hay un «Revisar ahora» sin tomar), la tarjeta se refresca más seguido
const CADA_MS = 15_000
const DE_A = 60           // chats que se dibujan de una vez (el resto con «Ver más»)

/** Borradores: lo escrito y no enviado se queda en su chat al cambiar de uno a otro (solo en esta pestaña). */
const BORRADOR = 'redes:borrador:'
const leerBorradores = (): Record<number, string> => {
  const b: Record<number, string> = {}
  try { for (let i = 0; i < sessionStorage.length; i++) { const k = sessionStorage.key(i)!; if (k.startsWith(BORRADOR)) b[Number(k.slice(BORRADOR.length))] = sessionStorage.getItem(k)! } } catch { /* sin almacenamiento */ }
  return b
}
/** Cuánto queda para responder antes de que Meta cierre las 24 h (null = más de 6 h o no aplica). */
const quedaPoco = (c: ChatFB) => {
  if (!c.responde_hasta || !c.pendiente) return null
  const min = Math.round((new Date(c.responde_hasta).getTime() - Date.now()) / 60_000)
  return min <= 0 ? 'Pasaron 24 h' : min < 60 ? `Quedan ${min} min` : min < 360 ? `Quedan ${Math.floor(min / 60)} h` : null
}

const versionAlMenos = (v: string, min: string) => {
  const a = v.split('.').map(Number), b = min.split('.').map(Number)
  for (let i = 0; i < 3; i++) { if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0) }
  return true
}
const hace = (iso: string | null) => {
  if (!iso) return 'nunca'
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  if (min < 1) return 'recién'
  if (min < 60) return `hace ${min} min`
  if (min < 1440) return `hace ${Math.floor(min / 60)} h`
  return `hace ${Math.floor(min / 1440)} d`
}

async function pedir<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init)
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error ?? 'No se pudo completar')
  return d as T
}
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export default function MensajesFBClient({ inicial, modo = 'marketplace', puedeMarketplace = false }: {
  inicial: MensajesFBRespuesta | null; modo?: 'marketplace' | 'chats'
  puedeMarketplace?: boolean   // en Redes: la persona puede entrar a Marketplace → Mensajes a resolverlo
}) {
  const confirm = useConfirm()
  const enChats = modo === 'chats'
  const api = enChats ? '/api/chats' : '/api/marketplace/mensajes'
  const [pc, setPc] = useState<EstadoPC | null>(inicial?.pc ?? null)
  const [chats, setChats] = useState<ChatFB[]>(inicial?.chats ?? [])
  const [meta, setMeta] = useState<EstadoMeta | null>(inicial?.meta ?? null)
  const [wa, setWa] = useState<EstadoWA | null>(inicial?.wa ?? null)
  const [fuera, setFuera] = useState(inicial?.fuera ?? 0)
  const [canal, setCanal] = useState<string>('todos')   // 'todos' · una red · 'wa:<id>' = un número de WhatsApp
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<'responder' | 'todos'>('responder')
  const [abierto, setAbierto] = useState<number | null>(null)
  const [mensajes, setMensajes] = useState<MensajeFB[] | null>(null)
  const [borradores, setBorradores] = useState<Record<number, string>>({})
  const [suelto, setSuelto] = useState<ChatFB | null>(null)   // el chat abierto, aunque no esté en la lista
  const [buscar, setBuscar] = useState('')
  const [hallados, setHallados] = useState<{ q: string; chats: ChatFB[] } | null>(null)
  const [cuantos, setCuantos] = useState(DE_A)
  const [verConexiones, setVerConexiones] = useState<boolean | null>(null)   // null = lo decide la pantalla
  const [verPlantillas, setVerPlantillas] = useState(false)
  const [rapidas, setRapidas] = useState<{ respuestas: RespuestaRapida[]; editable: boolean } | null>(null)
  const [verRapidas, setVerRapidas] = useState(false)
  const [hayNuevos, setHayNuevos] = useState(false)
  const texto = abierto ? borradores[abierto] ?? '' : ''
  const escribir = useCallback((id: number, t: string) => {
    setBorradores(b => ({ ...b, [id]: t }))
    try { if (t) sessionStorage.setItem(BORRADOR + id, t); else sessionStorage.removeItem(BORRADOR + id) } catch { /* sin almacenamiento */ }
  }, [])
  const [enviando, setEnviando] = useState(false)
  const [extension, setExtension] = useState<'buscando' | 'no' | string>('buscando')
  const [estaPC, setEstaPC] = useState(false)   // este Chrome es la PC conectada a este sistema
  const [ocupado, setOcupado] = useState<string | null>(null)
  const abiertoRef = useRef<number | null>(null)
  const cajaRef = useRef<HTMLDivElement>(null)      // la conversación (se desplaza sola, sin mover la página)
  const abajoRef = useRef(true)                     // ¿está leyendo el final?
  const ultimoRef = useRef<number | null>(null)
  const cuadroRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => { vistoNuevo(enChats ? 'chats' : 'marketplace_mensajes') }, [enChats])

  // Regreso de «Conectar con Facebook» (/api/meta/regreso): ?meta=ok|elegir|error&msg=…
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    const r = q.get('meta')
    if (!r) return
    const t = setTimeout(() => setAviso(r === 'ok' ? 'Listo: tu página de Facebook quedó conectada (y su Instagram, si tiene uno unido). Los mensajes nuevos llegan aquí al momento.'
      : r === 'elegir' ? 'Tienes varias páginas: toca «Conectar» en cada una que quieras usar.'
      : q.get('msg') ?? 'No se pudo conectar con Facebook'), 0)
    history.replaceState(null, '', location.pathname)
    return () => clearTimeout(t)
  }, [])

  const cargar = useCallback(async () => {
    try {
      const d = await pedir<MensajesFBRespuesta>(api)
      setPc(d.pc); setMeta(d.meta); setWa(d.wa); setChats(d.chats); setFuera(d.fuera ?? 0); setError(null)
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo cargar') }
  }, [api])
  const cargarChat = useCallback(async (id: number) => {
    try {
      const d = await pedir<{ mensajes: MensajeFB[]; chat: ChatFB | null }>(`${api}?chat=${id}`)
      if (abiertoRef.current === id) { setMensajes(d.mensajes); setSuelto(d.chat) }
    } catch (e) {
      setAviso(`No se pudo abrir el chat: ${e instanceof Error ? e.message : e}`)
      if (abiertoRef.current === id) setMensajes(m => m ?? [])
    }
  }, [api])

  // Primera carga (si el servidor no alcanzó) y luego cada 15 s mientras la pestaña está a la vista.
  useEffect(() => {
    const t0 = inicial ? null : setTimeout(cargar, 0)
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      cargar()
      if (abiertoRef.current) cargarChat(abiertoRef.current)
    }, CADA_MS)
    return () => { if (t0) clearTimeout(t0); clearInterval(t) }
  }, [inicial, cargar, cargarChat])
  const trabajando = pc ? pcTrabajando(pc) : false
  useEffect(() => {
    if (!trabajando) return
    const t = setInterval(() => { if (document.visibilityState === 'visible') cargar() }, RAPIDO_MS)
    return () => clearInterval(t)
  }, [trabajando, cargar])

  // La extensión (para conectar ESTE Chrome como la PC de Marketplace).
  useEffect(() => {
    if (enChats) return   // Chats no usa la extensión de Marketplace
    const oir = (e: MessageEvent) => {
      if (e.source !== window || e.origin !== location.origin) return
      const m = e.data
      if (!m || m.fuente !== FUENTE) return
      if (m.tipo === 'listo') {
        setExtension(String(m.version ?? '?'))
        window.postMessage({ fuente: 'ecd', tipo: 'estado-pc' }, location.origin)
      }
      if (m.tipo === 'estado-pc') setEstaPC(!!m.esteSistema)
      if (m.tipo === 'pc-conectada') {
        setOcupado(null)
        if (m.ok) { setEstaPC(true); setAviso('Listo: este Chrome quedó como la PC de Marketplace. En unos segundos lee la bandeja de Facebook.'); setTimeout(cargar, 4000) }
        else { setAviso(`La extensión no guardó la conexión: ${m.error ?? 'sin respuesta'}. Vuelve a intentarlo.`); console.error('[marketplace mensajes] conectar', m.error) }
      }
    }
    window.addEventListener('message', oir)
    window.postMessage({ fuente: 'ecd', tipo: 'hola' }, location.origin)
    const t = setTimeout(() => setExtension(v => v === 'buscando' ? 'no' : v), 1500)
    return () => { window.removeEventListener('message', oir); clearTimeout(t) }
  }, [cargar, enChats])

  const accionPC = async (accion: 'resuelto' | 'pausar' | 'reanudar' | 'revisar' | 'desconectar') => {
    if (accion === 'desconectar' && !await confirm({ title: '¿Desconectar la PC de Marketplace?', message: 'Dejan de llegar mensajes y no salen respuestas hasta conectarla de nuevo.', confirmText: 'Desconectar', danger: true })) return
    setOcupado(accion)
    try {
      await pedir('/api/marketplace/pc', json('POST', { accion }))
      setAviso({ resuelto: 'Listo: la PC sigue leyendo y enviando.', pausar: 'PC en pausa: no lee ni envía hasta que la reanudes.',
        reanudar: 'PC reanudada.', revisar: null, desconectar: 'PC desconectada.' }[accion])
      await cargar()
    } catch (e) { setAviso(e instanceof Error ? e.message : 'No se pudo') }
    finally { setOcupado(null) }
  }

  const conectarEstaPC = async () => {
    if (pc?.conectada && !await confirm({ title: 'Ya hay una PC de Marketplace conectada', message: 'Si conectas este Chrome, la otra deja de funcionar.', confirmText: 'Conectar este Chrome' })) return
    setOcupado('conectar')
    try {
      const d = await pedir<{ clave: string }>('/api/marketplace/pc', json('POST', { accion: 'conectar' }))
      window.postMessage({ fuente: 'ecd', tipo: 'conectar-pc', clave: d.clave }, location.origin)
      setTimeout(() => setOcupado(v => {
        if (v === 'conectar') setAviso('La extensión no contestó. Actualízala a la versión 0.2 o más nueva y vuelve a tocar «Conectar este Chrome».')
        return v === 'conectar' ? null : v
      }), 8000)
    } catch (e) { setAviso(e instanceof Error ? e.message : 'No se pudo'); setOcupado(null) }
  }

  const abrir = useCallback((id: number) => {
    if (abiertoRef.current === id) return
    abiertoRef.current = id; abajoRef.current = true; ultimoRef.current = null
    setAbierto(id); setMensajes(null); setSuelto(null); setVerRapidas(false); setHayNuevos(false)
    cargarChat(id)
    setChats(cs => cs.map(c => c.id === id ? { ...c, sin_ver: false } : c))
  }, [cargarChat])
  const cerrar = () => { abiertoRef.current = null; setAbierto(null); setSuelto(null) }

  // Al abrir: el final. Después solo baja si ya estaba abajo; si está leyendo más arriba, avisa que hay algo nuevo.
  const alFinal = () => { const c = cajaRef.current; if (c) c.scrollTop = c.scrollHeight; abajoRef.current = true; setHayNuevos(false) }
  useEffect(() => {
    if (!mensajes) return
    const ultimo = mensajes[mensajes.length - 1]?.id ?? null
    const nuevo = ultimo !== ultimoRef.current
    ultimoRef.current = ultimo
    if (!nuevo) return
    if (abajoRef.current) { const c = cajaRef.current; if (c) c.scrollTop = c.scrollHeight }
    else { const t = setTimeout(() => setHayNuevos(true), 0); return () => clearTimeout(t) }
  }, [mensajes])

  // Al entrar: los borradores de esta pestaña, las respuestas rápidas y, desde el aviso de Telegram (?chat=…), ese chat abierto.
  useEffect(() => {
    if (!enChats) return
    const id = Number(new URLSearchParams(location.search).get('chat'))
    const t = setTimeout(() => {
      setBorradores(leerBorradores())
      if (Number.isInteger(id) && id > 0) { abrir(id); history.replaceState(null, '', location.pathname) }
      pedir<{ respuestas: RespuestaRapida[]; editable: boolean }>('/api/chats/respuestas').then(setRapidas)
        .catch(e => console.error('[redes] respuestas rápidas', e))
    }, 0)
    return () => clearTimeout(t)
  }, [enChats, abrir])

  // Buscador: espera a que se deje de escribir y busca en todos los chats, también los viejos.
  useEffect(() => {
    const q = buscar.trim()
    if (q.length < 2) return
    const corta = new AbortController()
    const t = setTimeout(() => {
      pedir<{ chats: ChatFB[] }>(`${api}?buscar=${encodeURIComponent(q)}`, { signal: corta.signal })
        .then(d => setHallados({ q, chats: d.chats }))
        .catch(e => { if (!corta.signal.aborted) setAviso(`No se pudo buscar: ${e instanceof Error ? e.message : e}`) })
    }, 350)
    return () => { clearTimeout(t); corta.abort() }
  }, [buscar, api])

  const marcar = async (c: ChatFB, pendiente: boolean) => {
    setOcupado('marcar')
    try {
      await pedir(api, json('PUT', { chat_id: c.id, pendiente }))
      setChats(cs => cs.map(x => x.id === c.id ? { ...x, pendiente } : x))
      setSuelto(x => x && x.id === c.id ? { ...x, pendiente } : x)
    } catch (e) { setAviso(e instanceof Error ? e.message : 'No se pudo') }
    finally { setOcupado(null) }
  }
  const guardarRapidas = async (respuestas: RespuestaRapida[]) => {
    try { await pedir('/api/chats/respuestas', json('PUT', { respuestas })); setRapidas(r => ({ editable: r?.editable ?? true, respuestas })); return true }
    catch (e) { setAviso(e instanceof Error ? e.message : 'No se pudo guardar'); return false }
  }

  const responder = async () => {
    const t = texto.trim()
    const id = abierto
    if (!t || !id || enviando) return
    setEnviando(true); setVerRapidas(false); abajoRef.current = true
    const r = await fetch(api, json('POST', { chat_id: id, texto: t })).catch(() => null)
    const d = r ? await r.json().catch(() => ({})) : {}
    // 502 = Instagram/Messenger: quedó guardada en rojo con el motivo (Reintentar). Otro error = no se guardó nada.
    // Solo se vacía si sigue lo mismo: pudo empezar a escribir el siguiente mientras salía este.
    if ((r?.ok || r?.status === 502) && (cuadroRef.current === null || abiertoRef.current !== id || cuadroRef.current.value.trim() === t)) escribir(id, '')
    if (!r?.ok) setAviso(r?.status === 502 ? `No salió: ${d.error}` : `No se guardó la respuesta: ${d.error ?? 'sin conexión'}`)
    if (abiertoRef.current === id) await cargarChat(id)
    cargar()
    setEnviando(false)
    cuadroRef.current?.focus()
  }
  const sobreMensaje = async (id: number, accion: 'reintentar' | 'descartar') => {
    try {
      await pedir(`${api}/${id}`, json('PUT', { accion }))
      if (abierto) await cargarChat(abierto)
      cargar()
    } catch (e) { setAviso(e instanceof Error ? e.message : 'No se pudo') }
  }

  // Con varios WhatsApp se puede ver uno solo. Si ese número se desconecta, el filtro vuelve a «Todas».
  const numeros = useMemo(() => wa?.numeros ?? [], [wa])
  const red = canal.startsWith('wa:') && !numeros.some(n => `wa:${n.phone_number_id}` === canal) ? 'todos' : canal
  const deRed = useCallback((c: ChatFB) => red === 'todos' || c.canal === red || red === `wa:${c.numero_id}`, [red])
  /** El número de la empresa por el que va el chat: su nombre, o el teléfono con el que se guardó si ya no está conectado. */
  const numeroDe = (c: ChatFB) => numeros.find(n => n.phone_number_id === c.numero_id) ?? null
  const delCanal = useMemo(() => chats.filter(deRed), [chats, deRed])
  const porResponder = useMemo(() => delCanal.filter(c => c.pendiente || c.fallidos > 0), [delCanal])
  const buscando = buscar.trim().length >= 2
  const resultados = hallados && hallados.q === buscar.trim() ? hallados.chats : null
  const lista = buscando ? (resultados ?? []).filter(deRed) : filtro === 'responder' ? porResponder : delCanal
  const visibles = lista.slice(0, cuantos)
  const canales = useMemo(() => [...new Set(chats.map(c => c.canal))], [chats])
  const hayBandeja = !!pc?.conectada || !!meta?.paginas.length || !!wa?.numeros.length || chats.length > 0
  const desconectarMeta = async (pageId: string, nombre: string) => {
    if (!await confirm({ title: `¿Desconectar ${nombre}?`, message: 'Dejan de llegar sus mensajes de Messenger e Instagram (los chats que ya están aquí quedan).', confirmText: 'Desconectar', danger: true })) return
    setOcupado(`meta:${pageId}`)
    try { await pedir('/api/meta/conectar', json('DELETE', { page_id: pageId })); setAviso(`${nombre} desconectada.`); await cargar() }
    catch (e) { setAviso(e instanceof Error ? e.message : 'No se pudo') }
    finally { setOcupado(null) }
  }
  const elegirPagina = async (pageId: string) => {
    setOcupado(`meta:${pageId}`)
    try {
      const d = await pedir<{ pagina: string; instagram: string | null }>('/api/meta/conectar', json('PUT', { page_id: pageId }))
      setAviso(`Listo: ${d.instagram ? `${d.pagina} y @${d.instagram} quedaron conectados` : `${d.pagina} quedó conectada (sin Instagram unido)`}. Los mensajes nuevos llegan aquí al momento.`)
      await cargar()
    } catch (e) { setAviso(e instanceof Error ? e.message : 'No se pudo') }
    finally { setOcupado(null) }
  }
  const chat = chats.find(c => c.id === abierto) ?? (suelto?.id === abierto ? suelto : null)
  const chatNum = chat?.canal === 'whatsapp' ? numeroDe(chat) : null
  /** En la lista: con un solo número y sin nombre sobra; si no, dice por cuál va. */
  const etiquetaDe = (c: ChatFB) => {
    if (c.canal !== 'whatsapp') return null
    const n = numeroDe(c)
    return n ? (n.etiqueta || numeros.length > 1 ? nombreNumero(n) : null) : c.publicacion?.replace(/^WhatsApp · /, '') || null
  }
  const conectado = !!meta?.paginas.length || !!wa?.numeros.length
  const conexionesAbiertas = verConexiones ?? (!conectado || !!meta?.elegibles?.some(p => !p.conectada))
  // Las líneas de aviso de arriba le quitan alto a la bandeja: el cuadro de respuesta siempre queda a la vista.
  const lineas = [aviso, error, enChats && pc?.conectada && (pc.estado === 'sin_sesion' || pc.estado === 'verificacion' || pc.pausada || pc.apagada),
    enChats && conectado && !conexionesAbiertas && problemasConexion(meta, wa).length > 0].filter(Boolean).length
  const extOk = extension !== 'buscando' && extension !== 'no' && versionAlMenos(extension, VERSION_MINIMA)

  return (
    <div className="space-y-4">
      {enChats ? (
        <div className={abierto ? 'hidden md:block' : ''}><EncabezadoInfo
          title="Redes"
          subtitle={pc ? 'WhatsApp, Instagram, Messenger y Marketplace en un solo lugar, para responder desde aquí.'
            : 'Los mensajes de WhatsApp, Instagram y tu página de Facebook, para responder desde aquí.'}
          info={<div className="space-y-2 text-sm">
            <p>Conecta tus páginas de Facebook y sus Instagram profesionales con <b>«Conectar con Facebook»</b>. Es la vía
              oficial de Meta: los mensajes llegan aquí al momento y lo que respondes sale enseguida.</p>
            <p>Meta deja responder hasta <b>24 horas</b> después del último mensaje del cliente; pasado eso, respóndele desde
              Instagram o Messenger. Si vuelve a escribir, se puede responder de nuevo aquí.</p>
            <p><b>WhatsApp</b>: toca «Conectar WhatsApp» y sigue la ventana de Meta. Puedes usar el número de la app WhatsApp
              Business del celular (sigue funcionando allá). Pasadas 24 horas sin mensaje del cliente, WhatsApp solo deja
              enviarle una <b>plantilla</b> aprobada por Meta (se crean en WhatsApp → Plantillas).</p>
            <p>Para dejar de recibir mensajes de una página o un número, toca <b>«Desconectar»</b>: los chats que ya están aquí quedan.</p>
            {pc && <p className="text-texto-tenue">Los chats de Marketplace también aparecen aquí; la PC de Marketplace se maneja
              en Publicaciones → Marketplace → Mensajes.</p>}
          </div>}
        /></div>
      ) : (
      <EncabezadoInfo
        title="Mensajes"
        subtitle="Los chats de Facebook Marketplace, Instagram y tu página de Facebook, para responder desde aquí."
        info={<div className="space-y-2 text-sm">
          <p>Facebook no deja leer ni responder Marketplace desde otros sistemas. Por eso una <b>PC de Marketplace</b> (un
            Chrome con tu sesión de Facebook y el Asistente de Marketplace, que nadie use) lee la bandeja cada ~4 minutos y
            trae aquí los chats con algo nuevo.</p>
          <p>Lo que respondes aquí la PC lo escribe y lo envía en Facebook en menos de un minuto, uno por vez y con pausas
            como una persona. <b>Nunca responde sola.</b> Si no pudo, la respuesta queda en rojo con el motivo.</p>
          <p>Si Facebook pide una verificación, un captcha o volver a iniciar sesión, la PC <b>se detiene</b> y te avisa
            (aquí y por Telegram). Resuélvelo en la PC y toca «Ya lo resolví».</p>
          <p><b>Instagram y Messenger de tu página</b> van por la vía oficial de Meta: los mensajes llegan al momento, sin
            PC, y lo que respondes sale enseguida. Meta deja responder hasta <b>24 horas</b> después del último mensaje del
            cliente; pasado eso, respóndele desde Instagram o Messenger.</p>
          <p className="text-texto-tenue">En prueba: solo tu empresa.</p>
        </div>}
      />
      )}

      {!enChats && <TarjetaPC pc={pc} extension={extension} extOk={extOk} estaPC={estaPC} ocupado={ocupado}
        onAccion={accionPC} onConectar={conectarEstaPC} onAbrirChat={abrir} />}
      {enChats && pc && <AvisoPC pc={pc} puedeResolver={puedeMarketplace} />}
      {!enChats && <TarjetaMeta meta={meta} ocupado={ocupado} onDesconectar={desconectarMeta} onElegir={elegirPagina} enChats={false} />}
      {enChats && conectado && (
        <div className={abierto ? 'hidden md:block' : ''}>
          <BarraConexiones meta={meta} wa={wa} abierta={conexionesAbiertas} onAlternar={() => { setVerConexiones(!conexionesAbiertas); setVerPlantillas(false) }}
            onPlantillas={wa?.numeros.length ? () => { setVerConexiones(true); setVerPlantillas(true) } : null} />
        </div>
      )}
      {/* Escondida, no desmontada: la ventana de Meta le contesta a esta tarjeta mientras se conecta un número. */}
      {enChats && (
        <div className={`space-y-3 ${conexionesAbiertas ? '' : 'hidden'}`}>
          <TarjetaWA wa={wa} onCambio={cargar} onAviso={setAviso} verPlantillas={verPlantillas} onPlantillas={setVerPlantillas} />
          <TarjetaMeta meta={meta} ocupado={ocupado} onDesconectar={desconectarMeta} onElegir={elegirPagina} enChats />
        </div>
      )}

      {aviso && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-info-linea bg-info-fondo px-3 py-2 text-sm text-info-texto-fuerte" role="status">
          <span>{aviso}</span>
          <button onClick={() => setAviso(null)} className="text-info-texto hover:text-info-texto-fuerte" aria-label="Cerrar aviso">×</button>
        </div>
      )}
      {error && <div className="rounded-lg border border-problema-linea bg-problema-fondo px-3 py-2 text-sm text-problema-texto">{error} · <button onClick={cargar} className="font-medium underline">Reintentar</button></div>}

      {(enChats || pc) && hayBandeja && (
        <div style={{ '--arriba': `${15.5 + lineas * 4}rem` } as React.CSSProperties} className="grid gap-3 md:h-[calc(100dvh-var(--arriba))] md:min-h-[30rem] md:grid-cols-[minmax(17rem,22rem)_1fr]">
          <section className={`min-h-0 flex-col rounded-xl border border-linea bg-tarjeta ${abierto ? 'hidden md:flex' : 'flex'}`} aria-label="Chats">
            <div className="space-y-2 border-b border-linea-suave p-2">
              <input type="search" value={buscar} onChange={e => { setBuscar(e.target.value); setCuantos(DE_A) }} maxLength={80}
                aria-label="Buscar chats" placeholder="Buscar nombre, teléfono o mensaje"
                className="min-h-10 w-full rounded-lg border border-linea-control px-3 text-base focus:border-facebook focus:outline-none md:text-sm" />
              <div className="flex items-center gap-1">
                {(['responder', 'todos'] as const).map(k => (
                  <button key={k} onClick={() => { setFiltro(k); setBuscar(''); setCuantos(DE_A) }} aria-pressed={!buscando && filtro === k}
                    className={`min-h-9 whitespace-nowrap rounded-full px-3 text-xs font-medium ${!buscando && filtro === k ? 'bg-principal text-sobre-principal' : 'text-texto-medio hover:bg-relleno'}`}>
                    {k === 'responder' ? `Por responder (${porResponder.length})` : `Todos (${delCanal.length + (red === 'todos' ? fuera : 0)})`}
                  </button>
                ))}
                {(canales.length > 1 || numeros.length > 1) && (
                  <select value={red} onChange={e => { setCanal(e.target.value); setCuantos(DE_A) }} aria-label="Red o número" data-uso="redes_filtro"
                    className="ml-auto min-h-9 min-w-0 max-w-32 truncate rounded-lg border border-linea-control bg-tarjeta px-2 text-xs text-texto">
                    <option value="todos">Todas</option>
                    {canales.map(k => <option key={k} value={k}>{CANAL[k].nombre}</option>)}
                    {numeros.length > 1 && <optgroup label="Un número de WhatsApp">
                      {numeros.map(n => <option key={n.phone_number_id} value={`wa:${n.phone_number_id}`}>{nombreYNumero(n)}</option>)}
                    </optgroup>}
                  </select>
                )}
              </div>
            </div>
            {buscando && !resultados ? <p className="p-4 text-sm text-texto-tenue" role="status">Buscando…</p>
            : visibles.length === 0 ? (
              <div className="p-4 text-sm text-texto-suave">
                {buscando ? <p>Nada coincide con «{buscar.trim()}».</p>
                  : chats.length === 0 ? <p>{!pc || pc.revisado_at || !pc.conectada ? 'Todavía no hay mensajes.' : 'Todavía no se leyó la bandeja: la PC lo hace en unos minutos.'}</p>
                  : filtro === 'todos' ? <p>No hay chats de esta red.</p>
                  : <><p className="font-medium text-texto">Todo respondido.</p>
                      <button onClick={() => setFiltro('todos')} className="mt-2 min-h-9 rounded-lg border border-linea-control px-3 text-xs font-medium hover:bg-suave">Ver todos los chats</button></>}
              </div>
            ) : (
              <ul className="min-h-0 flex-1 divide-y divide-linea-suave overflow-y-auto">
                {visibles.map(c => <FilaChat key={c.id} c={c} activo={abierto === c.id} por={etiquetaDe(c)} sobra={!buscando && filtro === 'responder'} borrador={abierto === c.id ? '' : borradores[c.id] ?? ''} onAbrir={abrir} />)}
                {lista.length > visibles.length && (
                  <li className="p-2"><button onClick={() => setCuantos(n => n + DE_A)} className="min-h-10 w-full rounded-lg border border-linea-control text-sm font-medium text-texto hover:bg-suave">
                    Ver más ({(lista.length - visibles.length).toLocaleString('de-DE')})</button></li>
                )}
                {buscando && resultados?.length === 50 && <li className="px-3 py-2.5 text-xs text-texto-tenue">Se muestran los 50 más recientes: escribe algo más para afinar.</li>}
                {!buscando && filtro === 'todos' && fuera > 0 && lista.length <= visibles.length && (
                  <li className="px-3 py-2.5 text-xs text-texto-tenue">
                    Hay {fuera.toLocaleString('de-DE')} chats más viejos: encuéntralos con el buscador.
                  </li>
                )}
              </ul>
            )}
          </section>

          <section className={`min-h-0 flex-col rounded-xl border border-linea bg-tarjeta ${abierto ? 'flex h-[calc(100dvh-10rem)] md:h-auto' : 'hidden md:flex'}`} aria-label="Conversación">
            {!abierto ? (
              <p className="m-auto p-6 text-sm text-texto-tenue">Elige un chat para ver los mensajes y responder.</p>
            ) : <>
              <header className="flex items-center gap-2 border-b border-linea-suave p-2 md:px-3">
                <button onClick={cerrar} className="h-10 w-10 shrink-0 rounded-lg text-lg text-texto-suave hover:bg-relleno md:hidden" aria-label="Volver a los chats">←</button>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-texto-fuerte">{chat?.comprador ?? 'Cargando…'}</p>
                  <p className={`truncate text-xs text-texto-tenue ${chat?.telefono ? 'hidden sm:block' : ''}`}>{chatNum ? `WhatsApp · ${nombreYNumero(chatNum)}` : chat?.publicacion}</p>
                  {chat?.telefono && <a href={`https://wa.me/${chat.telefono}`} target="_blank" rel="noopener noreferrer" data-uso="redes_abrir_whatsapp"
                    className="inline-block py-0.5 text-xs font-medium text-bien-texto-medio underline underline-offset-2 sm:hidden">Abrir en WhatsApp</a>}
                </div>
                {chat?.telefono && (
                  <a href={`https://wa.me/${chat.telefono}`} target="_blank" rel="noopener noreferrer" data-uso="redes_abrir_whatsapp"
                    className="hidden min-h-9 shrink-0 items-center rounded-lg border border-linea-control px-3 text-xs font-medium text-texto hover:bg-suave sm:inline-flex">Abrir en WhatsApp</a>
                )}
                {enChats && chat && (chat.pendiente
                  ? <button onClick={() => marcar(chat, false)} disabled={!!ocupado} data-uso="redes_atendido" title="Sale de «Por responder» sin enviar nada. Si el cliente escribe, vuelve solo."
                      className="min-h-9 shrink-0 rounded-lg border border-bien-linea-media bg-bien-fondo px-3 text-xs font-medium text-bien-texto-fuerte hover:bg-bien-fondo-fuerte disabled:opacity-50">Marcar atendido</button>
                  : <button onClick={() => marcar(chat, true)} disabled={!!ocupado} data-uso="redes_por_responder"
                      className="min-h-9 shrink-0 rounded-lg border border-linea-control px-3 text-xs font-medium text-texto hover:bg-suave disabled:opacity-50">Dejar por responder</button>)}
              </header>
              <div className="relative min-h-0 flex-1">
                <div ref={cajaRef} onLoadCapture={() => { const c = cajaRef.current; if (c && abajoRef.current) c.scrollTop = c.scrollHeight }}
                  onScroll={e => { const c = e.currentTarget; abajoRef.current = c.scrollHeight - c.scrollTop - c.clientHeight < 80; if (abajoRef.current && hayNuevos) setHayNuevos(false) }}
                  className="h-full space-y-2 overflow-y-auto bg-suave p-3">
                  {mensajes === null ? <p className="text-sm text-texto-tenue" role="status">Cargando…</p>
                    : mensajes.length === 0 ? <p className="text-sm text-texto-tenue">{chat?.canal === 'marketplace' ? 'La PC todavía no abrió este chat en Facebook: trae los mensajes en la próxima lectura.' : 'Sin mensajes todavía.'}</p>
                    : [mensajes.length >= 500 && <p key="tope" className="text-center text-xs text-texto-tenue">Se muestran los últimos 500 mensajes de este chat.</p>,
                      ...mensajes.map((m, i) => {
                        const conDia = chat?.canal !== 'marketplace'
                        const d = conDia ? dia(m.creado_at) : null
                        return <Fragment key={m.id}>
                          {d && (i === 0 || dia(mensajes[i - 1].creado_at) !== d) && <p className="py-1 text-center text-xs text-texto-tenue">{d}</p>}
                          <Burbuja m={m} conHora={conDia} onAccion={sobreMensaje} />
                        </Fragment>
                      })]}
                </div>
                {hayNuevos && <button onClick={alFinal} className="absolute bottom-3 left-1/2 min-h-9 -translate-x-1/2 rounded-full bg-principal px-4 text-xs font-medium text-sobre-principal shadow-lg">Mensajes nuevos ↓</button>}
              </div>
              {!chat ? null : chat.canal === 'whatsapp' && !chat.ventana_abierta ? (
                <VentanaCerradaWA chatId={chat.id} numeros={numeros} desde={chat.numero_id} onAviso={setAviso} onEnviada={async () => { await cargarChat(chat.id); await cargar() }} />
              ) : chat.canal !== 'marketplace' && !chat.ventana_abierta ? (
                <div className="border-t border-linea-suave p-3 text-sm text-atencion-texto-medio">
                  Pasaron más de 24 horas desde el último mensaje del cliente: Meta no deja responder por aquí. Respóndele desde
                  {chat.canal === 'instagram' ? ' Instagram' : ' Messenger o Meta Business Suite'}; si vuelve a escribir, se puede responder de nuevo aquí.
                </div>
              ) : (
              <div className="border-t border-linea-suave p-2 md:p-3">
                {chat.canal === 'marketplace' && pc && (pc.estado === 'verificacion' || pc.estado === 'sin_sesion' || pc.pausada || pc.apagada) && (
                  <p className="mb-2 text-xs text-atencion-texto">La PC no está enviando ahora: lo que escribas queda en cola y sale cuando vuelva.</p>
                )}
                {enChats && rapidas && (verRapidas || texto.startsWith('/')) && (
                  <RespuestasRedes lista={rapidas.respuestas} editable={rapidas.editable} filtro={texto.startsWith('/') ? texto.slice(1) : ''} textoActual={texto}
                    onGuardar={guardarRapidas} onCerrar={() => { setVerRapidas(false); if (texto.startsWith('/')) escribir(chat.id, '') }}
                    onUsar={r => {
                      const t = conNombre(r.texto, chat.comprador), antes = texto.startsWith('/') ? '' : texto.trimEnd()
                      escribir(chat.id, (antes ? `${antes}\n${t}` : t).slice(0, 2000)); setVerRapidas(false); cuadroRef.current?.focus()
                    }} />
                )}
                <textarea ref={cuadroRef} value={texto} onChange={e => escribir(chat.id, e.target.value)} rows={2} maxLength={2000} aria-label="Respuesta"
                  onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); responder() } }}
                  placeholder={enChats ? 'Escribe la respuesta o «/» para una rápida' : 'Escribe la respuesta…'}
                  className="field-sizing-content max-h-48 min-h-16 w-full resize-none rounded-lg border border-linea-control px-3 py-2 text-base focus:border-facebook focus:outline-none md:text-sm" />
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                  {enChats && rapidas && <button type="button" onClick={() => setVerRapidas(v => !v)} aria-expanded={verRapidas} data-uso="redes_respuestas"
                    className="min-h-10 shrink-0 rounded-lg border border-linea-control px-3 text-xs font-medium text-texto hover:bg-suave">Respuestas rápidas</button>}
                  <span className={`order-first w-full text-xs md:order-none md:w-auto md:flex-1 ${quedaPoco(chat) ? 'text-atencion-texto-medio' : 'text-texto-tenue'}`}>
                    {chat.canal === 'marketplace' ? 'Sale por Facebook desde la PC de Marketplace en menos de un minuto.'
                      : <>{chatNum && <>Sale por <b className="font-medium">{nombreNumero(chatNum)}</b>. </>}{chat.responde_hasta ? `Puedes responder hasta ${dia(chat.responde_hasta) === 'Hoy' ? 'hoy' : 'mañana'} a las ${new Date(chat.responde_hasta).toLocaleTimeString('es-VE', { hour: 'numeric', minute: '2-digit' })}` : ''}</>}
                  </span>
                  <button onClick={responder} disabled={!texto.trim() || texto.startsWith('/') || enviando} title="Ctrl+Enter"
                    className="min-h-10 shrink-0 rounded-lg bg-chat px-5 text-sm font-medium text-sobre-color hover:bg-chat-hover disabled:opacity-40">
                    {enviando ? (chat.canal === 'marketplace' ? 'Guardando…' : 'Enviando…') : 'Enviar'}
                  </button>
                </div>
              </div>
              )}
            </>}
          </section>
        </div>
      )}
    </div>
  )
}

/** Un chat de la lista: quién, desde cuándo, lo último que se dijo y si urge. */
function FilaChat({ c, activo, por, sobra, borrador, onAbrir }: { c: ChatFB; activo: boolean; por: string | null; sobra: boolean; borrador: string; onAbrir: (id: number) => void }) {
  const poco = quedaPoco(c)
  const chip = 'rounded px-1.5 py-0.5 text-[11px] font-medium'
  return (
    <li>
      <button onClick={() => onAbrir(c.id)} aria-current={activo || undefined}
        className={`w-full px-3 py-2.5 text-left ${activo ? 'bg-enlace-fondo' : 'hover:bg-suave'}`}>
        <span className="flex items-center justify-between gap-2">
          <span className={`truncate text-sm ${c.sin_ver ? 'font-semibold text-texto-fuerte' : 'text-texto'}`}>
            {c.sin_ver && <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-facebook align-middle"><span className="sr-only">Nuevo</span></span>}
            {c.comprador}
          </span>
          <span className="shrink-0 text-xs text-texto-tenue">{hace(c.ultimo_at)}</span>
        </span>
        <span className={`block truncate text-[13px] ${c.sin_ver ? 'text-texto' : 'text-texto-suave'}`}>
          {borrador ? <><span className="font-medium text-problema-texto">Borrador:</span> {borrador}</> : c.coincide ?? c.resumen}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-1">
          <span className={`${chip} max-w-full truncate ${CANAL[c.canal].chip}`}>{CANAL[c.canal].nombre}{por && ` · ${por}`}</span>
          {c.canal === 'marketplace' && <span className="min-w-0 truncate text-xs text-texto-tenue">{c.publicacion}</span>}
          {c.pendiente && !poco && !sobra && <span className={`${chip} bg-atencion-fondo-fuerte text-atencion-texto-fuerte`}>Por responder</span>}
          {poco && <span className={`${chip} bg-problema-fondo-fuerte text-problema-texto-medio`}>{poco}</span>}
          {c.por_enviar > 0 && <span className={`${chip} bg-info-fondo-fuerte text-info-texto-medio`}>Enviando {c.por_enviar}</span>}
          {c.fallidos > 0 && <span className={`${chip} bg-problema-fondo-fuerte text-problema-texto-medio`}>No salió {c.fallidos}</span>}
        </span>
      </button>
    </li>
  )
}

/** «Revisar ahora» que la PC todavía no tomó, o un paso suyo de hace menos de 1 min que no es el final («✓»/«✗»). */
function pcTrabajando(pc: EstadoPC) {
  if (!pc.conectada || pc.pausada || pc.apagada) return false
  const t = (v: string | null) => v ? new Date(v).getTime() : 0
  if (pc.pedido_at && t(pc.pedido_at) > t(pc.revisado_at) && t(pc.pedido_at) > t(pc.actividad_at)) return true
  return !!pc.actividad && Date.now() - t(pc.actividad_at) < 60_000 && !/^[✓✗]/.test(pc.actividad)
}

const antiguedadMs = (v: string | null) => v ? Date.now() - new Date(v).getTime() : Infinity

/** La línea «Ahora» (mig. 225): qué está haciendo la PC o cómo terminó lo último (hasta 10 min). */
function LineaAhora({ pc }: { pc: EstadoPC }) {
  const t = (v: string | null) => v ? new Date(v).getTime() : 0
  const pedidoSinTomar = !!pc.pedido_at && t(pc.pedido_at) > t(pc.revisado_at) && t(pc.pedido_at) > t(pc.actividad_at)
  if (pedidoSinTomar) return (
    <p className="mt-1 flex items-center gap-1.5 text-sm text-info-texto-medio" role="status">
      <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-info-vivo" aria-hidden />
      Pedido enviado {hace(pc.pedido_at)} · la PC lo toma en menos de 30 s
    </p>
  )
  if (!pc.actividad || antiguedadMs(pc.actividad_at) > 10 * 60_000) return null
  const fin = /^[✓✗]/.test(pc.actividad)
  const mal = pc.actividad.startsWith('✗') || /no se pudo/i.test(pc.actividad)
  return (
    <p className={`mt-1 flex items-start gap-1.5 text-sm ${mal ? 'text-problema-texto' : fin ? 'text-bien-texto-medio' : 'text-info-texto-medio'}`} role="status">
      {!fin && <span className="mt-1.5 inline-block h-2 w-2 shrink-0 animate-pulse rounded-full bg-info-vivo" aria-hidden />}
      <span><b className="font-medium">Ahora:</b> {pc.actividad} <span className="text-xs text-texto-tenue">· {hace(pc.actividad_at)}</span></span>
    </p>
  )
}

/** 22-12: en Redes no está la tarjeta de la PC; si Marketplace está detenido se dice en una línea (antes solo se leía
 *  «Nada por responder» mientras no llegaba nada). */
function AvisoPC({ pc, puedeResolver }: { pc: EstadoPC; puedeResolver: boolean }) {
  if (!pc.conectada) return null
  const [motivo, desde] =
    pc.estado === 'sin_sesion' ? ['Facebook cerró la sesión en la PC', pc.estado_at]
    : pc.estado === 'verificacion' ? ['Facebook pidió una verificación en la PC', pc.estado_at]
    : pc.pausada ? ['la PC está en pausa', null]
    : pc.apagada ? ['la PC no responde', pc.latido_at]
    : [null, null]
  if (!motivo) return null
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-atencion-linea bg-atencion-fondo px-3 py-2 text-sm text-atencion-texto-fuerte">
      <span className="min-w-0"><b className="font-medium">Marketplace detenido:</b> {motivo}{desde ? ` (${hace(desde)})` : ''}.</span>
      {puedeResolver
        ? <Link href="/publicaciones/marketplace/mensajes" data-uso="redes_marketplace_resolver"
            className="shrink-0 rounded-lg border border-atencion-linea-media bg-tarjeta px-3 py-1 text-xs font-medium text-atencion-texto-fuerte hover:bg-atencion-fondo-fuerte">Resolver</Link>
        : <span className="text-xs text-atencion-texto-medio">Avísale a un administrador.</span>}
    </div>
  )
}

function TarjetaPC({ pc, extension, extOk, estaPC, ocupado, onAccion, onConectar, onAbrirChat }: {
  pc: EstadoPC | null; extension: string; extOk: boolean; estaPC: boolean; ocupado: string | null
  onAccion: (a: 'resuelto' | 'pausar' | 'reanudar' | 'revisar' | 'desconectar') => void; onConectar: () => void
  onAbrirChat: (id: number) => void
}) {
  const btn = 'rounded-lg border border-linea-control bg-tarjeta px-3 py-1.5 text-sm font-medium text-texto hover:bg-suave disabled:opacity-50'
  const conectar = extOk
    ? <button onClick={onConectar} disabled={ocupado === 'conectar'} className="rounded-lg bg-facebook px-3 py-1.5 text-sm font-medium text-sobre-color hover:bg-facebook-hover disabled:opacity-50">
        {ocupado === 'conectar' ? 'Conectando…' : pc?.conectada ? 'Conectar este Chrome en su lugar' : 'Conectar este Chrome'}
      </button>
    : null

  if (!pc?.conectada) return (
    <div className="rounded-xl border border-linea bg-tarjeta p-4">
      <p className="font-medium text-texto-fuerte">Conecta la PC de Marketplace</p>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-texto-medio">
        <li>En la PC que quedará para Marketplace, abre Chrome con la sesión de Facebook de la cuenta que vende.</li>
        <li>Instala el <b>Asistente de Marketplace {VERSION_MINIMA}</b> (<a href={ZIP_ASISTENTE} className="text-facebook underline">descargar</a>;
          en chrome://extensions → Modo desarrollador → «Cargar descomprimida»). Si ya lo tenías, reemplaza la carpeta y toca ↻.</li>
        <li>En ese mismo Chrome entra a El Comerciante Digital, a esta pantalla, y toca <b>«Conectar este Chrome»</b>.</li>
      </ol>
      <div className="mt-3">
        {conectar ?? <p className="text-sm text-texto-tenue">
          {extension === 'buscando' ? 'Buscando el asistente…'
            : extension === 'no' ? 'En este Chrome no está el Asistente de Marketplace.'
            : `Este Chrome tiene el asistente ${extension}: actualízalo a la 0.2 para conectarlo.`}
        </p>}
      </div>
      <p className="mt-3 text-xs text-texto-tenue">Mejor una cuenta de Facebook con años de uso, siempre en la misma PC y conexión (sin VPN).</p>
    </div>
  )

  const bloqueo = pc.estado === 'verificacion' || pc.estado === 'sin_sesion'
  const [color, titulo, detalle] =
    bloqueo ? ['border-problema-linea-media bg-problema-fondo', pc.estado === 'verificacion' ? '🛑 Facebook pidió una verificación' : '🔒 Facebook cerró la sesión',
      `${pc.detalle ? pc.detalle + '. ' : ''}La PC se detuvo y no intentará resolverlo. Resuélvelo en la PC de Marketplace y toca «Ya lo resolví».`]
    : pc.pausada ? ['border-atencion-linea-media bg-atencion-fondo', '⏸ PC en pausa', 'No lee la bandeja ni envía respuestas.']
    : pc.apagada ? ['border-atencion-linea-media bg-atencion-fondo', '💤 La PC de Marketplace no responde',
      `Último contacto ${hace(pc.latido_at)}. Revisa que esté prendida, con Chrome abierto e internet. Las respuestas quedan en cola.`]
    : pc.estado === 'error' ? ['border-atencion-linea-media bg-atencion-fondo', '⚠️ La última lectura falló', `${pc.detalle ?? ''} Lo vuelve a intentar sola.`]
    : pc.estado === 'nueva' ? ['border-info-linea bg-info-fondo', '⏳ PC conectada, leyendo la bandeja por primera vez…', 'En un par de minutos aparecen los chats.']
    : ['border-bien-linea bg-bien-fondo', '✅ PC de Marketplace funcionando', `Bandeja leída ${hace(pc.revisado_at)} · se lee cada ~4 min.`]

  return (
    <div className={`rounded-xl border p-3 ${color}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-texto-fuerte">{titulo}</p>
          <p className="text-sm text-texto-medio">{detalle}</p>
          {!bloqueo && !pc.pausada && !pc.apagada && <LineaAhora pc={pc} />}
          {(pc.fallidos.length > 0 || pc.sin_poder_leer > 0) && (
            <div className="mt-1 text-sm text-problema-texto">
              {pc.fallidos.length ? pc.fallidos.map(f => (
                <p key={f.id}>
                  No se pudo leer el chat de{' '}
                  <button onClick={() => onAbrirChat(f.id)} className="font-medium underline hover:text-problema-texto-fuerte">{f.comprador}</button>
                  {f.error ? `: ${f.error}` : ''}.{' '}
                  <span className="text-xs text-problema-texto-suave">{f.reintenta ? 'Se reintenta en cada vuelta.' : 'Ya no se reintenta (ábrelo en Facebook en la PC).'}</span>
                </p>
              )) : <p>{pc.sin_poder_leer === 1 ? '1 chat no se pudo leer' : `${pc.sin_poder_leer} chats no se pudieron leer`}{pc.error_lectura ? `: ${pc.error_lectura}` : ''}. Se reintenta en cada vuelta.</p>}
            </div>
          )}
          {pc.por_leer > pc.sin_poder_leer && (
            <p className="mt-1 text-xs text-texto-suave">
              {pc.por_leer - pc.sin_poder_leer === 1 ? '1 chat con algo nuevo por traer' : `${pc.por_leer - pc.sin_poder_leer} chats con algo nuevo por traer`} (de a 5 por vuelta).
            </p>
          )}
          <p className="mt-0.5 text-[11px] text-texto-tenue">
            Asistente {pc.version ?? '?'}{pc.version && !versionAlMenos(pc.version, VERSION_MINIMA) && <span className="font-medium text-problema-texto"> · actualízalo a {VERSION_MINIMA} (<a href={ZIP_ASISTENTE} className="underline">descargar el zip</a>, reemplazar la carpeta y tocar ↻ en chrome://extensions)</span>} · último contacto {hace(pc.latido_at)}{estaPC ? ' · este Chrome es la PC' : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {bloqueo && <button onClick={() => onAccion('resuelto')} disabled={!!ocupado} className="rounded-lg bg-problema-solido px-3 py-1.5 text-sm font-medium text-sobre-color hover:bg-problema-solido-fuerte disabled:opacity-50">Ya lo resolví</button>}
          {!bloqueo && !pc.pausada && <button onClick={() => onAccion('revisar')} disabled={!!ocupado} className={btn}>Revisar ahora</button>}
          {pc.pausada
            ? <button onClick={() => onAccion('reanudar')} disabled={!!ocupado} className={btn}>Reanudar</button>
            : <button onClick={() => onAccion('pausar')} disabled={!!ocupado} className={btn}>Pausar</button>}
          {!estaPC && conectar}
          <button onClick={() => onAccion('desconectar')} disabled={!!ocupado} className="rounded-lg px-2 py-1.5 text-sm text-texto-tenue underline hover:text-texto-medio">Desconectar</button>
        </div>
      </div>
    </div>
  )
}

function TarjetaMeta({ meta, ocupado, onDesconectar, onElegir, enChats }: {
  meta: EstadoMeta | null; ocupado: string | null; onDesconectar: (pageId: string, nombre: string) => void; onElegir: (id: string) => void
  enChats: boolean
}) {
  if (!meta) return null
  const boton = (texto: string) => meta.configurada
    ? <a href="/api/meta/conectar" className="inline-block rounded-lg bg-facebook px-3 py-1.5 text-sm font-medium text-sobre-color hover:bg-facebook-hover">{texto}</a>
    : <p className="text-sm text-atencion-texto">Falta configurar la app de Meta en el servidor: todavía no se puede conectar.</p>
  const porElegir = meta.elegibles?.filter(p => !p.conectada) ?? []
  const hay = meta.paginas.length > 0

  return (
    <div className={`rounded-xl border p-3 ${hay ? 'border-bien-linea bg-bien-fondo' : 'border-linea bg-tarjeta'}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-texto-fuerte">{hay ? (meta.paginas.some(p => p.instagram) ? '✅ Messenger e Instagram conectados' : '✅ Messenger conectado') : 'Instagram y Messenger de tus páginas'}</p>
          {!hay && <p className="mt-1 text-sm text-texto-medio">
            Conecta tus páginas de Facebook y sus Instagram profesionales para responder sus mensajes aquí. Es la vía oficial de
            Meta: {enChats ? '' : 'sin PC, '}sin costo por mensaje y sin riesgo para tus cuentas. Puedes conectar varias.
          </p>}
        </div>
        {hay && meta.configurada && <a href="/api/meta/conectar" className="text-sm font-medium text-facebook underline">Conectar otra página</a>}
      </div>

      {hay && (
        <ul className="mt-2 space-y-1.5">
          {meta.paginas.map(p => (
            <li key={p.page_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-bien-linea-suave bg-tarjeta px-3 py-2">
              <div className="min-w-0 text-sm text-texto">
                <b>{p.nombre}</b>{p.instagram ? <> · Instagram <b>@{p.instagram}</b></> : <span className="text-atencion-texto"> · sin Instagram unido a esta página</span>}
                <p className="text-[11px] text-texto-tenue">Último mensaje recibido {hace(p.ultimo_evento_at)}</p>
                {p.ig_cerrado && (
                  <p className="mt-1 text-xs text-atencion-texto-medio">
                    <b className="font-medium">Instagram no entrega sus mensajes.</b> Enciéndelo en la app: Configuración → Mensajes y
                    respuestas a historias → Solicitudes de mensajes → Permitir acceso a los mensajes.
                  </p>
                )}
              </div>
              <button onClick={() => onDesconectar(p.page_id, p.nombre)} disabled={!!ocupado}
                className="rounded px-2 py-1 text-xs text-texto-tenue underline hover:text-texto-medio disabled:opacity-50">
                {ocupado === `meta:${p.page_id}` ? 'Desconectando…' : 'Desconectar'}
              </button>
            </li>
          ))}
        </ul>
      )}

      {hay && meta.enRevision && (
        <p className="mt-2 text-xs text-texto-suave">
          Meta está revisando la app: los mensajes de tus clientes entrarán aquí cuando la apruebe. Mientras tanto, revísalos en Instagram y Messenger.
        </p>
      )}

      {porElegir.length > 0 && (
        <div className="mt-3 rounded-lg border border-info-linea bg-info-fondo p-3">
          <p className="text-sm font-medium text-texto-fuerte">Tus otras páginas: conecta las que quieras usar</p>
          <ul className="mt-2 space-y-1.5">
            {porElegir.map(p => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-info-linea-suave bg-tarjeta px-3 py-2">
                <span className="text-sm text-texto"><b>{p.nombre}</b>{p.ig_usuario ? ` · @${p.ig_usuario}` : ' · sin Instagram'}</span>
                <button onClick={() => onElegir(p.id)} disabled={!!ocupado}
                  className="rounded-lg bg-facebook px-3 py-1 text-sm font-medium text-sobre-color hover:bg-facebook-hover disabled:opacity-50">
                  {ocupado === `meta:${p.id}` ? 'Conectando…' : 'Conectar'}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {meta.error && <p className="mt-2 text-sm text-problema-texto">{meta.error}</p>}
      {!hay && <>
        <p className="mt-1 text-xs text-texto-tenue">
          Cada Instagram tiene que ser profesional (empresa o creador), estar unido a su página y tener activado
          «Permitir acceso a los mensajes» (Instagram → Configuración → Mensajes → Herramientas conectadas).
        </p>
        <div className="mt-3">{boton('Conectar con Facebook')}</div>
      </>}
    </div>
  )
}
