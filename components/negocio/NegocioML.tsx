'use client'
import { useState } from 'react'
import { cambio } from '@/lib/resumenAtencion'
import { textoRango, type RangoInicio, type PeriodoInicio } from '@/lib/rangoInicio'
import type { Agotada, Cifras, EnviosCuenta, ResumenNegocio } from '@/lib/negocioML'

// Automatizaciones → Tu negocio (02-12, fase 1 del inventario). SOLO LECTURA: lo que ya se sincroniza de MercadoLibre.
// No registra ventas ni mueve stock. Datos: /api/negocio (lib/negocioML.ts).
export type DatosNegocio = ResumenNegocio & { rango: RangoInicio; agotadas: Agotada[]; moneda: string }
interface DatosEnvios { mes: string; bcv: number | null; bcvFecha: string | null; cuentas: EnviosCuenta[] }

const n = (x: number) => x.toLocaleString('de-DE')
const usd = (x: number, dec = 0) => '$' + x.toLocaleString('de-DE', { minimumFractionDigits: dec, maximumFractionDigits: dec })
const PERIODOS: { v: PeriodoInicio; t: string }[] = [
  { v: 'today', t: 'Hoy' }, { v: 'month', t: 'Mes' }, { v: 'quarter', t: 'Trim.' }, { v: 'year', t: 'Año' },
]
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const nombreMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`

function Cambio({ ahora, antes, menosEsMejor = false }: { ahora: number; antes: number; menosEsMejor?: boolean }) {
  if (!antes) return ahora ? <span className="text-neutral-400">antes 0</span> : null
  const c = cambio(ahora, antes)!
  if (c === 0) return <span className="text-neutral-500">igual</span>
  const bueno = menosEsMejor ? c < 0 : c > 0
  return <span className={bueno ? 'text-emerald-600' : 'text-red-600'}>{c > 0 ? '▲' : '▼'} {Math.abs(c)}%</span>
}

function Tarjeta({ titulo, valor, ahora, antes, menosEsMejor, detalle }: {
  titulo: string; valor: string; ahora: number; antes: number; menosEsMejor?: boolean; detalle?: string
}) {
  return (
    <div className="min-w-0 rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 shadow-sm">
      <div className="truncate text-xs font-medium text-neutral-500">{titulo}</div>
      <div className="num mt-0.5 truncate text-lg font-semibold tracking-tight text-neutral-900">{valor}</div>
      <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs">
        <Cambio ahora={ahora} antes={antes} menosEsMejor={menosEsMejor} />
        {detalle && <span className="num text-neutral-500">{detalle}</span>}
      </div>
    </div>
  )
}

function Seccion({ titulo, ayuda, children }: { titulo: string; ayuda?: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 space-y-2 rounded-xl border border-neutral-200 bg-white p-3.5 shadow-sm">
      <div>
        <h2 className="text-sm font-semibold text-neutral-700">{titulo}</h2>
        {ayuda && <p className="text-xs text-neutral-500">{ayuda}</p>}
      </div>
      {children}
    </section>
  )
}

/** Facturación acumulada: período actual contra el anterior (mismo día del período). */
function Grafico({ serie }: { serie: ResumenNegocio['serie'] }) {
  const W = 600, H = 160, P = 4
  const max = Math.max(1, ...serie.map(s => Math.max(s.actual ?? 0, s.anterior ?? 0)))
  const x = (i: number) => P + (serie.length <= 1 ? 0 : (i / (serie.length - 1)) * (W - 2 * P))
  const y = (v: number) => H - P - (v / max) * (H - 2 * P)
  const linea = (k: 'actual' | 'anterior') =>
    serie.map((s, i) => (s[k] == null ? null : `${x(i)},${y(s[k]!)}`)).filter(Boolean).join(' ')
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-40 w-full" preserveAspectRatio="none" role="img" aria-label="Facturación acumulada">
        <polyline points={linea('anterior')} fill="none" stroke="#a3a3a3" strokeWidth={2} strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
        <polyline points={linea('actual')} fill="none" stroke="#0284c7" strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-1 flex gap-4 text-xs text-neutral-500">
        <span className="flex items-center gap-1"><span className="inline-block h-0.5 w-4 bg-sky-600" /> Este período</span>
        <span className="flex items-center gap-1"><span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-neutral-400" /> Período anterior</span>
      </div>
    </div>
  )
}

export default function NegocioML({ inicial, pais }: { inicial: DatosNegocio | null; pais: string }) {
  const [d, setD] = useState<DatosNegocio | null>(inicial)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(inicial ? null : 'No se pudieron cargar tus datos de MercadoLibre. Prueba de nuevo en un momento.')
  const [envios, setEnvios] = useState<DatosEnvios | null>(null)
  const [cargandoEnvios, setCargandoEnvios] = useState(false)
  const [errorEnvios, setErrorEnvios] = useState<string | null>(null)

  async function cargar(periodo: PeriodoInicio) {
    setCargando(true); setError(null)
    try {
      const r = await fetch(`/api/negocio?period=${periodo}`)
      const j = await r.json().catch(() => null)
      if (!r.ok || !j) throw new Error(j?.error || `Error ${r.status}`)
      setD(j)
    } catch (e) {
      console.error('[negocio] período', e)
      setError(`No se pudo cargar el período: ${e instanceof Error ? e.message : 'error'}`)
    } finally { setCargando(false) }
  }

  async function verEnvios() {
    setCargandoEnvios(true); setErrorEnvios(null)
    try {
      const r = await fetch('/api/negocio?envios=')
      const j = await r.json().catch(() => null)
      if (!r.ok || !j) throw new Error(j?.error || `Error ${r.status}`)
      setEnvios(j)
    } catch (e) {
      console.error('[negocio] envíos', e)
      setErrorEnvios(`No se pudieron consultar los cobros de envíos: ${e instanceof Error ? e.message : 'error'}`)
    } finally { setCargandoEnvios(false) }
  }

  const a: Cifras | undefined = d?.actual, b: Cifras | undefined = d?.anterior
  const ticket = (c?: Cifras) => (c && c.ventas ? c.monto / c.ventas : 0)

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-neutral-900">Tu negocio</h1>
          <p className="text-sm text-neutral-500">
            Lo que pasa en tus cuentas de MercadoLibre, sin cargar nada.
            {d && <> · {textoRango(d.rango.desde, d.rango.hasta)} contra {textoRango(d.rango.antesDesde, d.rango.antesHasta)}</>}
          </p>
        </div>
        <div className="flex rounded-lg border border-neutral-200 bg-white p-0.5 text-sm shadow-sm">
          {PERIODOS.map(p => (
            <button key={p.v} type="button" disabled={cargando} onClick={() => cargar(p.v)}
              className={`rounded-md px-3 py-1.5 font-medium transition ${d?.rango.periodo === p.v ? 'bg-sky-600 text-white' : 'text-neutral-600 hover:bg-neutral-100'} disabled:opacity-60`}>
              {p.t}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {d && !d.historial && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Tus ventas guardadas no llegan al inicio del período anterior: la comparación puede salir más baja de lo real.
        </div>
      )}

      {d && a && b && (
        <div className={`space-y-4 ${cargando ? 'opacity-60' : ''}`}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <Tarjeta titulo="Ventas en ML" valor={n(a.ventas)} ahora={a.ventas} antes={b.ventas} />
            <Tarjeta titulo="Unidades" valor={n(a.unidades)} ahora={a.unidades} antes={b.unidades} />
            <Tarjeta titulo={d.moneda === 'COP' ? 'Facturación (COP)' : 'Facturación'} valor={usd(a.monto)} ahora={a.monto} antes={b.monto}
              detalle={pais === 'VE' ? 'a tasa BCV del día' : undefined} />
            <Tarjeta titulo="Ticket promedio" valor={usd(ticket(a), 2)} ahora={ticket(a)} antes={ticket(b)} />
            <Tarjeta titulo="No concretadas" valor={n(a.noConcretadas)} ahora={a.noConcretadas} antes={b.noConcretadas} menosEsMejor
              detalle={a.ventas ? `${Math.round((a.noConcretadas / a.ventas) * 100)}% de las ventas` : undefined} />
          </div>

          <Seccion titulo="Facturación acumulada" ayuda="Día a día, contra el mismo día del período anterior.">
            <Grafico serie={d.serie} />
          </Seccion>

          <div className="grid gap-4 lg:grid-cols-2">
            <Seccion titulo="Por cuenta">
              {d.cuentas.length === 0 ? <p className="text-sm text-neutral-500">Sin ventas en este período.</p> : (
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-xs text-neutral-500"><th className="py-1 font-medium">Cuenta</th><th className="py-1 text-right font-medium">Ventas</th><th className="py-1 text-right font-medium">Facturación</th></tr></thead>
                  <tbody>
                    {d.cuentas.map(k => (
                      <tr key={k.cuenta} className="border-t border-neutral-100">
                        <td className="truncate py-1.5 font-medium text-neutral-800">{k.cuenta}</td>
                        <td className="num py-1.5 text-right">{n(k.ventas)} <span className="text-xs"><Cambio ahora={k.ventas} antes={k.antes} /></span></td>
                        <td className="num py-1.5 text-right">{usd(k.monto)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Seccion>

            <Seccion titulo="Lo más vendido" ayuda="Por publicación, en unidades.">
              {d.top.length === 0 ? <p className="text-sm text-neutral-500">Sin ventas en este período.</p> : (
                <ol className="space-y-1 text-sm">
                  {d.top.map((t, i) => (
                    <li key={t.titulo} className="flex items-baseline gap-2 border-t border-neutral-100 pt-1 first:border-0 first:pt-0">
                      <span className="w-5 shrink-0 text-xs text-neutral-400">{i + 1}.</span>
                      <span className="min-w-0 flex-1 truncate text-neutral-800" title={t.titulo}>{t.titulo}</span>
                      <span className="num shrink-0 font-medium">{n(t.unidades)}</span>
                      <span className="num w-20 shrink-0 text-right text-xs text-neutral-500">antes {n(t.antes)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </Seccion>
          </div>

          <Seccion titulo="Agotadas que se vendían" ayuda="Publicaciones sin stock en ML que tuvieron ventas en los últimos 30 días. Lo perdido es una estimación con su ritmo de venta.">
            {d.agotadas.length === 0 ? <p className="text-sm text-neutral-500">No tienes publicaciones agotadas que se estuvieran vendiendo.</p> : (
              <ul className="divide-y divide-neutral-100 text-sm">
                {d.agotadas.map((g, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
                    <span className="min-w-0 flex-1 truncate text-neutral-800" title={g.titulo}>
                      {g.titulo}{g.variante && <span className="text-neutral-500"> · {g.variante}</span>}
                    </span>
                    <span className="text-xs text-neutral-500">agotada hace {g.dias} {g.dias === 1 ? 'día' : 'días'}</span>
                    <span className="num text-xs font-medium text-red-600">≈ {n(g.perdidas)} {g.perdidas === 1 ? 'venta perdida' : 'ventas perdidas'}</span>
                    {g.permalink && <a href={g.permalink} target="_blank" rel="noreferrer" className="text-xs font-medium text-sky-700 hover:underline">Ver en ML ↗</a>}
                  </li>
                ))}
              </ul>
            )}
          </Seccion>

          {pais === 'VE' && (
            <Seccion titulo="Cobros de envíos" ayuda="Lo que MercadoEnvíos debía cobrarte por tus guías del mes pasado (por el peso de cada publicación) contra lo que te facturó.">
              {!envios && (
                <button type="button" onClick={verEnvios} disabled={cargandoEnvios}
                  className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-sm font-medium text-sky-700 hover:bg-sky-100 disabled:opacity-60">
                  {cargandoEnvios ? 'Consultando a MercadoLibre…' : 'Ver cobros del mes pasado'}
                </button>
              )}
              {errorEnvios && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{errorEnvios}</div>}
              {envios && (envios.cuentas.length === 0 ? <p className="text-sm text-neutral-500">Sin guías ni cobros de envíos en {nombreMes(envios.mes)}.</p> : (
                <div className="space-y-2">
                  <p className="text-xs text-neutral-500">{nombreMes(envios.mes)}{envios.bcv ? ` · BCV ${envios.bcv.toLocaleString('de-DE')}` : ''}</p>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[480px] text-sm">
                      <thead><tr className="text-left text-xs text-neutral-500">
                        <th className="py-1 font-medium">Cuenta</th><th className="py-1 text-right font-medium">Guías</th>
                        <th className="py-1 text-right font-medium">Debía cobrar</th><th className="py-1 text-right font-medium">Facturó</th><th className="py-1 text-right font-medium">Diferencia</th>
                      </tr></thead>
                      <tbody>
                        {envios.cuentas.map(c => {
                          const dif = c.facturadoUsd != null ? c.facturadoUsd - c.calculadoUsd : null
                          return (
                            <tr key={c.cuenta} className="border-t border-neutral-100 align-top">
                              <td className="py-1.5 font-medium text-neutral-800">{c.cuenta}
                                {c.sinPeso > 0 && <div className="text-xs font-normal text-amber-700">{c.sinPeso} {c.sinPeso === 1 ? 'guía' : 'guías'} sin peso: {c.sinPeso === 1 ? 'se estimó' : 'se estimaron'} con el promedio</div>}
                                {c.error && <div className="text-xs font-normal text-red-600">No se pudo leer la factura: {c.error}</div>}
                              </td>
                              <td className="num py-1.5 text-right">{n(c.envios)}</td>
                              <td className="num py-1.5 text-right">{usd(c.calculadoUsd, 2)}</td>
                              <td className="num py-1.5 text-right">{c.facturadoUsd != null ? usd(c.facturadoUsd, 2) : c.sinFacturar ? <span className="text-xs text-neutral-500">ML aún no lo factura</span> : '—'}
                                {c.facturadoBs != null && <div className="text-xs text-neutral-500">Bs {c.facturadoBs.toLocaleString('de-DE', { maximumFractionDigits: 0 })}</div>}
                              </td>
                              <td className={`num py-1.5 text-right font-medium ${dif == null ? 'text-neutral-400' : dif > 1 ? 'text-red-600' : 'text-emerald-700'}`}>
                                {dif == null ? '—' : `${dif > 0 ? '+' : ''}${usd(dif, 2)}`}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </Seccion>
          )}
        </div>
      )}
    </div>
  )
}
