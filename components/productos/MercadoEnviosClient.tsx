'use client'
import { FotoProducto } from '@/components/ui/FotoProducto'
import ElegirPesoML from './ElegirPesoML'
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { Product } from '@/lib/types'
import { shipInfo, parseShippingTable, type ShipInfo, type ShipStatus } from '@/lib/mlShipping'
import { matchTokens } from '@/lib/search'

function fmt(n: number) {
  return Number(n).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

const STATUS_META: Record<ShipStatus, { label: string; chip: string }> = {
  ok:           { label: '✅ Gratis',         chip: 'bg-listo-fondo text-listo-texto border-listo-linea' },
  capped:       { label: '⚠️ Tope',           chip: 'bg-atencion-fondo text-atencion-texto border-atencion-linea' },
  aggregate:    { label: '🛒 Por volumen',    chip: 'bg-info-fondo text-info-texto border-info-linea' },
  impossible:   { label: '🚫 Revisar precio', chip: 'bg-problema-fondo text-problema-texto border-problema-linea' },
  overweight:   { label: '⚠️ Fuera de tabla', chip: 'bg-problema-fondo text-problema-texto border-problema-linea' },
  unregistered: { label: '⚪ Sin peso',        chip: 'bg-relleno text-texto-suave border-linea' },
}

type Filter = 'all' | 'unregistered' | 'sin_peso_ml' | 'capped' | 'aggregate' | 'impossible' | 'distintos'

export default function MercadoEnviosClient({ initialProducts, inicialTasa = null, pagosME = false, descuento = true, inicialFiltro }: { initialProducts: Product[]; inicialTasa?: import('@/lib/inicial').TasaYAjustes | null; pagosME?: boolean; descuento?: boolean; inicialFiltro?: 'sin_peso_ml' | 'distintos' }) {
  const router = useRouter()
  const [products, setProducts] = useState<Product[]>(initialProducts)
  // 18-11: «Traer pesos de ML» pasó a la central de actualización (botón de arriba, línea Pagos, guías y pesos).
  const [aviso, setAviso] = useState<string | null>(null)
  const [search, setSearch]     = useState('')
  // 18-11 (el dueño): desde Primeros pasos llega ?filtro=sin_peso_ml → abre justo en los que faltan.
  const [filter, setFilter]     = useState<Filter>(inicialFiltro ?? 'all')
  const [weights, setWeights]   = useState<Record<number, string>>(
    () => Object.fromEntries(initialProducts.map(p => [p.id, p.weight_kg != null ? String(p.weight_kg) : '']))
  )
  const [savingId, setSavingId] = useState<number | null>(null)
  // Tras «Traer pesos de ML» (router.refresh) llegan los productos con su peso nuevo (ajuste durante el render).
  const [iniVisto, setIniVisto] = useState(initialProducts)
  if (iniVisto !== initialProducts) {
    setIniVisto(initialProducts)
    setProducts(initialProducts)
    setWeights(Object.fromEntries(initialProducts.map(p => [p.id, p.weight_kg != null ? String(p.weight_kg) : ''])))
  }
  const [error, setError]       = useState('')

  // Tasa VE + settings (exceso, descuento global, tabla de envíos)
  // 12-11 (rapidez): tasa y Ajustes vienen en el HTML (inicialTasa); lo que falte se pide como antes.
  const tIni = inicialTasa?.rate
  const [rate, setRate] = useState<{ official: number; parallel: number; excess: number; recommended: number } | null>(
    tIni ? { official: tIni.official_rate, parallel: tIni.parallel_rate, excess: tIni.excess_percentage, recommended: tIni.recommended_discount } : null)
  const [settings, setSettings] = useState<Record<string, string>>(inicialTasa?.settings ?? {})
  const conTasa = !!(inicialTasa?.rate && inicialTasa?.settings)
  useEffect(() => {
    if (conTasa) return
    fetch('/api/rates/latest').then(r => r.json()).then(d =>
      setRate({ official: d.official_rate, parallel: d.parallel_rate, excess: d.excess_percentage, recommended: d.recommended_discount })
    ).catch(() => {})
    fetch('/api/settings').then(r => r.json()).then(d => setSettings(d && typeof d === 'object' ? d : {})).catch(() => {})
  }, [conTasa])

  const shipTable = useMemo(() => parseShippingTable(settings.ml_shipping_table), [settings.ml_shipping_table])
  const globalDiscount = useMemo(() => {
    const raw = settings.ml_descuento
    const n = raw == null || raw === '' ? NaN : parseFloat(raw)
    return isNaN(n) ? (rate?.recommended ?? 0) : n
  }, [settings.ml_descuento, rate])

  const rows = useMemo(() => {
    const excess = rate?.excess ?? 0
    return products.map(p => {
      const base      = p.total_cost * (1 + (p.profit_percentage ?? 0) / 100)
      const published = base * (1 + excess / 100)
      const info: ShipInfo = shipInfo(p.weight_kg, published, globalDiscount, shipTable)
      const final = published * (1 - info.effectiveDiscount / 100)
      return { p, published, final, info }
    })
  }, [products, rate, globalDiscount, shipTable])

  const counts = useMemo(() => {
    const c = { unregistered: 0, capped: 0, aggregate: 0, impossible: 0, ok: 0, overweight: 0 }
    for (const r of rows) c[r.info.status]++
    return c
  }, [rows])

  const filtered = useMemo(() => {
    let arr = rows
    if (filter === 'distintos') arr = arr.filter(r => !!r.p.pesos_ml)
    else if (filter === 'unregistered') arr = arr.filter(r => r.info.status === 'unregistered')
    else if (filter === 'sin_peso_ml') arr = arr.filter(r => r.info.status === 'unregistered' && r.p.en_ml_activa)
    else if (filter === 'capped')     arr = arr.filter(r => r.info.status === 'capped')
    else if (filter === 'aggregate')  arr = arr.filter(r => r.info.status === 'aggregate')
    else if (filter === 'impossible') arr = arr.filter(r => r.info.status === 'impossible' || r.info.status === 'overweight')
    if (search.trim()) arr = arr.filter(r => matchTokens(search, r.p.code, r.p.name, r.p.category_name ?? ''))
    return arr
  }, [rows, filter, search])

  async function saveWeight(id: number, valor?: string, confirmar = false) {
    if (valor !== undefined) setWeights(w => ({ ...w, [id]: valor }))
    const raw = (valor ?? weights[id] ?? '').trim()
    const kg = raw === '' ? null : parseFloat(raw)
    if (kg !== null && (isNaN(kg) || kg <= 0)) { setError('Peso inválido'); return }
    const prev = products.find(p => p.id === id)?.weight_kg ?? null
    if (kg === prev && !confirmar) return         // sin cambios (confirmar el borrador sí guarda)
    setSavingId(id); setError('')
    const res = await fetch(`/api/products/${id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ weight_kg: kg, confirmar_peso: true }),
    })
    setSavingId(null)
    if (!res.ok) { setError((await res.json()).error ?? 'Error al guardar'); return }
    setProducts(ps => ps.map(p => p.id === id ? { ...p, weight_kg: kg, peso_origen: 'manual' } : p))
  }


  const chip = (f: Filter, label: string, n: number, active: string) => (
    <button onClick={() => setFilter(f)}
      className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${filter === f ? active : 'bg-tarjeta text-texto-suave border-linea hover:bg-suave'}`}>
      {label} <b>{n}</b>
    </button>
  )

  return (
    <div className="space-y-4">
      {error && <div className="bg-problema-fondo border border-problema-linea text-problema-texto px-4 py-2 rounded">{error}</div>}
      {aviso && <div className="flex items-start gap-2 bg-info-fondo border border-info-linea text-info-texto-medio px-4 py-2 rounded text-sm">
        <span className="flex-1">{aviso}</span>
        <button type="button" onClick={() => setAviso(null)} aria-label="Cerrar" className="text-info-texto-claro hover:text-info-texto-medio">✕</button>
      </div>}

      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold text-texto-fuerte">📦 MercadoEnvíos</h1>
        {descuento && <div className="ml-auto text-sm text-texto-tenue">
          Descuento global: <b className="text-texto">{globalDiscount.toFixed(1)}%</b>
          {rate && <span className="text-texto-apagado"> · exceso {rate.excess}%</span>}
        </div>}
      </div>

      <p className="text-xs text-texto-tenue bg-suave border border-linea rounded-lg p-3 leading-relaxed">
        El <b>peso</b> sale solo del portal de MercadoEnvíos (<b className="text-info-texto">ML</b>: el que usa ML para el envío gratis; lo
        trae Pagos ME por medio de los vínculos; al importar o vincular un producto se piden solos, y de una vez con <b>↻ Actualizar</b> arriba, junto a la campana). A mano solo los que el portal no da.
        <b className="text-atencion-texto"> Pesos distintos</b> = sus publicaciones pesan distinto en ML: suele ser un pack sin marcar «trae N u.» o un
        vínculo mal hecho (revísalo en Publicaciones → Vincular o Stock).{descuento && <> El sistema calcula el <b>descuento máximo</b> que aguanta sin perder
        envío gratis (según la tabla de ML) y <b>limita solo</b> el descuento global a ese tope.
        <span className="text-atencion-texto"> ⚠️ Tope</span> = se le baja el descuento para conservar el envío gratis;</>}
        <span className="text-info-texto"> 🛒 Por volumen</span> = a 1 unidad no llega, pero sí juntando unidades (normal en productos baratos);
        <span className="text-problema-texto"> 🚫 Revisar precio</span> = ni juntando unidades alcanza el umbral (precio muy bajo para su peso).
        <b> Sin peso · en ML</b> = los que están en una publicación activa (los que importan); los demás sin peso no se venden hoy en ML.
      </p>

      {/* filtros */}
      <div className="flex flex-wrap items-center gap-2">
        {chip('all', 'Todos', rows.length, 'bg-principal text-sobre-principal border-principal')}
        {/* 18-11: los que importan (publicación activa en ML; es lo que cuenta Primeros pasos) antes que todos los sin peso */}
        {chip('sin_peso_ml', '⚪ Sin peso · en ML', rows.filter(r => r.info.status === 'unregistered' && r.p.en_ml_activa).length, 'bg-principal text-sobre-principal border-principal')}
        {chip('unregistered', 'Sin peso (todos)', counts.unregistered, 'bg-principal-hover text-sobre-principal border-principal-hover')}
        {rows.some(r => r.p.pesos_ml) && chip('distintos', 'Pesos distintos en ML', rows.filter(r => r.p.pesos_ml).length, 'bg-atencion-solido text-sobre-color border-atencion-solido')}
        {descuento && chip('capped', '⚠️ Con tope', counts.capped, 'bg-atencion-vivo text-sobre-color border-atencion-vivo')}
        {chip('aggregate', '🛒 Por volumen', counts.aggregate, 'bg-info-solido text-sobre-color border-info-solido')}
        {chip('impossible', '🚫 Revisar precio', counts.impossible + counts.overweight, 'bg-problema-solido text-sobre-color border-problema-solido')}
        <input type="search" placeholder="Buscar…" value={search} onChange={e => setSearch(e.target.value)}
          className="ml-auto border border-linea-control rounded-lg px-3 py-1.5 text-sm w-full sm:w-52 focus:outline-none focus:ring-2 focus:ring-foco" />
      </div>

      {/* Celular (20-11): tarjetas con el peso editable; la tabla queda para la computadora. */}
      <div className="md:hidden bg-tarjeta rounded-xl border border-linea shadow-sm divide-y divide-linea-suave">
        {filtered.length === 0 && <p className="px-3 py-8 text-center text-sm text-texto-apagado">Sin productos</p>}
        {filtered.map(({ p, published, final, info }) => {
          const meta = STATUS_META[info.status]
          return (
            <div key={p.id} className="px-3 py-3 space-y-2 text-sm">
              <div className="flex items-start gap-2">
                <FotoProducto id={p.id} nombre={p.name} tam="xs" />
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-xs text-texto-apagado">{p.code}</div>
                  <div className="leading-snug">{p.name}</div>
                </div>
                <span className={`shrink-0 text-[11px] px-2 py-0.5 rounded-full border whitespace-nowrap ${meta.chip}`}>
                  {meta.label}{info.status === 'aggregate' ? ` ~${info.unitsForFree} uds` : ''}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-texto-tenue">
                <span className="flex items-center gap-1.5">Peso:
                  {p.peso_origen === 'ml' ? (
                    <span className="font-medium text-texto">{p.weight_kg} kg <span className="rounded bg-info-fondo px-1 text-[10px] font-semibold text-info-texto">ME</span></span>
                  ) : (
                    <input type="number" step="0.001" min="0" inputMode="decimal"
                      value={weights[p.id] ?? ''}
                      onChange={e => setWeights(w => ({ ...w, [p.id]: e.target.value }))}
                      onBlur={() => saveWeight(p.id)}
                      onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
                      placeholder="kg" aria-label={`Peso de ${p.name}`}
                      className={`w-24 border rounded px-2 py-1 text-right focus:outline-none focus:ring-2 focus:ring-foco
                                  ${savingId === p.id ? 'border-atencion-linea-fuerte bg-atencion-fondo' : 'border-linea-control'}`} />
                  )}
                </span>
                <span>Publicado: <span className="font-medium text-texto">${fmt(published)}</span></span>
                <span>Umbral: {info.tier ? `$${fmt(info.tier.minPrice)}` : '—'}</span>
                {descuento && <span>Desc.: {info.maxDiscount != null ? `${info.maxDiscount.toFixed(1)}% máx · ` : ''}<span className={info.status === 'capped' ? 'font-medium text-atencion-texto' : 'font-medium text-texto'}>{info.effectiveDiscount.toFixed(1)}%</span></span>}
                <span>Final: <span className="font-medium text-listo-texto">${fmt(final)}</span></span>
              </div>
              {p.peso_origen !== 'ml' && p.pesos_ml && (
                <ElegirPesoML pesos={p.pesos_ml} actual={p.weight_kg} ocupado={savingId === p.id}
                  onElegir={kg => saveWeight(p.id, String(kg))} />
              )}
            </div>
          )
        })}
      </div>

      {/* tabla */}
      <div className="hidden md:block bg-tarjeta rounded-xl border border-linea shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-texto-tenue border-b border-linea-suave">
            <tr>
              <th className="px-3 py-2">Código</th>
              <th className="px-3 py-2">Producto</th>
              <th className="px-2 py-2 text-right">Peso (kg)</th>
              <th className="px-2 py-2 text-right">Publicado</th>
              <th className="px-2 py-2 text-right">Umbral</th>
              {descuento && <th className="px-2 py-2 text-right">Desc. máx</th>}
              {descuento && <th className="px-2 py-2 text-right">Aplicado</th>}
              <th className="px-2 py-2 text-right">Venta final</th>
              <th className="px-2 py-2">Estado</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr><td colSpan={descuento ? 9 : 7} className="px-3 py-8 text-center text-texto-apagado">Sin productos</td></tr>
            )}
            {filtered.map(({ p, published, final, info }) => {
              const meta = STATUS_META[info.status]
              return (
                <tr key={p.id} className="border-b border-linea-tenue hover:bg-suave">
                  <td className="px-3 py-2 font-mono text-xs text-texto-tenue">{p.code}</td>
                  <td className="px-3 py-2 max-w-[16rem]" title={p.name}><span className="flex items-center gap-2"><FotoProducto id={p.id} nombre={p.name} tam="xs" /><span className="truncate">{p.name}</span></span></td>
                  <td className="px-2 py-2 text-right">
                    {p.peso_origen === 'ml' ? (
                      <span className="whitespace-nowrap" title="Peso del portal de MercadoEnvíos: se actualiza solo">
                        {p.weight_kg} <span className="rounded bg-info-fondo px-1 text-[10px] font-semibold text-info-texto">ME</span>
                      </span>
                    ) : <>
                    <input type="number" step="0.001" min="0"
                      value={weights[p.id] ?? ''}
                      onChange={e => setWeights(w => ({ ...w, [p.id]: e.target.value }))}
                      onBlur={() => saveWeight(p.id)}
                      onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
                      placeholder="—"
                      className={`w-20 border rounded px-2 py-1 text-sm text-right focus:outline-none focus:ring-2 focus:ring-foco
                                  ${savingId === p.id ? 'border-atencion-linea-fuerte bg-atencion-fondo' : 'border-linea-control'}`} />
                    {p.pesos_ml && <div className="mt-1 flex justify-end">
                      <ElegirPesoML pesos={p.pesos_ml} actual={p.weight_kg} ocupado={savingId === p.id}
                        onElegir={kg => saveWeight(p.id, String(kg))} />
                    </div>}
                    </>}
                  </td>
                  <td className="px-2 py-2 text-right">${fmt(published)}</td>
                  <td className="px-2 py-2 text-right text-texto-tenue">{info.tier ? `$${fmt(info.tier.minPrice)}` : '—'}</td>
                  {descuento && <td className="px-2 py-2 text-right">{info.maxDiscount != null ? `${info.maxDiscount.toFixed(1)}%` : '—'}</td>}
                  {descuento && <td className={`px-2 py-2 text-right font-medium ${info.status === 'capped' ? 'text-atencion-texto' : 'text-texto'}`}>
                    {info.effectiveDiscount.toFixed(1)}%
                  </td>}
                  <td className="px-2 py-2 text-right text-listo-texto">${fmt(final)}</td>
                  <td className="px-2 py-2">
                    <span className={`text-[11px] px-2 py-0.5 rounded-full border whitespace-nowrap ${meta.chip}`}>
                      {meta.label}{info.status === 'aggregate' ? ` ~${info.unitsForFree} uds` : ''}
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
