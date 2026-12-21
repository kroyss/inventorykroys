'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { LoQueSeHablo } from '@/components/ventas/PagoYContexto'
import { Cargando, EmptyState } from '@/components/ui'

// Mensajes → "Pedir calificación" (lib/pedirCalificacion.ts): A MANO. Ventas que calificamos concretada
// y positiva y el comprador todavía no, dentro de su plazo y sin mensajes suyos sin responder. Cada
// una con el texto ya armado (nombre + link para calificar): se revisa y se envía, una vez por venta.
// 21-12 (Repuestos Antares con 153 pendientes): dos bloques. «Listas para enviar» (el comprador nunca escribió)
// con un botón «Enviar las N» que las manda en segundo plano, espaciadas, con avance y Detener
// (lib/pedirCalificacionLote.ts); «Revisa antes» (💬, el comprador escribió) siguen una por una.
// 21-12 (el dueño: «una lista eterna, todos dicen lo mismo»): el mensaje se muestra UNA vez arriba; cada venta es un
// renglón (el texto solo se abre con ✎) y van agrupadas por plazo, con los grupos de más tiempo plegados.

interface Pedible {
  orden: string; pack: string; cuenta: string; fecha: string; nombre: string | null; nick: string | null
  productos: string | null; dias_restantes: number; con_mensajes: boolean; texto: string
}
interface Pedida {
  orden: string; pack: string; cuenta: string; productos: string | null; nombre: string | null
  pedida_at: string; pedida_por: string | null; ya_califico: boolean; rating: string | null
}
interface Falla { orden: string; nombre: string; motivo: string }
interface Lote {
  inicio: string; fin: string | null; total: number; enviadas: number; omitidas: number; fallas: Falla[]
  detener?: boolean; detenida?: boolean; cortada?: boolean
}
interface Datos { lista: Pedible[]; pedidas: Pedida[]; plantilla: string; inicial: string; desde: number; hasta: number; puedeEditar: boolean; lote: Lote | null }
const enCurso = (l: Lote | null) => !!l && !l.fin && !l.cortada

const BTN = '!px-2.5 !py-1 text-xs'
// Grupos por plazo: el último día arriba y abierto; los que tienen más tiempo, plegados.
const GRUPOS = [
  { id: 'ultimo', titulo: 'Último día para calificar', es: (n: number) => n <= 1 },
  { id: 'pocos', titulo: 'Quedan 2 o 3 días', es: (n: number) => n >= 2 && n <= 3 },
  { id: 'mas', titulo: 'Con más tiempo', es: (n: number) => n >= 4 },
] as const
const NOMBRE: Record<string, string> = { positive: 'positiva', neutral: 'neutral', negative: 'negativa' }
const hace = (f: string) => {
  const d = Math.floor((Date.now() - new Date(f).getTime()) / 86_400_000)
  return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`
}

export default function PedirCalificacion({ onCambio }: { onCambio?: () => void }) {
  const [d, setD] = useState<Datos | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editando, setEditando] = useState<string | null>(null)        // orden con el texto abierto
  const [textos, setTextos] = useState<Record<string, string>>({})     // texto editado por venta
  const [enviando, setEnviando] = useState<string | null>(null)
  const [plantilla, setPlantilla] = useState<string | null>(null)       // editor del texto de la empresa
  const [lote, setLote] = useState<Lote | null>(null)                   // la tanda «Enviar las N» (en curso o la última)
  const [confirmar, setConfirmar] = useState<'listas' | 'revisar' | null>(null)   // qué bloque se está por mandar en tanda
  const [loteVisto, setLoteVisto] = useState<string | null>(null)      // resumen cerrado (por su inicio)
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({}) // grupos por plazo abiertos/plegados a mano
  const [comoFunciona, setComoFunciona] = useState(false)
  const [todasPedidas, setTodasPedidas] = useState(false)

  const cargar = useCallback(async () => {
    const r = await fetch('/api/mensajes/pedir-calificacion', { cache: 'no-store' })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) { setError(j.error ?? 'No se pudo cargar'); return }
    setD(j); setLote(j.lote ?? null); setError(null)
  }, [])
  useEffect(() => { cargar() }, [cargar])

  // Mientras corre la tanda: se mira el avance cada 3 s y cada 9 s se relee la lista (las enviadas salen solas).
  const corriendo = enCurso(lote)
  useEffect(() => {
    if (!corriendo) return
    let vivo = true
    ;(async () => {
      for (let i = 1; vivo && i <= 400; i++) {
        await new Promise(r => setTimeout(r, 3000))
        const r = await fetch('/api/mensajes/pedir-calificacion?lote=1', { cache: 'no-store' }).catch(() => null)
        const j = r?.ok ? await r.json().catch(() => null) : null
        if (!j) continue                                   // un fallo de red: se sigue mirando
        if (!vivo) break
        setLote(j.lote ?? null)
        if (!enCurso(j.lote ?? null)) { await cargar(); onCambio?.(); break }
        if (i % 3 === 0) await cargar()
      }
    })()
    return () => { vivo = false }
  }, [corriendo, cargar, onCambio])

  const enviar = async (p: Pedible) => {
    setEnviando(p.orden); setError(null)
    const r = await fetch('/api/mensajes/pedir-calificacion', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orden: p.orden, texto: textos[p.orden] ?? p.texto }),
    })
    const j = await r.json().catch(() => ({}))
    setEnviando(null)
    if (!r.ok) { setError(j.error ?? 'No se pudo enviar'); return }
    setEditando(null)
    await cargar(); onCambio?.()
  }

  const noPedir = async (p: Pedible) => {
    setEnviando(p.orden)
    await fetch('/api/mensajes/pedir-calificacion', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orden: p.orden, no_pedir: true }),
    })
    setEnviando(null)
    setD(x => x && { ...x, lista: x.lista.filter(y => y.orden !== p.orden) }); onCambio?.()
  }

  const guardarPlantilla = async (texto: string) => {
    const r = await fetch('/api/mensajes/pedir-calificacion', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texto }),
    })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) { setError(j.error ?? 'No se pudo guardar'); return }
    setPlantilla(null); setTextos({}); await cargar()
  }

  const listas = useMemo(() => (d?.lista ?? []).filter(p => !p.con_mensajes), [d])
  const revisar = useMemo(() => (d?.lista ?? []).filter(p => p.con_mensajes), [d])
  const conTexto = (xs: Pedible[]) => xs.filter(p => (textos[p.orden] ?? p.texto).trim().length >= 10)
  const porCuenta = (xs: Pedible[]) => Object.entries(xs.reduce<Record<string, number>>((a, p) => ({ ...a, [p.cuenta]: (a[p.cuenta] ?? 0) + 1 }), {}))

  // 21-12 (el dueño): «Enviar las N» en los dos bloques; en «Revisa antes» solo si el cliente lo elige (avisa que escribieron).
  const enviarTodas = async (bloque: 'listas' | 'revisar') => {
    const xs = conTexto(bloque === 'listas' ? listas : revisar)
    setConfirmar(null); setError(null)
    const r = await fetch('/api/mensajes/pedir-calificacion', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conMensajes: bloque === 'revisar', lote: xs.map(p => ({ orden: p.orden, texto: (textos[p.orden] ?? p.texto).trim(), nombre: p.nombre ?? p.nick ?? 'Comprador' })) }),
    }).catch(() => null)
    const j = r ? await r.json().catch(() => ({})) : {}
    if (!r?.ok) { setError(j.error ?? 'No se pudo empezar el envío. Vuelve a intentarlo.'); return }
    setEditando(null); setLote(j.lote ?? null)
  }

  const detener = async () => {
    const r = await fetch('/api/mensajes/pedir-calificacion', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ detener: true }),
    }).catch(() => null)
    if (!r?.ok) setError('No se pudo detener. Vuelve a intentarlo.')
    else setLote(l => l && { ...l, detener: true })
  }

  if (!d) return error ? <p className="text-sm text-red-600">{error}</p> : <Cargando />
  const calificaron = d.pedidas.filter(p => p.ya_califico).length
  const resumen = lote && !corriendo && lote.inicio !== loteVisto ? lote : null

  const fila = (p: Pedible, bloqueada: boolean) => {
    const abierto = editando === p.orden
    const texto = textos[p.orden] ?? p.texto
    const propio = textos[p.orden] !== undefined && textos[p.orden] !== p.texto
    return (
      // Un renglón por venta (21-12): el texto es el mismo para todas y se ve arriba; aquí solo se abre con ✎.
      <li key={p.orden} className={`px-4 py-2 ${bloqueada ? 'opacity-60' : ''}`}>
        <div className="flex items-center gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5 sm:flex-nowrap">
            <span className="shrink-0 rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-semibold text-neutral-700">{p.cuenta}</span>
            <span className="shrink-0 truncate text-sm font-medium text-neutral-900 sm:max-w-[14rem]" title={p.nick ? `@${p.nick}` : undefined}>
              {p.nombre ?? p.nick ?? 'Comprador'}
            </span>
            <span className="w-full min-w-0 truncate text-xs text-neutral-500 sm:w-auto sm:flex-1" title={`${p.productos ?? ''} · compró ${hace(p.fecha)} · venta ${p.pack}`}>
              {p.productos}
            </span>
            {propio && <span className="shrink-0 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700">texto propio</span>}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {p.con_mensajes && <LoQueSeHablo numero={p.pack} compacto etiqueta="💬" className="!px-2" />}
            {/* 21-12: Enviar de a una también en «Listas para enviar», para quien prefiere ir una por una. */}
            <button type="button" onClick={() => enviar(p)} disabled={bloqueada || enviando === p.orden || !texto.trim()} className={`btn-primary ${BTN}`}>
              {enviando === p.orden ? 'Enviando…' : 'Enviar'}
            </button>
            <button type="button" onClick={() => setEditando(abierto ? null : p.orden)} disabled={bloqueada} title={abierto ? 'Cerrar' : 'Ver o cambiar el texto de esta venta'}
              aria-label={abierto ? 'Cerrar' : 'Ver o cambiar el texto'} className={`btn-secondary ${BTN} !px-2 ${abierto ? '!border-emerald-300 !text-emerald-700' : ''}`}>
              {abierto ? '✓' : '✎'}
            </button>
            <button type="button" onClick={() => noPedir(p)} disabled={bloqueada || enviando === p.orden} title="No pedir: sacarla de la lista sin mandar nada" aria-label="No pedir"
              className={`btn-secondary ${BTN} !px-2 !text-neutral-400 hover:!border-red-300 hover:!bg-red-50 hover:!text-red-700`}>
              ✕
            </button>
          </div>
        </div>
        {abierto && (
          <div className="mt-2 space-y-1.5">
            <textarea value={texto} onChange={e => setTextos(t => ({ ...t, [p.orden]: e.target.value.slice(0, 350) }))} rows={3} autoFocus
              className="w-full resize-y rounded-lg border border-neutral-300 px-3 py-2 text-sm" />
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => enviar(p)} disabled={bloqueada || enviando === p.orden || !texto.trim()} data-uso="pedir_cal_enviar_una" className={`btn-primary ${BTN}`}>
                {enviando === p.orden ? 'Enviando…' : 'Enviar solo esta'}
              </button>
              {propio && <button type="button" onClick={() => setTextos(t => { const x = { ...t }; delete x[p.orden]; return x })} className={`btn-ghost ${BTN}`}>Volver al texto de todas</button>}
              <span className="text-[11px] text-neutral-400">
                compró {hace(p.fecha)} · venta {p.pack} · {texto.length}/350
                {!p.con_mensajes && ' · si la cambias y no la envías ahora, va con este texto en «Enviar las N»'}
              </span>
            </div>
          </div>
        )}
      </li>
    )
  }

  // Un bloque (listas o revisar) partido por plazo; el primer grupo con ventas abre solo, el resto plegado.
  const porPlazo = (bloque: string, items: Pedible[], bloqueada: boolean) => {
    const grupos = GRUPOS.map(g => ({ ...g, items: items.filter(p => g.es(p.dias_restantes)) })).filter(g => g.items.length)
    return grupos.map((g, k) => {
      const clave = `${bloque}-${g.id}`
      const abierto = abiertos[clave] ?? k === 0
      return (
        <div key={clave} className="border-t border-neutral-100 first:border-t-0">
          <button type="button" onClick={() => setAbiertos(a => ({ ...a, [clave]: !abierto }))} aria-expanded={abierto}
            className="flex w-full items-center gap-2 px-4 py-2 text-left text-xs font-medium text-neutral-700 hover:bg-neutral-50">
            <span className={`inline-block transition-transform ${abierto ? 'rotate-90' : ''}`} aria-hidden="true">›</span>
            <span className={g.id === 'ultimo' ? 'text-red-700' : ''}>{g.titulo}</span>
            <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] text-neutral-600">{g.items.length}</span>
          </button>
          {abierto && <ul className="divide-y divide-neutral-100 border-t border-neutral-100">{g.items.map(p => fila(p, bloqueada))}</ul>}
        </div>
      )
    })
  }

  // Un bloque con su «Enviar las N», la confirmación y las ventas por plazo.
  const bloque = (id: 'listas' | 'revisar', items: Pedible[], titulo: string, ayuda: string) => {
    const xs = conTexto(items), cuentas = porCuenta(xs)
    const n = xs.length === 1 ? 'la única' : `las ${xs.length}`
    return (
      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-neutral-100 bg-neutral-50 px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-neutral-600">{titulo} · {items.length}</h2>
            <p className="text-xs text-neutral-500">{ayuda}</p>
          </div>
          {!corriendo && xs.length > 0 && confirmar !== id && (
            <button type="button" onClick={() => setConfirmar(id)} data-uso={id === 'listas' ? 'pedir_cal_enviar_todas' : 'pedir_cal_enviar_revisar'}
              className={id === 'listas' ? 'btn-primary !px-4 !py-2 text-sm' : 'btn-secondary !px-4 !py-2 text-sm'}>
              Enviar {n}
            </button>
          )}
        </div>
        {confirmar === id && !corriendo && (
          <div className={`border-b px-4 py-3 text-sm ${id === 'listas' ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950' : 'border-amber-200 bg-amber-50 text-amber-950'}`}>
            {id === 'revisar' && (
              <p className="mb-1.5 font-medium">Estos compradores te escribieron. Si alguno tuvo un problema, pedirle la calificación puede salir mal: revisa con 💬 los que dudes y sácalos con ✕ antes.</p>
            )}
            <p>
              Se le pide la calificación a <b>{xs.length} comprador{xs.length === 1 ? '' : 'es'}</b>
              {cuentas.length > 1 && <> · {cuentas.map(([c, k]) => `${c} ${k}`).join(' · ')}</>}, cada uno con su nombre y el link
              de su venta. Se envían de a una, en unos {Math.max(1, Math.ceil(xs.length * 1.8 / 60))} min.
            </p>
            {xs[0] && (
              <p className="mt-1.5 rounded-lg bg-white px-3 py-2 text-xs text-neutral-700 ring-1 ring-inset ring-neutral-200">
                <span className="text-neutral-500">Así le llega a <b className="text-neutral-800">{xs[0].nombre ?? xs[0].nick ?? 'Comprador'}</b> (a cada uno le llega con su nombre y el link de su venta): </span>
                {textos[xs[0].orden] ?? xs[0].texto}
              </p>
            )}
            {items.length > xs.length && <p className="mt-1 text-xs text-amber-800">{items.length - xs.length} quedaron sin texto y no van.</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={() => enviarTodas(id)} data-uso={id === 'listas' ? 'pedir_cal_confirmar' : 'pedir_cal_confirmar_revisar'} className={`btn-primary ${BTN}`}>
                Enviar {n}
              </button>
              <button type="button" onClick={() => setConfirmar(null)} className={`btn-secondary ${BTN}`}>Cancelar</button>
            </div>
          </div>
        )}
        {porPlazo(id, items, corriendo)}
      </div>
    )
  }

  const ejemplo = listas[0] ?? revisar[0]
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-sky-200 bg-sky-50/60 px-4 py-3 text-sm text-sky-900">
        <p>
          Compradores que <b>todavía no te calificaron</b>. Nada se envía solo: las <b>listas para enviar</b> las mandas todas
          juntas con <b>Enviar las N</b>.{' '}
          <button type="button" onClick={() => setComoFunciona(v => !v)} aria-expanded={comoFunciona} className="text-xs font-medium text-sky-800 underline underline-offset-2">
            {comoFunciona ? 'Ocultar' : '¿Cómo funciona?'}
          </button>
        </p>
        {comoFunciona && (
          <div className="mt-1.5 space-y-1 text-xs text-sky-800">
            <p>
              Aparecen las ventas que calificaste concretada y positiva. En MercadoLibre Venezuela el comprador tiene unos {d.hasta} días
              desde la compra: aquí salen desde el día {d.desde}, la que menos plazo le queda primero. No salen las que tienen un mensaje
              del comprador sin responder. Se pide una sola vez por venta.
            </p>
            <p>
              <b>Listas para enviar</b>: el comprador nunca te escribió (tus mensajes automáticos no cuentan). <b>Revisa antes</b>: te
              escribió después de comprar; abre 💬 por si hubo un problema y envíala aparte. Con ✎ ves o cambias el texto de una venta;
              con ✕ la sacas sin enviar nada.
            </p>
          </div>
        )}
        {ejemplo && plantilla === null && (
          <div className="mt-2 rounded-lg bg-white px-3 py-2 text-xs text-neutral-700 ring-1 ring-inset ring-sky-200">
            <span className="text-neutral-500">Así le llega a <b className="text-neutral-800">{ejemplo.nombre ?? ejemplo.nick ?? 'Comprador'}</b> (a cada uno le llega con su nombre y el link de su venta): </span>
            {ejemplo.texto}
          </div>
        )}
        {d.puedeEditar && plantilla === null && (
          <button type="button" onClick={() => setPlantilla(d.plantilla)} className="mt-1.5 text-xs font-medium text-sky-800 hover:underline underline-offset-2">
            Cambiar el texto
          </button>
        )}
        {plantilla !== null && (
          <div className="mt-2 space-y-2 rounded-lg bg-white p-3 ring-1 ring-inset ring-sky-200">
            <textarea value={plantilla} onChange={e => setPlantilla(e.target.value.slice(0, 300))} rows={3}
              className="w-full resize-y rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-800" />
            <p className="text-xs text-neutral-500">
              <code className="rounded bg-neutral-100 px-1">{'{nombre}'}</code> = primer nombre del comprador ·{' '}
              <code className="rounded bg-neutral-100 px-1">{'{link}'}</code> = el link para calificar esa venta (obligatorio).
              Sin pedir “positiva” ni ofrecer nada a cambio: MercadoLibre no lo permite.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => guardarPlantilla(plantilla)} className={`btn-primary ${BTN}`}>Guardar texto</button>
              <button type="button" onClick={() => setPlantilla(d.inicial)} className={`btn-secondary ${BTN}`}>Volver al de ejemplo</button>
              <button type="button" onClick={() => setPlantilla(null)} className={`btn-ghost ${BTN}`}>Cancelar</button>
            </div>
          </div>
        )}
      </div>

      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {/* Avance de «Enviar las N» (corre en el servidor: se puede salir de la pantalla y sigue). */}
      {lote && corriendo && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3" role="status" aria-live="polite">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" aria-hidden="true" />
            <p className="text-sm font-medium text-emerald-900">
              {lote.detener ? 'Deteniendo…' : `Enviando ${Math.min(lote.enviadas + lote.omitidas + lote.fallas.length + 1, lote.total)} de ${lote.total}`}
            </p>
            <span className="text-xs text-emerald-800">Puedes seguir trabajando: sigue aunque salgas de aquí.</span>
            {!lote.detener && (
              <button type="button" onClick={detener} data-uso="pedir_cal_detener" className={`btn-secondary ${BTN} ml-auto`}>Detener</button>
            )}
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-emerald-100">
            <div className="h-full rounded-full bg-emerald-600 transition-all"
              style={{ width: `${Math.round((lote.enviadas + lote.omitidas + lote.fallas.length) / Math.max(1, lote.total) * 100)}%` }} />
          </div>
        </div>
      )}

      {/* Cómo terminó la última tanda (se cierra con ✕). */}
      {resumen && (
        <div className={`rounded-xl border px-4 py-3 text-sm ${resumen.fallas.length || resumen.cortada ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-emerald-200 bg-emerald-50 text-emerald-900'}`} role="status">
          <div className="flex items-start gap-2">
            <p className="flex-1">
              <b>{resumen.enviadas} enviada{resumen.enviadas === 1 ? '' : 's'}</b>
              {resumen.fallas.length > 0 && <> · <b>{resumen.fallas.length} no se pudieron</b></>}
              {resumen.omitidas > 0 && <> · {resumen.omitidas} ya no estaban para pedir (calificaron, escribieron o las pidió otra persona)</>}
              {resumen.cortada && <>. <b>Se cortó antes de terminar</b> (se reinició el sistema): las que faltan siguen en la lista, vuelve a tocar Enviar.</>}
              {resumen.detenida && <>. La detuviste: las que faltan siguen en la lista.</>}
            </p>
            <button type="button" onClick={() => setLoteVisto(resumen.inicio)} aria-label="Cerrar" className="text-current opacity-60 hover:opacity-100">✕</button>
          </div>
          {resumen.fallas.length > 0 && (
            <ul className="mt-1.5 space-y-0.5 text-xs">
              {resumen.fallas.slice(0, 20).map(f => <li key={f.orden}><b>{f.nombre}</b> (venta {f.orden}): {f.motivo}</li>)}
              {resumen.fallas.length > 20 && <li>… y {resumen.fallas.length - 20} más.</li>}
              <li className="pt-0.5">Siguen en la lista: puedes enviarlas de nuevo con <b>Enviar</b>.</li>
            </ul>
          )}
        </div>
      )}

      {d.lista.length === 0 ? (
        <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm">
          <EmptyState message="Nada para pedir ahora. Aparecen solas cuando una venta calificada como positiva cumple 2 días sin que el comprador te califique." />
        </div>
      ) : (
        <>
          {listas.length > 0 && bloque('listas', listas, 'Listas para enviar', 'El comprador nunca te escribió: no hay nada que revisar.')}
          {revisar.length > 0 && bloque('revisar', revisar, 'Revisa antes', 'El comprador te escribió después de comprar: abre 💬 por si hubo algún problema. Puedes enviarlas una por una o todas juntas.')}
        </>
      )}

      {d.pedidas.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-baseline gap-2 border-b border-neutral-100 bg-neutral-50 px-4 py-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-neutral-600">Pedidas (últimos 14 días)</h2>
            <span className="text-xs text-neutral-500">
              {d.pedidas.length} pedida{d.pedidas.length === 1 ? '' : 's'} · <b className="text-emerald-700">{calificaron} ya calificaron</b>
              {d.pedidas.length ? ` (${Math.round(calificaron / d.pedidas.length * 100)}%)` : ''}
            </span>
          </div>
          <ul className="divide-y divide-neutral-100">
            {(todasPedidas ? d.pedidas : d.pedidas.slice(0, 10)).map(p => (
              <li key={p.orden} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-xs">
                <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-semibold text-neutral-700">{p.cuenta}</span>
                <span className="font-medium text-neutral-800">{p.nombre ?? 'Comprador'}</span>
                <span className="min-w-0 flex-1 truncate text-neutral-500" title={p.productos ?? ''}>{p.productos}</span>
                <span className="text-neutral-400">pedida {hace(p.pedida_at)}{p.pedida_por ? ` · ${p.pedida_por}` : ''}</span>
                {p.ya_califico
                  ? <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">✓ Calificó{p.rating && NOMBRE[p.rating] ? ` ${NOMBRE[p.rating]}` : ''}</span>
                  : <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-neutral-500">Esperando</span>}
              </li>
            ))}
          </ul>
          {d.pedidas.length > 10 && (
            <button type="button" onClick={() => setTodasPedidas(v => !v)} className="w-full border-t border-neutral-100 px-4 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-50">
              {todasPedidas ? 'Ver menos' : `Ver las ${d.pedidas.length}`}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
