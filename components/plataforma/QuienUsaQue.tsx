'use client'
import { useEffect, useState } from 'react'
import { nombreUso } from '@/lib/usoNombres'

// Plataforma → Quién usa qué (06-12-2026, el dueño, mig. 211): qué pantallas y momentos clave usa cada cliente.
// Sale de /api/plataforma/uso-pantallas. Registra desde el 06-12-2026: lo de antes no existe.

interface FilaGlobal { tipo: string; clave: string; empresas: number; personas: number; veces: number; ultima: string; quienes: string[] }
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
  const [ver, setVer] = useState<'vista' | 'accion' | 'radar'>('vista')
  const d = useDatos<{ filas: FilaGlobal[]; empresas: number }>(`/api/plataforma/uso-pantallas?dias=${dias}`)
  const filas = (d?.filas ?? []).filter(f => f.tipo === ver)
  const max = Math.max(1, ...filas.map(f => f.empresas))
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Periodo dias={dias} onDias={setDias} opciones={[7, 30, 90]} />
        <div className="inline-flex rounded-lg bg-neutral-100 p-0.5">
          {([['vista', 'Pantallas'], ['accion', 'Momentos clave'], ['radar', 'Radar']] as const).map(([k, t]) => (
            <button key={k} type="button" onClick={() => setVer(k)}
              className={`rounded-md px-2.5 py-0.5 text-xs transition-colors ${ver === k ? 'bg-white font-medium text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-800'}`}>{t}</button>
          ))}
        </div>
        {d && <span className="text-xs text-neutral-500">{d.empresas} {d.empresas === 1 ? 'empresa entró' : 'empresas entraron'} en {dias} días · registra desde el 06-12-2026</span>}
      </div>
      {d === undefined ? <div className="h-24 animate-pulse rounded-lg bg-neutral-100" />
        : d === null ? <p className="text-sm text-red-700">No se pudo cargar. Recarga la página.</p>
        : !filas.length ? <p className="text-sm text-neutral-500">Todavía no hay nada registrado en este período.</p>
        : (
          <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-neutral-50 text-left text-xs text-neutral-500">
                <tr><th className="px-3 py-2 font-medium">{ver === 'accion' ? 'Momento' : 'Pantalla o filtro'}</th><th className="px-3 py-2 font-medium">Empresas</th>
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
  const filas = d?.filas ?? []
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
                <span className={`min-w-0 flex-1 truncate ${f.tipo === 'accion' ? 'text-lime-800' : f.tipo === 'radar' ? 'text-sky-800' : 'text-neutral-800'}`}>{f.tipo === 'accion' ? '★ ' : ''}{nombreUso(f.tipo, f.clave)}</span>
                <span className="shrink-0 tabular-nums text-neutral-500">{f.dias} {f.dias === 1 ? 'día' : 'días'} · {f.veces}×</span>
                <span className="shrink-0 whitespace-nowrap text-neutral-400">{fecha(f.ultima)}</span>
              </li>
            ))}
          </ul>
        )}
    </div>
  )
}
