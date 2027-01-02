'use client'
import { useEffect, useState } from 'react'
import { Icono } from './Iconos'
import { useConfirm } from '@/components/ui/ConfirmProvider'

type Serie = 'automatizaciones' | 'mercadoenvios' | 'inventario'
interface Video { id: number; orden: number; titulo: string; descripcion: string | null; youtube_id: string; activo: boolean; serie: Serie; duracion_seg: number | null }
interface Alumno {
  id: number; full_name: string | null; username: string; empresas: string; ultima: string | null
  completados: number; completados_inv: number; inventario: boolean; completados_me?: number; pagos_me?: boolean
  ingreso: string | null; en_linea: boolean; viendo: { serie: Serie; numero: number; pct: number | null } | null
}
interface EnLinea { id: number; nombre: string; username: string; ultima_actividad: string; empresas: string | null; usando: boolean; ultimo_uso: string | null }
const PUNTO_VERDE = <span className="inline-block w-2 h-2 rounded-full bg-bien-vivo mr-1.5 align-middle" title="En línea ahora" />

// El uso de cada cliente y "En línea" se movieron a Plataforma → Clientes y → Hoy (2026-10-15); la API
// todavía los manda (los lee Hoy).
interface Uso {
  id: number; nombre: string; estado: string; fundador: boolean; prueba_dias: number | null; prueba_hasta: string | null
  cuentas: string | null; conectada_at: string | null; ultima_actividad: string | null; ingreso: string | null; en_linea: boolean
  preguntas: number; preguntas_7d: number; mensajes: number; mensajes_7d: number; etiquetas: number; etiquetas_7d: number
  reportadas: number; reportadas_7d: number; calificadas: number; calificadas_7d: number; stock: number; stock_7d: number
}

const SERIES: Record<Serie, { nombre: string; quien: string }> = {
  automatizaciones: { nombre: 'Automatiza', quien: 'todas las empresas' },
  mercadoenvios:    { nombre: 'MercadoEnvíos', quien: 'solo empresas con el módulo Pagos ME' },
  inventario:       { nombre: 'Inventario', quien: 'solo empresas con el módulo Inventario' },
}
const reloj = (seg: number | null) => seg ? `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}` : ''

const input = 'w-full border border-linea-control rounded-lg px-3 py-2 text-sm bg-tarjeta'

/** Plataforma → Aprendizaje: videos (YouTube "No listado"), su orden, el link de "agendar" y el avance de cada cliente. */
export default function AprendizajePanel({ sub }: { sub: 'videos' | 'clientes' }) {
  const confirm = useConfirm()
  const [datos, setDatos] = useState<{ videos: Video[]; alumnos: Alumno[]; agendar: string | null; uso: Uso[]; enLinea: EnLinea[]; enLineaMinutos: number } | null>(null)
  const [nuevo, setNuevo] = useState({ url: '', titulo: '', descripcion: '', serie: 'automatizaciones' as Serie, duracion: '' })
  const [agregando, setAgregando] = useState(false)
  const [agendar, setAgendar] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [vez, setVez] = useState(0)
  const [editando, setEditando] = useState<{ id: number; titulo: string; descripcion: string; url: string; serie: Serie; duracion: string; nueva?: boolean } | null>(null)
  const recargar = () => setVez(n => n + 1)

  useEffect(() => {
    let vivo = true
    fetch('/api/plataforma/aprendizaje', { cache: 'no-store' })
      .then(async r => {
        const d = await r.json().catch(() => ({}))
        if (!vivo) return
        if (!r.ok) { setError(d.error ?? 'No se pudo cargar'); return }
        setDatos(d); setAgendar(a => a || d.agendar || '')
      })
      .catch(() => { if (vivo) setError('No se pudo cargar') })
    return () => { vivo = false }
  }, [vez])

  const pedir = async (url: string, method: string, body?: object, ok?: string) => {
    setError(null); setAviso(null)
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setError(d.error ?? 'No se pudo'); return false }
    if (ok) setAviso(ok)
    recargar()
    return true
  }
  const agregar = async () => {
    if (await pedir('/api/plataforma/aprendizaje', 'POST', nuevo, `Video "${nuevo.titulo}" agregado al final de ${SERIES[nuevo.serie].nombre}.`)) { setNuevo({ url: '', titulo: '', descripcion: '', serie: nuevo.serie, duracion: '' }); setAgregando(false) }
  }
  const borrar = async (v: Video) => {
    if (!await confirm({ title: 'Borrar video', message: `Se borra "${v.titulo}" y el avance de todos en ese video.`, confirmText: 'Borrar' })) return
    pedir(`/api/plataforma/aprendizaje/${v.id}`, 'DELETE', undefined, 'Video borrado.')
  }

  if (!datos) return error ? <p className="text-sm text-problema-texto-suave">{error}</p> : <p className="text-sm text-texto-apagado">Cargando…</p>
  const activos = datos.videos.filter(v => v.activo).length
  const activosAuto = datos.videos.filter(v => v.activo && v.serie === 'automatizaciones').length
  const activosInv = datos.videos.filter(v => v.activo && v.serie === 'inventario').length
  const activosMe = datos.videos.filter(v => v.activo && v.serie === 'mercadoenvios').length
  // Dos trabajos distintos: vigilar a los clientes (lo de todos los días) y armar el curso.
  const deSerie = (v: Video) => datos.videos.filter(x => x.serie === v.serie)

  return (
    <div className="space-y-6">
      {error && <div className="bg-problema-fondo border border-problema-linea text-problema-texto px-4 py-2 rounded text-sm">{error}</div>}
      {aviso && <div className="bg-marca-fondo border border-marca-linea-media text-marca-texto-fuerte px-4 py-2 rounded text-sm" role="status"><Icono n="check" className="mr-1 h-3.5 w-3.5" />{aviso}</div>}

      {sub === 'videos' && <>
      {!agregando ? (
        <div className="flex justify-end">
          <button onClick={() => setAgregando(true)} className="btn-primary text-sm">+ Agregar video</button>
        </div>
      ) : (
      <section className="bg-tarjeta rounded-xl border border-linea shadow-sm p-4 space-y-3">
        <div>
          <h2 className="text-base font-semibold text-texto-fuerte">Agregar video</h2>
          <p className="text-sm text-texto-tenue">
            Súbelo a YouTube como <b>“No listado”</b> (no “Privado”: un video privado no se reproduce dentro de la web) y pega su link.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <input className={input} placeholder="Link de YouTube (https://youtu.be/…)" value={nuevo.url} onChange={e => setNuevo({ ...nuevo, url: e.target.value })} />
          <input className={input} placeholder="Título (ej. Conectar MercadoLibre)" value={nuevo.titulo} maxLength={120} onChange={e => setNuevo({ ...nuevo, titulo: e.target.value })} />
          <textarea className={`${input} sm:col-span-2 resize-none`} rows={2} maxLength={500} placeholder="Descripción corta (opcional)"
            value={nuevo.descripcion} onChange={e => setNuevo({ ...nuevo, descripcion: e.target.value })} />
          <select className={input} value={nuevo.serie} onChange={e => setNuevo({ ...nuevo, serie: e.target.value as Serie })}>
            {(Object.keys(SERIES) as Serie[]).map(k => <option key={k} value={k}>{SERIES[k].nombre} ({SERIES[k].quien})</option>)}
          </select>
          <input className={input} placeholder="Duración (ej. 6:12); vacía: se toma al reproducirlo" value={nuevo.duracion}
            onChange={e => setNuevo({ ...nuevo, duracion: e.target.value })} />
        </div>
        <div className="flex justify-end">
          <button onClick={() => setAgregando(false)} className="btn-secondary text-sm mr-2">Cancelar</button>
          <button onClick={agregar} disabled={!nuevo.url.trim() || !nuevo.titulo.trim()} className="btn-primary text-sm disabled:opacity-40">+ Agregar video</button>
        </div>
      </section>
      )}

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-texto-fuerte">Videos <span className="text-texto-apagado font-normal text-sm">({activos} visibles · en este orden se ven, cada serie con su propio orden)</span></h2>
        {datos.videos.length === 0 ? (
          <p className="text-sm text-texto-apagado bg-tarjeta rounded-xl border border-linea p-6 text-center">Todavía no hay videos. Mientras no haya, “Aprendizaje” muestra los primeros pasos.</p>
        ) : (
          <ol className="bg-tarjeta rounded-xl border border-linea shadow-sm divide-y divide-linea-suave">
            {datos.videos.map((v, i) => {
              const serie = deSerie(v), k = serie.indexOf(v)
              const cabecera = (i === 0 || datos.videos[i - 1].serie !== v.serie) && (
                <li key={`s-${v.serie}`} className="px-4 py-2 bg-suave text-xs font-semibold uppercase tracking-wide text-texto-tenue">
                  {SERIES[v.serie].nombre} <span className="normal-case font-normal tracking-normal text-texto-apagado">· la ven {SERIES[v.serie].quien}
                  {' · '}{reloj(serie.filter(x => x.activo).reduce((t, x) => t + (x.duracion_seg ?? 0), 0)) || '—'} en total</span>
                </li>
              )
              return [cabecera, editando?.id === v.id ? (
              <li key={v.id} className="px-4 py-3 space-y-2 bg-suave/60">
                <p className="text-xs font-medium text-texto-tenue">Editar video {k + 1} de {SERIES[v.serie].nombre}</p>
                <input className={input} placeholder="Título" maxLength={120} value={editando.titulo}
                  onChange={e => setEditando({ ...editando, titulo: e.target.value })} />
                <textarea className={input} rows={2} placeholder="Descripción (opcional)" maxLength={500} value={editando.descripcion}
                  onChange={e => setEditando({ ...editando, descripcion: e.target.value })} />
                <input className={input} placeholder="Link de YouTube" value={editando.url}
                  onChange={e => setEditando({ ...editando, url: e.target.value })} />
                <div className="grid gap-2 sm:grid-cols-2">
                  <select className={input} value={editando.serie} onChange={e => setEditando({ ...editando, serie: e.target.value as Serie })}>
                    {(Object.keys(SERIES) as Serie[]).map(x => <option key={x} value={x}>{SERIES[x].nombre} ({SERIES[x].quien})</option>)}
                  </select>
                  <input className={input} placeholder="Duración (ej. 6:12)" value={editando.duracion}
                    onChange={e => setEditando({ ...editando, duracion: e.target.value })} />
                </div>
                {editando.url.trim() !== `https://youtu.be/${v.youtube_id}` && (
                  <label className="flex items-start gap-2 rounded-lg border border-info-linea bg-info-fondo px-3 py-2 text-sm text-info-texto-fuerte">
                    <input type="checkbox" className="mt-0.5" checked={editando.nueva !== false}
                      onChange={e => setEditando({ ...editando, nueva: e.target.checked })} />
                    <span>Es una versión nueva: avisar a todos
                      <span className="block text-xs text-info-texto-medio/80">{editando.nueva !== false
                        ? 'Se reinicia el visto a todos (también a quien ya lo había terminado) y sale «Nuevo» durante 14 días.'
                        : 'Solo una corrección: quien ya lo terminó lo mantiene visto, al resto se le reinicia el avance y no sale «Nuevo».'}</span></span>
                  </label>
                )}
                <div className="flex gap-2">
                  <button disabled={editando.titulo.trim().length < 2 || !editando.url.trim()}
                    onClick={async () => {
                      const cambio: Record<string, unknown> = { titulo: editando.titulo, descripcion: editando.descripcion.trim() || null,
                        serie: editando.serie, duracion: editando.duracion }
                      if (editando.url.trim() !== `https://youtu.be/${v.youtube_id}`) { cambio.url = editando.url; cambio.version_nueva = editando.nueva !== false }
                      if (await pedir(`/api/plataforma/aprendizaje/${v.id}`, 'PUT', cambio, `Video "${editando.titulo.trim()}" guardado.`)) setEditando(null)
                    }}
                    className="btn-primary text-sm disabled:opacity-40">Guardar</button>
                  <button onClick={() => setEditando(null)} className="btn-secondary text-sm">Cancelar</button>
                </div>
              </li>
            ) : (
              <li key={v.id} className={`px-4 py-3 flex flex-wrap items-center gap-3 ${v.activo ? '' : 'opacity-50'}`}>
                <span className="w-6 text-center text-sm text-texto-apagado num">{k + 1}</span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`https://i.ytimg.com/vi/${v.youtube_id}/mqdefault.jpg`} alt="" className="w-24 aspect-video rounded object-cover bg-relleno" />
                <div className="flex-1 min-w-[12rem]">
                  <p className="text-sm font-medium text-texto-fuerte">{v.titulo}
                    {v.duracion_seg ? <span className="ml-2 text-xs font-normal text-texto-apagado num">{reloj(v.duracion_seg)}</span>
                      : <span className="ml-2 text-xs font-normal text-atencion-texto-suave">sin duración</span>}</p>
                  {v.descripcion && <p className="text-xs text-texto-tenue line-clamp-1">{v.descripcion}</p>}
                  <a href={`https://youtu.be/${v.youtube_id}`} target="_blank" rel="noreferrer" className="text-xs text-info-texto hover:underline">youtu.be/{v.youtube_id}</a>
                </div>
                <div className="flex items-center gap-1 text-sm">
                  <button onClick={() => pedir(`/api/plataforma/aprendizaje/${v.id}`, 'PUT', { mover: 'arriba' })} disabled={k === 0}
                    className="btn-ghost px-2 py-1 disabled:opacity-30" title="Subir">↑</button>
                  <button onClick={() => pedir(`/api/plataforma/aprendizaje/${v.id}`, 'PUT', { mover: 'abajo' })} disabled={k === serie.length - 1}
                    className="btn-ghost px-2 py-1 disabled:opacity-30" title="Bajar">↓</button>
                  <button onClick={() => setEditando({ id: v.id, titulo: v.titulo, descripcion: v.descripcion ?? '', url: `https://youtu.be/${v.youtube_id}`, serie: v.serie, duracion: reloj(v.duracion_seg) })}
                    className="btn-ghost px-2 py-1 text-xs">Editar</button>
                  <button onClick={() => pedir(`/api/plataforma/aprendizaje/${v.id}`, 'PUT', { activo: !v.activo })}
                    className="btn-ghost px-2 py-1 text-xs">{v.activo ? 'Ocultar' : 'Mostrar'}</button>
                  <button onClick={() => borrar(v)} className="btn-ghost px-2 py-1 text-xs !text-problema-texto-suave">Borrar</button>
                </div>
              </li>
            )]})}
          </ol>
        )}
      </section>

      <section className="bg-tarjeta rounded-xl border border-linea shadow-sm p-4 space-y-2">
        <h2 className="text-base font-semibold text-texto-fuerte">Al terminar el curso</h2>
        <p className="text-sm text-texto-tenue">Link del botón “Agendar mi configuración” (tu Telegram, ej. https://t.me/tuusuario).</p>
        <div className="flex gap-2">
          <input className={input} placeholder="https://t.me/…" value={agendar} onChange={e => setAgendar(e.target.value)} />
          <button onClick={() => pedir('/api/plataforma/aprendizaje', 'PUT', { agendar }, 'Link guardado.')} className="btn-secondary text-sm whitespace-nowrap">Guardar</button>
        </div>
      </section>

      </>}

      {sub === 'clientes' && <>
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-texto-fuerte">Avance en los cursos</h2>
        {datos.alumnos.length === 0 ? (
          <p className="text-sm text-texto-apagado bg-tarjeta rounded-xl border border-linea p-6 text-center">Todavía no hay usuarios de empresas clientes.</p>
        ) : (
          <div className="bg-tarjeta rounded-xl border border-linea shadow-sm overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-suave text-xs text-texto-tenue">
                <tr><th className="px-4 py-2 text-left">Usuario</th><th className="px-4 py-2 text-left">Empresa</th>
                  <th className="px-4 py-2 text-left">Automatiza</th>
                  {activosMe > 0 && <th className="px-4 py-2 text-left">MercadoEnvíos</th>}
                  {activosInv > 0 && <th className="px-4 py-2 text-left">Inventario</th>}<th className="px-4 py-2 text-left">Último video</th>
                  <th className="px-4 py-2 text-left">Último ingreso</th></tr>
              </thead>
              <tbody>
                {datos.alumnos.map(a => {
                  const p = activosAuto ? Math.min(100, Math.round(a.completados / activosAuto * 100)) : 0
                  return (
                    <tr key={a.id} className="border-t border-linea-suave">
                      <td className="px-4 py-2"><div className="font-medium">{a.en_linea && PUNTO_VERDE}{a.full_name ?? a.username}</div><div className="text-xs text-texto-apagado font-mono">{a.username}</div></td>
                      <td className="px-4 py-2 text-texto-suave">{a.empresas}</td>
                      <td className="px-4 py-2 min-w-[10rem]">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 rounded-full bg-relleno overflow-hidden"><div className={`h-full ${p === 100 ? 'bg-marca-vivo' : 'bg-info-solido-apagado'}`} style={{ width: `${p}%` }} /></div>
                          <span className="text-xs num text-texto-suave">{a.completados}/{activosAuto}</span>
                          {p === 100 && <span className="text-xs text-marca-texto font-medium"><Icono n="check" className="mr-0.5 h-3 w-3" />listo</span>}
                        </div>
                        {a.viendo && (
                          <div className="mt-0.5 text-[11px] text-info-texto">
                            viendo el {a.viendo.numero}º{a.viendo.serie !== 'automatizaciones' ? ` de ${SERIES[a.viendo.serie].nombre}` : ''}{a.viendo.pct != null ? ` (${a.viendo.pct}%)` : ''}
                          </div>
                        )}
                      </td>
                      {activosMe > 0 && (
                        <td className="px-4 py-2 text-xs num text-texto-suave">
                          {a.pagos_me ? `${a.completados_me ?? 0}/${activosMe}` : <span className="text-texto-apagado">no lo tiene</span>}
                        </td>
                      )}
                      {activosInv > 0 && (
                        <td className="px-4 py-2 text-xs num text-texto-suave">
                          {a.inventario ? `${a.completados_inv}/${activosInv}` : <span className="text-texto-apagado">no lo lleva</span>}
                        </td>
                      )}
                      <td className="px-4 py-2 text-xs text-texto-tenue">{a.ultima ? new Date(a.ultima).toLocaleString('es-VE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                      <td className="px-4 py-2 text-xs text-texto-tenue">{a.en_linea ? <span className="text-bien-texto font-medium">{PUNTO_VERDE}en línea</span> : a.ingreso ? new Date(a.ingreso).toLocaleString('es-VE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'nunca'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      </>}
    </div>
  )
}
