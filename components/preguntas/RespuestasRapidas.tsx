'use client'
import { useCallback, useEffect, useState } from 'react'
import { conDatosDeEjemplo } from '@/lib/variablesTexto'
import { AyudaVariables } from './AyudaVariables'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { problemasDelTexto, type Plantilla } from '@/lib/preguntasTexto'
import type { Propuesta } from '@/lib/propuestasRespuestas'
import { BotonEditar, BotonEliminar } from './BotonesEdicion'

// Preguntas → Configuración: las respuestas rápidas con su camino a automática (2026-10-11).
//   Con clic → Lista para automática (muchos usos sin cambios) → Automática (solo si el vendedor
//   la activa). Lista compacta (una línea por respuesta, "Editar" abre el detalle); las propuestas
//   de respuestas nuevas van como aviso de una línea. Lo aprendido de cada producto (envío gratis
//   sí/no) vive en su propia pestaña (LoAprendido).

interface EstadoPl {
  id: string; usos: number; sin_cambios: number; automaticas: number; estado: 'clic' | 'lista' | 'automatica'
  probadas: { temas: string; n: number; pct: number; activa: boolean }[]
  aprendidas: { palabra: string; veces: number; pct: number; at: string }[]
}
interface Hecho {
  item_id: string; envio_gratis: boolean | null; fuente: string | null; precio_ref: number | null
  titulo: string | null; imagen: string | null; link: string | null
}
interface Info {
  plantillas: EstadoPl[]; hechos: Hecho[]; propuestas: Propuesta[]; pausa: boolean; automaticasHoy: number
  recientes: { plantilla: string; titulo: string; palabra: string; veces: number }[]
  reglas: { lista_usos: number; lista_pct: number; umbral: number }
}

const nuevoId = () => `p_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const SEMAFORO = {
  clic:       { t: 'Con clic', c: 'bg-relleno text-texto-suave' },
  lista:      { t: 'Lista para automática', c: 'bg-bien-fondo text-bien-texto-medio ring-1 ring-inset ring-bien-linea' },
  automatica: { t: 'Automática', c: 'bg-info-solido text-sobre-color' },
} as const

function useInfo() {
  const [info, setInfo] = useState<Info | null>(null)
  const cargar = useCallback(() => {
    fetch('/api/preguntas/respuestas').then(r => (r.ok ? r.json() : null)).then(d => { if (d) setInfo(d) }).catch(() => {})
  }, [])
  useEffect(() => { cargar() }, [cargar])
  return [info, cargar] as const
}

export function RespuestasRapidas({ iniciales, onGuardado }: { iniciales: Plantilla[]; onGuardado: () => void }) {
  const confirm = useConfirm()
  const [lista, setLista] = useState<Plantilla[]>(iniciales)
  const [guardadas, setGuardadas] = useState(JSON.stringify(iniciales))
  const [guardando, setGuardando] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const [info, cargarInfo] = useInfo()
  const [editando, setEditando] = useState<Set<string>>(new Set())
  const [verAyuda, setVerAyuda] = useState(false)
  const [verPropuestas, setVerPropuestas] = useState(false)
  const num = (v: string) => v.trim() === '' ? null : Number(v.replace(',', '.'))
  const cambiar = (i: number, c: Partial<Plantilla>) => { setLista(l => l.map((p, j) => j === i ? { ...p, ...c } : p)); setMsg(null) }
  const alternar = (id: string) => setEditando(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const sinGuardar = JSON.stringify(lista) !== guardadas

  const guardarLista = async (nueva: Plantilla[]) => {
    const limpias = nueva.map(p => ({
      ...p, id: p.id || nuevoId(), titulo: p.titulo.trim(), texto: p.texto.trim(),
      palabras: (p.palabras ?? []).map(w => w.trim().toLowerCase()).filter(Boolean),
    })).filter(p => p.titulo && p.texto)
    const malas = limpias.filter(p => problemasDelTexto(conDatosDeEjemplo(p.texto)).length)
    if (malas.length) { setMsg({ ok: false, t: `"${malas[0].titulo}": ${problemasDelTexto(conDatosDeEjemplo(malas[0].texto)).join(', ')}` }); return false }
    setGuardando(true)
    const r = await fetch('/api/settings', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preguntas_plantillas: JSON.stringify(limpias) }),
    })
    setGuardando(false)
    if (!r.ok) { setMsg({ ok: false, t: 'No se pudo guardar' }); return false }
    setLista(limpias); setGuardadas(JSON.stringify(limpias)); setMsg({ ok: true, t: 'Guardadas' }); onGuardado(); cargarInfo()
    return true
  }

  const agregar = () => {
    const id = nuevoId()
    setLista(l => [...l, { id, titulo: '', texto: '', precio_desde: null, precio_hasta: null }])
    setEditando(s => new Set(s).add(id))
  }

  const ponerAuto = async (i: number, auto: boolean) => {
    const p = lista[i]
    if (auto) {
      const ok = await confirm({
        title: 'Activar respuesta automática',
        message: `"${p.titulo}" se publicará SOLA en MercadoLibre cada vez que el sistema la elija (solo en las preguntas donde quedó probada, y nunca prometiendo envío gratis en un producto sin confirmar).\n\nSale a tu nombre y no se puede editar después. Puedes desactivarla o pausar todas cuando quieras.`,
        confirmText: 'Activar',
      })
      if (!ok) return
    }
    await guardarLista(lista.map((x, j) => j === i ? { ...x, auto } : x))
  }

  const pausar = async (pausa: boolean) => {
    await fetch('/api/preguntas/respuestas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'pausa', pausa }) })
    cargarInfo()
  }

  const crearPropuesta = async (p: Propuesta) => {
    const id = nuevoId()
    if (await guardarLista([...lista, { id, titulo: p.titulo, texto: p.texto, palabras: p.palabras }])) {
      setEditando(s => new Set(s).add(id))
      setMsg({ ok: true, t: `Creada "${p.titulo}": quedó abierta arriba por si quieres ajustar el texto o las palabras.` })
    }
  }
  const descartar = async (p: Propuesta) => {
    await fetch('/api/preguntas/respuestas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'descartar', texto: p.texto }) })
    cargarInfo()
  }

  const quitarAprendida = async (plantilla: string, palabra: string) => {
    await fetch('/api/preguntas/respuestas', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'quitar_palabra', plantilla, palabra }) })
    cargarInfo()
  }

  const est = (p: Plantilla) => info?.plantillas.find(x => x.id === p.id)
  const hayAuto = lista.some(p => p.auto)
  const nProp = info?.propuestas.length ?? 0

  return (
    <div className="space-y-4">
      <section className="bg-tarjeta rounded-xl border border-linea shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-semibold text-texto-fuerte">Respuestas rápidas</h2>
            <p className="text-xs text-texto-tenue">
              Botones en cada pregunta; el sistema las sugiere ya escritas donde quedaron probadas.{' '}
              <button onClick={() => setVerAyuda(v => !v)} className="text-info-texto hover:underline">{verAyuda ? 'Ocultar' : '¿Cómo funciona?'}</button>
            </p>
          </div>
          <button onClick={agregar} className="btn-secondary text-sm whitespace-nowrap">+ Agregar</button>
        </div>

        {verAyuda && (
          <div className="rounded-lg bg-suave border border-linea px-3 py-2 text-xs text-texto-suave space-y-1">
            <p>• El sistema la <b>sugiere ya escrita</b> en las preguntas sencillas donde coincidió con tus respuestas anteriores (≥{info?.reglas.umbral ?? 80}% de acierto).</p>
            <p>• <span className={`rounded-full px-1.5 ${SEMAFORO.clic.c}`}>Con clic</span>: tú la revisas y la envías.
              {' '}<span className={`rounded-full px-1.5 ${SEMAFORO.lista.c}`}>Lista para automática</span>: la enviaste {info?.reglas.lista_usos ?? 30}+ veces y ≥{info?.reglas.lista_pct ?? 95}% sin cambios; puedes activarla.
              {' '}<span className={`rounded-full px-1.5 ${SEMAFORO.automatica.c}`}>Automática</span>: se publica sola (solo si tú la activaste).</p>
            <p>• Si una la corriges seguido, conviene partirla en dos respuestas más precisas.</p>
          </div>
        )}

        {hayAuto && info && (
          <div className={`rounded-lg px-3 py-2 text-sm flex flex-wrap items-center gap-3 ${info.pausa ? 'bg-atencion-fondo text-atencion-texto-fuerte border border-atencion-linea' : 'bg-info-fondo text-info-texto-fuerte border border-info-linea'}`}>
            <span className="flex-1">
              {info.pausa ? 'Respuestas automáticas en PAUSA: nada se publica solo.' : <>Respuestas automáticas activas · hoy se publicaron <b>{info.automaticasHoy}</b> solas.</>}
            </span>
            <button onClick={() => pausar(!info.pausa)} className="btn-secondary text-xs">{info.pausa ? 'Reanudar' : 'Pausar todas'}</button>
          </div>
        )}

        {/* Lo que aprendió esta semana de tus respuestas (lib/palabrasAprendidas.ts), con Deshacer. */}
        {info?.recientes?.length ? (
          <div className="rounded-lg bg-info-fondo border border-info-linea px-3 py-2 text-xs text-info-texto-fuerte space-y-1">
            {info.recientes.map(r => (
              <div key={r.plantilla + r.palabra} className="flex flex-wrap items-center gap-x-2">
                <span>Aprendí de tus respuestas: cuando preguntan con <b>«{r.palabra}»</b> eliges <b>{r.titulo}</b> ({r.veces} veces). Ahora te la sugiero.</span>
                <button onClick={() => quitarAprendida(r.plantilla, r.palabra)} className="text-info-texto underline hover:text-info-texto-fuerte">Deshacer</button>
              </div>
            ))}
          </div>
        ) : null}

        {lista.length === 0 && <p className="text-sm text-texto-apagado">Todavía no hay respuestas rápidas.</p>}
        <div className="divide-y divide-linea-suave border border-linea rounded-lg">
          {lista.map((p, i) => {
            const e = est(p)
            const sem = SEMAFORO[p.auto ? 'automatica' : e?.estado ?? 'clic']
            const pct = e && e.usos ? Math.round((100 * e.sin_cambios) / e.usos) : null
            const abierta = editando.has(p.id ?? String(i))
            return (
              <div key={p.id ?? i} className="p-3 space-y-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="text-sm font-medium text-texto-fuerte min-w-0">{p.titulo || <span className="text-texto-apagado">Nueva respuesta</span>}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${sem.c}`}>{sem.t}</span>
                  {e && e.usos > 0 && <span className="text-xs text-texto-tenue">{e.usos} usos · {pct}% sin cambios{e.automaticas ? ` · ${e.automaticas} automáticas` : ''}</span>}
                  <span className="ml-auto flex gap-2">
                    {p.auto
                      ? <button onClick={() => ponerAuto(i, false)} disabled={guardando} className="btn-secondary text-xs">Desactivar automática</button>
                      : e?.estado === 'lista' && <button onClick={() => ponerAuto(i, true)} disabled={guardando} className="btn-primary text-xs">Activar automática</button>}
                    <BotonEditar abierta={abierta} onClick={() => alternar(p.id ?? String(i))} />
                  </span>
                </div>

                {abierta && (
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <input value={p.titulo} onChange={ev => cambiar(i, { titulo: ev.target.value })} placeholder="Nombre corto (ej. Disponible + envío gratis)" maxLength={25}
                        className="flex-1 min-w-[14rem] border border-linea-control rounded-lg px-3 py-1.5 text-sm font-medium" />
                      <label className="text-xs text-texto-tenue flex items-center gap-1">desde $
                        <input value={p.precio_desde ?? ''} onChange={ev => cambiar(i, { precio_desde: num(ev.target.value) })} inputMode="decimal"
                          className="w-16 border border-linea-control rounded-lg px-2 py-1.5 text-sm" placeholder="—" />
                      </label>
                      <label className="text-xs text-texto-tenue flex items-center gap-1">menos de $
                        <input value={p.precio_hasta ?? ''} onChange={ev => cambiar(i, { precio_hasta: num(ev.target.value) })} inputMode="decimal"
                          className="w-16 border border-linea-control rounded-lg px-2 py-1.5 text-sm" placeholder="—" />
                      </label>
                    </div>
                    <textarea value={p.texto} onChange={ev => cambiar(i, { texto: ev.target.value })} rows={4} maxLength={2000}
                      placeholder="Texto de la respuesta" className="w-full border border-linea-control rounded-lg px-3 py-2 text-sm resize-y" />
                    <AyudaVariables conNombre={false} onAgregar={v => cambiar(i, { texto: `${p.texto}${p.texto && !p.texto.endsWith(' ') ? ' ' : ''}${v}` })} />
                    <Aprendizaje e={e} propias={p.palabras ?? []}
                      onQuitarPropia={w => cambiar(i, { palabras: (p.palabras ?? []).filter(x => x !== w) })}
                      onQuitarAprendida={w => p.id && quitarAprendida(p.id, w)} />
                    <div className="flex justify-end">
                      {/* Se guarda al momento: con el aviso ya quedó claro que no hay vuelta atrás. */}
                      <BotonEliminar nombre={p.titulo} onEliminar={() => {
                        const nueva = lista.filter((_, j) => j !== i)
                        if (p.titulo.trim() && p.texto.trim()) guardarLista(nueva); else setLista(nueva)
                      }} />
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
        {(sinGuardar || msg) && (
          <div className="flex items-center justify-end gap-3">
            {msg && <span className={`text-xs ${msg.ok ? 'text-bien-texto' : 'text-problema-texto-suave'}`}>{msg.t}</span>}
            {sinGuardar && <button onClick={() => guardarLista(lista)} disabled={guardando} className="btn-primary text-sm">{guardando ? 'Guardando…' : 'Guardar cambios'}</button>}
          </div>
        )}
      </section>

      {nProp > 0 && info && (
        <section className="bg-tarjeta rounded-xl border border-linea shadow-sm px-4 py-3 space-y-3">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="flex-1">💡 Tienes <b>{nProp}</b> {nProp === 1 ? 'respuesta que repites' : 'respuestas que repites'} seguido y podrías guardar como respuesta rápida.</span>
            <button onClick={() => setVerPropuestas(v => !v)} className="btn-secondary text-xs">{verPropuestas ? 'Ocultar' : 'Ver'}</button>
          </div>
          {verPropuestas && (
            <div className="space-y-2">
              {info.propuestas.map(p => (
                <div key={p.texto} className="border border-linea rounded-lg p-3 flex flex-wrap gap-3">
                  <div className="flex-1 min-w-[16rem] space-y-1">
                    <div className="text-sm"><b>{p.titulo}</b> <span className="text-xs text-texto-tenue">· la respondiste {p.veces} veces</span></div>
                    <p className="text-sm text-texto">&ldquo;{p.texto}&rdquo;</p>
                    {p.palabras.length > 0 && <p className="text-xs text-texto-tenue">Se activaría con: {p.palabras.join(', ')}</p>}
                  </div>
                  <div className="flex items-start gap-2">
                    <button onClick={() => descartar(p)} className="btn-ghost text-xs">Descartar</button>
                    <button onClick={() => crearPropuesta(p)} disabled={guardando} className="btn-primary text-xs">Crear</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}

/** Pestaña "Lo aprendido": envío gratis por producto (sistema). */
export function LoAprendido() {
  const [info, cargarInfo] = useInfo()
  return info ? <AprendidoProductos hechos={info.hechos} onCambio={cargarInfo} /> : <p className="text-sm text-texto-apagado">Cargando…</p>
}


/** Lo que el sistema aprendió de cada producto (envío gratis sí / no), corregible. */
function AprendidoProductos({ hechos, onCambio }: { hechos: Hecho[]; onCambio: () => void }) {
  const [filtro, setFiltro] = useState<'si' | 'no'>('no')
  const conEnvio = hechos.filter(h => h.envio_gratis === true), sinEnvio = hechos.filter(h => h.envio_gratis === false)
  const lista = filtro === 'si' ? conEnvio : sinEnvio
  const cambiar = async (item_id: string, envio_gratis: boolean | null) => {
    await fetch('/api/preguntas/respuestas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'hecho', item_id, envio_gratis }) })
    onCambio()
  }
  const FUENTE: Record<string, string> = { clic: 'lo confirmaste al enviar', respuesta: 'lo dijiste en una respuesta', manual: 'lo marcaste aquí' }
  return (
    <section className="bg-tarjeta rounded-xl border border-linea shadow-sm p-4 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-semibold text-texto-fuerte">Lo aprendido de cada producto</h2>
          <p className="text-xs text-texto-tenue max-w-2xl">
            El sistema aprende con tus respuestas qué publicaciones tienen envío gratis y cuáles no. En las que no tienen, nunca sugiere envío gratis.
            Si cambias el precio de un producto y ya no califica (o sí), corrígelo aquí.
          </p>
        </div>
        <div className="flex gap-1.5">
          {([['no', `Sin envío gratis (${sinEnvio.length})`], ['si', `Con envío gratis (${conEnvio.length})`]] as const).map(([k, t]) => (
            <button key={k} onClick={() => setFiltro(k)}
              className={`px-3 py-1 rounded-full text-xs border ${filtro === k ? 'bg-principal text-sobre-principal border-principal' : 'bg-tarjeta border-linea text-texto-suave'}`}>{t}</button>
          ))}
        </div>
      </div>
      {lista.length === 0 ? <p className="text-sm text-texto-apagado">Nada todavía.</p> : (
        <div className="divide-y divide-linea-suave">
          {lista.map(h => (
            <div key={h.item_id} className="flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-1.5 py-2">
              <div className="w-9 h-9 shrink-0 rounded-md border border-linea bg-tarjeta overflow-hidden flex items-center justify-center">
                {h.imagen
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={h.imagen} alt="" loading="lazy" className="w-full h-full object-contain" />
                  : <span className="text-texto-minimo text-xs">—</span>}
              </div>
              <div className="min-w-0 flex-1">
                {h.link
                  ? <a href={h.link} target="_blank" rel="noreferrer" className="text-sm text-texto truncate block hover:underline underline-offset-2">{h.titulo ?? h.item_id} <span className="text-texto-apagado">↗</span></a>
                  : <span className="text-sm text-texto truncate block">{h.titulo ?? h.item_id}</span>}
                <span className="text-xs text-texto-apagado">{FUENTE[h.fuente ?? ''] ?? ''}{h.precio_ref ? ` · precio entonces $${h.precio_ref}` : ''}</span>
              </div>
              {/* En celular los botones bajan a su propia línea (antes ensanchaban la página). */}
              <div className="flex w-full sm:w-auto justify-end gap-1.5 pl-12 sm:pl-0">
                <button onClick={() => cambiar(h.item_id, !h.envio_gratis)}
                  className="inline-flex h-7 items-center rounded-full border border-linea-control bg-tarjeta px-2.5 text-xs text-texto-medio hover:border-linea-intensa whitespace-nowrap">
                  {h.envio_gratis ? 'No tiene envío gratis' : 'Sí tiene envío gratis'}
                </button>
                <button onClick={() => cambiar(h.item_id, null)} title="Olvidar: se vuelve a confirmar con tu próximo clic"
                  className="inline-flex h-7 items-center rounded-full border border-linea bg-tarjeta px-2.5 text-xs text-texto-tenue hover:border-linea-fuerte hover:text-texto-medio">Olvidar</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

/** Qué aprendió el sistema de una respuesta rápida, en lenguaje simple (sin porcentajes): en qué
 *  preguntas la escribe sola y con qué palabras se activa. Las palabras se quitan con la ✕. */
function Aprendizaje({ e, propias, onQuitarPropia, onQuitarAprendida }: {
  e: EstadoPl | undefined; propias: string[]
  onQuitarPropia: (w: string) => void; onQuitarAprendida: (w: string) => void
}) {
  const sola = (e?.probadas ?? []).filter(x => x.activa && !x.temas.includes('sus palabras')).map(x => x.temas)
  const palabras = [
    ...propias.map(w => ({ w: w.trim(), aprendida: false, info: 'La agregaste tú' })),
    ...(e?.aprendidas ?? []).map(a => ({ w: a.palabra, aprendida: true, info: `Aprendida: en ${a.veces} preguntas con esta palabra elegiste esta respuesta` })),
  ].filter(x => x.w)
  return (
    <div className="space-y-1.5 text-xs text-texto-suave">
      <p>
        {sola.length
          ? <>Aparece sugerida (ya escrita) cuando preguntan por: <b className="font-medium text-texto">{sola.join(' · ')}</b>.</>
          : <span className="text-texto-apagado">Por ahora no aparece sugerida: la tienes como botón en cada pregunta, y se irá sugiriendo a medida que la uses.</span>}
      </p>
      {palabras.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-texto-tenue">También se sugiere si la pregunta dice:</span>
          {palabras.map(x => (
            <span key={x.w} title={x.info}
              className={`inline-flex items-center gap-1 rounded-full py-0.5 pl-2 pr-1 ring-1 ring-inset ${x.aprendida ? 'bg-info-fondo text-info-texto-medio ring-info-linea' : 'bg-relleno text-texto-medio ring-linea'}`}>
              {x.w}
              <button type="button" onClick={() => (x.aprendida ? onQuitarAprendida(x.w) : onQuitarPropia(x.w))}
                aria-label={`Quitar «${x.w}»`} title="Quitar esta palabra"
                className="inline-flex h-4 w-4 items-center justify-center rounded-full text-current opacity-60 hover:bg-tarjeta hover:text-problema-texto-suave hover:opacity-100">✕</button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
