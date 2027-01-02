'use client'
// Mi cuenta (13-11-2026, el dueño; 28-11 una sola página; 30-11 secciones plegables). Una lista de secciones con su
// estado en una línea (Mis datos · Contraseña · Mi equipo · Avisos en Telegram), como los Ajustes del celular: se lee
// todo sin abrir nada y se despliega solo lo que se va a cambiar. Se abre sola la que tiene algo pendiente (sin correo →
// Mis datos; Telegram sin vincular → Avisos). Mi equipo ya no es una vista aparte: sus personas se despliegan ahí mismo.
// Avisos se monta al abrirse (llama al bot de Telegram); después queda montado aunque se pliegue (no se pierde lo escrito).
// El nombre del negocio (admin) se edita arriba con «Cambiar nombre». Enlaces viejos: ?ver=equipo y #mis-avisos abren
// su sección. API: /api/mi-cuenta (y /api/users para el equipo, /api/avisos-telegram para los avisos).
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { signOut } from 'next-auth/react'
import Link from '@/components/ui/Link'
import Seccion from '@/components/ui/SeccionPlegable'
import UsuariosClient, { type ResumenEquipo } from '@/components/usuarios/UsuariosClient'
import MisAvisosClient, { type EstadoAvisos } from '@/components/avisos/MisAvisosClient'
import type { ResumenAvisos } from '@/lib/avisosResumen'
import type { Country } from '@/lib/types'

export type Pestana = 'datos' | 'equipo'
type Id = 'datos' | 'clave' | 'equipo' | 'avisos'

interface Datos {
  username: string; full_name: string | null; email: string | null; whatsapp: string | null
  telegram: boolean; tg_usuario: string | null; avisos: boolean; admin: boolean; negocio: string | null
  avisos_resumen: ResumenAvisos | null
  correo_confirmado: boolean; correo_novedades: boolean; resumen_frecuencia: 'semanal' | 'mensual' | 'no'   // 10-12 (mig. 219-220)
}

const campo = 'mt-1 w-full rounded-lg border border-linea-control bg-tarjeta px-3 py-2 text-sm text-texto-fuerte focus:outline-none focus:ring-2 focus:ring-marca-linea-fuerte focus:border-marca-linea-fuerte'
const hora = (h: number) => `${String(h).padStart(2, '0')}:00`

async function guardar(cuerpo: object): Promise<string | null> {
  const r = await fetch('/api/mi-cuenta', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }).catch(() => null)
  const d = await r?.json().catch(() => ({}))
  return r?.ok ? null : (d?.error ?? 'No se pudo guardar. Prueba de nuevo.')
}

function Mensaje({ ok, texto }: { ok: boolean; texto: string }) {
  return <p role="status" className={`rounded-lg px-3 py-2 text-sm ${ok ? 'border border-marca-linea bg-marca-fondo text-marca-texto-fuerte' : 'border border-problema-linea bg-problema-fondo text-problema-texto'}`}>{texto}</p>
}

export default function MiCuentaClient({ admin, inicial }: { admin: boolean; country: Country; inicial: Pestana }) {
  const router = useRouter()
  const [d, setD] = useState<Datos | null>(null)
  const [errorCarga, setErrorCarga] = useState<string | null>(null)
  const [abiertas, setAbiertas] = useState<Set<Id>>(new Set())
  const [equipo, setEquipo] = useState<ResumenEquipo | null>(null)
  const [avisos, setAvisos] = useState<EstadoAvisos | null>(null)

  useEffect(() => {
    let vivo = true
    fetch('/api/mi-cuenta').then(async r => {
      const x = await r.json().catch(() => null)
      if (!vivo) return
      if (!r.ok || !x) { setErrorCarga('No se pudieron cargar tus datos. Recarga la página.'); return }
      setD(x)
      // Se abre lo que tiene algo pendiente, o lo que pidió el enlace (?ver=equipo, #mis-avisos).
      const inicio = new Set<Id>()
      if (!x.email) inicio.add('datos')
      if (x.avisos && !x.telegram) inicio.add('avisos')
      const ir: Id | null = inicial === 'equipo' && admin ? 'equipo' : x.avisos && window.location.hash === '#mis-avisos' ? 'avisos' : null
      if (ir) {
        inicio.add(ir)
        setTimeout(() => document.getElementById(`seccion-${ir}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120)
      }
      setAbiertas(inicio)
    }).catch(() => vivo && setErrorCarga('No se pudieron cargar tus datos. Recarga la página.'))
    return () => { vivo = false }
  }, [inicial, admin])

  const abrir = useCallback((id: Id) => {
    setAbiertas(a => new Set(a).add(id))
    setTimeout(() => document.getElementById(`seccion-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
  }, [])


  const alternar = (id: Id) => setAbiertas(a => {
    const s = new Set(a)
    if (s.has(id)) s.delete(id); else s.add(id)
    return s
  })
  // ?ver=equipo en la URL solo mientras Mi equipo está abierto (para volver con el botón Atrás o compartir el enlace).
  useEffect(() => {
    if (!d || !admin) return
    const con = abiertas.has('equipo'), tiene = window.location.search.includes('ver=equipo')
    if (con !== tiene) window.history.replaceState(null, '', con ? '/mi-cuenta?ver=equipo' : '/mi-cuenta')
  }, [abiertas, d, admin])

  const onEquipo = useCallback((r: ResumenEquipo) => setEquipo(r), [])
  const onAvisos = useCallback((x: EstadoAvisos) => setAvisos(x), [])

  if (errorCarga) return <div className="mx-auto max-w-3xl"><Mensaje ok={false} texto={errorCarga} /></div>
  if (!d) return (
    <div className="mx-auto max-w-3xl space-y-3" aria-busy="true">
      <div className="h-12 w-56 animate-pulse rounded-lg bg-relleno" />
      {[0, 1, 2, 3].map(i => <div key={i} className="h-[72px] animate-pulse rounded-xl bg-relleno" />)}
    </div>
  )

  // Resúmenes de cada sección (una línea; en el celular se corta con «…»).
  const resDatos = [d.full_name || d.username, d.email ?? 'sin correo', d.whatsapp ? `WhatsApp ${d.whatsapp}` : 'sin WhatsApp'].join(' · ')
  const tg = avisos ? avisos.telegram : (d.telegram ? (d.tg_usuario ?? '') : null)
  const ra = avisos?.resumen ?? d.avisos_resumen
  const resAvisos = tg === null
    ? 'Sin vincular: conéctalo para que te lleguen'
    : [tg ? `@${tg}` : 'Vinculado', ra ? `${ra.activos} de ${ra.total} avisos activos` : null,
       ra?.silencio ? `silencio ${hora(ra.silencio[0])}–${hora(ra.silencio[1])}` : null].filter(Boolean).join(' · ')
  const resEquipo = equipo
    ? [`${equipo.personas} ${equipo.personas === 1 ? 'persona' : 'personas'}`, equipo.reciente].filter(Boolean).join(' · ')
    : 'Quién entra a tu negocio y qué ve cada uno'

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Cabecera d={d} admin={admin} onNegocio={nombre => { setD({ ...d, negocio: nombre }); router.refresh() }} />

      <div className="space-y-3">
        <Seccion id="datos" titulo="Mis datos" icono={<IconoPersona />} resumen={resDatos}
          alerta={!d.email ? 'Falta tu correo' : null} abierta={abiertas.has('datos')} onAlternar={() => alternar('datos')}>
          <MisDatos d={d} onGuardado={x => setD({ ...d, ...x })} onAvisos={d.avisos ? () => abrir('avisos') : null} />
        </Seccion>

        <Seccion id="clave" titulo="Contraseña" icono={<IconoCandado />} resumen="Cámbiala cuando quieras: se cierran tus sesiones en todos los equipos"
          abierta={abiertas.has('clave')} onAlternar={() => alternar('clave')}>
          <MiClave />
        </Seccion>

        {admin && (
          // Siempre montada (es liviana): así su cabecera muestra cuántas personas hay sin abrirla.
          <Seccion id="equipo" titulo="Mi equipo" icono={<IconoEquipo />} resumen={resEquipo} siempreMontada
            abierta={abiertas.has('equipo')} onAlternar={() => alternar('equipo')}>
            <UsuariosClient onResumen={onEquipo} />
          </Seccion>
        )}

        {d.avisos && (
          <Seccion id="avisos" ancla="mis-avisos" titulo="Avisos en Telegram" icono={<IconoTelegram />} resumen={resAvisos}
            alerta={tg === null ? 'Sin vincular' : null} abierta={abiertas.has('avisos')} onAlternar={() => alternar('avisos')}>
            <p className="mb-3 text-xs text-texto-tenue">Lo que MercadoLibre no te avisa, en tu Telegram. Cada persona del equipo elige los suyos.</p>
            <MisAvisosClient embebido onEstado={onAvisos} />
          </Seccion>
        )}
      </div>
    </div>
  )
}

/** Título de la página y, para el administrador, el nombre del negocio con «Cambiar nombre» ahí mismo. */
function Cabecera({ d, admin, onNegocio }: { d: Datos; admin: boolean; onNegocio: (nombre: string) => void }) {
  const [editando, setEditando] = useState(false)
  const [nombre, setNombre] = useState(d.negocio ?? '')
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault()
    setOcupado(true); setMsg(null)
    const err = await guardar({ accion: 'negocio', nombre })
    setOcupado(false)
    if (err) { setMsg({ ok: false, texto: err }); return }
    onNegocio(nombre.trim()); setEditando(false)
    setMsg({ ok: true, texto: 'Listo, tu negocio ahora se llama así en el sistema.' })
  }

  return (
    <div className="space-y-2">
      <div>
        <h1 className="text-xl font-semibold text-texto-fuerte">Mi cuenta</h1>
        {!(admin && d.negocio) && <p className="text-sm text-texto-tenue">Entras como <b className="font-mono font-medium text-texto-medio">{d.username}</b>.</p>}
      </div>
      {admin && d.negocio && (editando ? (
        <form onSubmit={enviar} className="flex flex-col gap-2 rounded-xl border border-linea bg-tarjeta p-3 shadow-sm sm:flex-row sm:items-end">
          <label className="block flex-1 text-xs font-medium text-texto-suave">Nombre del negocio
            <input value={nombre} onChange={e => setNombre(e.target.value)} maxLength={80} autoFocus className={campo} />
            <span className="mt-1 block text-[11px] font-normal text-texto-apagado">Se ve arriba en el menú. No cambia tus cuentas de MercadoLibre.</span>
          </label>
          <div className="flex gap-2 sm:pb-5">
            <button type="button" onClick={() => { setEditando(false); setNombre(d.negocio ?? ''); setMsg(null) }} className="btn-secondary flex-1 text-sm sm:flex-none">Cancelar</button>
            <button type="submit" disabled={ocupado || nombre.trim().length < 2 || nombre.trim() === (d.negocio ?? '')} className="btn-primary flex-1 text-sm disabled:opacity-50 sm:flex-none">
              {ocupado ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      ) : (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-texto-tenue">
          <span>Negocio: <b className="font-semibold text-texto-fuerte">{d.negocio}</b></span>
          <span aria-hidden="true" className="text-texto-minimo">·</span>
          <span>entras como <b className="font-mono font-medium text-texto-medio">{d.username}</b></span>
          <button type="button" onClick={() => { setEditando(true); setMsg(null) }}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-info-texto hover:bg-info-fondo">
            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
            Cambiar nombre
          </button>
        </p>
      ))}
      {msg && <Mensaje {...msg} />}
    </div>
  )
}

function MisDatos({ d, onGuardado, onAvisos }: { d: Datos; onGuardado: (x: Partial<Datos>) => void; onAvisos: (() => void) | null }) {
  const [f, setF] = useState({ full_name: d.full_name ?? '', email: d.email ?? '', whatsapp: d.whatsapp ?? '' })
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const cambio = f.full_name.trim() !== (d.full_name ?? '') || f.email.trim().toLowerCase() !== (d.email ?? '') || f.whatsapp.trim() !== (d.whatsapp ?? '')

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault()
    setOcupado(true); setMsg(null)
    const err = await guardar({ accion: 'datos', ...f })
    setOcupado(false)
    if (err) { setMsg({ ok: false, texto: err }); return }
    const email = f.email.trim().toLowerCase() || null
    onGuardado({ full_name: f.full_name.trim(), email, whatsapp: f.whatsapp.trim() || null,
      ...(email !== d.email ? { correo_confirmado: false } : {}) })
    setMsg({ ok: true, texto: 'Listo, tus datos quedaron guardados.' })
  }

  return (
    <form onSubmit={enviar} className="space-y-3">
      <p className="text-xs text-texto-tenue">Con ellos recuperas tu clave y soporte puede ayudarte por WhatsApp o Telegram. Tu usuario para entrar
        es <b className="font-mono text-texto">{d.username}</b> (no se cambia; también entras con tu correo).</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-medium text-texto-suave">Nombre
          <input value={f.full_name} onChange={e => setF({ ...f, full_name: e.target.value })} autoComplete="name" className={campo} />
        </label>
        <label className="block text-xs font-medium text-texto-suave">WhatsApp
          <input inputMode="tel" value={f.whatsapp} onChange={e => setF({ ...f, whatsapp: e.target.value })} autoComplete="tel" placeholder="0412 1234567" className={campo} />
        </label>
        <label className="block text-xs font-medium text-texto-suave sm:col-span-2">Correo
          <input type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} autoComplete="email" placeholder="tucorreo@gmail.com" className={campo} />
          <span className={`mt-1 block text-[11px] font-normal ${d.email || f.email ? 'text-texto-apagado' : 'text-atencion-texto'}`}>
            {d.email || f.email ? 'Con él recuperas tu clave si la olvidas.' : 'Sin correo no puedes recuperar tu clave solo.'}
          </span>
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-linea bg-suave px-3 py-2 text-sm">
        <span className="text-texto-suave">Telegram: {d.telegram
          ? <span className="text-texto">vinculado{d.tg_usuario ? <> · <b>@{d.tg_usuario}</b></> : ''} <span className="text-bien-texto-suave">✓</span></span>
          : <span className="text-texto-tenue">sin vincular</span>}</span>
        {onAvisos && <button type="button" onClick={onAvisos} className="text-xs font-semibold text-info-texto hover:underline">{d.telegram ? 'Ver mis avisos' : 'Vincular'}</button>}
      </div>
      {d.email && <MiCorreo d={d} onCambio={onGuardado} onMsg={setMsg} />}
      {msg && <Mensaje {...msg} />}
      <div className="flex justify-end">
        <button type="submit" disabled={ocupado || !cambio} className="btn-primary w-full text-sm disabled:opacity-50 sm:w-auto">{ocupado ? 'Guardando…' : 'Guardar mis datos'}</button>
      </div>
    </form>
  )
}

// 10-12 (mig. 219): correo confirmado o no (con «Enviarme el enlace») y si recibe las novedades por correo.
function MiCorreo({ d, onCambio, onMsg }: { d: Datos; onCambio: (x: Partial<Datos>) => void; onMsg: (m: { ok: boolean; texto: string }) => void }) {
  const [ocupado, setOcupado] = useState<'enlace' | 'novedades' | 'resumen' | null>(null)
  const enlace = async () => {
    setOcupado('enlace')
    const err = await guardar({ accion: 'confirmar_correo' })
    setOcupado(null)
    onMsg(err ? { ok: false, texto: err } : { ok: true, texto: `Te mandamos el enlace a ${d.email}. Si no lo ves en un par de minutos, revisa spam o promociones.` })
  }
  const novedades = async (recibir: boolean) => {
    setOcupado('novedades')
    const err = await guardar({ accion: 'novedades', recibir })
    setOcupado(null)
    if (err) { onMsg({ ok: false, texto: err }); return }
    onCambio({ correo_novedades: recibir })
  }
  const frecuencia = async (f: 'semanal' | 'mensual' | 'no') => {
    setOcupado('resumen')
    const err = await guardar({ accion: 'resumen', frecuencia: f })
    setOcupado(null)
    if (err) { onMsg({ ok: false, texto: err }); return }
    onCambio({ resumen_frecuencia: f })
  }
  return (
    <div className="space-y-2 rounded-lg border border-linea bg-suave px-3 py-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-texto-suave">Correo: {d.correo_confirmado
          ? <span className="text-texto">confirmado <span className="text-bien-texto-suave">✓</span></span>
          : <span className="text-atencion-texto">sin confirmar</span>}</span>
        {!d.correo_confirmado && (
          <button type="button" onClick={enlace} disabled={ocupado !== null} className="text-xs font-semibold text-info-texto hover:underline disabled:opacity-50">
            {ocupado === 'enlace' ? 'Enviando…' : 'Enviarme el enlace para confirmarlo'}
          </button>
        )}
      </div>
      {d.admin && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-texto-medio">
          <span>Resumen de tu negocio <span className="block text-[11px] text-texto-apagado">Ventas, preguntas y calificaciones, los sábados en la mañana.</span></span>
          <div role="radiogroup" aria-label="Resumen por correo" className="inline-flex rounded-lg border border-linea bg-tarjeta p-0.5 text-xs">
            {([['semanal', 'Semanal'], ['mensual', 'Mensual'], ['no', 'No quiero']] as const).map(([v, t]) => (
              <button key={v} type="button" role="radio" aria-checked={d.resumen_frecuencia === v} disabled={ocupado !== null}
                onClick={() => d.resumen_frecuencia !== v && frecuencia(v)}
                className={`rounded-md px-2.5 py-1 font-medium disabled:opacity-60 ${d.resumen_frecuencia === v ? 'bg-principal text-sobre-principal' : 'text-texto-suave hover:bg-relleno'}`}>
                {t}
              </button>
            ))}
          </div>
        </div>
      )}
      <label className="flex cursor-pointer items-start gap-2 text-texto-medio">
        <input type="checkbox" checked={d.correo_novedades} disabled={ocupado !== null} onChange={e => novedades(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-info-solido" />
        <span>Recibir novedades por correo <span className="block text-[11px] text-texto-apagado">Los avisos de tu cuenta (vencimiento y pagos) llegan siempre.</span></span>
      </label>
    </div>
  )
}

function MiClave() {
  const [f, setF] = useState({ actual: '', nueva: '', repetir: '' })
  const [ver, setVer] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [listo, setListo] = useState(false)

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault()
    if (f.nueva !== f.repetir) { setError('Las dos claves nuevas no coinciden'); return }
    setOcupado(true); setError(null)
    const err = await guardar({ accion: 'clave', actual: f.actual, nueva: f.nueva })
    setOcupado(false)
    if (err) { setError(err); return }
    setListo(true)
    // Se cerraron todas sus sesiones (también esta): vuelve a entrar con la nueva.
    setTimeout(() => signOut({ callbackUrl: '/login' }), 2500)
  }

  const tipo = ver ? 'text' : 'password'
  if (listo) return <Mensaje ok texto="Listo, tu contraseña cambió. Te llevamos a entrar con la nueva…" />
  return (
    <form onSubmit={enviar} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-xs font-medium text-texto-suave">Contraseña actual
          <input type={tipo} value={f.actual} onChange={e => setF({ ...f, actual: e.target.value })} autoComplete="current-password" className={campo} />
        </label>
        <label className="block text-xs font-medium text-texto-suave">Contraseña nueva
          <input type={tipo} value={f.nueva} onChange={e => setF({ ...f, nueva: e.target.value })} autoComplete="new-password" className={campo} />
          <span className="mt-1 block text-[11px] font-normal text-texto-apagado">Mínimo 8 caracteres.</span>
        </label>
        <label className="block text-xs font-medium text-texto-suave">Repite la nueva
          <input type={tipo} value={f.repetir} onChange={e => setF({ ...f, repetir: e.target.value })} autoComplete="new-password" className={campo} />
        </label>
      </div>
      <label className="flex items-center gap-2 text-xs text-texto-suave">
        <input type="checkbox" checked={ver} onChange={e => setVer(e.target.checked)} /> Ver las contraseñas
      </label>
      {error && <Mensaje ok={false} texto={error} />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/login/recuperar" className="text-xs text-texto-tenue hover:text-texto hover:underline">¿No recuerdas la actual?</Link>
        <button type="submit" disabled={ocupado || !f.actual || !f.nueva || !f.repetir} className="btn-primary text-sm disabled:opacity-50">{ocupado ? 'Cambiando…' : 'Cambiar contraseña'}</button>
      </div>
    </form>
  )
}

// ── Iconos de las secciones (trazo, 18 px) ───────────────────────────────────
const trazo = { className: 'h-[18px] w-[18px]', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
function IconoPersona() { return <svg {...trazo}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg> }
function IconoCandado() { return <svg {...trazo}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg> }
function IconoEquipo() { return <svg {...trazo}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7" /><path d="M18 14a6.5 6.5 0 0 1 3.5 6" /></svg> }
function IconoTelegram() {
  return <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] text-telegram" fill="currentColor"><path d="M21.5 4.3 18.4 19c-.2 1-.8 1.3-1.7.8l-4.6-3.4-2.2 2.1c-.2.2-.5.4-1 .4l.3-4.7 8.6-7.8c.4-.3-.1-.5-.6-.2L6.6 12.9 2 11.5c-1-.3-1-1 .2-1.5L20.2 3c.8-.3 1.6.2 1.3 1.3Z" /></svg>
}
