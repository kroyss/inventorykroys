'use client'
import { useEffect, useState } from 'react'

// Frenos de la IA automática (07-11, lib/iaFrenos.ts). 27-11 (el dueño): la pantalla se ordena por módulo. Cada tarjeta
// (Preguntas / Mensajes) trae SU frase de escape (EscapePreguntas / EscapeMensajes) y abajo quedan solo los frenos que
// de verdad son compartidos: horario y máximo por comprador (FrenosCompartidos). Un solo guardado (useFrenos).
type Horario = { dias: number[]; desde: string; hasta: string }
type Frenos = { horario: Horario | null; tope: number; escape: string | null; escapePreguntas: string | null; escapeSeguro: boolean }
// Las mismas de lib/iaFrenos.ts (ESCAPE_PREGUNTAS_FABRICA / ESCAPE_MENSAJES_FABRICA).
const ESCAPE_FABRICA = '¡Hola! Para atenderte con todo el detalle, haz la compra de 1 unidad y escríbenos por la mensajería de la compra: ahí te atendemos personalmente con cantidades, pedidos al mayor o lo que necesites.'
const ESCAPE_MENSAJES_FABRICA = '¡Hola! Gracias por escribirnos. Para más información, cambios en tu pedido o compras al mayor, en breve te atendemos personalmente por aquí.'
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
// ML no deja teléfonos, correos ni links en las respuestas de Preguntas (las rechaza o las oculta).
const CONTACTO = /\d[\d\s.-]{6,}\d|https?:|www\.|\.com|@/i

export type FrenosEstado = ReturnType<typeof useFrenos>

export function useFrenos(inicial: unknown) {
  const [f, setF] = useState<Frenos | null>((inicial as Frenos | null) ?? null)
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const [guardando, setGuardando] = useState(false)
  // 12-11 (rapidez): en Mi IA vienen en el HTML; si no, se piden.
  useEffect(() => { if (inicial) return; fetch('/api/ia-frenos').then(r => r.ok ? r.json() : null).then(d => d && setF(d)).catch(() => {}) }, [inicial])
  const guardar = async (n: Frenos) => {
    setF(n); setGuardando(true); setMsg(null)
    const r = await fetch('/api/ia-frenos', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(n) }).catch(() => null)
    const d = await r?.json().catch(() => null)
    setGuardando(false)
    if (r?.ok) { setF(d); setMsg({ ok: true, t: 'Guardado' }) } else setMsg({ ok: false, t: d?.error ?? 'No se pudo guardar' })
  }
  return { f, setF, guardar, guardando, msg }
}

function Estado({ fr }: { fr: FrenosEstado }) {
  if (!fr.guardando && !fr.msg) return null
  return <p className={`text-xs ${fr.guardando ? 'text-texto-tenue' : fr.msg?.ok ? 'text-marca-texto' : 'text-problema-texto-suave'}`}>{fr.guardando ? 'Guardando…' : fr.msg?.t}</p>
}

/** Frase de escape de Preguntas: va dentro de la tarjeta de Preguntas. Sin teléfonos ni links (ML no los deja).
 *  27-11 (el dueño): solo en Modo Total. El texto de fábrica se ve de fondo en el campo (no precargado): vacío = ese. */
export function EscapePreguntas({ fr, total }: { fr: FrenosEstado; total: boolean }) {
  const f = fr.f
  if (!f) return null
  const texto = f.escapePreguntas ?? ''
  if (!total) return <NotaSoloTotal />
  return (
    <div className="space-y-1.5 border-t border-linea-suave pt-3">
      <p className="text-sm font-medium text-texto">Frase de escape</p>
      <p className="text-xs text-texto-tenue">{total
        ? <>La IA contesta con esta frase lo que no puede responder (posventa, fuera de tu horario o si no logró escribir nada), para que ninguna pregunta quede sin respuesta.</>
        : null}
        {' '}MercadoLibre acepta <b>una sola respuesta</b> por pregunta y <b>no deja teléfonos ni links</b>. Si lo dejas vacío se usa el texto de ejemplo.</p>
      <textarea rows={3} maxLength={350} value={texto} placeholder={ESCAPE_FABRICA} onChange={e => fr.setF({ ...f, escapePreguntas: e.target.value })}
        onBlur={() => { const t = (f.escapePreguntas ?? '').trim(); fr.guardar({ ...f, escapePreguntas: !t || t === ESCAPE_FABRICA ? null : t }) }}
        aria-label="Frase de escape en Preguntas" className="w-full rounded-lg border border-linea-control px-3 py-2 text-sm placeholder:text-texto-apagado" />
      {CONTACTO.test(texto) && <p className="text-xs text-atencion-texto-medio">Parece que tiene un teléfono, correo o link: en Preguntas MercadoLibre no lo deja. Déjalo para la frase de Mensajes.</p>}
      <Estado fr={fr} />
    </div>
  )
}

/** Frase de escape de Mensajes: va dentro de la tarjeta de Mensajes. Aquí sí puede llevar teléfono o web.
 *  27-11 (el dueño): en los dos modos; el texto de fábrica se ve de fondo en el campo: vacío = ese. */
export function EscapeMensajes({ fr, total, soloSeguro = false }: { fr: FrenosEstado; total: boolean; soloSeguro?: boolean }) {
  const f = fr.f
  if (!f) return null
  if (!total) return soloSeguro ? null : <NotaSoloTotal />
  return (
    <div className="space-y-1.5 border-t border-linea-suave pt-3">
      <p className="text-sm font-medium text-texto">Frase de escape</p>
      <p className="text-xs text-texto-tenue">{total
        ? <>En <b>garantías, reclamos, devoluciones o pedidos distintos a lo publicado</b> la IA no responde: manda esta frase y te deja la conversación en «Por atender».</>
        : null}
        {' '}Puedes agregar tu <b>WhatsApp o teléfono</b>. Si lo dejas vacío se usa el texto de ejemplo. Una vez por conversación cada 24 h.</p>
      <textarea rows={3} maxLength={200} value={f.escape ?? ''} placeholder={ESCAPE_MENSAJES_FABRICA} onChange={e => fr.setF({ ...f, escape: e.target.value })}
        onBlur={() => { const t = (f.escape ?? '').trim(); fr.guardar({ ...f, escape: !t || t === ESCAPE_MENSAJES_FABRICA ? null : t }) }}
        aria-label="Frase de escape en Mensajes" className="w-full rounded-lg border border-linea-control px-3 py-2 text-sm placeholder:text-texto-apagado" />
      <Estado fr={fr} />
    </div>
  )
}

/** 27-11 (el dueño): la frase de escape es solo del Modo Total; en Seguro todo lo que la IA no responde lo atiende el equipo. */
function NotaSoloTotal() {
  return (
    <p className="border-t border-linea-suave pt-3 text-xs text-texto-tenue">
      <b className="font-medium text-texto-medio">Frase de escape:</b> se usa solo en Modo Total. En Modo Seguro lo que la IA no
      responde queda en «Por atender» para tu equipo.
    </p>
  )
}

/** Lo que vale para los dos módulos: horario y máximo por comprador. */
export function FrenosCompartidos({ fr }: { fr: FrenosEstado }) {
  const f = fr.f
  if (!f) return null
  const h = f.horario
  const guardar = fr.guardar
  return (
    <section className="rounded-xl border border-linea bg-tarjeta p-4 space-y-4">
      <div>
        <p className="font-semibold text-texto-fuerte">Frenos para Preguntas y Mensajes</p>
        <p className="text-xs text-texto-tenue">Valen para los dos y solo actúan con la IA automática encendida. Lo que frenan queda con la respuesta ya escrita para tu equipo.</p>
      </div>

      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm text-texto">
          <input type="checkbox" checked={!!h} onChange={e => guardar({ ...f, horario: e.target.checked ? { dias: [0, 1, 2, 3, 4, 5, 6], desde: '19:00', hasta: '08:00' } : null })} />
          Responder sola solo en un horario
        </label>
        {!h && <p className="text-xs text-texto-tenue pl-6">Sin horario: responde a cualquier hora.</p>}
        {h && (
          <div className="pl-6 space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {DIAS.map((d, i) => (
                <button key={d} type="button" onClick={() => {
                  const dias = h.dias.includes(i) ? h.dias.filter(x => x !== i) : [...h.dias, i].sort()
                  if (dias.length) guardar({ ...f, horario: { ...h, dias } })
                }}
                  className={`px-2.5 py-1 rounded-full text-xs border ${h.dias.includes(i) ? 'bg-principal text-sobre-principal border-principal' : 'bg-tarjeta border-linea-control text-texto-suave'}`}>{d}</button>
              ))}
            </div>
            <div className="flex items-center gap-2 text-sm text-texto-medio">
              de <input type="time" value={h.desde} onChange={e => e.target.value && guardar({ ...f, horario: { ...h, desde: e.target.value } })} className="rounded border border-linea-control px-2 py-1" />
              a <input type="time" value={h.hasta} onChange={e => e.target.value && guardar({ ...f, horario: { ...h, hasta: e.target.value } })} className="rounded border border-linea-control px-2 py-1" />
            </div>
            <p className="text-xs text-texto-tenue">Si la hora de fin es menor (ej. 19:00 a 08:00) cruza la medianoche: la madrugada cuenta para el día en que empezó.</p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm text-texto">
        Máximo
        <input inputMode="numeric" value={f.tope} onChange={e => fr.setF({ ...f, tope: Math.max(0, Math.round(Number(e.target.value) || 0)) })}
          onBlur={() => guardar({ ...f, tope: Math.max(1, f.tope) })} className="w-14 rounded border border-linea-control px-2 py-1" />
        respuestas automáticas por comprador en 24 horas
        <span className="w-full text-xs text-texto-tenue">La siguiente queda para una persona. En Mensajes, una despedida corta («Perfecto, quedo a su orden») sale igual.</span>
      </div>
      <Estado fr={fr} />
    </section>
  )
}

/** Fuera de Mi IA (pantallas viejas de Preguntas / Mensajes): los compartidos y la frase del módulo. */
export function FrenosIA({ preguntas = false, mensajes = false, total = false, inicial = null }: { preguntas?: boolean; mensajes?: boolean; total?: boolean; inicial?: unknown }) {
  const fr = useFrenos(inicial)
  if (!fr.f) return null
  return (
    <div className="space-y-3">
      <FrenosCompartidos fr={fr} />
      {(preguntas || mensajes) && <section className="rounded-xl border border-linea bg-tarjeta p-4 space-y-3">
        {preguntas && <EscapePreguntas fr={fr} total={total} />}
        {mensajes && <EscapeMensajes fr={fr} total={total} />}
      </section>}
    </div>
  )
}
