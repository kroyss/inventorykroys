'use client'
import { useEffect, useState } from 'react'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { FrenosIA } from './FrenosIA'
import { nombreModo } from '@/components/ia/ResponderTodo'
import { CorregirIA } from '@/components/ia/CorregirIA'

// Mensajes → IA en prueba (mig 145, lib/mensajesIAPrueba.ts): lo que la IA habría respondido a cada mensaje nuevo
// (NO se mandó nada), lo que respondió el equipo, si habría salido sola, y Bien / Mal para medir.
type Caso = {
  id: string; pack_id: string; mensaje_at: string; comprador: string | null; estado: string; respuesta: string | null
  confianza: string | null; decision: 'sola' | 'revisar' | 'nada' | null; motivos: string[] | null; error: string | null
  enviada_at?: string | null; escape_at?: string | null; envio_error?: string | null; sin_seguro?: boolean
  marca: 'bien' | 'mal' | null; comprador_nombre: string | null; comprador_nick: string | null; productos: string | null
  cuenta: string | null; equipo: string | null
}
type Contra = { item_id: string; titulo: string; permalink: string | null; contradicciones: string; preguntas?: number }
type Resumen = { total: number; solas: number; revisar: number; nada: number; marcadas: number; bien: number; solasMarcadas: number; solasBien: number }

const fecha = (s: string) => new Date(s).toLocaleString('es-VE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)

// 10-11: encender, el modo y los frenos se cambian solo en Mi IA (onMiIA); sin Mi IA quedan aquí.
const CONTRA_A_LA_VISTA = 5

export default function MensajesIAPrueba({ onAbrir, onMiIA }: { onAbrir?: (pack: string) => void; onMiIA?: () => void }) {
  const confirm = useConfirm()
  const [d, setD] = useState<{ casos: Caso[]; contradicciones?: Contra[]; resumen: Resumen; auto?: boolean; todo?: boolean; puedeConfigurar?: boolean } | null>(null)
  const [cambiando, setCambiando] = useState(false)
  const cambiarAuto = async (auto: boolean) => {
    if (auto && !await confirm({ title: '¿Encender los mensajes automáticos?', message: 'Las respuestas que la IA da por seguras (confianza alta, sin reclamos, pagos ni datos personales) se mandarán solas al comprador.', confirmText: 'Encender' })) return
    setCambiando(true)
    const r = await fetch('/api/mensajes/ia-prueba', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ auto }) })
    const j = await r.json().catch(() => ({}))
    setCambiando(false)
    if (!r.ok) setError(j.error ?? 'No se pudo cambiar'); else cargar()
  }
  const [error, setError] = useState<string | null>(null)
  // 24-11 (el dueño): solo se marcan las que saldrían solas (es lo que decide si se enciende); las que quedan para el equipo
  // van en su propio filtro, sin Bien/Mal, para que no hagan ruido.
  const [filtro, setFiltro] = useState<'sola' | 'sin_marcar' | 'equipo'>('sola')
  // 22-11 (el dueño: «son demasiadas, muestra 5 y si doy clic sale la lista ahí mismo»): 5 a la vista; el resto se abre en el mismo recuadro, con su propia barra.
  const [todasContra, setTodasContra] = useState(false)
  const cargar = () => fetch('/api/mensajes/ia-prueba').then(async r => {
    const j = await r.json().catch(() => ({}))
    if (!r.ok) setError(j.error ?? 'No se pudo cargar'); else setD(j)
  })
  useEffect(() => { cargar() }, [])
  const marcar = async (c: Caso, marca: 'bien' | 'mal') => {
    const nueva = c.marca === marca ? null : marca
    setD(v => v && { ...v, casos: v.casos.map(x => x.id === c.id ? { ...x, marca: nueva } : x) })
    await fetch('/api/mensajes/ia-prueba', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: c.id, marca: nueva }) })
    cargar()
  }
  if (error) return <div className="rounded-xl border border-problema-linea bg-problema-fondo p-4 text-sm text-problema-texto">{error}</div>
  if (!d) return <p className="text-sm text-texto-tenue">Cargando…</p>
  const r = d.resumen
  const esSola = (c: Caso) => c.decision === 'sola'
  const deFiltro = (f: typeof filtro) => d.casos.filter(c => f === 'equipo' ? !esSola(c) : f === 'sin_marcar' ? esSola(c) && c.estado === 'listo' && !c.marca : esSola(c))
  const casos = deFiltro(filtro)
  return (
    <div className="space-y-4">
      <div className={`rounded-xl border p-4 text-sm flex flex-wrap items-center justify-between gap-3 ${d.auto ? 'border-listo-linea bg-listo-fondo text-listo-texto-fuerte' : 'border-info-linea bg-info-fondo text-info-texto-fuerte'}`}>
        <div className="space-y-1 min-w-0 flex-1">
          <p className="font-medium">{d.auto ? `Mensajes automáticos: encendido · ${nombreModo(!!d.todo)}` : 'Mensajes automáticos: apagado (solo prueba, no manda nada)'}</p>
          <p className="text-xs">{d.auto
            ? 'Las respuestas que la IA da por seguras se mandan solas unos 2 minutos después del último mensaje del comprador. Las demás quedan escritas en la conversación para que las revise una persona. Reclamos, pagos, datos personales y montos siempre van a una persona.'
            : 'A cada mensaje nuevo de un comprador la IA le deja escrita la respuesta en la conversación (la encuentras al abrirla) y anota si habría salido sola. Marca Bien o Mal las que saldrían solas: Bien si podía salir sola así, Mal si estaba mal o el caso necesitaba a una persona. Eso dice si se puede encender.'}</p>
        </div>
        {d.puedeConfigurar && onMiIA && <button type="button" onClick={onMiIA}
          className="shrink-0 rounded-lg border border-linea-control bg-tarjeta px-3 py-1.5 text-sm text-texto hover:bg-suave">Cambiar en Mi IA</button>}
        {d.puedeConfigurar && !onMiIA && (
          <button type="button" disabled={cambiando} onClick={() => cambiarAuto(!d.auto)}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-50 ${d.auto ? 'border border-listo-linea-media bg-tarjeta text-listo-texto-medio hover:bg-listo-fondo-fuerte' : 'bg-principal text-sobre-principal hover:bg-principal-fuerte'}`}>
            {cambiando ? '…' : d.auto ? 'Apagar automático' : 'Encender automático'}
          </button>
        )}
      </div>
      {d.puedeConfigurar && !onMiIA && <FrenosIA mensajes />}
      {/* 22-11 (el dueño): se mide desde la subida de Mensajes v2 (lib/mensajesIAPrueba.ts, PRUEBA_MENSAJES_DESDE). */}
      <p className="text-xs text-texto-tenue">Medición desde la versión actual de la IA (21-11, 19:19). Lo anterior ya no cuenta aquí.</p>
      <div className="grid gap-2 grid-cols-2 md:grid-cols-4">
        {[
          ['Mensajes', `${r.total}`, ''],
          ['Saldrían solas', `${r.solas}`, `${pct(r.solas, r.total)}%`],
          ['A revisión', `${r.revisar}`, r.nada ? `${r.nada} sin respuesta necesaria` : ''],
          ['Solas marcadas bien', r.solasMarcadas ? `${r.solasBien} de ${r.solasMarcadas}` : '—', r.solasMarcadas ? `${pct(r.solasBien, r.solasMarcadas)}%` : 'marca las que saldrían solas'],
        ].map(([t, v, s]) => (
          <div key={t} className="rounded-xl border border-linea bg-tarjeta px-4 py-3">
            <p className="text-xs text-texto-tenue">{t}</p>
            <p className="text-lg font-semibold text-texto-fuerte num">{v}</p>
            {s && <p className="text-xs text-texto-tenue">{s}</p>}
          </div>
        ))}
      </div>
      {!!d.contradicciones?.length && (
        <div className="rounded-xl border border-atencion-linea bg-atencion-fondo p-4 text-sm text-atencion-texto-fuerte space-y-2">
          <p className="font-medium">Publicaciones que se contradicen ({d.contradicciones.length})</p>
          <p className="text-xs">Al leer las fotos, la ficha y la descripción, la IA encontró datos que no coinciden; mientras tanto no responde sola sobre eso. Primero las que más preguntas reciben. En cada una puedes decirle el dato correcto, marcar que no es problema o, si ya la corregiste en MercadoLibre, que la vuelva a leer.</p>
          <ul className={`space-y-2 ${todasContra ? 'max-h-[60vh] overflow-y-auto overscroll-contain pr-1' : ''}`}>
            {(todasContra ? d.contradicciones : d.contradicciones.slice(0, CONTRA_A_LA_VISTA)).map(x => <FilaContra key={x.item_id} x={x} onListo={() => setD(v => v && { ...v, contradicciones: v.contradicciones?.filter(c => c.item_id !== x.item_id) })} />)}
          </ul>
          {d.contradicciones.length > CONTRA_A_LA_VISTA && (
            <button type="button" onClick={() => setTodasContra(v => !v)} aria-expanded={todasContra}
              className="text-xs font-medium text-atencion-texto-fuerte underline underline-offset-2 hover:text-atencion-texto-intenso">
              {todasContra ? 'Ver solo las primeras 5 ▴' : `Ver las ${d.contradicciones.length} ▾`}</button>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {([['sola', 'Saldrían solas'], ['sin_marcar', 'Solas sin marcar'], ['equipo', 'Para el equipo']] as const).map(([k, t]) => (
          <button key={k} type="button" onClick={() => setFiltro(k)}
            title={k === 'equipo' ? 'Las que la IA dejó para una persona: no se marcan (no salen solas)' : undefined}
            className={`px-3 py-1.5 rounded-full text-sm border ${filtro === k ? 'bg-principal text-sobre-principal border-principal' : 'bg-tarjeta border-linea-control text-texto-medio'}`}>{t} · {deFiltro(k).length}</button>
        ))}
      </div>
      {!casos.length && <p className="text-sm text-texto-tenue">Todavía no hay mensajes en esta vista. Se llenan solos a medida que escriben los compradores.</p>}
      <div className="grid gap-3 xl:grid-cols-2">
        {casos.map(c => (
          <div key={c.id} className="rounded-xl border border-linea bg-tarjeta p-4 space-y-2 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-texto-tenue">
              <span>{c.cuenta} · {c.comprador_nombre || c.comprador_nick || 'Comprador'} · {fecha(c.mensaje_at)}</span>
              {onAbrir && <button type="button" onClick={() => onAbrir(c.pack_id)} className="text-info-texto">Abrir conversación</button>}
            </div>
            {c.productos && <p className="text-xs text-texto-tenue truncate">{c.productos}</p>}
            <p className="whitespace-pre-wrap font-medium text-texto-fuerte">{c.comprador || '—'}</p>
            {c.estado === 'procesando' ? <p className="text-xs text-texto-tenue">La IA está escribiendo…</p>
              : c.estado === 'error' ? <p className="text-xs text-problema-texto">Error de la IA: {c.error}</p> : <>
              <div className="grid gap-2 md:grid-cols-2">
                <div className="rounded-lg bg-suave p-2"><p className="text-xs text-texto-apagado">Tu equipo</p><p className="whitespace-pre-wrap text-texto-medio [overflow-wrap:anywhere]">{c.equipo || 'Todavía sin responder'}</p></div>
                <div className="rounded-lg bg-info-fondo p-2"><p className="text-xs text-info-texto">IA</p><p className="whitespace-pre-wrap text-texto-fuerte">{c.respuesta || (c.decision === 'nada' ? 'No hace falta responder' : '—')}</p></div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`text-xs px-2 py-0.5 rounded-full ${c.decision === 'sola' ? 'bg-listo-fondo text-listo-texto-medio' : c.decision === 'nada' ? 'bg-relleno text-texto-suave' : 'bg-atencion-fondo text-atencion-texto-medio'}`}>
                  {c.decision === 'sola' ? (c.enviada_at ? (c.sin_seguro ? `✓ Enviada en Modo Total · en Modo Seguro la habría frenado: ${(c.motivos ?? []).join(' · ')}` : '✓ Enviada sola') : c.envio_error ? `No se pudo enviar: ${c.envio_error}` : 'Saldría sola') : c.decision === 'nada' ? 'No respondería' : `A revisión: ${(c.motivos ?? []).join(' · ')}${c.escape_at ? ' · se mandó la frase de escape' : ''}`}</span>
                {esSola(c) && <div className="flex gap-1">
                  {(['bien', 'mal'] as const).map(m => (
                    <button key={m} type="button" onClick={() => marcar(c, m)}
                      className={`px-3 py-1 rounded-full text-xs border ${c.marca === m ? (m === 'bien' ? 'bg-listo-solido-fuerte text-sobre-color border-listo-solido-fuerte' : 'bg-problema-solido text-sobre-color border-problema-solido') : 'bg-tarjeta border-linea-control text-texto-medio'}`}>
                      {m === 'bien' ? 'Bien' : 'Mal'}</button>
                  ))}
                </div>}
              </div>
              {c.enviada_at && c.respuesta && <CorregirIA tipo="mensajes" texto={c.comprador || ''} ia={c.respuesta} />}
            </>}
          </div>
        ))}
      </div>
    </div>
  )
}

/** Una publicación que se contradice, con sus tres salidas. */
function FilaContra({ x, onListo }: { x: Contra; onListo: () => void }) {
  const [texto, setTexto] = useState(x.contradicciones)
  const [escribiendo, setEscribiendo] = useState(false)
  const [dato, setDato] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const mandar = async (cuerpo: Record<string, string>) => {
    setOcupado(true); setAviso(null)
    const r = await fetch('/api/mensajes/ia-prueba/contradiccion', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_id: x.item_id, ...cuerpo }) })
    const j = await r.json().catch(() => ({}))
    setOcupado(false)
    if (!r.ok) { setAviso(j.error ?? 'No se pudo'); return }
    if (j.contradicciones) {
      setTexto(j.contradicciones)
      setAviso(cuerpo.accion === 'releer' ? 'La volví a leer y todavía no coincide. Revisa lo que dice arriba.' : null)
    } else onListo()
  }
  return (
    <li className="rounded-lg border border-atencion-linea bg-tarjeta/70 p-2.5 text-xs space-y-1.5">
      <div>
        {x.permalink ? <a href={x.permalink} target="_blank" rel="noreferrer" className="font-medium underline">{x.titulo}</a> : <span className="font-medium">{x.titulo}</span>}
        {!!x.preguntas && <span className="text-atencion-texto"> · {x.preguntas} preguntas en 90 días</span>}
      </div>
      <p className="text-atencion-texto-medio whitespace-pre-wrap">{texto}</p>
      {escribiendo ? (
        <div className="flex flex-wrap gap-2">
          <input autoFocus value={dato} onChange={e => setDato(e.target.value)} maxLength={500}
            placeholder="Ej.: Mide 30 cm de largo · Las pilas no vienen incluidas"
            className="min-w-0 flex-1 rounded-lg border border-linea-control bg-tarjeta px-2 py-1.5 text-xs text-texto-fuerte" />
          <button type="button" disabled={ocupado || dato.trim().length < 3} onClick={() => mandar({ accion: 'dato', texto: dato.trim() })}
            className="rounded-lg bg-principal px-3 py-1.5 text-xs font-medium text-sobre-principal disabled:opacity-50">Guardar</button>
          <button type="button" onClick={() => setEscribiendo(false)} className="rounded-lg px-2 py-1.5 text-xs text-texto-suave">Cancelar</button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={ocupado} onClick={() => setEscribiendo(true)}
            className="rounded-lg border border-linea-control bg-tarjeta px-2.5 py-1 text-xs text-texto">El dato correcto es…</button>
          <button type="button" disabled={ocupado} onClick={() => mandar({ accion: 'ignorar' })}
            className="rounded-lg border border-linea-control bg-tarjeta px-2.5 py-1 text-xs text-texto">No es problema</button>
          <button type="button" disabled={ocupado} onClick={() => mandar({ accion: 'releer' })}
            className="rounded-lg border border-linea-control bg-tarjeta px-2.5 py-1 text-xs text-texto">{ocupado ? 'Leyendo…' : 'Ya lo corregí en ML'}</button>
        </div>
      )}
      {aviso && <p className="text-problema-texto">{aviso}</p>}
    </li>
  )
}
