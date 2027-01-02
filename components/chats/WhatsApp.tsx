'use client'

// WhatsApp en Redes (14-12-2026, mig. 226, lib/whatsapp.ts).
//  · TarjetaWA: «Conectar WhatsApp» abre el registro integrado de Meta (ventana de Facebook). Se puede conectar el número
//    de la app WhatsApp Business del celular (sigue funcionando allá) o un número nuevo. Lista de números + Desconectar.
//  · Plantillas: Meta exige una plantilla APROBADA para escribirle a alguien que no escribió en las últimas 24 h.
//    Se crean aquí (Meta las revisa, normalmente en minutos) y se envían a un número o a un chat.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import type { EstadoWA, NumeroWA } from '@/lib/whatsapp'
import { ETIQUETA_MAX, nombreNumero, nombreYNumero } from '@/lib/nombreNumero'
import { SelloMeta } from '@/components/publico/SelloMeta'
import type { PlantillaWA } from '@/lib/whatsapp'

declare global {
  interface Window {
    FB?: { init: (o: Record<string, unknown>) => void; login: (cb: (r: { authResponse?: { code?: string } | null; status?: string }) => void, o: Record<string, unknown>) => void }
    fbAsyncInit?: () => void
  }
}

const VERDE = 'bg-whatsapp hover:bg-whatsapp-hover'
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
async function pedir<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init)
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error ?? `Error ${r.status}`)
  return d as T
}
const hace = (iso: string | null) => {
  if (!iso) return 'nunca'
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  return m < 1 ? 'recién' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`
}

/** Carga el SDK de Facebook una sola vez. */
function cargarSDK(appId: string, version: string) {
  return new Promise<void>((ok, mal) => {
    if (window.FB) { ok(); return }
    window.fbAsyncInit = () => { window.FB!.init({ appId, autoLogAppEvents: true, xfbml: false, version }); ok() }
    const s = document.createElement('script')
    s.src = 'https://connect.facebook.net/es_LA/sdk.js'
    s.async = true; s.defer = true; s.crossOrigin = 'anonymous'
    s.onerror = () => mal(new Error('No se pudo cargar Facebook (¿un bloqueador de anuncios?). Desactívalo para este sitio y vuelve a intentar.'))
    document.body.appendChild(s)
  })
}

interface Registro { waba_id?: string; phone_number_id?: string; coexistencia: boolean }

export function TarjetaWA({ wa, onCambio, onAviso, verPlantillas, onPlantillas }: { wa: EstadoWA | null; onCambio: () => Promise<void> | void; onAviso: (t: string) => void
  verPlantillas: boolean; onPlantillas: (v: boolean) => void }) {
  const confirm = useConfirm()
  const [ocupado, setOcupado] = useState<string | null>(null)
  const registro = useRef<Registro | null>(null)

  // Lo que manda la ventana de Meta al terminar (id de la cuenta y del número).
  useEffect(() => {
    const oir = (e: MessageEvent) => {
      if (!/(^|\.)facebook\.com$/.test(new URL(e.origin).hostname)) return
      try {
        const d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data
        if (d?.type !== 'WA_EMBEDDED_SIGNUP') return
        if (d.event === 'FINISH' || d.event === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING') {
          registro.current = { waba_id: d.data?.waba_id, phone_number_id: d.data?.phone_number_id, coexistencia: d.event !== 'FINISH' }
        } else if (d.event === 'CANCEL') {
          console.info('[whatsapp] registro cancelado en', d.data?.current_step)
        } else if (d.event === 'ERROR') {
          console.error('[whatsapp] registro', d.data?.error_code, d.data?.error_message)
          onAviso(`Meta no pudo terminar el registro: ${d.data?.error_message ?? 'error sin detalle'}`)
        }
      } catch { /* mensajes de Facebook que no son del registro */ }
    }
    window.addEventListener('message', oir)
    return () => window.removeEventListener('message', oir)
  }, [onAviso])

  const conectar = async () => {
    if (!wa?.configurado) return
    setOcupado('conectar'); registro.current = null
    try {
      await cargarSDK(wa.appId, wa.version)
      const code = await new Promise<string | null>(ok => window.FB!.login(r => ok(r.authResponse?.code ?? null), {
        config_id: wa.configId, response_type: 'code', override_default_response_type: true,
        extras: { setup: {}, featureType: 'whatsapp_business_app_onboarding', sessionInfoVersion: '3' },
      }))
      if (!code) { onAviso('Se cerró la ventana de Meta sin terminar: no se conectó ningún número.'); return }
      // La ventana avisa la cuenta un instante antes o después del código: se espera hasta 5 s.
      const leer = (): Registro | null => registro.current   // la ventana de Meta lo llena por su lado
      for (let i = 0; i < 25 && !leer()?.waba_id; i++) await new Promise(r => setTimeout(r, 200))
      const reg = leer()
      if (!reg?.waba_id) { onAviso('Meta no devolvió la cuenta de WhatsApp: vuelve a tocar «Conectar WhatsApp».'); return }
      const d = await pedir<{ numero: string | null; nombre: string | null; historial: 'pedido' | 'error' | null }>('/api/whatsapp/conectar',
        json('POST', { code, waba_id: reg.waba_id, ...(reg.phone_number_id ? { phone_number_id: reg.phone_number_id } : {}), coexistencia: reg.coexistencia }))
      onAviso(`Listo: WhatsApp ${d.numero ?? ''}${d.nombre ? ` (${d.nombre})` : ''} quedó conectado. Los mensajes nuevos llegan aquí al momento.${
        d.historial === 'pedido' ? ' Estamos trayendo tus chats anteriores: deja abierta la app WhatsApp Business en el celular unos minutos.'
        : d.historial === 'error' ? ' No se pudo pedir el historial del celular: el motivo y «Volver a pedir» están en la tarjeta de WhatsApp.' : ''}`)
      await onCambio()
    } catch (e) { onAviso(e instanceof Error ? e.message : 'No se pudo conectar WhatsApp') }
    finally { setOcupado(null) }
  }

  const desconectar = async (id: string, numero: string | null) => {
    if (!await confirm({ title: `¿Desconectar WhatsApp${numero ? ` ${numero}` : ''}?`, message: 'Dejan de llegar sus mensajes aquí (los chats que ya están quedan). En el celular sigue funcionando.', confirmText: 'Desconectar', danger: true })) return
    setOcupado(`wa:${id}`)
    try { await pedir('/api/whatsapp/conectar', json('DELETE', { phone_number_id: id })); onAviso('WhatsApp desconectado.'); await onCambio() }
    catch (e) { onAviso(e instanceof Error ? e.message : 'No se pudo') }
    finally { setOcupado(null) }
  }

  const accion = async (id: string, que: 'historial' | 'visto') => {
    setOcupado(`${que}:${id}`)
    try {
      await pedir('/api/whatsapp/numero', json('POST', { phone_number_id: id, accion: que }))
      if (que === 'historial') onAviso('Listo: se lo pedimos de nuevo a Meta. Deja abierta la app WhatsApp Business en el celular unos minutos.')
    } catch (e) { onAviso(e instanceof Error ? e.message : 'No se pudo') }
    finally { await onCambio(); setOcupado(null) }
  }

  if (!wa) return null
  const hay = wa.numeros.length > 0
  const caidos = wa.numeros.filter(n => n.estado === 'desconectado').length
  return (
    <div className={`rounded-xl border p-3 ${!hay ? 'border-linea bg-tarjeta' : caidos ? 'border-problema-linea bg-problema-fondo' : 'border-bien-linea bg-bien-fondo'}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-texto-fuerte">{!hay ? 'WhatsApp' : caidos === wa.numeros.length ? '🔴 WhatsApp desconectado' : caidos ? '🔴 Un número de WhatsApp se desconectó' : '✅ WhatsApp conectado'}</p>
          {!hay && <p className="mt-1 text-sm text-texto-medio">
            Conecta tu número de WhatsApp Business para responder sus mensajes aquí, por la vía oficial de Meta. Puedes usar
            el número que ya tienes en la app WhatsApp Business del celular: <b>sigue funcionando allá</b> y los mensajes
            llegan también aquí.
          </p>}
          {!hay && wa.configurado && <p className="mt-1 text-sm text-texto-suave">
            Con el número del celular también traemos tus <b>contactos</b> y tus <b>chats de los últimos 6 meses</b> (sin grupos):
            cuando WhatsApp pregunte si compartes el historial, acepta. Solo se puede al conectar.
          </p>}
        </div>
        {hay && <div className="flex flex-wrap gap-2">
          {wa.configurado && <button onClick={conectar} disabled={!!ocupado} data-uso="redes_wa_otro"
            className="min-h-9 rounded-lg border border-linea-control bg-tarjeta px-3 text-xs font-medium text-texto hover:bg-suave disabled:opacity-50">
            {ocupado === 'conectar' ? 'Conectando…' : 'Conectar otro número'}</button>}
          <button onClick={() => onPlantillas(!verPlantillas)}
            className="min-h-9 rounded-lg border border-linea-control bg-tarjeta px-3 text-xs font-medium text-texto hover:bg-suave">
            {verPlantillas ? 'Ocultar plantillas' : 'Plantillas'}</button>
        </div>}
      </div>

      {hay && (
        <ul className="mt-2 space-y-1.5">
          {wa.numeros.map(n => (
            <li key={n.phone_number_id} className={`rounded-lg border bg-tarjeta px-3 py-2 ${n.estado === 'desconectado' ? 'border-problema-linea' : 'border-bien-linea-suave'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 text-sm text-texto">
                <b>{nombreNumero(n)}</b>{n.etiqueta && n.numero ? ` · ${n.numero}` : ''}{n.nombre && n.numero ? ` · ${n.nombre}` : ''}
                {n.coexistencia && <span className="ml-1 rounded bg-bien-fondo-fuerte px-1.5 py-0.5 text-[10px] font-medium text-bien-texto-medio">también en el celular</span>}
                <p className="text-[11px] text-texto-tenue">Último mensaje recibido {hace(n.ultimo_evento_at)}</p>
              </div>
              <div className="flex items-center gap-1">
              <NombreNumero key={n.etiqueta ?? ''} n={n} onAviso={onAviso} onCambio={onCambio} />
              <button onClick={() => desconectar(n.phone_number_id, n.numero)} disabled={!!ocupado}
                className="rounded px-2 py-1 text-xs text-texto-tenue underline hover:text-texto-medio disabled:opacity-50">
                {ocupado === `wa:${n.phone_number_id}` ? 'Desconectando…' : 'Desconectar'}
              </button>
              </div>
              </div>
              <AvisosNumero n={n} ocupado={ocupado} onConectar={conectar} onAccion={accion} />
            </li>
          ))}
        </ul>
      )}

      {!hay && (wa.configurado
        ? <button onClick={conectar} disabled={!!ocupado}
            className={`mt-3 rounded-lg px-3 py-1.5 text-sm font-medium text-sobre-color disabled:opacity-50 ${VERDE}`}>
            {ocupado === 'conectar' ? 'Conectando…' : 'Conectar WhatsApp'}</button>
        : <p className="mt-2 text-sm text-atencion-texto">Falta configurar WhatsApp en la app de Meta del servidor: todavía no se puede conectar.</p>)}
      {!hay && wa.configurado && <div className="mt-2.5"><SelloMeta className="text-xs" /></div>}
      {!hay && wa.configurado && wa.enRevision && (
        <p className="mt-2 rounded-lg border border-atencion-linea bg-atencion-fondo px-3 py-2 text-xs text-atencion-texto-fuerte">
          Meta habilita la conexión de números cuando aprueba la app (en revisión). Si la ventana de Meta dice que no puede
          registrar clientes en este momento, es por eso.
          <span className="mt-1 block text-atencion-texto-medio" lang="en">WhatsApp connection is enabled after Meta approves this app&apos;s
            advanced access (currently in review).</span>
        </p>
      )}

      {hay && verPlantillas && <Plantillas numeros={wa.numeros} onAviso={onAviso} onEnviada={onCambio} />}
    </div>
  )
}

/** Nombre opcional del número («Ventas», «Soporte»): es el que se ve en los chats, el filtro y los avisos (mig. 244). */
function NombreNumero({ n, onAviso, onCambio }: { n: NumeroWA; onAviso: (t: string) => void; onCambio: () => Promise<void> | void }) {
  const [abierto, setAbierto] = useState(false)
  const [t, setT] = useState(n.etiqueta ?? '')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const guardar = async () => {
    setGuardando(true); setError(null)
    try {
      const d = await pedir<{ etiqueta: string | null }>('/api/whatsapp/numero', json('POST', { phone_number_id: n.phone_number_id, accion: 'etiqueta', etiqueta: t }))
      onAviso(d.etiqueta ? `Listo: ${n.numero ?? 'el número'} ahora se ve como «${d.etiqueta}».` : `Listo: vuelve a verse el teléfono${n.numero ? ` ${n.numero}` : ''}.`)
      setAbierto(false); await onCambio()
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar') }
    finally { setGuardando(false) }
  }
  if (!abierto) return (
    <button onClick={() => { setT(n.etiqueta ?? ''); setError(null); setAbierto(true) }} data-uso="redes_wa_nombre"
      className="min-h-9 rounded-lg border border-linea-control bg-tarjeta px-3 text-xs font-medium text-texto hover:bg-suave">
      {n.etiqueta ? 'Cambiar nombre' : 'Poner nombre'}</button>
  )
  return (
    <form onSubmit={e => { e.preventDefault(); guardar() }} className="flex flex-wrap items-center gap-1.5">
      <input value={t} onChange={e => setT(e.target.value)} maxLength={ETIQUETA_MAX} autoFocus placeholder="Ej. Ventas"
        aria-label={`Nombre para ${n.numero ?? 'este número'}`} aria-invalid={!!error} onKeyDown={e => { if (e.key === 'Escape') setAbierto(false) }}
        className="min-h-9 w-40 rounded-lg border border-linea-control px-2.5 text-base focus:border-bien-solido focus:outline-none md:text-sm" />
      <button type="submit" disabled={guardando} className={`min-h-9 rounded-lg px-3 text-xs font-medium text-sobre-color disabled:opacity-50 ${VERDE}`}>{guardando ? 'Guardando…' : 'Guardar'}</button>
      <button type="button" onClick={() => setAbierto(false)} className="min-h-9 rounded-lg px-2 text-xs text-texto-suave hover:bg-relleno">Cancelar</button>
      <p className={`w-full text-[11px] ${error ? 'text-problema-texto' : 'text-texto-tenue'}`} role={error ? 'alert' : undefined}>{error ?? 'Solo lo ve tu equipo. Déjalo vacío para mostrar el teléfono.'}</p>
    </form>
  )
}

/** Lo que hay que saber de un número: si Meta lo desconectó o limitó, y cómo va el historial del celular (mig. 241). */
function AvisosNumero({ n, ocupado, onConectar, onAccion }: {
  n: NumeroWA; ocupado: string | null; onConectar: () => void; onAccion: (id: string, que: 'historial' | 'visto') => void
}) {
  const id = n.phone_number_id
  const h = n.historial
  const boton = 'min-h-9 shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium disabled:opacity-50'
  const entendido = <button onClick={() => onAccion(id, 'visto')} disabled={!!ocupado} data-uso="redes_wa_entendido"
    className={`${boton} border-atencion-linea-media bg-tarjeta text-atencion-texto-fuerte hover:bg-atencion-fondo-fuerte`}>Entendido</button>
  const caja = 'mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs'
  return <>
    {n.estado === 'desconectado' && (
      <div className={`${caja} border-problema-linea bg-problema-fondo text-problema-texto-fuerte`} role="alert">
        <p className="min-w-0 flex-1 basis-56"><b>Meta desconectó este número</b>{n.estado_detalle ? `: ${n.estado_detalle}` : ''}. Sus mensajes ya no llegan aquí.</p>
        <button onClick={onConectar} disabled={!!ocupado} data-uso="redes_wa_reconectar"
          className={`${boton} border-transparent text-sobre-color ${VERDE}`}>{ocupado === 'conectar' ? 'Conectando…' : 'Volver a conectar'}</button>
      </div>
    )}
    {n.estado === 'limitado' && (
      <div className={`${caja} border-atencion-linea bg-atencion-fondo text-atencion-texto-fuerte`}>
        <p className="min-w-0 flex-1 basis-56">{n.estado_detalle}</p>{entendido}
      </div>
    )}
    {n.plantilla_aviso && (
      <div className={`${caja} border-atencion-linea bg-atencion-fondo text-atencion-texto-fuerte`}>
        <p className="min-w-0 flex-1 basis-56">{n.plantilla_aviso}</p>{n.estado !== 'limitado' && entendido}
      </div>
    )}
    {n.vence_en_dias !== null && n.estado !== 'desconectado' && (
      <div className={`${caja} border-atencion-linea bg-atencion-fondo text-atencion-texto-fuerte`}>
        <p className="min-w-0 flex-1 basis-56">{n.vence_en_dias > 0 ? `El permiso de este número vence en ${n.vence_en_dias} día${n.vence_en_dias === 1 ? '' : 's'}` : 'El permiso de este número venció'}: conéctalo de nuevo para que sigan llegando sus mensajes.</p>
        <button onClick={onConectar} disabled={!!ocupado} data-uso="redes_wa_reconectar"
          className={`${boton} border-transparent text-sobre-color ${VERDE}`}>{ocupado === 'conectar' ? 'Conectando…' : 'Volver a conectar'}</button>
      </div>
    )}
    {h && (h.estado === 'pedido' || h.estado === 'trayendo') && (
      <div className="mt-2 text-xs text-texto-medio" role="status">
        <p>{h.estado === 'pedido' ? 'Trayendo tus chats del celular… Deja abierta la app WhatsApp Business unos minutos.'
          : `Trayendo tus chats del celular: ${h.progreso} % · ${h.mensajes.toLocaleString('de-DE')} mensajes`}</p>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-bien-fondo-fuerte" role="progressbar" aria-label="Historial de WhatsApp" aria-valuemin={0} aria-valuemax={100} aria-valuenow={h.progreso}>
          <div className={`h-full rounded-full bg-whatsapp transition-all ${h.progreso ? '' : 'animate-pulse'}`} style={{ width: `${Math.max(h.progreso, 4)}%` }} />
        </div>
      </div>
    )}
    {h?.estado === 'listo' && <p className="mt-1 text-[11px] text-texto-tenue">Historial del celular: {h.mensajes.toLocaleString('de-DE')} mensajes traídos.</p>}
    {h?.estado === 'no_compartido' && <p className="mt-1 text-[11px] text-texto-suave">No se trajo el historial: al conectar no se aceptó compartirlo en el celular. Los mensajes nuevos sí llegan.</p>}
    {h?.estado === 'vacio' && <p className="mt-1 text-[11px] text-texto-suave">Meta no mandó chats anteriores de este número. Los mensajes nuevos sí llegan.</p>}
    {h && (h.estado === 'error' || (h.error && h.reintentable)) && (
      <div className={`${caja} border-atencion-linea bg-atencion-fondo text-atencion-texto-fuerte`}>
        <p className="min-w-0 flex-1 basis-56"><b>No se pudo traer todo del celular.</b> Meta respondió: {h.error ?? 'sin detalle'}.
          {h.reintentable ? ' Se puede pedir de nuevo durante las primeras 24 horas.' : ' Los mensajes nuevos sí llegan.'}</p>
        {h.reintentable && <button onClick={() => onAccion(id, 'historial')} disabled={!!ocupado} data-uso="redes_wa_historial"
          className={`${boton} border-atencion-linea-media bg-tarjeta text-atencion-texto-fuerte hover:bg-atencion-fondo-fuerte`}>{ocupado === `historial:${id}` ? 'Pidiendo…' : 'Volver a pedir'}</button>}
      </div>
    )}
  </>
}

// ── Plantillas ────────────────────────────────────────────────────────────────
const ESTADO: Record<string, { t: string; c: string }> = {
  APPROVED: { t: 'Aprobada', c: 'bg-bien-fondo-fuerte text-bien-texto-medio' },
  PENDING: { t: 'En revisión', c: 'bg-atencion-fondo-fuerte text-atencion-texto-medio' },
  REJECTED: { t: 'Rechazada', c: 'bg-problema-fondo-fuerte text-problema-texto-medio' },
  PAUSED: { t: 'Pausada', c: 'bg-relleno-fuerte text-texto-medio' },
  DISABLED: { t: 'Desactivada', c: 'bg-relleno-fuerte text-texto-medio' },
}

export function usePlantillas() {
  const [lista, setLista] = useState<PlantillaWA[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const cargar = useCallback(async () => {
    try { setLista((await pedir<{ plantillas: PlantillaWA[] }>('/api/whatsapp/plantillas')).plantillas); setError(null) }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudieron cargar') }
  }, [])
  useEffect(() => { const t = setTimeout(cargar, 0); return () => clearTimeout(t) }, [cargar])
  return { lista, error, cargar }
}

function Plantillas({ numeros, onAviso, onEnviada }: { numeros: NumeroWA[]; onAviso: (t: string) => void; onEnviada: () => Promise<void> | void }) {
  const { lista, error, cargar } = usePlantillas()
  const [nueva, setNueva] = useState(false)
  const [f, setF] = useState({ nombre: '', categoria: 'UTILITY' as 'UTILITY' | 'MARKETING', texto: '', ejemplos: [] as string[] })
  const [guardando, setGuardando] = useState(false)
  // Las plantillas son de la cuenta de WhatsApp; con números de varias cuentas hay que decir en cuál se crea.
  const cuentas = numeros.filter((n, i) => numeros.findIndex(x => x.waba_id === n.waba_id) === i)
  const deCuenta = (waba: string) => numeros.filter(n => n.waba_id === waba).map(nombreNumero).join(', ')
  const [cuenta, setCuenta] = useState('')
  const vars = new Set(f.texto.match(/\{\{\s*\d+\s*\}\}/g) ?? []).size

  const crear = async () => {
    setGuardando(true)
    try {
      const d = await pedir<{ estado: string }>('/api/whatsapp/plantillas', json('POST', { ...f, idioma: 'es', ejemplos: f.ejemplos.slice(0, vars), phone_number_id: cuenta || cuentas[0]?.phone_number_id }))
      onAviso(d.estado === 'APPROVED' ? 'Plantilla aprobada: ya se puede enviar.' : 'Plantilla enviada a Meta para revisión (suele tardar minutos). Su estado aparece en la lista.')
      setNueva(false); setF({ nombre: '', categoria: 'UTILITY', texto: '', ejemplos: [] })
      await cargar()
    } catch (e) { onAviso(e instanceof Error ? e.message : 'No se pudo crear') }
    finally { setGuardando(false) }
  }

  return (
    <div className="mt-3 rounded-lg border border-bien-linea-suave bg-tarjeta p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-texto-fuerte">Plantillas de WhatsApp</p>
        <div className="flex gap-3">
          <button onClick={cargar} className="text-xs text-texto-tenue underline">Actualizar</button>
          <button onClick={() => setNueva(v => !v)} className="text-xs font-medium text-bien-texto-medio underline">{nueva ? 'Cancelar' : 'Nueva plantilla'}</button>
        </div>
      </div>
      <p className="mt-1 text-xs text-texto-tenue">
        WhatsApp solo deja escribirle a alguien que no te escribió en las últimas 24 horas con una plantilla aprobada por Meta.
      </p>

      {nueva && (
        <div className="mt-2 space-y-2 rounded-lg bg-suave p-2">
          {cuentas.length > 1 && <label className="block text-xs text-texto-suave">Para usarla desde
            <select value={cuenta || cuentas[0].phone_number_id} onChange={e => setCuenta(e.target.value)} className="mt-0.5 w-full rounded border border-linea-control px-2 py-1 text-sm">
              {cuentas.map(n => <option key={n.waba_id} value={n.phone_number_id}>{deCuenta(n.waba_id)}</option>)}
            </select>
          </label>}
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-xs text-texto-suave">Nombre (minúsculas y _)
              <input value={f.nombre} onChange={e => setF({ ...f, nombre: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') })}
                maxLength={100} placeholder="aviso_envio" className="mt-0.5 w-full rounded border border-linea-control px-2 py-1 text-sm" />
            </label>
            <label className="text-xs text-texto-suave">Tipo
              <select value={f.categoria} onChange={e => setF({ ...f, categoria: e.target.value as 'UTILITY' | 'MARKETING' })}
                className="mt-0.5 w-full rounded border border-linea-control px-2 py-1 text-sm">
                <option value="UTILITY">Servicio (pedido, envío, pago)</option>
                <option value="MARKETING">Promoción</option>
              </select>
            </label>
          </div>
          <label className="block text-xs text-texto-suave">Texto · para datos que cambian usa {'{{1}}'}, {'{{2}}'}…
            <textarea value={f.texto} onChange={e => setF({ ...f, texto: e.target.value })} rows={3} maxLength={1024}
              placeholder="Hola {{1}}, tu pedido {{2}} ya salió. Cualquier duda, responde este mensaje."
              className="mt-0.5 w-full rounded border border-linea-control px-2 py-1 text-sm" />
          </label>
          {vars > 0 && <div className="grid gap-2 sm:grid-cols-2">
            {Array.from({ length: vars }, (_, i) => (
              <label key={i} className="text-xs text-texto-suave">Ejemplo para {`{{${i + 1}}}`}
                <input value={f.ejemplos[i] ?? ''} maxLength={200}
                  onChange={e => { const ej = [...f.ejemplos]; ej[i] = e.target.value; setF({ ...f, ejemplos: ej }) }}
                  className="mt-0.5 w-full rounded border border-linea-control px-2 py-1 text-sm" />
              </label>
            ))}
          </div>}
          <button onClick={crear} disabled={guardando || !f.nombre || !f.texto.trim() || f.ejemplos.slice(0, vars).filter(x => x?.trim()).length < vars}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium text-sobre-color disabled:opacity-40 ${VERDE}`}>
            {guardando ? 'Enviando a Meta…' : 'Crear y enviar a revisión'}</button>
        </div>
      )}

      {error && <p className="mt-2 text-sm text-problema-texto">{error}</p>}
      {lista === null ? <p className="mt-2 text-sm text-texto-apagado">Cargando…</p>
        : lista.length === 0 ? <p className="mt-2 text-sm text-texto-tenue">Todavía no hay plantillas.</p>
        : <ul className="mt-2 divide-y divide-linea-suave">
            {lista.map(t => (
              <li key={t.id} className="py-1.5 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <b className="text-texto">{t.nombre}</b>
                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${ESTADO[t.estado]?.c ?? 'bg-relleno text-texto-medio'}`}>{ESTADO[t.estado]?.t ?? t.estado}</span>
                  <span className="text-[11px] text-texto-apagado">{t.categoria === 'MARKETING' ? 'Promoción' : t.categoria === 'UTILITY' ? 'Servicio' : t.categoria} · {t.idioma}{cuentas.length > 1 ? ` · ${deCuenta(t.waba_id)}` : ''}</span>
                </div>
                <p className="text-xs text-texto-suave">{t.texto}</p>
                {t.motivo_rechazo && <p className="text-xs text-problema-texto">Meta la rechazó: {t.motivo_rechazo}</p>}
              </li>
            ))}
          </ul>}

      {lista?.some(t => t.estado === 'APPROVED') && (
        <div className="mt-3 border-t border-linea-suave pt-2">
          <p className="text-sm font-medium text-texto-fuerte">Escribirle a un número</p>
          <EnviarPlantilla plantillas={lista} numeros={numeros} conTelefono onAviso={onAviso} onEnviada={onEnviada} />
        </div>
      )}
    </div>
  )
}

/** Elegir una plantilla aprobada, completar sus datos y enviarla (a un chat o a un número nuevo). */
export function EnviarPlantilla({ plantillas, numeros, desde, chatId, conTelefono, onAviso, onEnviada }: {
  plantillas: PlantillaWA[] | null; numeros: NumeroWA[]; chatId?: number
  /** En un chat: el número por el que sale. Sin él (a un teléfono nuevo) se elige. */
  desde?: string | null; conTelefono?: boolean
  onAviso: (t: string) => void; onEnviada: () => Promise<void> | void
}) {
  const [elegido, setElegido] = useState('')
  const num = numeros.find(n => n.phone_number_id === (desde ?? elegido)) ?? (desde ? null : numeros[0] ?? null)
  // Solo las de la cuenta de ese número: con las de otra, Meta la rechaza.
  const aprobadas = (plantillas ?? []).filter(t => t.estado === 'APPROVED' && (!num || t.waba_id === num.waba_id))
  const [sel, setSel] = useState('')
  const [valores, setValores] = useState<string[]>([])
  const [telefono, setTelefono] = useState('')
  const [enviando, setEnviando] = useState(false)
  const t = aprobadas.find(x => `${x.nombre}|${x.idioma}` === sel) ?? null
  if (plantillas === null) return <p className="text-sm text-texto-apagado">Cargando plantillas…</p>
  if (!aprobadas.length && (!conTelefono || numeros.length < 2)) return <p className="text-sm text-texto-suave">No tienes plantillas aprobadas: créalas con el botón «Plantillas».</p>
  const vista = t ? t.texto.replace(/\{\{\s*(\d+)\s*\}\}/g, (_, i) => valores[Number(i) - 1] || `{{${i}}}`) : ''
  const listo = !!t && valores.slice(0, t.variables).filter(v => v?.trim()).length === t.variables && (!conTelefono || telefono.replace(/\D/g, '').length >= 8)

  const enviar = async () => {
    if (!t) return
    setEnviando(true)
    try {
      await pedir('/api/whatsapp/plantillas/enviar', json('POST', {
        ...(chatId ? { chat_id: chatId } : { telefono, phone_number_id: num?.phone_number_id }), nombre: t.nombre, idioma: t.idioma, valores: valores.slice(0, t.variables),
      }))
      onAviso(`Plantilla enviada por WhatsApp${num ? ` desde ${nombreNumero(num)}` : ''}.`)
      setSel(''); setValores([]); setTelefono('')
      await onEnviada()
    } catch (e) { onAviso(`No salió: ${e instanceof Error ? e.message : e}`) }
    finally { setEnviando(false) }
  }

  return (
    <div className="mt-1 space-y-2">
      {conTelefono && numeros.length > 1 && <label className="block text-xs text-texto-suave">Enviar desde
        <select value={num?.phone_number_id ?? ''} onChange={e => { setElegido(e.target.value); setSel(''); setValores([]) }}
          className="mt-0.5 w-full rounded border border-linea-control px-2 py-1 text-sm">
          {numeros.map(n => <option key={n.phone_number_id} value={n.phone_number_id}>{nombreYNumero(n)}</option>)}
        </select>
      </label>}
      {!aprobadas.length && <p className="text-sm text-texto-suave">Ese número no tiene plantillas aprobadas.</p>}
      {conTelefono && <input value={telefono} onChange={e => setTelefono(e.target.value)} maxLength={30} inputMode="tel"
        placeholder="Número con código de país, ej. 58 412 1234567" className="w-full rounded border border-linea-control px-2 py-1 text-sm" />}
      <select value={sel} onChange={e => { setSel(e.target.value); setValores([]) }} className="w-full rounded border border-linea-control px-2 py-1 text-sm">
        <option value="">Elige una plantilla aprobada…</option>
        {aprobadas.map(x => <option key={x.id} value={`${x.nombre}|${x.idioma}`}>{x.nombre}</option>)}
      </select>
      {t && t.variables > 0 && <div className="grid gap-2 sm:grid-cols-2">
        {Array.from({ length: t.variables }, (_, i) => (
          <input key={i} value={valores[i] ?? ''} maxLength={1000} placeholder={`Dato {{${i + 1}}}`}
            onChange={e => { const v = [...valores]; v[i] = e.target.value; setValores(v) }}
            className="rounded border border-linea-control px-2 py-1 text-sm" />
        ))}
      </div>}
      {t && <p className="rounded bg-bien-fondo px-2 py-1 text-xs text-texto-medio">{vista}</p>}
      <button onClick={enviar} disabled={!listo || enviando}
        className={`rounded-lg px-3 py-1.5 text-sm font-medium text-sobre-color disabled:opacity-40 ${VERDE}`}>
        {enviando ? 'Enviando…' : 'Enviar plantilla'}</button>
    </div>
  )
}

/** Chat de WhatsApp con más de 24 h sin mensaje del cliente: solo se le puede enviar una plantilla aprobada. */
export function VentanaCerradaWA({ chatId, numeros, desde, onAviso, onEnviada }: { chatId: number; numeros: NumeroWA[]; desde: string | null; onAviso: (t: string) => void; onEnviada: () => Promise<void> | void }) {
  const { lista, error } = usePlantillas()
  return (
    <div className="border-t border-linea-suave p-3">
      <p className="mb-2 text-sm text-atencion-texto-medio">
        Pasaron más de 24 horas desde el último mensaje del cliente: WhatsApp solo deja enviarle una plantilla aprobada.
        Cuando responda, puedes volver a escribirle libremente.
      </p>
      {error ? <p className="text-sm text-problema-texto">{error}</p>
        : <EnviarPlantilla plantillas={lista} numeros={numeros} desde={desde} chatId={chatId} onAviso={onAviso} onEnviada={onEnviada} />}
    </div>
  )
}
