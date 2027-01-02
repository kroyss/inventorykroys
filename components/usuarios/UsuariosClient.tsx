'use client'
// Mi equipo (dentro de Mi cuenta). 30-11-2026 (el dueño): ya no es una página aparte ni una tabla ancha: una fila por
// persona que se despliega ahí mismo (datos, rol, permisos, contraseña, Ver como, activar). Una abierta a la vez.
// Antes nombre y correo se cambiaban con una ventanita del navegador (prompt): ahora son campos en la fila.
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { signOut, useSession } from 'next-auth/react'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import type { Country } from '@/lib/types'

interface Usuario {
  id: number; username: string; full_name: string | null; email: string | null; role: 'admin' | 'user'
  permisos: string[] | null     // null = los de su rol (lib/permisos.ts)
  is_active: boolean; created_at: string | null; last_login: string | null
}

interface PermisoDisponible { clave: string; tipo: 'seccion' | 'accion'; nombre: string; detalle?: string; usuario: boolean }

/** Lo que la sección plegada de Mi cuenta muestra en su cabecera. */
export interface ResumenEquipo { personas: number; reciente: string | null }

const PASSWORD_MIN = 8
const TZ = 'America/Caracas'
const diaDe = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: TZ })

/** «entró hoy 10:35», «entró ayer 18:02», «entró hace 3 días», «entró el 02/11/26», «nunca entró». */
function ingreso(s: string | null) {
  if (!s) return 'nunca entró'
  const d = new Date(s), hoy = new Date()
  const hora = d.toLocaleTimeString('es-VE', { timeZone: TZ, hour: 'numeric', minute: '2-digit' })
  if (diaDe(d) === diaDe(hoy)) return `entró hoy ${hora}`
  if (diaDe(d) === diaDe(new Date(hoy.getTime() - 864e5))) return `entró ayer ${hora}`
  const dias = Math.round((Date.parse(diaDe(hoy)) - Date.parse(diaDe(d))) / 864e5)
  if (dias < 7) return `entró hace ${dias} días`
  return `entró el ${d.toLocaleDateString('es-VE', { timeZone: TZ, day: '2-digit', month: '2-digit', year: '2-digit' })}`
}

// Contraseña legible para dictar/escribir (sin 0/O/1/l/I).
function generarPassword() {
  const abc = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const buf = new Uint32Array(10)
  crypto.getRandomValues(buf)
  return Array.from(buf, n => abc[n % abc.length]).join('')
}

const ROL_TXT = { admin: 'Admin (todo)', user: 'Usuario (lo que marques en Permisos)' }
const nombreDe = (u: Usuario) => u.full_name?.trim() || u.username

export default function UsuariosClient({ onResumen }: {
  country?: Country
  /** Compatibilidad: siempre va dentro de Mi cuenta. */
  embebido?: boolean
  onResumen?: (r: ResumenEquipo) => void
}) {
  const confirm = useConfirm()
  const [users, setUsers] = useState<Usuario[] | null>(null)
  const [me, setMe]       = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [nuevo, setNuevo] = useState(false)
  const [abierto, setAbierto] = useState<number | null>(null)
  const [panel, setPanel] = useState<'permisos' | 'clave' | null>(null)
  const [disponibles, setDisponibles] = useState<PermisoDisponible[]>([])
  const [predeterminado, setPredeterminado] = useState<string[]>([])
  const { update } = useSession()
  const [entrandoComo, setEntrandoComo] = useState<number | null>(null)

  const cargar = useCallback(() => fetch('/api/users').then(async r => {
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setError(d.error ?? 'No se pudo cargar tu equipo'); setUsers(u => u ?? []); return }
    setUsers(d.users); setMe(d.me); setDisponibles(d.disponibles ?? []); setPredeterminado(d.predeterminado ?? [])
  }).catch(() => { setError('No se pudo cargar tu equipo. Prueba de nuevo.'); setUsers(u => u ?? []) }), [])
  useEffect(() => { cargar() }, [cargar])

  // Resumen para la cabecera de la sección: cuántas personas activas y quién entró último (sin contarte a ti).
  useEffect(() => {
    if (!onResumen || !users) return
    const activos = users.filter(u => u.is_active)
    const otro = activos.filter(u => u.id !== me && u.last_login)
      .sort((a, b) => Date.parse(b.last_login!) - Date.parse(a.last_login!))[0]
    onResumen({ personas: activos.length, reciente: otro ? `${nombreDe(otro).split(' ')[0]} ${ingreso(otro.last_login)}` : null })
  }, [users, me, onResumen])

  // Al abrir una persona, que quede a la vista (en el celular la fila puede quedar abajo).
  useEffect(() => {
    if (abierto === null) return
    const t = setTimeout(() => document.getElementById(`persona-${abierto}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60)
    return () => clearTimeout(t)
  }, [abierto])

  const alternar = (id: number) => {
    setAbierto(a => a === id ? null : id); setPanel(null); setNuevo(false); setError(null)
  }

  const actualizar = async (u: Usuario, cambios: Partial<Pick<Usuario, 'role' | 'is_active' | 'full_name' | 'email'>>, msg: string) => {
    setError(null); setAviso(null)
    const r = await fetch(`/api/users/${u.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cambios),
    }).catch(() => null)
    const d = await r?.json().catch(() => ({}))
    if (!r?.ok) { setError(d?.error ?? 'No se pudo guardar. Prueba de nuevo.'); return false }
    setAviso(msg); await cargar()
    return true
  }

  const toggleActivo = async (u: Usuario) => {
    if (u.is_active && !await confirm({
      title: 'Desactivar usuario',
      message: `${nombreDe(u)} no podrá entrar más y se cierran sus sesiones abiertas. Su historial (ventas, lotes) se conserva.`,
      confirmText: 'Desactivar', danger: true,
    })) return
    actualizar(u, { is_active: !u.is_active },
      u.is_active ? `${nombreDe(u)} quedó desactivado: sus sesiones abiertas se cerraron.` : `${nombreDe(u)} puede volver a entrar.`)
  }

  const cambiarRol = async (u: Usuario, role: Usuario['role']) => {
    if (role === u.role) return
    if (!await confirm({
      title: 'Cambiar rol',
      message: `${nombreDe(u)} pasa a ${ROL_TXT[role]}. Tendrá que volver a entrar.`,
      confirmText: 'Cambiar',
    })) return
    actualizar(u, { role }, `Rol de ${nombreDe(u)} actualizado.`)
  }

  // "Ver como": el sistema con el rol y los permisos de esa persona, en solo lectura (lib/auth.ts, proxy.ts).
  const verComo = async (u: Usuario) => {
    setEntrandoComo(u.id); setError(null)
    await update({ verComo: u.id })
    window.location.assign('/')
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-texto-tenue">Toca una persona para cambiar sus datos, su rol, lo que ve o su contraseña.</p>
        <button type="button" onClick={() => { setNuevo(n => !n); setAbierto(null); setPanel(null); setError(null) }}
          className="btn-primary text-sm w-full sm:w-auto">{nuevo ? 'Cerrar' : '+ Agregar persona'}</button>
      </div>

      {error && <p role="alert" className="rounded-lg border border-problema-linea bg-problema-fondo px-3 py-2 text-sm text-problema-texto">{error}</p>}
      {aviso && (
        <div role="status" className="flex items-start justify-between gap-3 rounded-lg border border-marca-linea bg-marca-fondo px-3 py-2 text-sm text-marca-texto-fuerte">
          <span className="min-w-0 [overflow-wrap:anywhere]">{aviso}</span>
          <button type="button" onClick={() => setAviso(null)} aria-label="Cerrar aviso" className="shrink-0 text-marca-texto-medio/70 hover:text-marca-texto-intenso">✕</button>
        </div>
      )}

      {nuevo && <NuevoUsuario onCancelar={() => setNuevo(false)} onCreado={(msg) => { setNuevo(false); setAviso(msg); cargar() }} />}

      {users === null ? (
        <ul className="divide-y divide-linea-suave overflow-hidden rounded-xl border border-linea bg-tarjeta" aria-busy="true">
          {[0, 1, 2].map(i => (
            <li key={i} className="flex items-center gap-3 px-4 py-3">
              <span className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-relleno" />
              <span className="flex-1 space-y-1.5"><span className="block h-3 w-32 animate-pulse rounded bg-relleno" /><span className="block h-2.5 w-48 animate-pulse rounded bg-relleno" /></span>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="divide-y divide-linea-suave overflow-hidden rounded-xl border border-linea bg-tarjeta">
          {users.map(u => {
            const yo = u.id === me
            const open = abierto === u.id
            return (
              <li key={u.id} id={`persona-${u.id}`} className="scroll-mt-4">
                <button type="button" onClick={() => alternar(u.id)} aria-expanded={open} aria-controls={`persona-panel-${u.id}`}
                  className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-marca-linea-fuerte ${open ? 'bg-suave' : 'hover:bg-suave'}`}>
                  <span aria-hidden="true" className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                    u.is_active ? (u.role === 'admin' ? 'bg-principal text-sobre-principal' : 'bg-marca-fondo-fuerte text-marca-texto-fuerte') : 'bg-relleno text-texto-apagado'}`}>
                    {nombreDe(u).charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className={`min-w-0 truncate text-sm font-medium ${u.is_active ? 'text-texto-fuerte' : 'text-texto-tenue'}`}>{nombreDe(u)}</span>
                      {yo && <span className="text-xs text-texto-apagado">(tú)</span>}
                      <span className={`rounded-full px-2 py-px text-[11px] font-medium ${u.role === 'admin' ? 'bg-principal text-sobre-principal' : 'bg-relleno text-texto-suave'}`}>
                        {u.role === 'admin' ? 'Admin' : 'Usuario'}
                      </span>
                      {!u.is_active && <span className="rounded-full bg-relleno-fuerte px-2 py-px text-[11px] text-texto-suave">Inactivo</span>}
                      {u.is_active && !u.email && <span className="text-[11px] font-medium text-atencion-texto">sin correo</span>}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-texto-tenue"><span className="font-mono">{u.username}</span> · {ingreso(u.last_login)}</span>
                  </span>
                  <Chevron abierto={open} />
                </button>

                {open && (
                  <div id={`persona-panel-${u.id}`} className="space-y-4 border-t border-linea-suave bg-suave px-4 py-4 sm:pl-16">
                    <DatosPersona key={`${u.id}-${u.full_name}-${u.email}`} u={u}
                      onGuardar={(c) => actualizar(u, c, `Datos de ${c.full_name ?? nombreDe(u)} guardados.`)} />

                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block text-xs font-medium text-texto-suave">Rol
                        <select value={u.role} disabled={yo || !u.is_active} onChange={e => cambiarRol(u, e.target.value as Usuario['role'])}
                          className="mt-1 w-full rounded-lg border border-linea-control bg-tarjeta px-3 py-2 text-sm text-texto-fuerte disabled:bg-relleno disabled:text-texto-tenue"
                          title={yo ? 'No puedes cambiar tu propio rol' : undefined}>
                          <option value="admin">{ROL_TXT.admin}</option>
                          <option value="user">{ROL_TXT.user}</option>
                        </select>
                        {yo && <span className="mt-1 block text-[11px] font-normal text-texto-apagado">No puedes cambiar tu propio rol.</span>}
                      </label>
                      <div className="text-xs font-medium text-texto-suave">Lo que ve y puede hacer
                        <div className="mt-1 flex min-h-[38px] items-center">
                          <ResumenPermisos u={u} disponibles={disponibles} predeterminado={predeterminado}
                            onAbrir={() => setPanel(p => p === 'permisos' ? null : 'permisos')} />
                        </div>
                      </div>
                    </div>

                    {panel === 'permisos' && u.role === 'user' && (
                      <PermisosUsuario key={u.id} u={u} disponibles={disponibles} predeterminado={predeterminado}
                        onCancelar={() => setPanel(null)}
                        onGuardado={msg => { setPanel(null); setAviso(msg); cargar() }} />
                    )}
                    {panel === 'clave' && (
                      <CambiarClave u={u} esYo={yo}
                        onCancelar={() => setPanel(null)}
                        onListo={(msg, esYo) => {
                          setPanel(null)
                          if (esYo) { signOut({ callbackUrl: '/login' }); return }
                          setAviso(msg)
                        }} />
                    )}

                    <div className="flex flex-wrap items-center gap-2 border-t border-linea pt-3">
                      {u.role === 'user' && u.is_active && !yo && (
                        <button type="button" onClick={() => verComo(u)} disabled={entrandoComo !== null}
                          className="btn-secondary text-xs inline-flex items-center gap-1.5"
                          title="Ver el sistema exactamente como lo ve esta persona (solo lectura)">
                          <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />
                          </svg>
                          {entrandoComo === u.id ? 'Entrando…' : 'Ver como'}
                        </button>
                      )}
                      <button type="button" onClick={() => setPanel(p => p === 'clave' ? null : 'clave')} className="btn-secondary text-xs">Cambiar contraseña</button>
                      {!yo && (
                        <button type="button" onClick={() => toggleActivo(u)}
                          className={`btn-ghost ml-auto text-xs ${u.is_active ? '!text-texto-tenue hover:!bg-problema-fondo hover:!text-problema-texto' : '!text-bien-texto hover:!bg-bien-fondo'}`}>
                          {u.is_active ? 'Desactivar' : 'Activar'}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <p className="text-[11px] leading-relaxed text-texto-apagado">
        <b className="font-medium text-texto-tenue">Admin</b>: todo, incluidos tu equipo y Ajustes. <b className="font-medium text-texto-tenue">Usuario</b>: lo que le marques; si no lo tocas,
        lo predeterminado (ventas, inventario, recepciones y automatizaciones, sin costos ni configuración). Los cambios aplican al instante.
        <b className="font-medium text-texto-tenue"> Ver como</b> te muestra el sistema como lo ve esa persona, sin poder guardar nada.
      </p>
    </div>
  )
}

function Chevron({ abierto }: { abierto: boolean }) {
  return (
    <svg className={`h-4 w-4 shrink-0 text-texto-apagado transition-transform ${abierto ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
  )
}

/** Nombre y correo de la persona, editables en la fila (antes: ventanita del navegador). */
function DatosPersona({ u, onGuardar }: { u: Usuario; onGuardar: (c: { full_name?: string; email?: string }) => Promise<boolean> }) {
  const [nombre, setNombre] = useState(u.full_name ?? '')
  const [correo, setCorreo] = useState(u.email ?? '')
  const [ocupado, setOcupado] = useState(false)
  const cambioNombre = nombre.trim() !== (u.full_name ?? '') && nombre.trim().length >= 2
  const cambioCorreo = correo.trim().toLowerCase() !== (u.email ?? '')
  const campo = 'mt-1 w-full rounded-lg border border-linea-control bg-tarjeta px-3 py-2 text-sm text-texto-fuerte focus:border-marca-linea-fuerte focus:outline-none focus:ring-2 focus:ring-marca-linea-fuerte'
  const guardar = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!cambioNombre && !cambioCorreo) return
    setOcupado(true)
    await onGuardar({ ...(cambioNombre ? { full_name: nombre.trim() } : {}), ...(cambioCorreo ? { email: correo.trim().toLowerCase() } : {}) })
    setOcupado(false)
  }
  return (
    <form onSubmit={guardar} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <label className="block text-xs font-medium text-texto-suave">Nombre
        <input value={nombre} onChange={e => setNombre(e.target.value)} maxLength={100} className={campo} />
      </label>
      <label className="block text-xs font-medium text-texto-suave">Correo
        <input type="email" value={correo} onChange={e => setCorreo(e.target.value)} placeholder="Con él recupera su clave sola" autoComplete="off" className={campo} />
      </label>
      <button type="submit" disabled={ocupado || (!cambioNombre && !cambioCorreo)} className="btn-primary text-sm disabled:opacity-50">
        {ocupado ? 'Guardando…' : 'Guardar'}
      </button>
    </form>
  )
}

function CampoClave({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex gap-2">
      <input value={value} onChange={e => onChange(e.target.value)} autoComplete="new-password"
        className="border border-linea-control rounded px-2 py-1.5 text-sm font-mono flex-1" placeholder={`mínimo ${PASSWORD_MIN} caracteres`} />
      <button type="button" onClick={() => onChange(generarPassword())} className="btn-secondary text-xs">Generar</button>
    </div>
  )
}

function NuevoUsuario({ onCancelar, onCreado }: { onCancelar: () => void; onCreado: (msg: string) => void }) {
  const [f, setF] = useState({ username: '', full_name: '', email: '', role: 'user' as 'admin' | 'user', password: generarPassword() })
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const input = 'border border-linea-control rounded px-2 py-1.5 text-sm w-full'

  const crear = async () => {
    setGuardando(true); setError(null)
    const r = await fetch('/api/users', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f),
    })
    const d = await r.json().catch(() => ({}))
    setGuardando(false)
    if (!r.ok) { setError(d.error ?? 'Error'); return }
    onCreado(`Usuario "${f.username.toLowerCase().trim()}" creado. Pásale su contraseña: ${f.password}`)
  }

  return (
    <section className="bg-tarjeta rounded-xl border border-linea shadow-sm p-4 space-y-3">
      <h2 className="text-sm font-semibold text-texto">Nuevo usuario</h2>
      {error && <div className="bg-problema-fondo border border-problema-linea text-problema-texto px-3 py-2 rounded text-sm">{error}</div>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="text-xs text-texto-suave">Nombre completo
          <input className={input} value={f.full_name} onChange={e => setF({ ...f, full_name: e.target.value })} />
        </label>
        <label className="text-xs text-texto-suave">Usuario (para entrar)
          <input className={`${input} font-mono`} value={f.username} autoComplete="off"
            onChange={e => setF({ ...f, username: e.target.value.toLowerCase().replace(/\s/g, '') })} placeholder="p.ej. maria" />
        </label>
        <label className="text-xs text-texto-suave">Correo (opcional)
          <input className={input} type="email" value={f.email} autoComplete="off" onChange={e => setF({ ...f, email: e.target.value })} />
          <span className="mt-0.5 block text-[11px] text-texto-apagado">Sin correo no podrá recuperar su clave solo.</span>
        </label>
        <label className="text-xs text-texto-suave">Rol
          <select className={input} value={f.role} onChange={e => setF({ ...f, role: e.target.value as 'admin' | 'user' })}>
            <option value="user">{ROL_TXT.user}</option>
            <option value="admin">{ROL_TXT.admin}</option>
          </select>
        </label>
        <label className="text-xs text-texto-suave">Contraseña inicial
          <CampoClave value={f.password} onChange={v => setF({ ...f, password: v })} />
        </label>
      </div>
      <div className="flex justify-end gap-2">
        <button onClick={onCancelar} className="btn-secondary text-sm">Cancelar</button>
        <button onClick={crear} disabled={guardando} className="btn-primary text-sm">{guardando ? 'Creando…' : 'Crear usuario'}</button>
      </div>
    </section>
  )
}

function CambiarClave({ u, esYo, onCancelar, onListo }: {
  u: Usuario; esYo: boolean; onCancelar: () => void; onListo: (msg: string, yo: boolean) => void
}) {
  const [password, setPassword] = useState(generarPassword())
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const guardar = async () => {
    setGuardando(true); setError(null)
    const r = await fetch(`/api/users/${u.id}/password`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }),
    })
    const d = await r.json().catch(() => ({}))
    setGuardando(false)
    if (!r.ok) { setError(d.error ?? 'Error'); return }
    onListo(`Contraseña de ${u.username} cambiada: ${password} — sus sesiones abiertas se cerraron.`, esYo)
  }

  return (
    <section className="bg-tarjeta rounded-xl border border-linea shadow-sm p-4 space-y-3">
      <h2 className="text-sm font-semibold text-texto">Nueva contraseña para {u.full_name ?? u.username}</h2>
      {error && <div className="bg-problema-fondo border border-problema-linea text-problema-texto px-3 py-2 rounded text-sm">{error}</div>}
      <CampoClave value={password} onChange={setPassword} />
      {esYo && <p className="text-xs text-atencion-texto">Es tu propia contraseña: al guardarla se cierra tu sesión y entras de nuevo con la nueva.</p>}
      <div className="flex justify-end gap-2">
        <button onClick={onCancelar} className="btn-secondary text-sm">Cancelar</button>
        <button onClick={guardar} disabled={guardando} className="btn-primary text-sm">{guardando ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </section>
  )
}

// ── Permisos (lib/permisos.ts) ──────────────────────────────────────────────

/** Celda de la tabla: "Todo" para el admin; para el usuario, si son los de su rol o personalizados. */
function ResumenPermisos({ u, disponibles, predeterminado, onAbrir }: {
  u: Usuario; disponibles: PermisoDisponible[]; predeterminado: string[]; onAbrir: () => void
}) {
  if (u.role === 'admin') return <span className="text-xs text-texto-apagado">Todo</span>
  const tiene = new Set(u.permisos ?? predeterminado)
  const n = disponibles.filter(d => tiene.has(d.clave)).length
  return (
    <button type="button" onClick={onAbrir} disabled={!u.is_active}
      className="group inline-flex items-center gap-1.5 rounded-full border border-linea bg-tarjeta px-2.5 py-0.5 text-xs text-texto-medio transition-colors hover:border-linea-fuerte disabled:cursor-default disabled:hover:border-linea"
      title="Ver y cambiar lo que puede ver y hacer">
      <span className={`h-1.5 w-1.5 rounded-full ${u.permisos ? 'bg-atencion-vivo' : 'bg-relleno-intenso'}`} />
      {u.permisos ? 'Personalizados' : 'Predeterminados'}
      <span className="num text-texto-apagado">{n}/{disponibles.length}</span>
      <svg className="h-3 w-3 text-texto-apagado group-hover:text-texto-suave" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
    </button>
  )
}

function Llave({ on, onChange, etiqueta }: { on: boolean; onChange: (v: boolean) => void; etiqueta: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={etiqueta} onClick={() => onChange(!on)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-bien-vivo focus-visible:ring-offset-1 ${
        on ? 'bg-bien-vivo' : 'bg-relleno-intenso'}`}>
      <span className={`inline-block h-4 w-4 rounded-full bg-perilla shadow transition-transform ${on ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
    </button>
  )
}

function FilaPermiso({ d, on, cambiado, onChange }: {
  d: PermisoDisponible; on: boolean; cambiado: boolean; onChange: (v: boolean) => void
}) {
  return (
    <li className="flex items-start justify-between gap-3 px-3 py-2.5">
      <div className="min-w-0">
        <p className={`text-sm ${on ? 'text-texto-fuerte' : 'text-texto-tenue'}`}>
          {d.nombre}
          {cambiado && <span className="ml-1.5 rounded bg-atencion-fondo px-1.5 py-px align-middle text-[10px] font-medium text-atencion-texto">cambiado</span>}
        </p>
        {d.detalle && <p className="mt-0.5 text-xs leading-snug text-texto-apagado">{d.detalle}</p>}
      </div>
      <div className="pt-0.5"><Llave on={on} onChange={onChange} etiqueta={d.nombre} /></div>
    </li>
  )
}

function PermisosUsuario({ u, disponibles, predeterminado, onCancelar, onGuardado }: {
  u: Usuario; disponibles: PermisoDisponible[]; predeterminado: string[]
  onCancelar: () => void; onGuardado: (msg: string) => void
}) {
  // Se parte de lo que tiene hoy y se manda la lista COMPLETA: los permisos de módulos que esta
  // empresa no tiene (no se muestran) se conservan tal cual.
  const [sel, setSel] = useState(() => new Set(u.permisos ?? predeterminado))
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const nombre = u.full_name ?? u.username
  const defecto = new Set(predeterminado)
  const cambiado = (clave: string) => sel.has(clave) !== defecto.has(clave)
  const personalizado = disponibles.some(d => cambiado(d.clave))
  const poner = (clave: string, on: boolean) => setSel(prev => {
    const s = new Set(prev)
    if (on) s.add(clave); else s.delete(clave)
    return s
  })

  const guardar = async () => {
    setGuardando(true); setError(null)
    const r = await fetch(`/api/users/${u.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      // Igual a lo predeterminado = se guarda NULL: si mañana cambia lo del rol, lo sigue.
      body: JSON.stringify({ permisos: personalizado ? [...sel] : null }),
    })
    const d = await r.json().catch(() => ({}))
    setGuardando(false)
    if (!r.ok) { setError(d.error ?? 'No se pudo guardar'); return }
    onGuardado(`Permisos de ${nombre} guardados. Si tiene el sistema abierto, los ve al cambiar de pantalla.`)
  }

  const grupo = (tipo: PermisoDisponible['tipo'], titulo: string, nota: string) => {
    const lista = disponibles.filter(d => d.tipo === tipo)
    if (!lista.length) return null
    return (
      <div className="min-w-0">
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-texto-suave">{titulo}</h3>
          <span className="text-[11px] text-texto-apagado">{nota}</span>
        </div>
        <ul className="divide-y divide-linea-suave rounded-lg border border-linea">
          {lista.map(d => (
            <FilaPermiso key={d.clave} d={d} on={sel.has(d.clave)} cambiado={cambiado(d.clave)} onChange={v => poner(d.clave, v)} />
          ))}
        </ul>
      </div>
    )
  }

  return (
    <section className="bg-tarjeta rounded-xl border border-linea shadow-sm p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-texto">Permisos de {nombre}</h2>
          <p className="mt-0.5 text-xs text-texto-tenue">Lo que ve y puede hacer en esta empresa. Usuarios y Ajustes son siempre solo de un admin.</p>
        </div>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
          personalizado ? 'bg-atencion-fondo text-atencion-texto-medio' : 'bg-relleno text-texto-suave'}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${personalizado ? 'bg-atencion-vivo' : 'bg-punto'}`} />
          {personalizado ? 'Personalizados' : 'Predeterminados del rol'}
        </span>
      </div>
      {error && <div className="bg-problema-fondo border border-problema-linea text-problema-texto px-3 py-2 rounded text-sm">{error}</div>}
      <div className="grid gap-4 md:grid-cols-2">
        {grupo('seccion', 'Secciones', 'Qué ve en el menú')}
        {grupo('accion', 'Acciones', 'Qué puede hacer dentro')}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-linea-suave pt-3">
        <button type="button" onClick={() => setSel(new Set(predeterminado))} disabled={!personalizado}
          className="text-xs text-texto-tenue underline-offset-2 hover:text-texto hover:underline disabled:text-texto-minimo disabled:no-underline">
          Volver a lo predeterminado
        </button>
        <div className="flex gap-2">
          <button onClick={onCancelar} className="btn-secondary text-sm">Cancelar</button>
          <button data-uso="usuarios_guardar_permisos" onClick={guardar} disabled={guardando} className="btn-primary text-sm">{guardando ? 'Guardando…' : 'Guardar permisos'}</button>
        </div>
      </div>
    </section>
  )
}
