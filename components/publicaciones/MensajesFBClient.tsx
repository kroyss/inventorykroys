'use client'

// Publicaciones → Marketplace → Mensajes (10-12-2026, mig. 222, lib/marketplacePC.ts). Los chats de Marketplace que trae
// la PC de Marketplace (Chrome con la sesión de Facebook + Asistente 0.2) y las respuestas que se escriben aquí: la PC
// las escribe y envía en Facebook en ~30 s y confirma. Nada se envía solo.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { EncabezadoInfo } from '@/components/ui/Info'
import { vistoNuevo } from '@/components/ui/Nuevo'
import type { MensajesFBRespuesta } from '@/app/api/marketplace/mensajes/route'
import type { ChatFB, EstadoPC, MensajeFB } from '@/lib/marketplacePC'

const FUENTE = 'ecd-asistente-marketplace'
const VERSION_MINIMA = '0.2.2'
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

export default function MensajesFBClient({ inicial }: { inicial: MensajesFBRespuesta | null }) {
  const [pc, setPc] = useState<EstadoPC | null>(inicial?.pc ?? null)
  const [chats, setChats] = useState<ChatFB[]>(inicial?.chats ?? [])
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

  useEffect(() => { vistoNuevo('marketplace_mensajes') }, [])

  const cargar = useCallback(async () => {
    try {
      const d = await pedir<MensajesFBRespuesta>('/api/marketplace/mensajes')
      setPc(d.pc); setChats(d.chats); setError(null)
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo cargar') }
  }, [])
  const cargarChat = useCallback(async (id: number) => {
    try {
      const d = await pedir<{ mensajes: MensajeFB[] }>(`/api/marketplace/mensajes?chat=${id}`)
      if (abiertoRef.current === id) setMensajes(d.mensajes)
    } catch (e) { setAviso(`No se pudo abrir el chat: ${e instanceof Error ? e.message : e}`) }
  }, [])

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

  // La extensión (para conectar ESTE Chrome como la PC de Marketplace).
  useEffect(() => {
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
  }, [cargar])

  const accionPC = async (accion: 'resuelto' | 'pausar' | 'reanudar' | 'revisar' | 'desconectar') => {
    if (accion === 'desconectar' && !confirm('¿Desconectar la PC de Marketplace? Dejan de llegar mensajes y no salen respuestas hasta conectarla de nuevo.')) return
    setOcupado(accion)
    try {
      await pedir('/api/marketplace/pc', json('POST', { accion }))
      setAviso({ resuelto: 'Listo: la PC sigue leyendo y enviando.', pausar: 'PC en pausa: no lee ni envía hasta que la reanudes.',
        reanudar: 'PC reanudada.', revisar: 'Pedido: la PC lee la bandeja en menos de un minuto.', desconectar: 'PC desconectada.' }[accion])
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
    try {
      await pedir('/api/marketplace/mensajes', json('POST', { chat_id: abierto, texto: t }))
      setTexto('')
      await cargarChat(abierto)
      cargar()
    } catch (e) { setAviso(`No se guardó la respuesta: ${e instanceof Error ? e.message : e}`) }
    finally { setEnviando(false) }
  }
  const sobreMensaje = async (id: number, accion: 'reintentar' | 'descartar') => {
    try {
      await pedir(`/api/marketplace/mensajes/${id}`, json('PUT', { accion }))
      if (abierto) await cargarChat(abierto)
      cargar()
    } catch (e) { setAviso(e instanceof Error ? e.message : 'No se pudo') }
  }

  const porResponder = useMemo(() => chats.filter(c => c.pendiente || c.fallidos > 0), [chats])
  const visibles = filtro === 'responder' ? porResponder : chats
  const chat = chats.find(c => c.id === abierto) ?? null
  const extOk = extension !== 'buscando' && extension !== 'no' && versionAlMenos(extension, VERSION_MINIMA)

  return (
    <div className="space-y-4">
      <EncabezadoInfo
        title="Mensajes de Marketplace"
        subtitle="Los chats de Facebook Marketplace, para responder desde aquí."
        info={<div className="space-y-2 text-sm">
          <p>Facebook no deja leer ni responder Marketplace desde otros sistemas. Por eso una <b>PC de Marketplace</b> (un
            Chrome con tu sesión de Facebook y el Asistente de Marketplace, que nadie use) lee la bandeja cada ~4 minutos y
            trae aquí los chats con algo nuevo.</p>
          <p>Lo que respondes aquí la PC lo escribe y lo envía en Facebook en menos de un minuto, uno por vez y con pausas
            como una persona. <b>Nunca responde sola.</b> Si no pudo, la respuesta queda en rojo con el motivo.</p>
          <p>Si Facebook pide una verificación, un captcha o volver a iniciar sesión, la PC <b>se detiene</b> y te avisa
            (aquí y por Telegram). Resuélvelo en la PC y toca «Ya lo resolví».</p>
          <p className="text-neutral-500">En prueba: solo tu empresa.</p>
        </div>}
      />

      <TarjetaPC pc={pc} extension={extension} extOk={extOk} estaPC={estaPC} ocupado={ocupado}
        onAccion={accionPC} onConectar={conectarEstaPC} />

      {aviso && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900" role="status">
          <span>{aviso}</span>
          <button onClick={() => setAviso(null)} className="text-sky-700 hover:text-sky-900" aria-label="Cerrar aviso">×</button>
        </div>
      )}
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error} · <button onClick={cargar} className="font-medium underline">Reintentar</button></div>}

      {pc?.conectada && (
        <div className="grid gap-3 md:grid-cols-[320px_1fr]">
          <section className={`rounded-xl border border-neutral-200 bg-white ${abierto ? 'hidden md:block' : ''}`} aria-label="Chats">
            <div className="flex gap-1 border-b border-neutral-100 p-2">
              {(['responder', 'todos'] as const).map(k => (
                <button key={k} onClick={() => setFiltro(k)}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${filtro === k ? 'bg-neutral-900 text-white' : 'text-neutral-600 hover:bg-neutral-100'}`}>
                  {k === 'responder' ? `Por responder (${porResponder.length})` : `Todos (${chats.length})`}
                </button>
              ))}
            </div>
            {visibles.length === 0 ? (
              <p className="p-4 text-sm text-neutral-500">
                {chats.length === 0 ? (pc.revisado_at ? 'La bandeja de Marketplace está vacía.' : 'Todavía no se leyó la bandeja: la PC lo hace en unos minutos.')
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
                        {c.pendiente && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">Por responder</span>}
                        {c.por_enviar > 0 && <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-medium text-sky-800">Enviando {c.por_enviar}</span>}
                        {c.fallidos > 0 && <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-medium text-red-800">No salió {c.fallidos}</span>}
                      </div>
                    </button>
                  </li>
                ))}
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
                  : mensajes.length === 0 ? <p className="text-sm text-neutral-500">La PC todavía no abrió este chat en Facebook: trae los mensajes en la próxima lectura.</p>
                  : mensajes.map(m => <Burbuja key={m.id} m={m} onAccion={sobreMensaje} />)}
                <div ref={finRef} />
              </div>
              <div className="border-t border-neutral-100 p-3">
                {(pc.estado === 'verificacion' || pc.estado === 'sin_sesion' || pc.pausada || pc.apagada) && (
                  <p className="mb-2 text-xs text-amber-700">La PC no está enviando ahora: lo que escribas queda en cola y sale cuando vuelva.</p>
                )}
                <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={3} maxLength={2000}
                  onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); responder() } }}
                  placeholder="Escribe la respuesta… (Ctrl+Enter para enviar)"
                  className="w-full resize-y rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-[#1877F2] focus:outline-none" />
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-neutral-400">Sale por Facebook desde la PC de Marketplace en menos de un minuto.</span>
                  <button onClick={responder} disabled={!texto.trim() || enviando}
                    className="rounded-lg bg-[#1877F2] px-4 py-2 text-sm font-medium text-white hover:bg-[#166fe0] disabled:opacity-40">
                    {enviando ? 'Guardando…' : 'Enviar'}
                  </button>
                </div>
              </div>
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
    pendiente: <span className="text-sky-100">En cola…</span>, enviando: <span className="text-sky-100">Enviando en Facebook…</span>,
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

function TarjetaPC({ pc, extension, extOk, estaPC, ocupado, onAccion, onConectar }: {
  pc: EstadoPC | null; extension: string; extOk: boolean; estaPC: boolean; ocupado: string | null
  onAccion: (a: 'resuelto' | 'pausar' | 'reanudar' | 'revisar' | 'desconectar') => void; onConectar: () => void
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
        <li>Instala el <b>Asistente de Marketplace 0.2.2</b> (<a href="/descargas/asistente-marketplace.zip" className="text-[#1877F2] underline">descargar</a>;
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
          {pc.sin_poder_leer > 0 && (
            <p className="mt-1 text-sm text-red-700">
              {pc.sin_poder_leer === 1 ? '1 chat no se pudo leer' : `${pc.sin_poder_leer} chats no se pudieron leer`}
              {pc.error_lectura ? `: ${pc.error_lectura}` : ''}. Se reintenta en cada vuelta.
            </p>
          )}
          {pc.por_leer > pc.sin_poder_leer && (
            <p className="mt-1 text-xs text-neutral-600">
              {pc.por_leer - pc.sin_poder_leer === 1 ? '1 chat con algo nuevo por traer' : `${pc.por_leer - pc.sin_poder_leer} chats con algo nuevo por traer`} (de a 5 por vuelta).
            </p>
          )}
          <p className="mt-0.5 text-[11px] text-neutral-500">
            Asistente {pc.version ?? '?'} · último contacto {hace(pc.latido_at)}{estaPC ? ' · este Chrome es la PC' : ''}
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
