'use client'
import { useEffect, useState } from 'react'
import { Tabs, Cargando } from '@/components/ui'
import { EncabezadoInfo } from '@/components/ui/Info'
import { usePersistedTab } from '@/lib/usePersistedTab'
import type { Agotada, EnviosCuenta } from '@/lib/negocioML'

// Reportes en la FASE 1 del inventario (02-12, el dueño). La misma pantalla de Reportes, con lo que se llena solo desde
// MercadoLibre: agotadas que se vendían y los cobros de envíos de MercadoEnvíos (VE). Solo lectura. Datos: /api/negocio.
type Tab = 'agotadas' | 'envios'
interface DatosEnvios { mes: string; bcv: number | null; bcvFecha: string | null; cuentas: EnviosCuenta[] }

const n = (x: number) => x.toLocaleString('de-DE')
const usd = (x: number, dec = 0) => '$' + x.toLocaleString('de-DE', { minimumFractionDigits: dec, maximumFractionDigits: dec })
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const nombreMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`

async function pedir<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: 'no-store' })
  const j = await r.json().catch(() => null)
  if (!r.ok || !j) throw new Error(j?.error || `Error ${r.status}`)
  return j as T
}

function Aviso({ children }: { children: React.ReactNode }) {
  return <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{children}</div>
}

export function Agotadas() {
  const [d, setD] = useState<Agotada[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let vivo = true
    pedir<{ agotadas: Agotada[] }>('/api/negocio?agotadas=1').then(j => { if (vivo) setD(j.agotadas) })
      .catch(e => { console.error('[reportes fase 1] agotadas', e); if (vivo) setError(`No se pudieron cargar las agotadas: ${e.message}`) })
    return () => { vivo = false }
  }, [])
  if (error) return <Aviso>{error}</Aviso>
  if (!d) return <Cargando filas={4} />
  return (
    <div className="space-y-2">
      <p className="text-sm text-neutral-500">Publicaciones sin stock en MercadoLibre que tuvieron ventas en los últimos 30 días. Lo perdido es una estimación con su ritmo de venta.</p>
      {d.length === 0 ? (
        <div className="rounded-xl border border-neutral-200 bg-white px-4 py-8 text-center text-sm text-neutral-600 shadow-sm">No tienes publicaciones agotadas que se estuvieran vendiendo.</div>
      ) : (
        <ul className="divide-y divide-neutral-100 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm">
          {d.map((g, i) => (
            <li key={i} className="flex items-center gap-3 px-4 py-2.5">
              {g.imagen
                ? <img src={g.imagen} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded-md border border-neutral-200 bg-white object-contain" />
                : <span className="h-10 w-10 shrink-0 rounded-md border border-neutral-200 bg-neutral-100" aria-hidden />}
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-sm text-neutral-900 sm:truncate" title={g.titulo}>
                  {g.titulo}{g.variante && <span className="text-neutral-500"> · {g.variante}</span>}
                </p>
                <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-neutral-500">
                  <span>Agotada hace {g.dias} {g.dias === 1 ? 'día' : 'días'}</span>
                  {g.permalink && <a href={g.permalink} target="_blank" rel="noreferrer" className="font-medium text-sky-700 hover:underline">Ver en ML ↗</a>}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <span className="num block text-sm font-semibold text-red-600">≈ {n(g.perdidas)}</span>
                <span className="block text-[11px] text-neutral-500">{g.perdidas === 1 ? 'venta perdida' : 'ventas perdidas'}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Dato({ t, v, sub, cls = 'text-neutral-900' }: { t: string; v: string; sub?: string; cls?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-neutral-500">{t}</div>
      <div className={`num truncate text-sm font-semibold ${cls}`}>{v}</div>
      {sub && <div className="num text-xs text-neutral-500">{sub}</div>}
    </div>
  )
}

export function CobrosEnvios() {
  const [d, setD] = useState<DatosEnvios | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function ver() {
    setCargando(true); setError(null)
    try { setD(await pedir<DatosEnvios>('/api/negocio?envios=')) }
    catch (e) { console.error('[reportes fase 1] envíos', e); setError(`No se pudieron consultar los cobros de envíos: ${e instanceof Error ? e.message : 'error'}`) }
    finally { setCargando(false) }
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-neutral-500">Lo que MercadoEnvíos debía cobrarte por tus guías del mes pasado (por el peso de cada publicación) contra lo que te facturó.</p>
      {!d && (
        <button type="button" onClick={ver} disabled={cargando} className="btn-secondary text-sm disabled:opacity-60">
          {cargando ? 'Consultando a MercadoLibre…' : 'Ver cobros del mes pasado'}
        </button>
      )}
      {error && <Aviso>{error}</Aviso>}
      {d && (d.cuentas.length === 0
        ? <div className="rounded-xl border border-neutral-200 bg-white px-4 py-8 text-center text-sm text-neutral-600 shadow-sm">Sin guías ni cobros de envíos en {nombreMes(d.mes)}.</div>
        : (
          <div className="space-y-3">
            <p className="text-xs text-neutral-500">{nombreMes(d.mes)}{d.bcv ? ` · BCV ${d.bcv.toLocaleString('de-DE')}` : ''}</p>
            {d.cuentas.map(c => {
              const dif = c.facturadoUsd != null ? c.facturadoUsd - c.calculadoUsd : null
              return (
                <div key={c.cuenta} className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
                  <div className="text-sm font-semibold text-neutral-800">{c.cuenta}</div>
                  <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
                    <Dato t="Guías" v={n(c.envios)} />
                    <Dato t="Debía cobrar" v={usd(c.calculadoUsd, 2)} />
                    <Dato t="Facturó" v={c.facturadoUsd != null ? usd(c.facturadoUsd, 2) : c.sinFacturar ? 'Aún no lo factura' : '—'}
                      sub={c.facturadoBs != null ? `Bs ${c.facturadoBs.toLocaleString('de-DE', { maximumFractionDigits: 0 })}` : undefined} />
                    <Dato t="Diferencia" v={dif == null ? '—' : `${dif > 0 ? '+' : ''}${usd(dif, 2)}`}
                      cls={dif == null ? 'text-neutral-400' : dif > 1 ? 'text-red-600' : 'text-emerald-700'} />
                  </div>
                  {c.sinPeso > 0 && <p className="mt-2 text-xs text-amber-700">{c.sinPeso} {c.sinPeso === 1 ? 'guía' : 'guías'} sin peso: {c.sinPeso === 1 ? 'se estimó' : 'se estimaron'} con el promedio.</p>}
                  {c.error && <p className="mt-1 break-words text-xs text-red-600">No se pudo leer la factura de MercadoLibre: {c.error}</p>}
                </div>
              )
            })}
          </div>
        ))}
    </div>
  )
}

export default function ReportesFase1({ pais }: { pais: string }) {
  const [guardada, setTab] = usePersistedTab<Tab>('tab:reportes-fase1', 'agotadas')
  const tab: Tab = pais !== 'VE' ? 'agotadas' : guardada
  const items = [
    { value: 'agotadas' as Tab, label: 'Agotadas que se vendían' },
    ...(pais === 'VE' ? [{ value: 'envios' as Tab, label: 'Cobros de envíos ME' }] : []),
  ]
  return (
    <div className="space-y-4">
      <EncabezadoInfo title="Reportes" subtitle="Lo que sale solo de tu MercadoLibre. El resumen de ventas está en el Inicio."
        info={<><li><b className="font-medium text-neutral-800">Agotadas que se vendían</b>: publicaciones sin stock en ML que venían vendiendo y cuánto dejaste de vender (estimado).</li>
          {pais === 'VE' && <li><b className="font-medium text-neutral-800">Cobros de envíos ME</b>: lo que MercadoEnvíos debía cobrarte por tus guías del mes pasado contra lo que te facturó.</li>}
          <li>Estás en el <b className="font-medium text-neutral-800">Inventario Básico</b>: se llena solo desde MercadoLibre. Ventas, compras y stock llegan con el Inventario Completo.</li></>} />
      <Tabs value={tab} onChange={setTab} items={items} />
      {tab === 'agotadas' ? <Agotadas /> : <CobrosEnvios />}
    </div>
  )
}
