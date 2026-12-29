'use client'

// Publicaciones → Marketplace → Mensajes (10-12-2026, mig. 222, lib/marketplacePC.ts). Los chats de Marketplace que trae
// la PC de Marketplace (Chrome con la sesión de Facebook + Asistente 0.2) y las respuestas que se escriben aquí: la PC
// las escribe y envía en Facebook en ~30 s y confirma. Nada se envía solo.
// 11-12 (mig. 224, lib/metaMensajes.ts): en la misma bandeja, Instagram y Messenger de la página por la vía oficial de Meta.
// 14-12: el mismo componente es la pantalla «Chats» (modo 'chats', /api/chats, módulo chats): sin la tarjeta de la PC ni
// nada de Marketplace, salvo que la empresa tenga también ese módulo (entonces sus chats aparecen en la lista).
// 14-12 (mig. 226, lib/whatsapp.ts): WhatsApp en Redes (tarjeta para conectar el número + plantillas).
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { EncabezadoInfo } from '@/components/ui/Info'
import { vistoNuevo } from '@/components/ui/Nuevo'
import { ASISTENTE_VERSION, ZIP_ASISTENTE } from '@/lib/asistenteMarketplace'
import type { MensajesFBRespuesta } from '@/lib/chatsBandeja'
import type { ChatFB, EstadoPC, MensajeFB } from '@/lib/marketplacePC'
import type { EstadoMeta } from '@/lib/metaMensajes'
import type { EstadoWA } from '@/lib/whatsapp'
import { TarjetaWA, VentanaCerradaWA } from '@/components/chats/WhatsApp'

const CANAL = {
  marketplace: { nombre: 'Marketplace', chip: 'bg-blue-100 text-blue-800' },
  instagram: { nombre: 'Instagram', chip: 'bg-pink-100 text-pink-800' },
  messenger: { nombre: 'Messenger', chip: 'bg-indigo-100 text-indigo-800' },
  whatsapp: { nombre: 'WhatsApp', chip: 'bg-emerald-100 text-emerald-800' },
} as const

const FUENTE = 'ecd-asistente-marketplace'
// 13-12: 0.2.2 saltaba los chats sin leer (rótulo «No leído»); 0.2.3 no abría chats cuyo nombre cambia en la ventanita;
// 0.2.5 cuenta en qué paso está (línea «Ahora» de la tarjeta, mig. 225); 0.2.6 baja por la lista para encontrar chats viejos.
const VERSION_MINIMA = ASISTENTE_VERSION
const RAPIDO_MS = 4_000   // mientras la PC trabaja (o hay un «Revisar ahora» sin tomar), la tarjeta se refresca más seguido
const CADA_MS = 15_000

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
  const enChats = modo === 'chats'
  const api = enChats ? '/api/chats' : '/api/marketplace/mensajes'
  const [pc, setPc] = useState<EstadoPC | null>(inicial?.pc ?? null)
  const [chats, setChats] = useState<ChatFB[]>(inicial?.chats ?? [])
  const [meta, setMeta] = useState<EstadoMeta | null>(inicial?.meta ?? null)
  const [wa, setWa] = useState<EstadoWA | null>(inicial?.wa ?? null)
  const [fuera, setFuera] = useState(inicial?.fuera ?? 0)
  const [canal, setCanal] = useState<'todos' | ChatFB['canal']>('todos')
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<'responder' | 'todos'>('responder')
  const [abierto, setAbierto] = useState<number | null>(null)
  const [mensajes, setMensajes] = useState<MensajeFB[] | null>(null)
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [extension, setExtension] = useState<'buscando' | 'no' | string>('buscando')
  const [estaPC, setEstaPC] = useState(false)   // este Chrome es la PC conectada a este sistema
  const [ocupado, setOcupado] = useState<string | null>(null)
  const abiertoRef = useRef<number | null>(null)
  const finRef = useRef<HTMLDivElement>(null)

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
      const d = await pedir<{ mensajes: MensajeFB[] }>(`${api}?chat=${id}`)
      if (abiertoRef.current === id) setMensajes(d.mensajes)
    } catch (e) { setAviso(`No se pudo abrir el chat: ${e instanceof Error ? e.message : e}`) }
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
    if (accion === 'desconectar' && !confirm('¿Desconectar la PC de Marketplace? Dejan de llegar mensajes y no salen respuestas hasta conectarla de nuevo.')) return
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
    if (pc?.conectada && !confirm('Ya hay una PC de Marketplace conectada. Si conectas este Chrome, la otra deja de funcionar. ¿Seguir?')) return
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

  const abrir = (id: number) => {
    abiertoRef.current = id
    setAbierto(id); setMensajes(null); setTexto('')
    cargarChat(id)
    setChats(cs => cs.map(c => c.id === id ? { ...c, sin_ver: false } : c))
  }
  useEffect(() => { finRef.current?.scrollIntoView({ block: 'end' }) }, [mensajes])

  const responder = async () => {
    const t = texto.trim()
    if (!t || !abierto || enviando) return
    setEnviando(true)
    const r = await fetch(api, json('POST', { chat_id: abierto, texto: t })).catch(() => null)
    const d = r ? await r.json().catch(() => ({})) : {}
    // 502 = Instagram/Messenger: quedó guardada en rojo con el motivo (Reintentar). Otro error = no se guardó nada.
    if (r?.ok || r?.status === 502) setTexto('')
    if (!r?.ok) setAviso(r?.status === 502 ? `No salió: ${d.error}` : `No se guardó la respuesta: ${d.error ?? 'sin conexión'}`)
    await cargarChat(abierto)
    cargar()
    setEnviando(false)
  }
  const sobreMensaje = async (id: number, accion: 'reintentar' | 'descartar') => {
    try {
      await pedir(`${api}/${id}`, json('PUT', { accion }))
      if (abierto) await cargarChat(abierto)
      cargar()
    } catch (e) { setAviso(e instanceof Error ? e.message : 'No se pudo') }
  }

  const delCanal = useMemo(() => canal === 'todos' ? chats : chats.filter(c => c.canal === canal), [chats, canal])
  const porResponder = useMemo(() => delCanal.filter(c => c.pendiente || c.fallidos > 0), [delCanal])
  const visibles = filtro === 'responder' ? porResponder : delCanal
  const canales = useMemo(() => [...new Set(chats.map(c => c.canal))], [chats])
  const hayBandeja = !!pc?.conectada || !!meta?.paginas.length || !!wa?.numeros.length || chats.length > 0
  const desconectarMeta = async (pageId: string, nombre: string) => {
    if (!confirm(`¿Desconectar ${nombre}? Dejan de llegar sus mensajes de Messenger e Instagram (los chats que ya están aquí quedan).`)) return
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
  const chat = chats.find(c => c.id === abierto) ?? null
  const extOk = extension !== 'buscando' && extension !== 'no' && versionAlMenos(extension, VERSION_MINIMA)

  return (
    <div className="space-y-4">
      {enChats ? (
        <EncabezadoInfo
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
            {pc && <p className="text-neutral-500">Los chats de Marketplace también aparecen aquí; la PC de Marketplace se maneja
              en Publicaciones → Marketplace → Mensajes.</p>}
          </div>}
        />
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
          <p className="text-neutral-500">En prueba: solo tu empresa.</p>
        </div>}
      />
      )}

      {!enChats && <TarjetaPC pc={pc} extension={extension} extOk={extOk} estaPC={estaPC} ocupado={ocupado}
        onAccion={accionPC} onConectar={conectarEstaPC} onAbrirChat={abrir} />}
      {enChats && pc && <AvisoPC pc={pc} puedeResolver={puedeMarketplace} />}
      <TarjetaMeta meta={meta} ocupado={ocupado} onDesconectar={desconectarMeta} onElegir={elegirPagina} enChats={enChats} />
      {enChats && <TarjetaWA wa={wa} onCambio={cargar} onAviso={setAviso} />}

      {aviso && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900" role="status">
          <span>{aviso}</span>
          <button onClick={() => setAviso(null)} className="text-sky-700 hover:text-sky-900" aria-label="Cerrar aviso">×</button>
        </div>
      )}
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error} · <button onClick={cargar} className="font-medium underline">Reintentar</button></div>}

      {(enChats || pc) && hayBandeja && (
        <div className="grid gap-3 md:grid-cols-[320px_1fr]">
          <section className={`rounded-xl border border-neutral-200 bg-white ${abierto ? 'hidden md:block' : ''}`} aria-label="Chats">
            {canales.length > 1 && (
              <div className="flex flex-wrap gap-1 border-b border-neutral-100 px-2 pt-2 pb-1.5">
                {(['todos', ...canales] as const).map(k => (
                  <button key={k} onClick={() => setCanal(k)}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium ${canal === k ? 'bg-neutral-800 text-white' : 'text-neutral-600 hover:bg-neutral-100'}`}>
                    {k === 'todos' ? 'Todas las redes' : CANAL[k].nombre}
                  </button>
                ))}
              </div>
            )}
            <div className="flex gap-1 border-b border-neutral-100 p-2">
              {(['responder', 'todos'] as const).map(k => (
                <button key={k} onClick={() => setFiltro(k)}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${filtro === k ? 'bg-neutral-900 text-white' : 'text-neutral-600 hover:bg-neutral-100'}`}>
                  {k === 'responder' ? `Por responder (${porResponder.length})` : `Todos (${delCanal.length})`}
                </button>
              ))}
            </div>
            {visibles.length === 0 ? (
              <p className="p-4 text-sm text-neutral-500">
                {chats.length === 0 ? (!pc || pc.revisado_at || !pc.conectada ? 'Todavía no hay mensajes.' : 'Todavía no se leyó la bandeja: la PC lo hace en unos minutos.')
                  : 'Nada por responder 🎉'}
              </p>
            ) : (
              <ul className="max-h-[65vh] divide-y divide-neutral-100 overflow-y-auto">
                {visibles.map(c => (
                  <li key={c.id}>
                    <button onClick={() => abrir(c.id)}
                      className={`w-full px-3 py-2.5 text-left hover:bg-neutral-50 ${abierto === c.id ? 'bg-blue-50' : ''}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className={`truncate text-sm ${c.sin_ver ? 'font-semibold text-neutral-900' : 'text-neutral-800'}`}>
                          {c.sin_ver && <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#1877F2] align-middle" aria-label="Nuevo" />}
                          {c.comprador}
                        </span>
                        <span className="shrink-0 text-[11px] text-neutral-400">{hace(c.ultimo_at)}</span>
                      </div>
                      <p className="truncate text-xs text-neutral-500">{c.publicacion}</p>
                      <p className="truncate text-xs text-neutral-600">{c.resumen}</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${CANAL[c.canal].chip}`}>{CANAL[c.canal].nombre}</span>
                        {c.pendiente && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">Por responder</span>}
                        {c.por_enviar > 0 && <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-medium text-sky-800">Enviando {c.por_enviar}</span>}
                        {c.fallidos > 0 && <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-medium text-red-800">No salió {c.fallidos}</span>}
                      </div>
                    </button>
                  </li>
                ))}
                {filtro === 'todos' && fuera > 0 && (
                  <li className="px-3 py-2.5 text-xs text-neutral-500">
                    Se muestran los más recientes de cada red. Hay {fuera.toLocaleString('de-DE')} más viejos guardados: vuelven a la lista si el cliente escribe.
                  </li>
                )}
              </ul>
            )}
          </section>

          <section className={`flex min-h-[50vh] flex-col rounded-xl border border-neutral-200 bg-white ${abierto ? '' : 'hidden md:flex'}`} aria-label="Conversación">
            {!chat ? (
              <p className="m-auto p-6 text-sm text-neutral-500">Elige un chat para ver los mensajes y responder.</p>
            ) : <>
              <header className="flex items-start gap-2 border-b border-neutral-100 p-3">
                <button onClick={() => { abiertoRef.current = null; setAbierto(null) }} className="rounded px-1 text-lg text-neutral-500 md:hidden" aria-label="Volver a los chats">←</button>
                <div className="min-w-0">
                  <p className="truncate font-medium text-neutral-900">{chat.comprador}</p>
                  <p className="truncate text-xs text-neutral-500">{chat.publicacion}</p>
                </div>
              </header>
              <div className="max-h-[55vh] flex-1 space-y-2 overflow-y-auto bg-neutral-50 p-3">
                {mensajes === null ? <p className="text-sm text-neutral-400">Cargando…</p>
                  : mensajes.length === 0 ? <p className="text-sm text-neutral-500">{chat.canal === 'marketplace' ? 'La PC todavía no abrió este chat en Facebook: trae los mensajes en la próxima lectura.' : 'Sin mensajes todavía.'}</p>
                  : [mensajes.length >= 500 && <p key="tope" className="text-center text-xs text-neutral-500">Se muestran los últimos 500 mensajes de este chat.</p>,
                    ...mensajes.map(m => <Burbuja key={m.id} m={m} onAccion={sobreMensaje} />)]}
                <div ref={finRef} />
              </div>
              {chat.canal === 'whatsapp' && !chat.ventana_abierta ? (
                <VentanaCerradaWA chatId={chat.id} onAviso={setAviso} onEnviada={async () => { await cargarChat(chat.id); await cargar() }} />
              ) : chat.canal !== 'marketplace' && !chat.ventana_abierta ? (
                <div className="border-t border-neutral-100 p-3 text-sm text-amber-800">
                  Pasaron más de 24 horas desde el último mensaje del cliente: Meta no deja responder por aquí. Respóndele desde
                  {chat.canal === 'instagram' ? ' Instagram' : ' Messenger o Meta Business Suite'}; si vuelve a escribir, se puede responder de nuevo aquí.
                </div>
              ) : (
              <div className="border-t border-neutral-100 p-3">
                {chat.canal === 'marketplace' && pc && (pc.estado === 'verificacion' || pc.estado === 'sin_sesion' || pc.pausada || pc.apagada) && (
                  <p className="mb-2 text-xs text-amber-700">La PC no está enviando ahora: lo que escribas queda en cola y sale cuando vuelva.</p>
                )}
                <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={3} maxLength={2000}
                  onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); responder() } }}
                  placeholder="Escribe la respuesta… (Ctrl+Enter para enviar)"
                  className="w-full resize-y rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-[#1877F2] focus:outline-none" />
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-neutral-400">{chat.canal === 'marketplace'
                    ? 'Sale por Facebook desde la PC de Marketplace en menos de un minuto.'
                    : `Sale ya por ${CANAL[chat.canal].nombre} (vía oficial de Meta).`}</span>
                  <button onClick={responder} disabled={!texto.trim() || enviando}
                    className="rounded-lg bg-[#1877F2] px-4 py-2 text-sm font-medium text-white hover:bg-[#166fe0] disabled:opacity-40">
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

function Burbuja({ m, onAccion }: { m: MensajeFB; onAccion: (id: number, a: 'reintentar' | 'descartar') => void }) {
  const estado = {
    recibido: null, enviado: <span className="text-sky-100">✓ Enviado</span>,
    pendiente: <span className="text-sky-100">En cola…</span>, enviando: <span className="text-sky-100">Enviando…</span>,
    fallo: <span className="font-medium text-red-700">No salió</span>,
  }[m.estado]
  const fallo = m.estado === 'fallo'
  return (
    <div className={`flex ${m.out ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${fallo ? 'border border-red-300 bg-red-50 text-red-900'
        : m.out ? 'bg-[#1877F2] text-white' : 'border border-neutral-200 bg-white text-neutral-900'}`}>
        <p className="whitespace-pre-wrap break-words">{m.texto}</p>
        <p className={`mt-1 text-[10px] ${m.out && !fallo ? 'text-sky-100' : 'text-neutral-400'}`}>
          {m.fecha_txt ?? new Date(m.creado_at).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })}
          {estado && <> · {estado}</>}
        </p>
        {fallo && <>
          {m.error && <p className="mt-1 text-xs">{m.error}</p>}
          <div className="mt-1.5 flex gap-2">
            <button onClick={() => onAccion(m.id, 'reintentar')} className="rounded border border-red-300 bg-white px-2 py-0.5 text-xs font-medium hover:bg-red-100">Reintentar</button>
            <button onClick={() => onAccion(m.id, 'descartar')} className="rounded px-2 py-0.5 text-xs text-red-700 underline">Descartar</button>
          </div>
        </>}
        {m.estado === 'pendiente' && (
          <button onClick={() => onAccion(m.id, 'descartar')} className="mt-1 text-[11px] text-sky-100 underline">No enviar</button>
        )}
      </div>
    </div>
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
    <p className="mt-1 flex items-center gap-1.5 text-sm text-sky-800" role="status">
      <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-sky-500" aria-hidden />
      Pedido enviado {hace(pc.pedido_at)} · la PC lo toma en menos de 30 s
    </p>
  )
  if (!pc.actividad || antiguedadMs(pc.actividad_at) > 10 * 60_000) return null
  const fin = /^[✓✗]/.test(pc.actividad)
  const mal = pc.actividad.startsWith('✗') || /no se pudo/i.test(pc.actividad)
  return (
    <p className={`mt-1 flex items-start gap-1.5 text-sm ${mal ? 'text-red-700' : fin ? 'text-emerald-800' : 'text-sky-800'}`} role="status">
      {!fin && <span className="mt-1.5 inline-block h-2 w-2 shrink-0 animate-pulse rounded-full bg-sky-500" aria-hidden />}
      <span><b className="font-medium">Ahora:</b> {pc.actividad} <span className="text-xs text-neutral-500">· {hace(pc.actividad_at)}</span></span>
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
    <div role="status" className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
      <span className="min-w-0"><b className="font-medium">Marketplace detenido:</b> {motivo}{desde ? ` (${hace(desde)})` : ''}.</span>
      {puedeResolver
        ? <Link href="/publicaciones/marketplace/mensajes" data-uso="redes_marketplace_resolver"
            className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100">Resolver</Link>
        : <span className="text-xs text-amber-800">Avísale a un administrador.</span>}
    </div>
  )
}

function TarjetaPC({ pc, extension, extOk, estaPC, ocupado, onAccion, onConectar, onAbrirChat }: {
  pc: EstadoPC | null; extension: string; extOk: boolean; estaPC: boolean; ocupado: string | null
  onAccion: (a: 'resuelto' | 'pausar' | 'reanudar' | 'revisar' | 'desconectar') => void; onConectar: () => void
  onAbrirChat: (id: number) => void
}) {
  const btn = 'rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm font-medium text-neutral-800 hover:bg-neutral-50 disabled:opacity-50'
  const conectar = extOk
    ? <button onClick={onConectar} disabled={ocupado === 'conectar'} className="rounded-lg bg-[#1877F2] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#166fe0] disabled:opacity-50">
        {ocupado === 'conectar' ? 'Conectando…' : pc?.conectada ? 'Conectar este Chrome en su lugar' : 'Conectar este Chrome'}
      </button>
    : null

  if (!pc?.conectada) return (
    <div className="rounded-xl border border-neutral-200 bg-white p-4">
      <p className="font-medium text-neutral-900">Conecta la PC de Marketplace</p>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-neutral-700">
        <li>En la PC que quedará para Marketplace, abre Chrome con la sesión de Facebook de la cuenta que vende.</li>
        <li>Instala el <b>Asistente de Marketplace {VERSION_MINIMA}</b> (<a href={ZIP_ASISTENTE} className="text-[#1877F2] underline">descargar</a>;
          en chrome://extensions → Modo desarrollador → «Cargar descomprimida»). Si ya lo tenías, reemplaza la carpeta y toca ↻.</li>
        <li>En ese mismo Chrome entra a El Comerciante Digital, a esta pantalla, y toca <b>«Conectar este Chrome»</b>.</li>
      </ol>
      <div className="mt-3">
        {conectar ?? <p className="text-sm text-neutral-500">
          {extension === 'buscando' ? 'Buscando el asistente…'
            : extension === 'no' ? 'En este Chrome no está el Asistente de Marketplace.'
            : `Este Chrome tiene el asistente ${extension}: actualízalo a la 0.2 para conectarlo.`}
        </p>}
      </div>
      <p className="mt-3 text-xs text-neutral-500">Mejor una cuenta de Facebook con años de uso, siempre en la misma PC y conexión (sin VPN).</p>
    </div>
  )

  const bloqueo = pc.estado === 'verificacion' || pc.estado === 'sin_sesion'
  const [color, titulo, detalle] =
    bloqueo ? ['border-red-300 bg-red-50', pc.estado === 'verificacion' ? '🛑 Facebook pidió una verificación' : '🔒 Facebook cerró la sesión',
      `${pc.detalle ? pc.detalle + '. ' : ''}La PC se detuvo y no intentará resolverlo. Resuélvelo en la PC de Marketplace y toca «Ya lo resolví».`]
    : pc.pausada ? ['border-amber-300 bg-amber-50', '⏸ PC en pausa', 'No lee la bandeja ni envía respuestas.']
    : pc.apagada ? ['border-amber-300 bg-amber-50', '💤 La PC de Marketplace no responde',
      `Último contacto ${hace(pc.latido_at)}. Revisa que esté prendida, con Chrome abierto e internet. Las respuestas quedan en cola.`]
    : pc.estado === 'error' ? ['border-amber-300 bg-amber-50', '⚠️ La última lectura falló', `${pc.detalle ?? ''} Lo vuelve a intentar sola.`]
    : pc.estado === 'nueva' ? ['border-sky-200 bg-sky-50', '⏳ PC conectada, leyendo la bandeja por primera vez…', 'En un par de minutos aparecen los chats.']
    : ['border-emerald-200 bg-emerald-50', '✅ PC de Marketplace funcionando', `Bandeja leída ${hace(pc.revisado_at)} · se lee cada ~4 min.`]

  return (
    <div className={`rounded-xl border p-3 ${color}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-neutral-900">{titulo}</p>
          <p className="text-sm text-neutral-700">{detalle}</p>
          {!bloqueo && !pc.pausada && !pc.apagada && <LineaAhora pc={pc} />}
          {(pc.fallidos.length > 0 || pc.sin_poder_leer > 0) && (
            <div className="mt-1 text-sm text-red-700">
              {pc.fallidos.length ? pc.fallidos.map(f => (
                <p key={f.id}>
                  No se pudo leer el chat de{' '}
                  <button onClick={() => onAbrirChat(f.id)} className="font-medium underline hover:text-red-900">{f.comprador}</button>
                  {f.error ? `: ${f.error}` : ''}.{' '}
                  <span className="text-xs text-red-600">{f.reintenta ? 'Se reintenta en cada vuelta.' : 'Ya no se reintenta (ábrelo en Facebook en la PC).'}</span>
                </p>
              )) : <p>{pc.sin_poder_leer === 1 ? '1 chat no se pudo leer' : `${pc.sin_poder_leer} chats no se pudieron leer`}{pc.error_lectura ? `: ${pc.error_lectura}` : ''}. Se reintenta en cada vuelta.</p>}
            </div>
          )}
          {pc.por_leer > pc.sin_poder_leer && (
            <p className="mt-1 text-xs text-neutral-600">
              {pc.por_leer - pc.sin_poder_leer === 1 ? '1 chat con algo nuevo por traer' : `${pc.por_leer - pc.sin_poder_leer} chats con algo nuevo por traer`} (de a 5 por vuelta).
            </p>
          )}
          <p className="mt-0.5 text-[11px] text-neutral-500">
            Asistente {pc.version ?? '?'}{pc.version && !versionAlMenos(pc.version, VERSION_MINIMA) && <span className="font-medium text-red-700"> · actualízalo a {VERSION_MINIMA} (<a href={ZIP_ASISTENTE} className="underline">descargar el zip</a>, reemplazar la carpeta y tocar ↻ en chrome://extensions)</span>} · último contacto {hace(pc.latido_at)}{estaPC ? ' · este Chrome es la PC' : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {bloqueo && <button onClick={() => onAccion('resuelto')} disabled={!!ocupado} className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50">Ya lo resolví</button>}
          {!bloqueo && !pc.pausada && <button onClick={() => onAccion('revisar')} disabled={!!ocupado} className={btn}>Revisar ahora</button>}
          {pc.pausada
            ? <button onClick={() => onAccion('reanudar')} disabled={!!ocupado} className={btn}>Reanudar</button>
            : <button onClick={() => onAccion('pausar')} disabled={!!ocupado} className={btn}>Pausar</button>}
          {!estaPC && conectar}
          <button onClick={() => onAccion('desconectar')} disabled={!!ocupado} className="rounded-lg px-2 py-1.5 text-sm text-neutral-500 underline hover:text-neutral-700">Desconectar</button>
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
    ? <a href="/api/meta/conectar" className="inline-block rounded-lg bg-[#1877F2] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#166fe0]">{texto}</a>
    : <p className="text-sm text-amber-700">Falta configurar la app de Meta en el servidor: todavía no se puede conectar.</p>
  const porElegir = meta.elegibles?.filter(p => !p.conectada) ?? []
  const hay = meta.paginas.length > 0

  return (
    <div className={`rounded-xl border p-3 ${hay ? 'border-emerald-200 bg-emerald-50' : 'border-neutral-200 bg-white'}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-neutral-900">{hay ? (meta.paginas.some(p => p.instagram) ? '✅ Messenger e Instagram conectados' : '✅ Messenger conectado') : 'Instagram y Messenger de tus páginas'}</p>
          {!hay && <p className="mt-1 text-sm text-neutral-700">
            Conecta tus páginas de Facebook y sus Instagram profesionales para responder sus mensajes aquí. Es la vía oficial de
            Meta: {enChats ? '' : 'sin PC, '}sin costo por mensaje y sin riesgo para tus cuentas. Puedes conectar varias.
          </p>}
        </div>
        {hay && meta.configurada && <a href="/api/meta/conectar" className="text-sm font-medium text-[#1877F2] underline">Conectar otra página</a>}
      </div>

      {hay && (
        <ul className="mt-2 space-y-1.5">
          {meta.paginas.map(p => (
            <li key={p.page_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-100 bg-white px-3 py-2">
              <div className="min-w-0 text-sm text-neutral-800">
                <b>{p.nombre}</b>{p.instagram ? <> · Instagram <b>@{p.instagram}</b></> : <span className="text-amber-700"> · sin Instagram unido a esta página</span>}
                <p className="text-[11px] text-neutral-500">Último mensaje recibido {hace(p.ultimo_evento_at)}</p>
                {p.ig_cerrado && (
                  <p className="mt-1 text-xs text-amber-800">
                    <b className="font-medium">Instagram no entrega sus mensajes.</b> Enciéndelo en la app: Configuración → Mensajes y
                    respuestas a historias → Solicitudes de mensajes → Permitir acceso a los mensajes.
                  </p>
                )}
              </div>
              <button onClick={() => onDesconectar(p.page_id, p.nombre)} disabled={!!ocupado}
                className="rounded px-2 py-1 text-xs text-neutral-500 underline hover:text-neutral-700 disabled:opacity-50">
                {ocupado === `meta:${p.page_id}` ? 'Desconectando…' : 'Desconectar'}
              </button>
            </li>
          ))}
        </ul>
      )}

      {hay && meta.enRevision && (
        <p className="mt-2 text-xs text-neutral-600">
          Meta está revisando la app: los mensajes de tus clientes entrarán aquí cuando la apruebe. Mientras tanto, revísalos en Instagram y Messenger.
        </p>
      )}

      {porElegir.length > 0 && (
        <div className="mt-3 rounded-lg border border-sky-200 bg-sky-50 p-3">
          <p className="text-sm font-medium text-neutral-900">Tus otras páginas: conecta las que quieras usar</p>
          <ul className="mt-2 space-y-1.5">
            {porElegir.map(p => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-100 bg-white px-3 py-2">
                <span className="text-sm text-neutral-800"><b>{p.nombre}</b>{p.ig_usuario ? ` · @${p.ig_usuario}` : ' · sin Instagram'}</span>
                <button onClick={() => onElegir(p.id)} disabled={!!ocupado}
                  className="rounded-lg bg-[#1877F2] px-3 py-1 text-sm font-medium text-white hover:bg-[#166fe0] disabled:opacity-50">
                  {ocupado === `meta:${p.id}` ? 'Conectando…' : 'Conectar'}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {meta.error && <p className="mt-2 text-sm text-red-700">{meta.error}</p>}
      {!hay && <>
        <p className="mt-1 text-xs text-neutral-500">
          Cada Instagram tiene que ser profesional (empresa o creador), estar unido a su página y tener activado
          «Permitir acceso a los mensajes» (Instagram → Configuración → Mensajes → Herramientas conectadas).
        </p>
        <div className="mt-3">{boton('Conectar con Facebook')}</div>
      </>}
    </div>
  )
}
