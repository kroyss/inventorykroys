'use client'
import { useEffect, useState } from 'react'
import { Cargando, chipCls } from '@/components/ui'
import { BASES, MIN_TENDENCIA, TOPS, type BaseTendencia, type ListaTendencia } from '@/lib/tendenciasConst'
import type { ProductoML } from '@/lib/tendenciasML'

// Tops y Tendencias por producto desde las ventas de MercadoLibre (03-12-2026, el dueño). Para todos (Básico y
// Completo), en Reportes. Datos: /api/negocio?tops=1 y ?tendencias=1 (lib/tendenciasML.ts).

const n = (x: number) => x.toLocaleString('de-DE', { maximumFractionDigits: 1 })
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const nombreMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`
const mesCorto = (f: string) => MESES[Number(f.slice(5, 7)) - 1].slice(0, 3)

async function pedir<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: 'no-store' })
  const j = await r.json().catch(() => null)
  if (!r.ok || !j) throw new Error(j?.error || `Error ${r.status}`)
  return j as T
}
// El Top elegido se recuerda en este navegador (comodidad; sin storage vuelve a 10).
function useTop(clave: string): [number, (v: number) => void] {
  const [v, setV] = useState(10)
  useEffect(() => { try { const g = Number(localStorage.getItem(clave)); if ((TOPS as readonly number[]).includes(g)) setV(g) } catch { /* sin storage */ } }, [clave])
  return [v, x => { setV(x); try { localStorage.setItem(clave, String(x)) } catch { /* sin storage */ } }]
}

function Foto({ src }: { src: string | null }) {
  return src
    ? <img src={src} alt="" loading="lazy" decoding="async" width={44} height={44} className="h-11 w-11 shrink-0 rounded-md border border-linea bg-foto object-contain" />
    : <span className="grid h-11 w-11 shrink-0 place-items-center rounded-md border border-linea bg-relleno text-[9px] text-texto-apagado" aria-hidden>Sin foto</span>
}
function Pct({ ahora, antes }: { ahora: number; antes: number }) {
  if (!antes) return ahora ? <span className="rounded bg-info-fondo px-1.5 py-0.5 text-[11px] font-medium text-info-texto">Nuevo</span> : null
  const c = Math.round((ahora - antes) / antes * 100)
  if (!c) return <span className="text-[11px] text-texto-tenue">igual</span>
  return <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${c > 0 ? 'bg-bien-fondo text-bien-texto' : 'bg-problema-fondo text-problema-texto'}`}>{c > 0 ? '▲' : '▼'} {Math.abs(c)}%</span>
}
function Selector({ valor, onChange }: { valor: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label="Cuántos mostrar">
      <span className="text-xs text-texto-tenue">Top</span>
      {TOPS.map(t => <button key={t} type="button" onClick={() => onChange(t)} aria-pressed={valor === t} className={chipCls(valor === t)}>{t}</button>)}
    </div>
  )
}
function Titulo({ p }: { p: ProductoML }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="line-clamp-2 text-sm leading-snug text-texto-fuerte" title={p.item ? `${p.titulo} · ${p.item}` : p.titulo}>{p.titulo}</p>
      {(p.variante || p.cuenta) && <p className="mt-0.5 truncate text-[11px] text-texto-tenue">{[p.variante, p.cuenta].filter(Boolean).join(' · ')}</p>}
    </div>
  )
}

// ── Tops (dentro de «Ventas en ML») ─────────────────────────────────────────────────────────────────────────────────
interface DatosTops { desde: string; hasta: string; n: number; sinTasa: number; unidades: ProductoML[]; monto: ProductoML[] }

export function TopsML({ desde, hasta, cuenta, ve }: { desde: string; hasta: string; cuenta: string; ve: boolean }) {
  const [top, setTop] = useTop('reportes:top-ml')
  const [ver, setVer] = useState<'unidades' | 'monto'>('unidades')
  const [d, setD] = useState<DatosTops | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let vivo = true
    setCargando(true); setError(null)
    const qs = new URLSearchParams({ tops: '1', desde, hasta, n: String(top), ...(cuenta ? { cuenta } : {}) })
    pedir<DatosTops>(`/api/negocio?${qs}`).then(j => { if (vivo) setD(j) })
      .catch(e => { console.error('[reportes] tops ML', e); if (vivo) setError(`No se pudo cargar el top: ${e.message}`) })
      .finally(() => { if (vivo) setCargando(false) })
    return () => { vivo = false }
  }, [desde, hasta, cuenta, top])
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-texto-fuerte">Top de productos</h2>
        <Selector valor={top} onChange={setTop} />
      </div>
      {/* Celular: una lista a la vez; computadora: las dos lado a lado */}
      <div className="flex gap-1.5 lg:hidden" role="tablist">
        <button type="button" role="tab" aria-selected={ver === 'unidades'} onClick={() => setVer('unidades')} className={chipCls(ver === 'unidades')}>Por unidades</button>
        <button type="button" role="tab" aria-selected={ver === 'monto'} onClick={() => setVer('monto')} className={chipCls(ver === 'monto')}>Por monto</button>
      </div>
      {error && <div className="rounded-lg border border-problema-linea bg-problema-fondo px-3 py-2 text-sm text-problema-texto">{error}</div>}
      {!d ? (!error && <Cargando filas={5} />) : (
        <div className={`grid gap-3 lg:grid-cols-2 transition-opacity ${cargando ? 'opacity-60' : ''}`}>
          <ListaTop tipo="unidades" filas={d.unidades} oculta={ver !== 'unidades'} ve={ve} />
          <ListaTop tipo="monto" filas={d.monto} oculta={ver !== 'monto'} ve={ve} />
        </div>
      )}
      <p className="text-[11px] text-texto-tenue">El % compara con el período anterior del mismo largo. En una venta con varios productos el monto se reparte por unidades.</p>
      {ve && d && d.sinTasa > 0 && (
        <p className="rounded-lg border border-atencion-linea bg-atencion-fondo px-3 py-2 text-xs text-atencion-texto-fuerte">{d.sinTasa} {d.sinTasa === 1 ? 'venta no tiene' : 'ventas no tienen'} tasa BCV guardada para su día: no {d.sinTasa === 1 ? 'suma' : 'suman'} en el monto en $ (sí en unidades).</p>
      )}
    </div>
  )
}

function dinero(p: ProductoML, ve: boolean, antes = false) {
  const v = antes ? (ve ? p.antesUsd : p.antesMonto) : (ve ? p.usd : p.monto)
  return v == null ? '—' : (ve ? '$' : '$ ') + Math.round(v).toLocaleString('de-DE')
}
// En monto: sin ventas antes = «Nuevo»; con ventas antes pero sin su monto en $ (sin tasa BCV de esos días) no hay % que dar.
function PctMonto({ p, ve }: { p: ProductoML; ve: boolean }) {
  if (!p.antes) return <Pct ahora={1} antes={0} />
  const antes = ve ? p.antesUsd : p.antesMonto, ahora = ve ? p.usd : p.monto
  return antes == null || ahora == null ? null : <Pct ahora={ahora} antes={antes} />
}
function ListaTop({ tipo, filas, oculta, ve }: { tipo: 'unidades' | 'monto'; filas: ProductoML[]; oculta: boolean; ve: boolean }) {
  return (
    <section className={`min-w-0 overflow-hidden rounded-xl border border-linea bg-tarjeta shadow-sm ${oculta ? 'hidden lg:block' : ''}`}>
      <h3 className="border-b border-linea-suave px-4 py-2.5 text-sm font-semibold text-texto">{tipo === 'unidades' ? 'Más vendidos en unidades' : 'Más vendidos en monto'}</h3>
      {!filas.length ? <p className="px-4 py-8 text-center text-sm text-texto-tenue">Sin ventas en estas fechas.</p> : (
        <ol className="divide-y divide-linea-suave">
          {filas.map((p, i) => (
            <li key={`${p.item ?? p.titulo}|${p.variante}`} className="flex items-center gap-3 px-3 py-2 sm:px-4">
              <span className="num w-5 shrink-0 text-right text-xs font-semibold text-texto-apagado">{i + 1}</span>
              <Foto src={p.foto} />
              <Titulo p={p} />
              <div className="shrink-0 text-right">
                <div className="num text-sm font-semibold text-texto-fuerte">{tipo === 'unidades' ? `${n(p.unidades)} u.` : dinero(p, ve)}</div>
                <div className="num mt-0.5 flex items-center justify-end gap-1.5 text-[11px] text-texto-tenue">
                  <span>{tipo === 'unidades' ? dinero(p, ve) : `${n(p.unidades)} u.`}</span>
                  {tipo === 'unidades' ? <Pct ahora={p.unidades} antes={p.antes} /> : <PctMonto p={p} ve={ve} />}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

// ── Tendencias (pestaña aparte) ─────────────────────────────────────────────────────────────────────────────────────
interface DatosTend {
  mes: string; desde: string; hasta: string; enCurso: boolean; corridos: number; diasMes: number; base: BaseTendencia
  bDesde: string; bHasta: string; n: number; minimo: number
  listas: Record<ListaTendencia, ProductoML[]>; totales: Record<ListaTendencia, number>; cuentas: string[]
}
const LISTAS: { v: ListaTendencia; t: string; d: string }[] = [
  { v: 'suben', t: 'Subiendo', d: 'Venden más que antes: revisa que no se te agoten.' },
  { v: 'bajan', t: 'Bajando', d: 'Venden menos que antes: compra con cuidado.' },
  { v: 'nuevas', t: 'Nuevas que venden', d: 'Antes no vendían y ahora sí.' },
  { v: 'dejaron', t: 'Dejaron de venderse', d: 'Vendían y este mes no: mira si están sin stock o pausadas.' },
]
function mesesElegibles(hoy: Date) {
  const out: string[] = []
  for (let i = 0; i < 13; i++) { const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1); out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`) }
  return out
}

export function TendenciasML() {
  const meses = mesesElegibles(new Date())
  const [mes, setMes] = useState(meses[1])          // por defecto el último mes completo
  const [base, setBase] = useState<BaseTendencia>('prom3')
  const [cuenta, setCuenta] = useState('')
  const [lista, setLista] = useState<ListaTendencia>('suben')
  const [top, setTop] = useTop('reportes:top-tendencias')
  const [d, setD] = useState<DatosTend | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let vivo = true
    setCargando(true); setError(null)
    const qs = new URLSearchParams({ tendencias: '1', mes, base, n: String(top), ...(cuenta ? { cuenta } : {}) })
    pedir<DatosTend>(`/api/negocio?${qs}`).then(j => { if (vivo) setD(j) })
      .catch(e => { console.error('[reportes] tendencias ML', e); if (vivo) setError(`No se pudieron cargar las tendencias: ${e.message}`) })
      .finally(() => { if (vivo) setCargando(false) })
    return () => { vivo = false }
  }, [mes, base, cuenta, top])

  const sel = 'rounded-lg border border-linea-control bg-tarjeta px-2 py-1.5 text-sm'
  const contra = !d ? '' : d.base === 'prom3' ? `el promedio por mes de ${mesCorto(d.bDesde)}–${mesCorto(d.bHasta)}`
    : d.base === 'anio' ? nombreMes(d.bDesde.slice(0, 7)) : nombreMes(d.bDesde.slice(0, 7))
  const filas = d?.listas[lista] ?? []
  // Al ritmo del mes elegido (en curso: proyectado al mes entero), ¿le alcanza el stock de hoy en ML?
  const ritmo = (p: ProductoML) => d?.enCurso ? p.unidades / d.corridos * d.diasMes : p.unidades
  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-xl border border-linea bg-tarjeta p-3 shadow-sm">
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="block"><span className="block text-xs text-texto-tenue">Mes</span>
            <select value={mes} onChange={e => setMes(e.target.value)} className={`mt-1 w-full ${sel}`}>
              {meses.map((m, i) => <option key={m} value={m}>{nombreMes(m)}{i === 0 ? ' (en curso)' : ''}</option>)}
            </select></label>
          <label className="block"><span className="block text-xs text-texto-tenue">Comparar con</span>
            <select value={base} onChange={e => setBase(e.target.value as BaseTendencia)} className={`mt-1 w-full ${sel}`}>
              {(Object.keys(BASES) as BaseTendencia[]).map(b => <option key={b} value={b}>{BASES[b]}</option>)}
            </select></label>
          {d && d.cuentas.length > 1 && (
            <label className="block"><span className="block text-xs text-texto-tenue">Cuenta</span>
              <select value={cuenta} onChange={e => setCuenta(e.target.value)} className={`mt-1 w-full ${sel}`}>
                <option value="">Todas</option>
                {d.cuentas.map(c => <option key={c} value={c}>{c}</option>)}
              </select></label>
          )}
        </div>
        <Selector valor={top} onChange={setTop} />
      </div>

      {error && <div className="rounded-lg border border-problema-linea bg-problema-fondo px-3 py-2 text-sm text-problema-texto">{error}</div>}
      {!d ? (!error && <Cargando filas={6} />) : <>
        <p className="text-xs text-texto-tenue">
          {nombreMes(d.mes)} contra {contra}.{d.enCurso ? ` El mes va al día ${d.corridos} de ${d.diasMes}: lo de antes se lleva a ${d.corridos} días para comparar parejo.` : ''} Solo
          productos con al menos {MIN_TENDENCIA} unidades en alguno de los dos.
        </p>
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]" role="tablist">
          {LISTAS.map(l => (
            <button key={l.v} type="button" role="tab" aria-selected={lista === l.v} onClick={() => setLista(l.v)} className={`${chipCls(lista === l.v)} shrink-0`}>
              {l.t} <span className={`num ml-0.5 ${lista === l.v ? 'text-sobre-principal/70' : 'text-texto-apagado'}`}>{d.totales[l.v]}</span>
            </button>
          ))}
        </div>
        <section className={`overflow-hidden rounded-xl border border-linea bg-tarjeta shadow-sm transition-opacity ${cargando ? 'opacity-60' : ''}`}>
          <p className="border-b border-linea-suave px-4 py-2 text-xs text-texto-suave">
            {LISTAS.find(l => l.v === lista)!.d}
            {d.totales[lista] > filas.length && <span className="text-texto-apagado"> Ves {filas.length} de {d.totales[lista]}: sube el Top para ver más.</span>}
          </p>
          {!filas.length ? <p className="px-4 py-10 text-center text-sm text-texto-tenue">Ningún producto en esta lista.</p> : (
            <ul className="divide-y divide-linea-suave">
              {filas.map(p => {
                const reponer = (lista === 'suben' || lista === 'nuevas') && p.stock != null && p.stock < ritmo(p)
                return (
                  <li key={`${p.item ?? p.titulo}|${p.variante}`} className="flex items-center gap-3 px-3 py-2.5 sm:px-4">
                    <Foto src={p.foto} />
                    <div className="min-w-0 flex-1">
                      <Titulo p={p} />
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-texto-tenue sm:hidden">
                        <span className="num">{n(p.antes)} → <b className="font-semibold text-texto">{n(p.unidades)}</b> u.</span>
                        <Pct ahora={p.unidades} antes={p.antes} />
                        <Stock p={p} reponer={reponer} />
                      </div>
                    </div>
                    <div className="hidden shrink-0 items-center gap-4 sm:flex">
                      <div className="text-right">
                        <div className="num text-sm text-texto-fuerte"><span className="text-texto-apagado">{n(p.antes)} →</span> <b className="font-semibold">{n(p.unidades)}</b> u.</div>
                        <div className="mt-0.5 flex justify-end"><Pct ahora={p.unidades} antes={p.antes} /></div>
                      </div>
                      <div className="w-36 whitespace-nowrap text-right"><Stock p={p} reponer={reponer} /></div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
        <p className="text-[11px] text-texto-tenue">Stock = lo disponible hoy en tus publicaciones de ML (activas o pausadas). «Reponer»: va en aumento y el stock no le alcanza para un mes a este ritmo.</p>
      </>}
    </div>
  )
}

function Stock({ p, reponer }: { p: ProductoML; reponer: boolean }) {
  if (p.stock == null) return <span className="text-[11px] text-texto-apagado">sin publicación</span>
  if (p.stock === 0) return <span className="rounded bg-problema-fondo px-1.5 py-0.5 text-[11px] font-medium text-problema-texto">Sin stock</span>
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-texto-suave">
      <span className="num">Stock {n(p.stock)}</span>
      {reponer && <span className="rounded bg-atencion-fondo-fuerte px-1.5 py-0.5 font-semibold text-atencion-texto-medio">Reponer</span>}
    </span>
  )
}
