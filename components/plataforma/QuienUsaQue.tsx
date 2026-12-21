'use client'
import { useEffect, useState } from 'react'
import { nombreUso, PANTALLAS, AUTOMATICAS_USO } from '@/lib/usoNombres'

// Plataforma → Quién usa qué (06-12-2026, el dueño, mig. 211): qué pantallas y momentos clave usa cada cliente.
// Sale de /api/plataforma/uso-pantallas. Registra desde el 06-12-2026: lo de antes no existe.

interface FilaGlobal { tipo: string; clave: string; empresas: number; personas: number; veces: number; ultima: string; quienes: string[] }
interface FilaAuto { clave: string; empresas?: number; ejecuciones: number; items: number; fallos: number; ultima: string }
interface FilaEmpresa { tipo: string; clave: string; dias: number; veces: number; ultima: string; personas: string }

const fecha = (iso: string) => new Date(iso).toLocaleString('es-VE', { timeZone: 'America/Caracas', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

function Periodo({ dias, onDias, opciones }: { dias: number; onDias: (d: number) => void; opciones: number[] }) {
  return (
    <div className="inline-flex rounded-lg bg-neutral-100 p-0.5" aria-label="Período">
      {opciones.map(d => (
        <button key={d} type="button" onClick={() => onDias(d)}
          className={`rounded-md px-2.5 py-0.5 text-xs tabular-nums transition-colors ${dias === d ? 'bg-white font-medium text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-800'}`}>
          {d} días
        </button>
      ))}
    </div>
  )
}

function useDatos<T>(url: string) {
  const [d, setD] = useState<T | null | undefined>(undefined)
  useEffect(() => {
    let vivo = true
    setD(undefined)
    fetch(url, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(j => { if (vivo) setD(j) }).catch(() => { if (vivo) setD(null) })
    return () => { vivo = false }
  }, [url])
  return d
}

/** Todas las pantallas: cuántas empresas y personas las usan (sin tus empresas ni las internas). */
export function QuienUsaQue() {
  const [dias, setDias] = useState(30)
  const [ver, setVer] = useState<'vista' | 'clic' | 'accion' | 'radar' | 'auto' | 'nunca'>('vista')
  const d = useDatos<{ filas: FilaGlobal[]; empresas: number; autos: FilaAuto[] }>(`/api/plataforma/uso-pantallas?dias=${dias}`)
  const filas = (d?.filas ?? []).filter(f => f.tipo === ver)
  // Nunca usado: pantallas conocidas sin ninguna visita en el período (sale de cruzar PANTALLAS con lo registrado).
  const vistas = (d?.filas ?? []).filter(f => f.tipo === 'vista').map(f => f.clave.split('?')[0])
  // Botones que SE MOSTRARON (catálogo) y nadie tocó en el período.
  const tocados = new Set((d?.filas ?? []).filter(f => f.tipo === 'clic').map(f => f.clave))
  const sinClic = (d?.filas ?? []).filter(f => f.tipo === 'boton' && !tocados.has(f.clave))
  const sinUso = PANTALLAS.filter(([r]) => !vistas.some(v => v === r || v.startsWith(r + '/')))
  const max = Math.max(1, ...filas.map(f => f.empresas))
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Periodo dias={dias} onDias={setDias} opciones={[7, 30, 90]} />
        <div className="inline-flex rounded-lg bg-neutral-100 p-0.5">
          {([['vista', 'Pantallas'], ['clic', 'Botones'], ['accion', 'Momentos clave'], ['radar', 'Radar'], ['auto', 'Automatizaciones'], ['nunca', 'Nunca usado']] as const).map(([k, t]) => (
            <button key={k} type="button" onClick={() => setVer(k)}
              className={`rounded-md px-2.5 py-0.5 text-xs transition-colors ${ver === k ? 'bg-white font-medium text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-800'}`}>{t}</button>
          ))}
        </div>
        {d && <span className="text-xs text-neutral-500">{d.empresas} {d.empresas === 1 ? 'empresa entró' : 'empresas entraron'} en {dias} días · registra desde el 06-12-2026</span>}
      </div>
      {d === undefined ? <div className="h-24 animate-pulse rounded-lg bg-neutral-100" />
        : d === null ? <p className="text-sm text-red-700">No se pudo cargar. Recarga la página.</p>
        : ver === 'auto' ? (
          <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
            <p className="px-3 pt-2 text-xs text-neutral-500">Cuántas veces trabajó cada automatización (solo pasadas que hicieron algo, y las diarias). Incluye tus empresas.</p>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-neutral-500"><tr><th className="px-3 py-2 font-medium">Automatización</th><th className="px-3 py-2 text-right font-medium">Empresas</th>
                <th className="px-3 py-2 text-right font-medium">Pasadas</th><th className="px-3 py-2 text-right font-medium">Hizo</th><th className="px-3 py-2 text-right font-medium">Fallos</th><th className="px-3 py-2 font-medium">Última</th></tr></thead>
              <tbody className="divide-y divide-neutral-100">
                {(d.autos ?? []).map(a => (
                  <tr key={a.clave}><td className="px-3 py-2">{AUTOMATICAS_USO[a.clave] ?? a.clave}</td><td className="px-3 py-2 text-right tabular-nums">{a.empresas ?? 0}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{a.ejecuciones}</td><td className="px-3 py-2 text-right tabular-nums">{a.items}</td>
                    <td className={`px-3 py-2 text-right tabular-nums ${a.fallos ? 'text-red-700' : ''}`}>{a.fallos}</td><td className="whitespace-nowrap px-3 py-2 text-xs text-neutral-500">{fecha(a.ultima)}</td></tr>
                ))}
                {Object.keys(AUTOMATICAS_USO).filter(k => !(d.autos ?? []).some(a => a.clave === k)).map(k => (
                  <tr key={k} className="text-neutral-400"><td className="px-3 py-2">{AUTOMATICAS_USO[k]}</td><td colSpan={5} className="px-3 py-2 text-right text-xs">Sin actividad en {dias} días</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )
        : ver === 'nunca' ? (
          <div className="rounded-lg border border-neutral-200 bg-white p-3 text-sm">
            <p className="mb-2 text-xs text-neutral-500">Pantallas sin ninguna visita en {dias} días (clientes, sin tus empresas ni las internas). Con pocos clientes o pocos días no es motivo para borrar: espera 60-90 días de datos.</p>
            {sinUso.length ? <ul className="grid gap-1 sm:grid-cols-2">{sinUso.map(([r, n]) => <li key={r} className="flex justify-between gap-2 rounded bg-neutral-50 px-2 py-1"><span>{n}</span><span className="text-xs text-neutral-400">{r}</span></li>)}</ul>
              : <p className="text-neutral-500">Todas las pantallas tuvieron al menos una visita.</p>}
            <h4 className="mb-1 mt-4 text-xs font-semibold uppercase tracking-wide text-neutral-500">Botones que se mostraron y nadie tocó</h4>
            {sinClic.length ? <ul className="grid gap-1 sm:grid-cols-2">{sinClic.slice(0, 300).map(f => <li key={f.clave} className="flex justify-between gap-2 rounded bg-neutral-50 px-2 py-1"><span className="min-w-0 truncate">{nombreUso('boton', f.clave)}</span><span className="shrink-0 text-xs text-neutral-400">visto en {f.empresas} {f.empresas === 1 ? 'empresa' : 'empresas'}</span></li>)}</ul>
              : <p className="text-neutral-500">Todavía no hay catálogo o todos los botones vistos tuvieron algún clic (el catálogo registra desde el 21-12-2026).</p>}
          </div>
        )
        : !filas.length ? <p className="text-sm text-neutral-500">Todavía no hay nada registrado en este período{ver === 'clic' ? ' (los botones se registran desde el 21-12-2026)' : ''}.</p>
        : (
          <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-neutral-50 text-left text-xs text-neutral-500">
                <tr><th className="px-3 py-2 font-medium">{ver === 'accion' ? 'Momento' : ver === 'clic' ? 'Botón' : 'Pantalla o filtro'}</th><th className="px-3 py-2 font-medium">Empresas</th>
                  <th className="px-3 py-2 text-right font-medium">Personas</th><th className="px-3 py-2 text-right font-medium">Veces</th>
                  <th className="px-3 py-2 font-medium">Última</th></tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {filas.map(f => (
                  <tr key={f.tipo + f.clave} className="align-top">
                    <td className="px-3 py-2 text-neutral-900">{nombreUso(f.tipo, f.clave)}</td>
                    <td className="px-3 py-2" title={(f.quienes ?? []).join(', ') + (f.empresas > 6 ? '…' : '')}>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-20 rounded-full bg-neutral-100"><div className="h-1.5 rounded-full bg-lime-500" style={{ width: `${(f.empresas / max) * 100}%` }} /></div>
                        <span className="tabular-nums">{f.empresas}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{f.personas}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{f.veces}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-neutral-500">{fecha(f.ultima)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </div>
  )
}

/** Ficha del cliente: qué pantallas abrió y qué momentos clave hizo. */
export function PantallasFicha({ empresaId }: { empresaId: number }) {
  const [dias, setDias] = useState(30)
  const d = useDatos<{ filas: FilaEmpresa[] }>(`/api/plataforma/uso-pantallas?dias=${dias}&empresa=${empresaId}`)
  const filas = (d?.filas ?? []).filter(f => f.tipo !== 'boton')   // el catálogo de botones solo sirve en «Nunca usado»
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Pantallas que abrió</h4>
        <Periodo dias={dias} onDias={setDias} opciones={[7, 30]} />
      </div>
      {d === undefined ? <div className="h-10 animate-pulse rounded bg-neutral-100" />
        : d === null ? <p className="text-xs text-red-700">No se pudo cargar.</p>
        : !filas.length ? <p className="text-xs text-neutral-400">Nada en {dias} días (se registra desde el 06-12-2026).</p>
        : (
          <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white text-xs">
            {filas.map(f => (
              <li key={f.tipo + f.clave} className="flex items-baseline gap-2 px-2.5 py-1.5" title={f.personas}>
                <span className={`min-w-0 flex-1 truncate ${f.tipo === 'accion' ? 'text-lime-800' : f.tipo === 'radar' ? 'text-sky-800' : 'text-neutral-800'}`}>{f.tipo === 'accion' ? '★ ' : f.tipo === 'clic' ? '▸ ' : ''}{nombreUso(f.tipo, f.clave)}</span>
                <span className="shrink-0 tabular-nums text-neutral-500">{f.dias} {f.dias === 1 ? 'día' : 'días'} · {f.veces}×</span>
                <span className="shrink-0 whitespace-nowrap text-neutral-400">{fecha(f.ultima)}</span>
              </li>
            ))}
          </ul>
        )}
    </div>
  )
}
