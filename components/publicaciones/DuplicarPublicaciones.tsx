'use client'
// Duplicar publicaciones en otra cuenta conectada (29-12, el dueño; mig 243) [VE, en prueba solo SolucionesMC].
// Una sola ventana: a qué cuenta → la lista ya revisada (lo que ya está allá sale sin marcar) → crear → cómo quedó cada una.
// 01-01: antes de crear se le pregunta a ML si las aceptaría; el dato obligatorio que falte se elige aquí y va solo en la copia.
// Las copias nacen PAUSADAS; el último botón deja la lista filtrada con ellas para revisarlas y activarlas.
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from '@/components/ui/Link'
import { useEscape } from '@/components/ui/useEscape'
import type { Comprobada, DatoFalta, FilaDuplicar } from '@/lib/duplicarML'

const LARGO = 60, RECORDAR = 'duplicar-cuenta'
type Sel = { items?: string[]; filtro?: { q: string; cuenta: number | null; estado: string | null } }
interface Revision { filas: FilaDuplicar[]; total: number; max: number; quedan: number; porDia: number; cerrada: string | null }
interface ItemHecho { item_id: string; estado: string; mensaje: string | null; titulo: string | null; datos: { titulo?: string } | null
  resultado: { nuevo?: string; permalink?: string | null; pausada?: boolean; vinculada?: boolean } | null }

/** ML acepta títulos de hasta 60 letras: corta en la última palabra entera. */
const recortar = (t: string) => t.length <= LARGO ? t : t.slice(0, LARGO + 1).replace(/\s+\S*$/, '').slice(0, LARGO).trim()
const numero = (t: string) => { const n = parseFloat(t.replace(',', '.')); return Number.isFinite(n) ? n : NaN }
const dos = (n: number) => Math.round(n * 100) / 100
const plural = (n: number, uno: string, varias: string) => `${n} ${n === 1 ? uno : varias}`

/** Lo elegido para un dato que falta. Con unidad (cm, kg…) hace falta el número. */
type Puesto = { valor: string; valorId?: string; unidad?: string }
const puestoListo = (d: DatoFalta, p: Puesto | undefined) => !!p?.valor.trim() && (!d.unidades.length || numero(p.valor) > 0)
const claveDato = (item: string, dato: string) => `${item}|${dato}`

const Chip = ({ on, onClick, children, disabled }: { on: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean }) => (
  <button type="button" aria-pressed={on} disabled={disabled} onClick={onClick}
    className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition-colors disabled:opacity-50 ${on ? 'bg-principal text-sobre-principal ring-principal' : 'bg-tarjeta text-texto-medio ring-linea-control hover:bg-suave'}`}>{children}</button>
)

export default function DuplicarPublicaciones({ sel, cuentas, inicial, onCerrar: alCerrar, onVerCopias }: {
  sel: Sel; cuentas: { id: number; nickname: string }[]; inicial: number | null
  /** `hechas`: se llegó a mandar (si solo se canceló, la selección se conserva). */
  onCerrar: (hechas: boolean) => void; onVerCopias: (ids: string[]) => void
}) {
  const [destino, setDestino] = useState<number | null>(() => {
    if (inicial) return inicial
    try { const g = Number(localStorage.getItem(RECORDAR)); return cuentas.some(c => c.id === g) ? g : null } catch { return null }
  })
  const [rev, setRev] = useState<Revision | null>(null)
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set())
  const [titulos, setTitulos] = useState<Record<string, string>>({})
  const [precios, setPrecios] = useState<Record<string, string>>({})
  const [conPct, setConPct] = useState(false)
  const [pctTxt, setPctTxt] = useState('')
  const [modoStock, setModoStock] = useState<'uno' | 'igual' | 'otra'>('uno')
  const [stockTxt, setStockTxt] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lote, setLote] = useState<{ id: number; van: number; fuera: number } | null>(null)
  const [comp, setComp] = useState<Map<string, Comprobada> | null>(null)   // null: todavía comprobando
  const [sinComprobar, setSinComprobar] = useState(false)
  const [puestos, setPuestos] = useState<Record<string, Puesto>>({})
  const onCerrar = () => alCerrar(!!lote)
  const nombre = cuentas.find(c => c.id === destino)?.nickname ?? ''
  useEscape(!enviando, onCerrar)

  const pedido = JSON.stringify(sel)
  useEffect(() => {
    if (!destino) return
    let vivo = true
    fetch('/api/publicaciones/duplicar', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: `{"accion":"revisar","destino":${destino},"seleccion":${pedido}}` })
      .then(async r => { const d = await r.json().catch(() => null); if (!r.ok) throw new Error(d?.error); return d as Revision })
      .then(d => { if (vivo) { setRev(d); setMarcadas(new Set(d.filas.filter(f => !f.aviso).map(f => f.item_id))) } })
      .catch(e => { if (vivo) setError(e instanceof Error && e.message ? e.message : 'No se pudo revisar. Prueba de nuevo.') })
    return () => { vivo = false }
  }, [destino, pedido])
  // Con la lista ya en pantalla, se le pregunta a MercadoLibre si aceptaría cada una (no crea nada).
  useEffect(() => {
    if (!destino || !rev) return
    const items = rev.filas.filter(f => f.aviso?.tipo !== 'bloqueada').map(f => f.item_id)
    let vivo = true
    const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), 45_000)
    const pedir = items.length
      ? fetch('/api/publicaciones/duplicar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: corte.signal,
          body: JSON.stringify({ accion: 'comprobar', destino, items }) }).then(r => r.ok ? r.json() : Promise.reject()).then(d => d.filas as Comprobada[])
      : Promise.resolve([] as Comprobada[])
    pedir.then(xs => {
      if (!vivo) return
      setComp(new Map(xs.map(x => [x.item_id, x]))); setSinComprobar(xs.some(x => x.sinRespuesta))
      const no = new Set(xs.filter(x => x.motivo).map(x => x.item_id))   // ML no las aceptaría por otra cosa: salen sin marcar, con el motivo
      if (no.size) setMarcadas(m => new Set([...m].filter(i => !no.has(i))))
    }).catch(() => { if (vivo) { setComp(new Map()); setSinComprobar(true) } }).finally(() => clearTimeout(reloj))
    return () => { vivo = false; clearTimeout(reloj); corte.abort() }
  }, [destino, rev])
  const elegirCuenta = (id: number) => {
    if (id === destino) return
    setRev(null); setComp(null); setSinComprobar(false); setError(null); setDestino(id)
    try { localStorage.setItem(RECORDAR, String(id)) } catch { /* sin almacenamiento */ }
  }

  const pct = conPct ? numero(pctTxt) : 0
  const tituloDe = (f: FilaDuplicar) => titulos[f.item_id] ?? recortar(f.titulo)
  const precioDe = (f: FilaDuplicar) => precios[f.item_id] !== undefined ? numero(precios[f.item_id])
    : f.precio == null ? NaN : dos(f.precio * (1 + (Number.isFinite(pct) ? pct : 0) / 100))
  const n = modoStock === 'otra' ? parseInt(stockTxt, 10) : 1
  const van = useMemo(() => (rev?.filas ?? []).filter(f => marcadas.has(f.item_id)), [rev, marcadas])
  const faltanDe = (id: string) => comp?.get(id)?.faltan ?? []
  const incompletas = van.filter(f => faltanDe(f.item_id).some(d => !puestoListo(d, puestos[claveDato(f.item_id, d.id)]))).length
  const conFaltante = (rev?.filas ?? []).filter(f => faltanDe(f.item_id).length).length
  const poner = (items: string[], dato: string, p: Puesto) => setPuestos(x => ({ ...x, ...Object.fromEntries(items.map(i => [claveDato(i, dato), p])) }))
  /** Las otras marcadas de la misma categoría a las que les falta el mismo dato y no lo tienen puesto. */
  const otrasSin = (id: string, d: DatoFalta) => van.filter(f => f.item_id !== id && comp?.get(f.item_id)?.categoria === comp?.get(id)?.categoria
    && faltanDe(f.item_id).some(x => x.id === d.id) && !puestoListo(d, puestos[claveDato(f.item_id, d.id)])).map(f => f.item_id)
  const atributosDe = (id: string) => faltanDe(id).flatMap(d => {
    const p = puestos[claveDato(id, d.id)]
    return !puestoListo(d, p) ? [] : [{ id: d.id, ...(p!.valorId ? { value_id: p!.valorId } : {}),
      value_name: d.unidades.length ? `${numero(p!.valor)} ${p!.unidad ?? d.unidades[0]}` : p!.valor.trim() }]
  })
  const problema = van.some(f => tituloDe(f).trim().length < 5) ? 'Hay un título muy corto'
    : van.some(f => precios[f.item_id] !== undefined && !(precioDe(f) > 0)) ? 'Hay un precio que no es válido'
    : conPct && !(pct >= -90 && pct <= 500) ? 'Escribe cuánto subir o bajar el precio (de -90 a 500 %)'
    : modoStock === 'otra' && !(n >= 1 && n <= 9999) ? 'Escribe cuántas unidades'
    : rev && van.length > rev.quedan ? (rev.quedan ? `Hoy quedan ${rev.quedan} copias para ${nombre} (máximo ${rev.porDia} por día)` : `Hoy ya se pidieron ${rev.porDia} copias en ${nombre}: sigue mañana`)
    : incompletas ? `${incompletas === 1 ? 'A una le falta un dato obligatorio' : `A ${incompletas} les falta un dato obligatorio`}: complétalo en la lista o desmárcala${incompletas === 1 ? '' : 's'}` : null

  const alternar = (id: string) => setMarcadas(s => { const x = new Set(s); if (x.has(id)) x.delete(id); else x.add(id); return x })
  const elegibles = (rev?.filas ?? []).filter(f => !f.aviso)
  const todas = elegibles.length > 0 && elegibles.every(f => marcadas.has(f.item_id))

  const crear = async () => {
    setEnviando(true); setError(null)
    try {
      const r = await fetch('/api/publicaciones/duplicar', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'crear', destino, pct: conPct ? pct : 0, stock: { modo: modoStock === 'igual' ? 'igual' : 'fijo', n },
          filas: van.map(f => ({ item: f.item_id, titulo: tituloDe(f).trim(), precio: precios[f.item_id] !== undefined ? precioDe(f) : null, repetir: !!f.aviso, atributos: atributosDe(f.item_id) })) }) })
      const d = await r.json().catch(() => null)
      if (!r.ok) { setError(d?.error ?? 'No se pudo'); return }
      setLote({ id: d.lote, van: d.van, fuera: d.fuera })
      window.dispatchEvent(new Event('cola-ml'))
    } catch { setError('Sin conexión. Revisa Historial de tareas antes de repetir.') } finally { setEnviando(false) }
  }

  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end justify-center bg-velo/50 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Duplicar publicaciones"
      onMouseDown={e => { if (e.target === e.currentTarget && !enviando && lote) onCerrar() }}>
      <div className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-tarjeta shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-linea-suave px-4 py-3">
          <h3 className="font-semibold text-texto-fuerte">{lote ? `Copias en ${nombre}` : 'Duplicar en otra cuenta'}</h3>
          <button type="button" onClick={onCerrar} disabled={enviando} className="btn-ghost !px-2 !py-1" aria-label="Cerrar">✕</button>
        </div>
        {lote ? <Resultado lote={lote} cuenta={nombre} onCerrar={onCerrar} onVerCopias={onVerCopias} /> : <>
          <div className="space-y-3 border-b border-linea-suave px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-14 text-xs text-texto-tenue">Llevar a</span>
              {cuentas.map(c => <Chip key={c.id} on={c.id === destino} onClick={() => elegirCuenta(c.id)} disabled={enviando}>{c.nickname}</Chip>)}
            </div>
            {!!destino && <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-14 text-xs text-texto-tenue">Precio</span>
                <Chip on={!conPct} onClick={() => setConPct(false)}>Igual que la original</Chip>
                <Chip on={conPct} onClick={() => setConPct(true)}>Subir o bajar un %</Chip>
                {conPct && <label className="flex items-center gap-1 text-xs text-texto-suave">
                  <input autoFocus inputMode="decimal" value={pctTxt} onChange={e => setPctTxt(e.target.value.replace(/[^\d.,-]/g, ''))} placeholder="5 o -10" aria-label="Porcentaje"
                    className="num w-20 rounded-lg border border-linea-control px-2 py-1 text-base sm:text-sm" />%</label>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-14 text-xs text-texto-tenue">Stock</span>
                <Chip on={modoStock === 'uno'} onClick={() => setModoStock('uno')}>1 unidad</Chip>
                <Chip on={modoStock === 'igual'} onClick={() => setModoStock('igual')}>Igual que la original</Chip>
                <Chip on={modoStock === 'otra'} onClick={() => setModoStock('otra')}>Otra cantidad</Chip>
                {modoStock === 'otra' && <input autoFocus inputMode="numeric" value={stockTxt} onChange={e => setStockTxt(e.target.value.replace(/\D/g, '').slice(0, 4))} aria-label="Unidades"
                  className="num w-20 rounded-lg border border-linea-control px-2 py-1 text-base sm:text-sm" />}
                <span className="basis-full text-[11px] text-texto-tenue sm:basis-auto">
                  {modoStock === 'igual' ? 'Ojo: las dos cuentas ofrecerán las mismas unidades.' : 'Con variantes, en cada una que tenga stock.'}
                </span>
              </div>
            </>}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {!destino ? <p className="px-4 py-10 text-center text-sm text-texto-tenue">Elige arriba a qué cuenta quieres llevarlas.</p>
              : !rev ? (error ? null : <div className="space-y-2 p-4">{[0, 1, 2].map(i => <div key={i} className="h-16 animate-pulse rounded-xl bg-relleno" />)}</div>)
              : <>
                {rev.cerrada && <p className="m-4 mb-0 rounded-lg border border-atencion-linea bg-atencion-fondo px-3 py-2 text-xs text-atencion-texto-fuerte">{rev.cerrada}</p>}
                {rev.total > rev.filas.length && <p className="m-4 mb-0 rounded-lg border border-atencion-linea bg-atencion-fondo px-3 py-2 text-xs text-atencion-texto-fuerte">
                  Elegiste {rev.total.toLocaleString('es-VE')}: van las primeras {rev.filas.length} (máximo {rev.max} por vez). Al terminar, el filtro «Que faltan en {nombre}» te muestra las demás.</p>}
                {!comp ? <p className="px-4 pt-3 text-xs text-texto-tenue" aria-live="polite">Comprobando con MercadoLibre si las acepta…</p>
                  : <>
                    {conFaltante > 0 && <p className="m-4 mb-0 rounded-lg border border-atencion-linea bg-atencion-fondo px-3 py-2 text-xs text-atencion-texto-fuerte" role="status">
                      {conFaltante === 1 ? 'A una le falta' : `A ${conFaltante} les falta`} un dato que MercadoLibre hoy exige. Elígelo abajo: se pone solo en la copia, la original no cambia.</p>}
                    {sinComprobar && <p className="m-4 mb-0 rounded-lg border border-atencion-linea bg-atencion-fondo px-3 py-2 text-xs text-atencion-texto-fuerte" role="status">
                      MercadoLibre no respondió por todas: puedes crearlas igual y, si alguna no pasa, al final verás el motivo.</p>}
                  </>}
                <div className="flex items-center justify-between gap-3 px-4 pt-3 text-xs text-texto-tenue">
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={todas} disabled={!elegibles.length}
                    onChange={() => setMarcadas(todas ? new Set() : new Set(elegibles.map(f => f.item_id)))} /> Todas las que faltan</label>
                  <span>Puedes cambiar el título y el precio aquí mismo</span>
                </div>
                <ul className="divide-y divide-linea-suave px-4">
                  {rev.filas.map(f => {
                    const on = marcadas.has(f.item_id), bloqueada = f.aviso?.tipo === 'bloqueada', t = tituloDe(f), p = precioDe(f)
                    return (
                      <li key={f.item_id} className="flex items-start gap-3 py-3">
                        <input type="checkbox" className="mt-3.5" checked={on} disabled={bloqueada} onChange={() => alternar(f.item_id)} aria-label={`Duplicar ${f.titulo}`} />
                        <span className={`mt-0.5 h-11 w-11 shrink-0 overflow-hidden rounded-md border border-linea bg-suave ${on ? '' : 'opacity-50'}`}>
                          {f.thumbnail && <img src={f.thumbnail.replace(/^http:/, 'https:')} alt="" loading="lazy" width={44} height={44} className="h-full w-full object-contain" />}
                        </span>
                        <div className={`min-w-0 flex-1 space-y-1 ${on ? '' : 'opacity-60'}`}>
                          <div className="flex flex-col gap-1.5 sm:flex-row">
                            <div className="relative min-w-0 flex-1">
                              <input value={t} maxLength={LARGO} disabled={!on} onChange={e => setTitulos(x => ({ ...x, [f.item_id]: e.target.value }))} aria-label="Título de la copia"
                                className="w-full rounded-lg border border-linea py-1.5 pl-2 pr-12 text-base hover:border-linea-control focus:border-linea-fuerte disabled:bg-transparent sm:text-sm" />
                              {on && <span className="num pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-texto-apagado">{t.length}/{LARGO}</span>}
                            </div>
                            <label className="flex items-center gap-1 text-xs text-texto-tenue">US$
                              <input inputMode="decimal" disabled={!on} aria-label="Precio de la copia" placeholder="precio"
                                value={precios[f.item_id] ?? (Number.isFinite(p) ? String(p).replace('.', ',') : '')}
                                onChange={e => { const v = e.target.value.replace(/[^\d.,]/g, ''); setPrecios(x => { const y = { ...x }; if (v) y[f.item_id] = v; else delete y[f.item_id]; return y }) }}
                                className="num w-24 rounded-lg border border-linea px-2 py-1.5 text-right text-base text-texto-fuerte hover:border-linea-control disabled:bg-transparent sm:text-sm" />
                            </label>
                          </div>
                          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-texto-tenue">
                            <span>{f.cuenta}{f.variantes ? ` · ${plural(f.variantes, 'variante', 'variantes')}` : ''} · {f.disponible} disp.</span>
                            {f.titulo.length > LARGO && titulos[f.item_id] === undefined && <span className="text-atencion-texto">· título recortado a {LARGO} letras: revísalo</span>}
                            {f.aviso && <span className={`rounded-full border px-2 py-0.5 text-[11px] ${bloqueada ? 'border-linea bg-suave text-texto-tenue' : 'border-atencion-linea bg-atencion-fondo text-atencion-texto-medio'}`}>
                              {f.aviso.texto}{f.aviso.item && <> · <Link href={`/publicaciones/${f.aviso.item}`} target="_blank" className="underline underline-offset-2">ver</Link></>}</span>}
                          </p>
                          {comp?.get(f.item_id)?.motivo && <p className="text-xs text-problema-texto">{comp.get(f.item_id)!.motivo}</p>}
                          {on && faltanDe(f.item_id).map(d => {
                            const p = puestos[claveDato(f.item_id, d.id)], otras = puestoListo(d, p) ? otrasSin(f.item_id, d) : []
                            return <Dato key={d.id} dato={d} puesto={p} onPoner={x => poner([f.item_id], d.id, x)} otras={otras.length} onATodas={() => poner(otras, d.id, p!)} />
                          })}
                        </div>
                      </li>
                    )
                  })}
                </ul>
                {!rev.filas.length && <p className="px-4 py-10 text-center text-sm text-texto-tenue">Esas publicaciones ya no están en tus cuentas.</p>}
              </>}
          </div>
          <div className="space-y-2 border-t border-linea-suave px-4 py-3">
            {error && <p className="rounded-lg bg-problema-fondo px-3 py-2 text-xs text-problema-texto" role="alert">{error}</p>}
            {!error && problema && <p className="text-xs text-atencion-texto-medio">{problema}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-[220px] flex-1 text-xs text-texto-tenue">Quedan <b>pausadas</b> para que las revises y las actives. Consejo: cambia un poco el título, MercadoLibre puede bajar publicaciones idénticas.</p>
              <div className="flex gap-2">
                <button type="button" onClick={onCerrar} disabled={enviando} className="btn-secondary !px-3 !py-1.5">Cancelar</button>
                <button type="button" data-uso="duplicar_crear" onClick={crear} disabled={!van.length || !comp || !!problema || !!rev?.cerrada || enviando} className="btn-primary text-sm disabled:opacity-50">
                  {enviando ? 'Enviando…' : rev && !comp ? 'Comprobando…' : van.length ? `Crear ${plural(van.length, 'copia', 'copias')} en ${nombre}` : 'Crear copias'}</button>
              </div>
            </div>
          </div>
        </>}
      </div>
    </div>, document.body)
}

/** Un dato obligatorio que le falta a la original. Con lista se elige; si ML acepta otro texto, «Otro…» deja escribirlo. */
function Dato({ dato: d, puesto: p, onPoner, otras, onATodas }: { dato: DatoFalta; puesto: Puesto | undefined; onPoner: (p: Puesto) => void; otras: number; onATodas: () => void }) {
  const cerrado = d.tipo === 'list' || d.tipo === 'boolean'
  const [libre, setLibre] = useState(!d.valores.length)
  const listo = puestoListo(d, p), escribir = (libre || !!p?.valor) && !p?.valorId
  const campo = `rounded-lg border px-2 py-1.5 text-base text-texto-fuerte sm:text-sm ${listo ? 'border-linea-control' : 'border-atencion-linea-fuerte bg-atencion-fondo/60'}`
  return (
    <div className="flex flex-wrap items-center gap-2 pt-0.5">
      <span className="text-xs font-medium text-texto-medio">{d.nombre}</span>
      {d.valores.length > 0 && <select aria-label={d.nombre} className={`${campo} min-w-0 max-w-full`} value={escribir ? '__otro' : p?.valorId ?? ''}
        onChange={e => { const v = d.valores.find(x => x.id === e.target.value); setLibre(e.target.value === '__otro'); onPoner(v ? { valor: v.nombre, valorId: v.id } : { valor: '' }) }}>
        <option value="">Elige…</option>
        {d.valores.map(v => <option key={v.id} value={v.id}>{v.nombre}</option>)}
        {!cerrado && <option value="__otro">Otro…</option>}
      </select>}
      {escribir && <input aria-label={`${d.nombre}: escribir`} placeholder={d.unidades.length ? 'número' : 'escríbelo'} maxLength={255} inputMode={d.unidades.length || d.tipo === 'number' ? 'decimal' : 'text'}
        value={p?.valor ?? ''} onChange={e => { setLibre(true); onPoner({ ...p, valor: d.unidades.length || d.tipo === 'number' ? e.target.value.replace(/[^\d.,]/g, '') : e.target.value }) }} className={`${campo} ${d.unidades.length ? 'num w-24' : 'w-44 max-w-full'}`} />}
      {escribir && d.unidades.length > 0 && <select aria-label={`${d.nombre}: unidad`} className={campo} value={p?.unidad ?? d.unidades[0]} onChange={e => onPoner({ valor: p?.valor ?? '', unidad: e.target.value })}>
        {d.unidades.map(u => <option key={u} value={u}>{u}</option>)}</select>}
      {otras > 0 && <button type="button" data-uso="duplicar_dato_a_todas" onClick={onATodas} className="rounded-full bg-principal px-3 py-1.5 text-xs font-medium text-sobre-principal hover:bg-principal-hover">
        Poner en {otras === 1 ? 'la otra' : `las otras ${otras}`}</button>}
    </div>
  )
}

/** Avance y resultado, una por una. Se puede cerrar: la cola sigue sola. */
function Resultado({ lote, cuenta, onCerrar, onVerCopias }: { lote: { id: number; van: number; fuera: number }; cuenta: string; onCerrar: () => void; onVerCopias: (ids: string[]) => void }) {
  const [items, setItems] = useState<ItemHecho[] | null>(null)
  const [sinRed, setSinRed] = useState(false)
  useEffect(() => {
    let vivo = true, t: ReturnType<typeof setTimeout> | undefined
    const leer = () => fetch(`/api/publicaciones/lotes/${lote.id}`).then(r => r.ok ? r.json() : Promise.reject()).then(d => {
      if (!vivo) return
      const xs = (d.items ?? []) as ItemHecho[]
      setItems(xs); setSinRed(false)
      if (xs.some(i => i.estado === 'pendiente' || i.estado === 'procesando')) t = setTimeout(leer, 2500)
    }).catch(() => { if (vivo) { setSinRed(true); t = setTimeout(leer, 5000) } })
    leer()
    return () => { vivo = false; if (t) clearTimeout(t) }
  }, [lote.id])
  const faltan = items ? items.filter(i => i.estado === 'pendiente' || i.estado === 'procesando').length : lote.van
  const listas = (items ?? []).filter(i => i.resultado?.nuevo), malas = (items ?? []).filter(i => i.estado === 'error' || i.estado === 'saltada')
  const activas = listas.filter(i => i.resultado?.pausada === false).length
  const terminado = !!items && faltan === 0
  const orden = [...malas, ...listas, ...(items ?? []).filter(i => i.estado === 'pendiente' || i.estado === 'procesando')]
  return <>
    <div className="space-y-2 border-b border-linea-suave px-4 py-3" aria-live="polite">
      <p className="text-sm font-medium text-texto-fuerte">
        {!terminado ? `Creando en ${cuenta}… ${lote.van - faltan} de ${lote.van}`
          : malas.length ? `${plural(listas.length, 'copia creada', 'copias creadas')} · ${malas.length} no se ${malas.length === 1 ? 'pudo' : 'pudieron'}` : `✓ ${plural(listas.length, 'copia creada', 'copias creadas')} en ${cuenta}`}
      </p>
      {!terminado && <div className="h-1.5 overflow-hidden rounded-full bg-relleno"><div className="h-full bg-marca-vivo transition-all" style={{ width: `${Math.round((lote.van - faltan) / Math.max(1, lote.van) * 100)}%` }} /></div>}
      <p className="text-xs text-texto-tenue">{!terminado ? 'Puedes cerrar esta ventana: sigue sola.' : listas.length ? 'Están pausadas. Revísalas, ajusta el stock y actívalas.' : 'No se creó ninguna: abajo está el motivo de cada una.'}</p>
      {activas > 0 && <p className="rounded-lg border border-problema-linea bg-problema-fondo px-3 py-2 text-xs font-medium text-problema-texto-medio">{plural(activas, 'copia puede haber quedado ACTIVA', 'copias pueden haber quedado ACTIVAS')}: revísalas ya.</p>}
      {lote.fuera > 0 && <p className="text-xs text-atencion-texto-medio">{plural(lote.fuera, 'no se mandó', 'no se mandaron')}: ya {lote.fuera === 1 ? 'estaba' : 'estaban'} en {cuenta}.</p>}
      {sinRed && <p className="text-xs text-atencion-texto-medio">Sin conexión con el sistema: se sigue intentando leer el avance.</p>}
    </div>
    <ul className="min-h-0 flex-1 divide-y divide-linea-suave overflow-y-auto px-4 text-sm">
      {orden.map(i => {
        const mal = i.estado === 'error' || i.estado === 'saltada', hecha = i.resultado?.nuevo
        return (
          <li key={i.item_id} className="flex items-start gap-2.5 py-2.5">
            <span className={`w-4 shrink-0 text-center ${mal ? 'text-problema-texto-suave' : hecha ? 'text-bien-texto-suave' : 'text-texto-minimo'}`} aria-hidden>{mal ? '✗' : hecha ? '✓' : '…'}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-texto-fuerte">{i.datos?.titulo ?? i.titulo ?? i.item_id}</span>
              {hecha && <span className="block text-xs text-texto-tenue">{hecha} · {i.resultado?.pausada ? 'pausada' : 'revisar estado'}{i.resultado?.vinculada ? ' · vinculada al mismo producto' : ''}</span>}
              {i.mensaje && <span className={`block text-xs ${mal ? 'text-problema-texto' : 'text-atencion-texto-medio'}`}>{i.mensaje}</span>}
            </span>
            {(hecha || mal) && <Link href={`/publicaciones/${hecha ?? i.item_id}`} target="_blank" className="shrink-0 text-xs font-medium text-info-texto hover:underline">{hecha ? 'Abrir' : 'Abrir la original'}</Link>}
          </li>
        )
      })}
    </ul>
    <div className="flex justify-end gap-2 border-t border-linea-suave px-4 py-3">
      <button type="button" onClick={onCerrar} className="btn-secondary !px-3 !py-1.5">Cerrar</button>
      {listas.length > 0 && <button type="button" data-uso="duplicar_ver_copias" disabled={!terminado} onClick={() => onVerCopias(listas.map(i => i.resultado!.nuevo!))} className="btn-primary text-sm disabled:opacity-50">
        Revisar {plural(listas.length, 'copia', 'copias')} →</button>}
    </div>
  </>
}
