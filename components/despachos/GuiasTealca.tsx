'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { usePrimera } from '@/lib/primera'
import Link from '@/components/ui/Link'
import { BotonCambioME } from '@/components/despachos/OtraAgencia'

interface Envio {
  id: number
  venta: string
  carrier: 'TEALCA' | 'AGENCIA'
  agencia: string | null
  pre_guia: string | null
  guia_final: string | null
  remitente: string | null
  destinatario: string | null
  reporte_estado: string | null
  generated_at: string
  jornada_cerrada: boolean | null
}

const fechaHora = (s: string) => new Date(s).toLocaleString('es-VE', {
  timeZone: 'America/Caracas', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
})

/**
 * Guías finales de Tealca. La etiqueta trae la PRE-guía (de Mercado Envíos); la guía real la
 * genera Tealca después y se escribe aquí, al lado del nombre del destinatario. Un envío
 * con guía entra a la cola del Reportador; sin guía se queda esperando.
 * «Otra agencia» (29-11, subida 2): los envíos por MRW, Domesa… van en la misma lista; su guía es la que da la agencia
 * en la oficina (letras, números y guiones, de 4 a 40) y el Reportador por API le avisa al comprador con el nombre de
 * la agencia. El programa de escritorio no las toma.
 */
const GUIA_AGENCIA = /^[A-Za-z0-9-]{4,40}$/
export default function GuiasTealca({ isAdmin, onGuardado, inicial = null }: { isAdmin: boolean; onGuardado?: () => void; inicial?: unknown }) {
  const [envios, setEnvios]   = useState<Envio[] | null>(null)
  const [digitos, setDigitos] = useState(8)
  const [valores, setValores] = useState<Record<number, string>>({})
  const [buscar, setBuscar]   = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError]     = useState<string | null>(null)
  const [aviso, setAviso]     = useState<string | null>(null)
  const [erroresApi, setErroresApi] = useState<Record<number, string>>({})
  const [marcadas, setMarcadas] = useState<Set<number>>(new Set())
  const [avisadas, setAvisadas] = useState<number[] | null>(null)   // las últimas «Ya avisé», para Deshacer

  const primera = usePrimera(inicial as { digitos: number; envios: Envio[] } | null)   // 12-11 (rapidez): vino en el HTML
  const cargar = useCallback(async () => {
    let d = primera()
    if (!d) {
      const res = await fetch('/api/despachos/tealca')
      if (!res.ok) return
      d = await res.json() as { digitos: number; envios: Envio[] }
    }
    setEnvios(d.envios)
    setDigitos(d.digitos)
    setValores({})
    setMarcadas(new Set())
  }, [primera])
  useEffect(() => { cargar() }, [cargar])

  const valorDe = (e: Envio) => valores[e.id] ?? e.guia_final ?? ''

  // Validación en vivo: solo dígitos, del largo exigido y sin repetir entre los envíos.
  const problemas = useMemo(() => {
    const out: Record<number, string> = {}
    const usadas = new Map<string, number>()
    for (const e of envios ?? []) {
      const v = (valores[e.id] ?? e.guia_final ?? '').trim()
      if (!v) continue
      if (e.carrier === 'AGENCIA') { if (!GUIA_AGENCIA.test(v)) out[e.id] = 'Letras, números o guiones (4 a 40)' }
      else if (!/^\d+$/.test(v)) out[e.id] = 'Solo números'
      else if (v.length !== digitos) out[e.id] = `${v.length} de ${digitos} dígitos`
      if (out[e.id]) continue
      if (usadas.has(v)) { out[e.id] = 'Repetida'; out[usadas.get(v)!] = 'Repetida' }
      else usadas.set(v, e.id)
    }
    return out
  }, [envios, valores, digitos])

  if (!envios) return null

  const cambios = envios.filter(e => (valores[e.id] ?? e.guia_final ?? '').trim() !== (e.guia_final ?? ''))
  const conGuia = envios.filter(e => (valorDe(e).trim() !== '')).length
  const hayProblemas = Object.keys(problemas).length > 0
  const hayAgencias = envios.some(e => e.carrier === 'AGENCIA')
  // Guía ya guardada pero con la jornada abierta: el Reportador todavía no la toma (22-12, caso real).
  const sinCerrar = envios.filter(e => e.guia_final && !e.jornada_cerrada).length
  const q = buscar.trim().toLowerCase()
  const visibles = q
    ? envios.filter(e => `${e.destinatario ?? ''} ${e.venta} ${e.pre_guia ?? ''} ${e.remitente ?? ''}`.toLowerCase().includes(q))
    : envios

  const guardar = async () => {
    setGuardando(true); setError(null); setAviso(null); setErroresApi({})
    const res = await fetch('/api/despachos/tealca', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guias: cambios.map(e => ({ id: e.id, guia_final: (valores[e.id] ?? '').trim() })) }),
    })
    const body = await res.json().catch(() => ({})) as { error?: string; errores?: { id: number; error: string }[]; guardadas?: number }
    setGuardando(false)
    if (!res.ok) {
      setError(body.error ?? 'No se pudo guardar')
      setErroresApi(Object.fromEntries((body.errores ?? []).map(x => [x.id, x.error])))
      return
    }
    const abiertas = cambios.some(e => !e.jornada_cerrada && (valores[e.id] ?? '').trim() !== '')
    setAviso(`${body.guardadas} guía(s) guardada(s). ${abiertas
      ? 'Para reportarlas falta cerrar la jornada en Despachos.'
      : 'Los envíos con guía ya están en la cola del Reportador.'}`)
    await cargar()
    window.dispatchEvent(new Event('reportador:pendientes'))   // "Reportar por API" cuenta las nuevas sin F5
    onGuardado?.()
  }

  // «Ya avisé»: la guía ya se le pasó al comprador por fuera (foto de la guía real); sale de la lista y no se reporta.
  const yaAvise = async (ids: number[]) => {
    if (ids.length > 1 && !confirm(`¿Marcar ${ids.length} envíos como ya avisados por fuera? No se reportarán desde el Reportador.`)) return
    setError(null); setAviso(null)
    const res = await fetch('/api/despachos/tealca', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'fuera', ids }),
    })
    if (!res.ok) { setError('No se pudo marcar'); return }
    setAvisadas(ids)
    await cargar()
    window.dispatchEvent(new Event('reportador:pendientes'))
  }
  const deshacer = async () => {
    if (!avisadas) return
    const res = await fetch('/api/despachos/tealca', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'deshacer', ids: avisadas }),
    })
    if (!res.ok) { setError('No se pudo deshacer'); return }
    setAvisadas(null)
    await cargar()
    window.dispatchEvent(new Event('reportador:pendientes'))
  }
  const alternar = (id: number) => setMarcadas(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  const cambiarDigitos = async (n: number) => {
    if (!Number.isInteger(n) || n < 4 || n > 20) return
    const res = await fetch('/api/despachos/tealca', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ digitos: n }),
    })
    if (res.ok) setDigitos(n)
  }

  // Enter pasa a la siguiente casilla: se escribe una guía tras otra sin usar el mouse.
  const siguiente = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const todas = Array.from(e.currentTarget.closest('table')?.querySelectorAll<HTMLInputElement>('input[data-guia]') ?? [])
    todas[todas.indexOf(e.currentTarget) + 1]?.focus()
  }

  if (envios.length === 0) return avisadas ? (
    <section className="bg-white rounded-xl border border-neutral-200 shadow-sm px-4 py-3 text-xs text-neutral-600">
      {avisadas.length === 1 ? '1 envío marcado' : `${avisadas.length} envíos marcados`} «Ya avisé».{' '}
      <button onClick={deshacer} className="underline underline-offset-2">Deshacer</button>
    </section>
  ) : null
  return (
    <section className="bg-white rounded-xl border border-neutral-200 shadow-sm">
      <div className="px-4 py-3 border-b border-neutral-100 flex flex-wrap items-center gap-3">
        <h2 className="text-sm font-semibold text-neutral-800">{hayAgencias ? 'Guías Tealca y otras agencias' : 'Guías Tealca'}</h2>
        <span className="text-xs text-green-700">{conGuia} con guía</span>
        <span className="text-xs text-amber-700">{envios.length - conGuia} sin guía</span>
        <input value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar destinatario o venta…"
               className="border border-neutral-300 rounded px-2 py-1 text-xs ml-auto w-56" />
        {isAdmin && (
          <label className="text-xs text-neutral-500 flex items-center gap-1" title="Largo exigido de la guía final de Tealca">
            Dígitos
            <input type="number" min={4} max={20} defaultValue={digitos} key={digitos}
                   onBlur={e => cambiarDigitos(parseInt(e.target.value, 10))}
                   className="border border-neutral-300 rounded px-1 py-0.5 w-14 text-xs" />
          </label>
        )}
        {marcadas.size > 0 && (
          <button onClick={() => yaAvise([...marcadas])} title="Ya les pasé la guía por fuera: no se reportan desde el Reportador"
                  className="text-xs rounded border border-neutral-300 px-2 py-1 hover:bg-neutral-50">Ya avisé ({marcadas.size})</button>
        )}
        <button onClick={guardar} disabled={guardando || cambios.length === 0 || hayProblemas} className="btn-primary text-xs">
          {guardando ? 'Guardando…' : `Guardar guías (${cambios.length})`}
        </button>
      </div>
      <p className="px-4 pt-2 text-xs text-neutral-500">
        Escribe la guía que asignó Tealca a cada destinatario (la de la foto o el correo), no la pre-guía de la etiqueta.
        Debe tener {digitos} dígitos y no puede repetirse.
        {hayAgencias && <> En los de <b>otra agencia</b> (MRW, Domesa…) va la guía que te dio la agencia: letras, números o guiones; se avisan solo por API (Reportar por API), con el nombre de la agencia.</>}
        {' '}Los envíos con guía se reportan al comprador desde el Reportador.
        Si ya le pasaste la guía al comprador por fuera, toca <b>Ya avisé</b> y no se reporta.
      </p>
      {avisadas && (
        <div className="mx-4 mt-2 bg-neutral-50 border border-neutral-200 text-neutral-700 px-3 py-1.5 rounded text-xs">
          {avisadas.length === 1 ? '1 envío marcado' : `${avisadas.length} envíos marcados`} «Ya avisé»: no se reportan. Quedan en Reportador → Historial.{' '}
          <button onClick={deshacer} className="underline underline-offset-2">Deshacer</button>
        </div>
      )}
      {sinCerrar > 0 && (
        <p className="mx-4 mt-2 bg-amber-50 border border-amber-300 text-amber-900 px-3 py-1.5 rounded text-xs">
          <b>{sinCerrar === 1 ? '1 guía guardada todavía no se puede reportar' : `${sinCerrar} guías guardadas todavía no se pueden reportar`}:</b>{' '}
          falta cerrar la jornada en <Link href="/despachos" className="underline underline-offset-2">Despachos</Link>.
        </p>
      )}
      {error && <div className="mx-4 mt-2 bg-red-50 border border-red-200 text-red-700 px-3 py-1.5 rounded text-xs">{error}</div>}
      {aviso && <div className="mx-4 mt-2 bg-green-50 border border-green-200 text-green-800 px-3 py-1.5 rounded text-xs">{aviso}</div>}
      <div className="overflow-x-auto">
        <table className="w-full text-sm mt-2">
          <thead className="bg-neutral-50 text-xs text-neutral-500">
            <tr>
              <th className="pl-3 py-2 w-6">
                <input type="checkbox" aria-label="Marcar todos" checked={visibles.length > 0 && visibles.every(e => marcadas.has(e.id))}
                       onChange={ev => setMarcadas(ev.target.checked ? new Set(visibles.map(e => e.id)) : new Set())} />
              </th>
              <th className="px-3 py-2 text-left">Fecha</th>
              <th className="px-3 py-2 text-left">Destinatario</th>
              <th className="px-3 py-2 text-left">Remitente</th>
              <th className="px-3 py-2 text-left">Venta</th>
              <th className="px-3 py-2 text-left">{hayAgencias ? 'Pre-guía / agencia' : 'Pre-guía'}</th>
              <th className="px-3 py-2 text-left">Guía final</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {visibles.map(e => {
              const err = erroresApi[e.id] ?? problemas[e.id]
              return (
                <tr key={e.id} className="border-t border-neutral-100 align-middle">
                  <td className="pl-3 py-1.5"><input type="checkbox" checked={marcadas.has(e.id)} onChange={() => alternar(e.id)} aria-label="Marcar" /></td>
                  <td className="px-3 py-1.5 text-xs text-neutral-500 whitespace-nowrap">{fechaHora(e.generated_at)}</td>
                  <td className="px-3 py-1.5 font-medium">{e.destinatario ?? '—'}</td>
                  <td className="px-3 py-1.5 text-xs">{e.remitente?.slice(0, 22) ?? '—'}</td>
                  <td className="px-3 py-1.5 font-mono text-xs">{e.venta}</td>
                  <td className="px-3 py-1.5 font-mono text-xs text-neutral-400">
                    {e.carrier === 'AGENCIA'
                      ? <span className="px-1.5 py-0.5 rounded-full bg-violet-100 text-violet-800 font-sans">{e.agencia ?? 'Otra agencia'}</span>
                      : e.pre_guia ?? '—'}
                  </td>
                  <td className="px-3 py-1.5">
                    <div className="flex items-center gap-2">
                      <input data-guia value={valorDe(e)} inputMode={e.carrier === 'AGENCIA' ? 'text' : 'numeric'} maxLength={e.carrier === 'AGENCIA' ? 40 : 20}
                             onChange={ev => setValores(v => ({ ...v, [e.id]: ev.target.value.replace(/\s+/g, '').toUpperCase() }))}
                             onKeyDown={siguiente}
                             className={`border rounded px-2 py-1 text-sm font-mono w-40 ${err ? 'border-red-400 bg-red-50' : 'border-neutral-300'}`} />
                      {err
                        ? <span className="text-xs text-red-700">{err}</span>
                        : valorDe(e).trim() !== '' && <span className="text-xs text-green-700">✓</span>}
                      {!err && e.guia_final && !e.jornada_cerrada && <span className="text-xs text-amber-700 whitespace-nowrap">Falta cerrar la jornada</span>}
                    </div>
                  </td>
                  <td className="px-3 py-1.5">
                    <div className="flex items-center justify-end gap-3 whitespace-nowrap">
                      {/* 01-12: el comprador de otra agencia terminó llenando MercadoEnvíos: sale de aquí (su etiqueta queda cancelada). */}
                      {e.carrier === 'AGENCIA' && <BotonCambioME pack={e.venta} corto impresa onCambio={() => { void cargar() }} />}
                      <button onClick={() => yaAvise([e.id])} title="Ya le pasé la guía al comprador por fuera: no se reporta"
                              className="text-xs text-neutral-500 hover:text-neutral-900 underline underline-offset-2 whitespace-nowrap">Ya avisé</button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
