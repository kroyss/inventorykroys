'use client'
import { useCallback, useEffect, useState } from 'react'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { Cargando } from '@/components/ui'
import { FrenosIA } from './FrenosIA'
import { ResponderTodo, nombreModo } from '@/components/ia/ResponderTodo'
import { CorregirIA } from '@/components/ia/CorregirIA'

// Preguntas → Configuración → IA en prueba (01-11-2026, lib/iaAutomatica.ts).
// Modo prueba: la IA decide qué habría salido solo, sin publicar; el vendedor marca cada una bien o mal y ve el % de
// acierto antes de activarla de verdad.

type Modo = 'apagado' | 'sombra' | 'real'
interface Eco {
  via?: 'plantilla' | 'ia'; decision?: 'sola' | 'revisar'; motivos?: string[]; respuesta?: string; modelo?: string
  costo?: number; entrada?: number; salida?: number; marca?: 'bien' | 'mal' | null; error?: string; heredada?: boolean
}
interface Decision {
  modo: Modo; decision: 'sola' | 'revisar'; motivos: string[]; respuesta?: string; confianza?: string
  publicada?: boolean; escape?: boolean; sinSeguro?: boolean; error?: string; marca?: 'bien' | 'mal' | null; costo?: number
  entrada?: number; salida?: number; eco?: Eco; eco55?: Eco
}
interface ResumenEco {
  comparadas: number; errores: number; costoReal: number; costoEco: number; tokensReal: number; tokensEco: number
  conTokens: number; tokensEcoTodas: number
  solasReal: number; solasEco: number; sinIA: number; ambasSolas: number; marcadas: number; bien: number
}
interface Lado55 { costo: number; tokens: number; solas: number; marcadas: number; bien: number }
interface Resumen55 { comparadas: number; errores: number; costoReal: number; h45: Lado55; h55: Lado55; sinMarcar: number }
interface Fila { id: string; texto: string; item_id?: string | null; item_titulo: string | null; item_permalink: string | null; fecha: string; estado: string; respuesta: string | null; ia_auto: Decision }
interface Info {
  modo: Modo; desde: string | null; todo?: boolean
  faltanMiIA?: string[]
  cupo: { usados: number; limite: number | null; quedan: number | null; agotado: boolean }
  resumen: { procesadas: number; solas: number; revisar: number; marcadas: number; bien: number; costo: number
    frenadas?: { marcadas: number; podian: number; porMotivo: { motivo: string; marcadas: number; podian: number }[] } }
  economica: ResumenEco
  haiku55: Resumen55
  preguntas: Fila[]
}

const MODOS: { v: Modo; t: string; d: string }[] = [
  { v: 'apagado', t: 'Apagada', d: 'La IA solo responde cuando tocas «Proponer con IA».' },
  { v: 'real', t: 'Activa', d: 'Las de confianza alta que pasan todas las revisiones se publican solas. El resto te queda con la respuesta ya escrita.' },
]

const usd = (n: number, d = 2) => `$${n.toFixed(d)}`
const miles = (n: number) => Math.round(n).toLocaleString('de-DE')
const hora = (f: string) => new Date(`${f}Z`).toLocaleString('es-VE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

// 10-11 (el dueño): encender, el modo y los frenos se cambian solo en Mi IA (onMiIA). Sin Mi IA quedan aquí.
export function IaAutomatica({ interno = false, onMiIA }: { interno?: boolean; onMiIA?: () => void }) {
  const confirm = useConfirm()
  const [info, setInfo] = useState<Info | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ver, setVer] = useState<'sola' | 'revisar' | 'eco' | 'h55'>('sola')
  const [todo, setTodo] = useState(false)
  const cargar = useCallback(() => {
    fetch(`/api/preguntas/ia-auto${todo ? '?todo=1' : ''}`).then(async r => {
      const d = await r.json().catch(() => null)
      if (r.ok) setInfo(d); else setError(d?.error ?? 'No se pudo cargar')
    }).catch(() => setError('No se pudo cargar'))
  }, [todo])
  useEffect(() => { cargar() }, [cargar])

  const post = async (body: object) => {
    const r = await fetch('/api/preguntas/ia-auto', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    if (!r.ok) setError((await r.json().catch(() => null))?.error ?? 'No se pudo guardar')
    cargar()
  }
  const cambiarModo = async (modo: Modo) => {
    if (modo === 'real' && !(await confirm({
      title: 'Activar respuesta automática con IA',
      message: 'La IA responde en tu nombre: las preguntas en que está segura se publican SOLAS en MercadoLibre.\n\nLo delicado siempre pasa a una persona: cuando dice que no hay, datos que no están en la publicación o en Mi IA, medios de pago y los temas que marcaste en «Siempre una persona». Esas quedan escritas para que tu equipo las revise.\n\nCada pregunta que la IA procesa usa 1 crédito. La apagas cuando quieras.',
      confirmText: 'Acepto, activar',
    }))) return
    post({ accion: 'modo', modo })
  }
  const marcar = (id: string, marca: 'bien' | 'mal' | null) => {
    setInfo(i => i && { ...i, preguntas: i.preguntas.map(p => p.id === id ? { ...p, ia_auto: { ...p.ia_auto, marca } } : p) })
    post({ accion: 'marcar', id, marca })
  }
  const marcarEco = (id: string, marca: 'bien' | 'mal' | null, campo: 'eco' | 'eco55' = 'eco') => {
    setInfo(i => i && { ...i, preguntas: i.preguntas.map(p => p.id === id && p.ia_auto[campo] ? { ...p, ia_auto: { ...p.ia_auto, [campo]: { ...p.ia_auto[campo], marca, heredada: false } } } : p) })
    post({ accion: 'marcar_eco', id, marca, campo })
  }

  if (error && !info) return <p className="text-sm text-problema-texto-suave">{error}</p>
  if (!info) return <Cargando />
  const r = info.resumen
  const filas = ver === 'eco' || ver === 'h55' ? [] : info.preguntas.filter(p => p.ia_auto.decision === ver)
  const conEco = info.preguntas.filter(p => p.ia_auto.eco?.decision)
  const pct = r.marcadas ? Math.round((100 * r.bien) / r.marcadas) : null
  // Las que pasó a una persona, marcadas (se calcula aquí para que cambie al marcar).
  const frM = info.preguntas.filter(p => p.ia_auto.decision === 'revisar' && p.ia_auto.marca)
  const porMot = new Map<string, { marcadas: number; podian: number }>()
  for (const p of frM) for (const k of new Set((p.ia_auto.motivos ?? []).map(m => String(m).split(':')[0].trim()).filter(Boolean))) {
    const v = porMot.get(k) ?? { marcadas: 0, podian: 0 }; v.marcadas++; if (p.ia_auto.marca === 'bien') v.podian++; porMot.set(k, v)
  }
  const frenadas = { marcadas: frM.length, podian: frM.filter(p => p.ia_auto.marca === 'bien').length,
    porMotivo: [...porMot.entries()].map(([motivo, v]) => ({ motivo, ...v })).sort((a, b) => b.marcadas - a.marcadas).slice(0, 8) }

  return (
    <div className="space-y-4">
      <section className="bg-tarjeta rounded-xl border border-linea shadow-sm p-4 space-y-3">
        <div>
          <h2 className="font-semibold text-texto-fuerte">IA en prueba</h2>
          <p className="text-xs text-texto-tenue">
            Solo salen solas las respuestas en que la IA está segura y que pasan todas las revisiones. Las demás te quedan escritas para revisar y enviar.
          </p>
        </div>
        {onMiIA && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-linea bg-suave px-3 py-2">
          <p className="text-sm text-texto">{info.modo === 'real' ? <>Encendida · <b>{nombreModo(!!info.todo)}</b></> : <>Apagada</>}</p>
          <button type="button" onClick={onMiIA} className="px-3 py-1.5 rounded-lg border border-linea-control bg-tarjeta text-sm text-texto hover:bg-suave">
            {info.modo === 'real' ? 'Cambiar en Mi IA' : 'Encender en Mi IA'}</button>
        </div>}
        {!onMiIA && <div className="grid gap-2 sm:grid-cols-2">
          {MODOS.map(m => {
            const bloqueada = m.v === 'real' && info.modo !== 'real' && !!info.faltanMiIA?.length
            return (
            <button key={m.v} disabled={bloqueada} onClick={() => m.v !== info.modo && cambiarModo(m.v)}
              className={`text-left rounded-lg border px-3 py-2 disabled:opacity-50 disabled:cursor-not-allowed ${info.modo === m.v ? 'border-principal bg-principal text-sobre-principal' : 'border-linea hover:border-linea-control'}`}>
              <div className="text-sm font-semibold">{m.t}</div>
              <div className={`text-xs ${info.modo === m.v ? 'text-texto-minimo' : 'text-texto-tenue'}`}>{m.d}</div>
            </button>
          )})}
        </div>}
        {!onMiIA && info.modo === 'real' && <ResponderTodo tipo="preguntas" todo={!!info.todo} onCambio={cargar} />}
        {!onMiIA && info.modo !== 'real' && !!info.faltanMiIA?.length && (
          <p className="text-xs text-atencion-texto-fuerte rounded-lg bg-atencion-fondo border border-atencion-linea px-3 py-2">
            Para activarla, primero completa <b>Mi IA</b> (pestaña de al lado). Te {info.faltanMiIA.length === 1 ? 'falta 1 tema' : `faltan ${info.faltanMiIA.length} temas`}: <b>{info.faltanMiIA.join(', ')}</b>.
          </p>
        )}
        {!onMiIA && !interno && info.modo !== 'real' && !info.faltanMiIA?.length && <p className="text-xs text-info-texto-medio rounded-lg bg-info-fondo px-3 py-2">Antes de activarla, si quieres, pruébala gratis con 10 preguntas reales en <b>Mi IA</b> (abajo de los temas).</p>}
        <p className="text-xs text-texto-tenue">
          Cada pregunta que procesa usa 1 crédito de IA.
          {info.cupo.limite !== null ? <> Te quedan <b>{info.cupo.quedan}</b> de {info.cupo.limite}{info.cupo.agotado ? ' (sin créditos: no procesa hasta recargar)' : ''}.</> : ' Sin límite de créditos.'}
          {info.desde && <> Procesa las preguntas que llegan desde el {hora(info.desde.slice(0, 19))}.</>}
        </p>
        {error && <p className="text-xs text-problema-texto-suave">{error}</p>}
      </section>

      {!onMiIA && <FrenosIA preguntas />}

      <section className="bg-tarjeta rounded-xl border border-linea shadow-sm p-4 space-y-3">
        {interno && <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-texto-tenue">Medir:</span>
          {([[false, 'Desde el cambio a Haiku 5.5 (06-11)'], [true, 'Todo el historial']] as const).map(([v, t]) => (
            <button key={t} onClick={() => setTodo(v)}
              className={`px-2.5 py-1 rounded-full border ${todo === v ? 'bg-info-solido-fuerte text-sobre-color border-info-solido-fuerte' : 'bg-tarjeta border-linea text-texto-suave'}`}>{t}</button>
          ))}
        </div>}
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
          <span><b>{r.procesadas}</b> procesadas</span>
          <span className="text-bien-texto"><b>{r.solas}</b> {info.modo === 'real' ? 'salieron' : 'habrían salido'} solas</span>
          <span className="text-atencion-texto"><b>{r.revisar}</b> pasó a una persona</span>
          {interno && <span>Marcadas: <b>{r.marcadas}</b>{pct !== null && <> · <b className={pct >= 95 ? 'text-bien-texto' : 'text-atencion-texto'}>{pct}% bien</b></>}</span>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {/* 08-11 (el dueño): fuera las pestañas «Versión económica» y «Haiku 4.5 vs 5.5»: Haiku 5.5 ya escribe todas
              (ver lib/preguntas.ts) y las comparaciones se apagaron. Sus componentes quedan abajo como historial. */}
          {([['sola', `${info.modo === 'real' ? 'Salieron' : 'Habrían salido'} solas (${r.solas})`], ['revisar', `Las pasó a una persona (${r.revisar})`]] as const).map(([k, t]) => (
            <button key={k} onClick={() => setVer(k)}
              className={`px-3 py-1.5 rounded-full text-sm border ${ver === k ? 'bg-principal text-sobre-principal border-principal' : 'bg-tarjeta border-linea text-texto-suave'}`}>{t}</button>
          ))}
        </div>
        {ver === 'sola' && interno && <p className="text-xs text-texto-tenue">Marca cada una: ¿la habrías publicado tal cual? Con 95% de «bien» conviene activarla.</p>}
        {ver === 'revisar' && <div className="space-y-2">
          <p className="text-xs text-texto-tenue">Estas <b>no salieron solas</b> por el motivo que dice cada una; ya se respondieron en «Sin responder». Aquí no hay nada pendiente: si quieres, marca si la IA <b>podía haberla mandado</b> o si estuvo <b>bien frenada</b>. Con eso vemos qué reglas frenan de más para dejar salir más solas.</p>
          {interno && frenadas.marcadas > 0 && <div className="rounded-lg border border-linea bg-suave px-3 py-2 text-xs text-texto-medio space-y-1">
            <p>Marcadas <b>{frenadas.marcadas}</b>: <b className={frenadas.podian / frenadas.marcadas >= 0.5 ? 'text-atencion-texto' : 'text-bien-texto'}>{Math.round((100 * frenadas.podian) / frenadas.marcadas)}% podían salir solas</b>.</p>
            <ul className="space-y-0.5">{frenadas.porMotivo.map(m => <li key={m.motivo}>{m.motivo}: {m.podian} de {m.marcadas} podían salir solas</li>)}</ul>
          </div>}
        </div>}
        {ver === 'eco' && <ComparacionEco e={info.economica} filas={conEco} marcar={marcarEco} />}
        {ver === 'h55' && <Comparacion55 e={info.haiku55} filas={info.preguntas.filter(p => p.ia_auto.eco?.decision && p.ia_auto.eco55?.decision)}
          marcar={(id, m) => marcarEco(id, m, 'eco55')} />}
        {ver !== 'eco' && ver !== 'h55' && !filas.length && <p className="text-sm text-texto-tenue">Todavía no hay preguntas aquí.</p>}
        <ul className="divide-y divide-linea-suave">
          {filas.map(p => (
            <li key={p.id} className="py-3 space-y-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm text-texto-fuerte"><span className="text-texto-apagado text-xs mr-1.5">{hora(p.fecha)}</span>{p.texto}</p>
                {p.item_titulo && (p.item_permalink
                  ? <a href={p.item_permalink} target="_blank" rel="noreferrer" className="text-xs text-info-texto hover:underline truncate max-w-xs">{p.item_titulo}</a>
                  : <span className="text-xs text-texto-tenue truncate max-w-xs">{p.item_titulo}</span>)}
              </div>
              <p className="text-sm rounded-lg bg-info-fondo px-3 py-2 text-info-texto-intenso"><span className="text-xs font-semibold text-info-texto mr-1.5">IA</span>{p.ia_auto.respuesta || '(sin respuesta)'}</p>
              {p.ia_auto.decision === 'revisar' && p.ia_auto.motivos?.length > 0 && <p className="text-xs text-atencion-texto">Por qué no sale sola: {p.ia_auto.motivos.join(' · ')}</p>}
              {p.ia_auto.sinSeguro && <p className="text-xs text-atencion-texto-medio"><b>Salió en Modo Total.</b> En Modo Seguro la habría frenado: {(p.ia_auto.motivos ?? []).join(' · ')}</p>}
              {p.ia_auto.publicada && <p className="text-xs text-bien-texto">Publicada sola en MercadoLibre.</p>}
              {p.ia_auto.escape && <p className="text-xs text-info-texto">Se respondió con la frase de escape.</p>}
              {p.ia_auto.error && <p className="text-xs text-problema-texto-suave">{p.ia_auto.error}</p>}
              {p.respuesta && p.respuesta.trim() !== (p.ia_auto.respuesta ?? '').trim() && (
                <p className="text-sm rounded-lg bg-suave px-3 py-2 text-texto-medio"><span className="text-xs font-semibold text-texto-tenue mr-1.5">Publicada</span>{p.respuesta}</p>)}
              {!p.respuesta && p.estado === 'UNANSWERED' && <p className="text-xs text-texto-apagado">Todavía sin responder.</p>}
              {p.ia_auto.publicada && p.ia_auto.respuesta && <CorregirIA tipo="preguntas" itemId={p.item_id} producto={p.item_titulo} texto={p.texto} ia={p.ia_auto.respuesta} />}
              {interno && p.ia_auto.decision === 'revisar' && p.ia_auto.respuesta && (
                <div className="flex gap-1.5">
                  {([['bien', '✓ Podía salir sola'], ['mal', 'Bien frenada']] as const).map(([m, t]) => (
                    <button key={m} onClick={() => marcar(p.id, p.ia_auto.marca === m ? null : m)}
                      className={`px-2.5 py-1 rounded-md text-xs border ${p.ia_auto.marca === m
                        ? m === 'bien' ? 'bg-bien-solido text-sobre-color border-bien-solido' : 'bg-principal-hover text-sobre-principal border-principal-hover'
                        : 'border-linea text-texto-suave hover:border-linea-control'}`}>{t}</button>
                  ))}
                </div>
              )}
              {interno && p.ia_auto.decision === 'sola' && (
                <div className="flex gap-1.5">
                  {(['bien', 'mal'] as const).map(m => (
                    <button key={m} onClick={() => marcar(p.id, p.ia_auto.marca === m ? null : m)}
                      className={`px-2.5 py-1 rounded-md text-xs border ${p.ia_auto.marca === m
                        ? m === 'bien' ? 'bg-bien-solido text-sobre-color border-bien-solido' : 'bg-problema-solido text-sobre-color border-problema-solido'
                        : 'border-linea text-texto-suave hover:border-linea-control'}`}>
                      {m === 'bien' ? '✓ Bien' : '✗ Mal'}
                    </button>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

// Versión económica en paralelo (04-11-2026, lib/iaEconomica.ts): lo que habría hecho la receta barata con las mismas
// preguntas, sin publicar nada. El dueño la compara con la real (costo, tokens, cuántas solas, acierto) para decidir.
function Dato({ t, real, eco, bueno }: { t: string; real: string; eco: string; bueno?: boolean }) {
  return (
    <div className="rounded-lg border border-linea px-3 py-2">
      <div className="text-[11px] uppercase tracking-wide text-texto-tenue">{t}</div>
      <div className="text-sm"><span className="text-texto-tenue">Actual </span><b>{real}</b></div>
      <div className={`text-sm ${bueno ? 'text-bien-texto' : 'text-atencion-texto'}`}><span className="text-texto-tenue">Económica </span><b>{eco}</b></div>
    </div>
  )
}

function ComparacionEco({ e, filas, marcar }: { e: ResumenEco; filas: Fila[]; marcar: (id: string, m: 'bien' | 'mal' | null) => void }) {
  const [solo, setSolo] = useState<'todas' | 'distintas' | 'eco_sola'>('todas')
  if (!e.comparadas) return <p className="text-sm text-texto-tenue">Todavía no hay preguntas comparadas: se van sumando con cada pregunta nueva que procesa la IA.</p>
  const ahorro = e.costoReal > 0 ? Math.round(100 * (1 - e.costoEco / e.costoReal)) : 0
  const porPreg = (t: number) => t / e.comparadas
  const pct = e.marcadas ? Math.round((100 * e.bien) / e.marcadas) : null
  const ver = filas.filter(p => solo === 'todas' ? true
    : solo === 'eco_sola' ? p.ia_auto.eco?.decision === 'sola'
    : p.ia_auto.decision !== p.ia_auto.eco?.decision || (p.ia_auto.respuesta ?? '').trim() !== (p.ia_auto.eco?.respuesta ?? '').trim())
  return (
    <div className="space-y-3">
      <p className="text-xs text-texto-tenue">
        Con cada pregunta, además de la IA actual, corre la <b>versión económica</b> (la respuesta rápida sin IA cuando alcanza; si no, el modelo
        barato con menos datos) y se guarda lo que habría respondido. <b>No publica nada.</b> Marca las que habrían salido solas para medir su acierto.
      </p>
      <div className="grid gap-2 grid-cols-2 lg:grid-cols-4">
        <Dato t="Costo por pregunta" real={usd(porPreg(e.costoReal), 4)} eco={usd(porPreg(e.costoEco), 4)} bueno={e.costoEco <= e.costoReal} />
        <Dato t={`Costo de las ${e.comparadas}`} real={usd(e.costoReal)} eco={`${usd(e.costoEco)} (−${ahorro}%)`} bueno={ahorro > 0} />
        {e.conTokens
          ? <Dato t="Tokens por pregunta" real={miles(e.tokensReal / e.conTokens)} eco={miles(e.tokensEco / e.conTokens)} bueno={e.tokensEco <= e.tokensReal} />
          : <Dato t="Tokens por pregunta" real="—" eco={miles(porPreg(e.tokensEcoTodas))} bueno />}
        <Dato t="Salen solas" real={`${e.solasReal} (${Math.round(100 * e.solasReal / e.comparadas)}%)`}
          eco={`${e.solasEco} (${Math.round(100 * e.solasEco / e.comparadas)}%)`} bueno={e.solasEco >= e.solasReal} />
      </div>
      <p className="text-xs text-texto-suave">
        <b>{e.sinIA}</b> respondidas con la respuesta rápida, sin IA · <b>{e.ambasSolas}</b> salen solas en las dos ·
        acierto de la económica: {pct === null ? 'sin marcar todavía' : <b className={pct >= 95 ? 'text-bien-texto' : 'text-atencion-texto'}>{pct}% bien ({e.bien} de {e.marcadas})</b>}
        {e.errores > 0 && <> · <span className="text-problema-texto-suave">{e.errores} con error</span></>}
        {' '}· al mes (~1.600 preguntas): actual <b>{usd(porPreg(e.costoReal) * 1600, 0)}</b>, económica <b>{usd(porPreg(e.costoEco) * 1600, 0)}</b>
      </p>
      <div className="flex flex-wrap gap-1.5">
        {([['todas', 'Todas'], ['distintas', 'Solo donde difieren'], ['eco_sola', 'Económica sola']] as const).map(([k, t]) => (
          <button key={k} onClick={() => setSolo(k)}
            className={`px-2.5 py-1 rounded-full text-xs border ${solo === k ? 'bg-principal text-sobre-principal border-principal' : 'bg-tarjeta border-linea text-texto-suave'}`}>{t}</button>
        ))}
      </div>
      <ul className="divide-y divide-linea-suave">
        {ver.map(p => {
          const x = p.ia_auto.eco!
          return (
            <li key={p.id} className="py-3 space-y-1.5">
              <p className="text-sm text-texto-fuerte"><span className="text-texto-apagado text-xs mr-1.5">{hora(p.fecha)}</span>{p.texto}</p>
              {p.item_titulo && <p className="text-xs text-texto-tenue truncate">{p.item_titulo}</p>}
              <div className="grid gap-2 md:grid-cols-2">
                <div className="rounded-lg bg-info-fondo px-3 py-2 text-sm text-info-texto-intenso">
                  <div className="text-[11px] font-semibold text-info-texto mb-0.5">
                    ACTUAL · {p.ia_auto.decision === 'sola' ? 'sola' : 'revisar'} · {usd(p.ia_auto.costo ?? 0, 4)}
                    {p.ia_auto.entrada ? ` · ${miles((p.ia_auto.entrada ?? 0) + (p.ia_auto.salida ?? 0))} tokens` : ''}
                  </div>
                  {p.ia_auto.respuesta || '(sin respuesta)'}
                </div>
                <div className={`rounded-lg px-3 py-2 text-sm ${x.decision === 'sola' ? 'bg-bien-fondo text-bien-texto-intenso' : 'bg-atencion-fondo text-atencion-texto-intenso'}`}>
                  <div className={`text-[11px] font-semibold mb-0.5 ${x.decision === 'sola' ? 'text-bien-texto' : 'text-atencion-texto'}`}>
                    ECONÓMICA · {x.decision === 'sola' ? 'sola' : 'revisar'} · {usd(x.costo ?? 0, 4)} · {x.via === 'plantilla' ? 'sin IA' : `${miles((x.entrada ?? 0) + (x.salida ?? 0))} tokens`}
                  </div>
                  {x.respuesta || '(sin respuesta)'}
                  {x.decision === 'revisar' && !!x.motivos?.length && <div className="mt-1 text-xs opacity-80">{x.motivos.join(' · ')}</div>}
                </div>
              </div>
              {p.respuesta && p.respuesta.trim() !== (p.ia_auto.respuesta ?? '').trim() && (
                <p className="text-xs text-texto-suave"><span className="font-semibold">Publicada:</span> {p.respuesta}</p>)}
              {x.decision === 'sola' && (
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-texto-tenue">¿La económica estaba bien?</span>
                  {(['bien', 'mal'] as const).map(m => (
                    <button key={m} onClick={() => marcar(p.id, x.marca === m ? null : m)}
                      className={`px-2.5 py-1 rounded-md text-xs border ${x.marca === m
                        ? m === 'bien' ? 'bg-bien-solido text-sobre-color border-bien-solido' : 'bg-problema-solido text-sobre-color border-problema-solido'
                        : 'border-linea text-texto-suave hover:border-linea-control'}`}>
                      {m === 'bien' ? '✓ Bien' : '✗ Mal'}
                    </button>
                  ))}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// Haiku 4.5 vs Haiku 5.5 (06-11-2026): la misma receta económica con los dos modelos, sobre las mismas preguntas, sin
// publicar. Haiku 5.5 cuesta 10× menos; el dueño marca las de 5.5 que habrían salido solas (las idénticas a una de 4.5
// ya marcada heredan la marca) y decide si se cambia.
function Lado({ t, l, n, pct, bueno }: { t: string; l: Lado55; n: number; pct: number | null; bueno?: boolean }) {
  return (
    <div className={`rounded-lg border px-3 py-2 text-sm ${bueno ? 'border-bien-linea-media bg-bien-fondo/40' : 'border-linea'}`}>
      <div className="font-semibold text-texto-fuerte mb-1">{t}</div>
      <div>Costo por pregunta <b>{usd(l.costo / n, 4)}</b> · al mes (~1.600) <b>{usd((l.costo / n) * 1600, 2)}</b></div>
      <div>Tokens por pregunta <b>{miles(l.tokens / n)}</b></div>
      <div>Salen solas <b>{l.solas} ({Math.round((100 * l.solas) / n)}%)</b></div>
      <div>Acierto {pct === null ? 'sin marcar' : <b className={pct >= 95 ? 'text-bien-texto' : 'text-atencion-texto'}>{pct}% bien ({l.bien} de {l.marcadas})</b>}</div>
    </div>
  )
}

function Comparacion55({ e, filas, marcar }: { e: Resumen55; filas: Fila[]; marcar: (id: string, m: 'bien' | 'mal' | null) => void }) {
  const [solo, setSolo] = useState<'pendientes' | 'distintas' | 'todas'>('pendientes')
  if (!e.comparadas) return <p className="text-sm text-texto-tenue">La prueba de Haiku 5.5 todavía no tiene preguntas: se van sumando.</p>
  const pct = (l: Lado55) => l.marcadas ? Math.round((100 * l.bien) / l.marcadas) : null
  const ver = filas.filter(p => {
    const a = p.ia_auto.eco!, b = p.ia_auto.eco55!
    return solo === 'todas' ? true
      : solo === 'pendientes' ? b.decision === 'sola' && !b.marca
      : a.decision !== b.decision || (a.respuesta ?? '').trim() !== (b.respuesta ?? '').trim()
  })
  const caja = (x: Eco, t: string) => (
    <div className={`rounded-lg px-3 py-2 text-sm ${x.decision === 'sola' ? 'bg-bien-fondo text-bien-texto-intenso' : 'bg-atencion-fondo text-atencion-texto-intenso'}`}>
      <div className={`text-[11px] font-semibold mb-0.5 ${x.decision === 'sola' ? 'text-bien-texto' : 'text-atencion-texto'}`}>
        {t} · {x.decision === 'sola' ? 'sola' : 'revisar'} · {usd(x.costo ?? 0, 4)}{x.via === 'plantilla' ? ' · sin IA' : ''}
        {x.marca ? ` · marcada ${x.marca === 'bien' ? '✓ bien' : '✗ mal'}${x.heredada ? ' (igual a 4.5)' : ''}` : ''}
      </div>
      {x.respuesta || '(sin respuesta)'}
      {x.decision === 'revisar' && !!x.motivos?.length && <div className="mt-1 text-xs opacity-80">{x.motivos.join(' · ')}</div>}
    </div>
  )
  return (
    <div className="space-y-3">
      <p className="text-xs text-texto-tenue">
        La misma versión económica con <b>Haiku 5.5</b> (10 veces más barato que Haiku 4.5), sobre las mismas {e.comparadas} preguntas. <b>No publica nada.</b>{' '}
        Marca las de Haiku 5.5 que habrían salido solas; las que respondió igual que una de 4.5 ya marcada traen esa marca.
      </p>
      <div className="grid gap-2 md:grid-cols-2">
        <Lado t="Haiku 4.5 (la económica de hoy)" l={e.h45} n={e.comparadas} pct={pct(e.h45)} />
        <Lado t="Haiku 5.5" l={e.h55} n={e.comparadas} pct={pct(e.h55)} bueno />
      </div>
      <p className="text-xs text-texto-suave">
        La IA actual (Sonnet) en estas mismas: <b>{usd(e.costoReal / e.comparadas, 4)}</b> por pregunta
        {e.errores > 0 && <> · <span className="text-problema-texto-suave">{e.errores} con error</span></>}
        {e.sinMarcar > 0 && <> · <b>{e.sinMarcar}</b> de Haiku 5.5 sin marcar</>}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {([['pendientes', `Por marcar (${e.sinMarcar})`], ['distintas', 'Donde difieren'], ['todas', 'Todas']] as const).map(([k, t]) => (
          <button key={k} onClick={() => setSolo(k)}
            className={`px-2.5 py-1 rounded-full text-xs border ${solo === k ? 'bg-principal text-sobre-principal border-principal' : 'bg-tarjeta border-linea text-texto-suave'}`}>{t}</button>
        ))}
      </div>
      {!ver.length && <p className="text-sm text-texto-tenue">Nada por aquí.</p>}
      <ul className="divide-y divide-linea-suave">
        {ver.map(p => {
          const b = p.ia_auto.eco55!
          return (
            <li key={p.id} className="py-3 space-y-1.5">
              <p className="text-sm text-texto-fuerte"><span className="text-texto-apagado text-xs mr-1.5">{hora(p.fecha)}</span>{p.texto}</p>
              {p.item_titulo && <p className="text-xs text-texto-tenue truncate">{p.item_titulo}</p>}
              <div className="grid gap-2 md:grid-cols-2">{caja(p.ia_auto.eco!, 'HAIKU 4.5')}{caja(b, 'HAIKU 5.5')}</div>
              {p.respuesta && <p className="text-xs text-texto-suave"><span className="font-semibold">Publicada:</span> {p.respuesta}</p>}
              {b.decision === 'sola' && (
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-texto-tenue">¿Haiku 5.5 estaba bien?</span>
                  {(['bien', 'mal'] as const).map(m => (
                    <button key={m} onClick={() => marcar(p.id, b.marca === m ? null : m)}
                      className={`px-2.5 py-1 rounded-md text-xs border ${b.marca === m
                        ? m === 'bien' ? 'bg-bien-solido text-sobre-color border-bien-solido' : 'bg-problema-solido text-sobre-color border-problema-solido'
                        : 'border-linea text-texto-suave hover:border-linea-control'}`}>
                      {m === 'bien' ? '✓ Bien' : '✗ Mal'}
                    </button>
                  ))}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
