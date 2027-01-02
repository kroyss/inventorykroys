'use client'
import NegocioSettings from '@/components/tasas/NegocioSettings'
import { useEffect, useState, useMemo } from 'react'
import HistorialTasas from '@/components/tasas/HistorialTasas'
import { KPICard } from '@/components/ui'
import type { ProfitCategory } from '@/lib/types'
import { parseLocalDate } from '@/lib/tz'
import MlBreakdown from '@/components/productos/MlBreakdown'
import { coPublishedPrice } from '@/lib/coPricing'
import { etiquetaCategoria } from '@/lib/categoriasGanancia'

const fmtPeso = (n: number) => Number(n).toLocaleString('de-DE', { maximumFractionDigits: 0 })

interface CoRate { id?: number; trm_rate: number; rate_date: string | null; source: string }

// Tasas Colombia: solo TRM oficial (sin paralelo/spread/descuento como VE).
// Se actualiza sola por el cron; aquí se ve, se refresca a mano y hay simulador.
export default function TasasCoClient({ puedeTasas }: { puedeTasas: boolean }) {
  const [latest,  setLatest]  = useState<CoRate | null>(null)
  const [history, setHistory] = useState<CoRate[]>([])
  const [cats,    setCats]    = useState<ProfitCategory[]>([])
  const [simCost, setSimCost] = useState('10')
  const [simCat,  setSimCat]  = useState<number | null>(null)
  // Parámetros ML Colombia (editables; defaults según cobros reales)
  const [precioPub,   setPrecioPub]   = useState('')        // vacío → usa el sugerido
  const [mlComision,  setMlComision]  = useState('15.5')    // 15,5% es lo más frecuente
  const [mlUmbral,    setMlUmbral]    = useState('60000')   // <umbral envío bajo, ≥umbral alto
  const [mlEnvioBajo, setMlEnvioBajo] = useState('2600')    // envío en precios bajos
  const [mlEnvioAlto, setMlEnvioAlto] = useState('8000')    // envío en precios altos
  const [mlRetenPct,  setMlRetenPct]  = useState('1.91')    // ICA 0,41% + Fuente 1,5%
  const [mlReten,     setMlReten]     = useState(true)      // retenciones si pago con tarjeta
  const [busy,    setBusy]    = useState(false)
  const [error,   setError]   = useState<string | null>(null)
  const [okMsg,   setOkMsg]   = useState<string | null>(null)

  const loadAll = async () => {
    const [l, h, c, s] = await Promise.all([
      fetch('/api/rates/co/latest').then(r => r.json()),
      fetch('/api/rates/co/history?limit=30').then(r => r.json()),
      fetch('/api/profit-categories').then(r => r.json()),
      fetch('/api/settings').then(r => r.json()).catch(() => ({})),
    ])
    setLatest(l)
    setHistory(Array.isArray(h) ? h : [])
    const list: ProfitCategory[] = Array.isArray(c) ? c : []
    setCats(list)
    setSimCat(prev => prev ?? (list[0]?.id ?? null))
    if (s && typeof s === 'object') {
      if (s.ml_comision)     setMlComision(String(s.ml_comision))
      if (s.ml_umbral_envio) setMlUmbral(String(s.ml_umbral_envio))
      if (s.ml_envio_bajo)   setMlEnvioBajo(String(s.ml_envio_bajo))
      if (s.ml_envio_alto)   setMlEnvioAlto(String(s.ml_envio_alto))
      if (s.ml_reten)        setMlRetenPct(String(s.ml_reten))
    }
  }
  useEffect(() => { loadAll() }, [])

  const saveSettings = async () => {
    setBusy(true); setError(null); setOkMsg(null)
    const res = await fetch('/api/settings', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ml_comision: mlComision, ml_umbral_envio: mlUmbral,
        ml_envio_bajo: mlEnvioBajo, ml_envio_alto: mlEnvioAlto, ml_reten: mlRetenPct,
      }),
    })
    setBusy(false)
    if (!res.ok) { setError((await res.json()).error ?? 'Error al guardar'); return }
    setOkMsg('Parámetros guardados'); setTimeout(() => setOkMsg(null), 2500)
  }

  const freshness = useMemo(() => {
    if (!latest?.rate_date) return null
    const rd = parseLocalDate(latest.rate_date)
    const today = new Date(); today.setHours(0, 0, 0, 0)
    const days = Math.round((today.getTime() - rd.getTime()) / 86400000)
    return { days, stale: days >= 2 } // la TRM cambia en días hábiles
  }, [latest])

  // Simulador: costo USD + categoría de ganancia → precio en pesos a la TRM.
  const sim = useMemo(() => {
    if (!latest) return null
    const cost = parseFloat(simCost) || 0
    const cat  = cats.find(c => c.id === simCat)
    const pct  = cat ? Number(cat.profit_percentage) : 0
    const baseUsd = cost * (1 + pct / 100)
    return {
      pct,
      directoPesos: cost * latest.trm_rate,
      baseUsd,
      basePesos: baseUsd * latest.trm_rate,
    }
  }, [simCost, simCat, cats, latest])

  // Parámetros ML tal como están en el form (los mismos que consume MlBreakdown).
  const mlParams = {
    ml_comision:     mlComision,
    ml_umbral_envio: mlUmbral,
    ml_envio_bajo:   mlEnvioBajo,
    ml_envio_alto:   mlEnvioAlto,
    ml_reten:        mlReten ? mlRetenPct : '0',
  }
  // Precio a publicar para que, tras ML, quede el precio base de la categoría.
  const sugeridoPesos = sim ? coPublishedPrice(sim.basePesos, mlParams) : 0

  const refresh = async () => {
    setBusy(true); setError(null); setOkMsg(null)
    const res = await fetch('/api/rates/co/fetch')
    setBusy(false)
    if (!res.ok) { setError((await res.json()).error ?? 'Error obteniendo la TRM'); return }
    setOkMsg('TRM actualizada'); setTimeout(() => setOkMsg(null), 2500); loadAll()
  }

  if (!latest) return <div className="p-8 text-texto-tenue">Cargando…</div>


  return (
    <div className="space-y-4">
      {error && <div className="bg-problema-fondo border border-problema-linea text-problema-texto px-4 py-2 rounded">{error}</div>}
      {okMsg && <div className="bg-listo-fondo border border-listo-linea text-listo-texto px-4 py-2 rounded">{okMsg}</div>}

      {/* KPI */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <KPICard label="TRM (COP/USD)" value={`$${fmtPeso(latest.trm_rate)}`} accent="text-listo-texto" />
        <KPICard label="Fuente" value={latest.source === 'api' ? 'Automática' : latest.source} />
        <KPICard label="Registros" value={String(history.length)} />
      </div>

      {/* freshness + refresh */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-tarjeta rounded-xl border border-linea shadow-sm px-4 py-3">
        <div className="text-sm">
          {latest.rate_date ? (
            <>
              <span className="text-texto-tenue">Última actualización: </span>
              <span className="font-medium">{parseLocalDate(latest.rate_date).toLocaleDateString('es-CO')}</span>
              {freshness && (
                <span className={`ml-2 px-2 py-0.5 rounded-full text-xs ${freshness.stale ? 'bg-atencion-fondo-fuerte text-atencion-texto' : 'bg-listo-fondo-fuerte text-listo-texto'}`}>
                  {freshness.days === 0 ? 'Hoy' : freshness.days === 1 ? 'hace 1 día' : `hace ${freshness.days} días`}
                  {freshness.stale ? ' · revisar' : ''}
                </span>
              )}
            </>
          ) : <span className="text-texto-apagado">Sin fecha</span>}
        </div>
        {puedeTasas && (
          <button onClick={refresh} disabled={busy} className="btn-primary text-sm">
            {busy ? 'Cargando…' : 'Actualizar TRM'}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* Simulador */}
        <div className="bg-tarjeta rounded-xl border border-linea shadow-sm p-5">
          <h2 className="font-semibold mb-1">Simulador de ganancia</h2>
          <p className="text-xs text-texto-tenue mb-3">Costo (compra + envío) + precio de venta estimado → lo que te queda y tu rentabilidad sobre costo.</p>
          <div className="grid grid-cols-3 gap-3 mb-4">
            <div>
              <label className="text-xs text-texto-tenue">Costo (compra+envío) USD</label>
              <input type="number" step="0.01" min={0} value={simCost} onChange={e => setSimCost(e.target.value)}
                className="mt-1 w-full border border-linea-control rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foco" />
            </div>
            <div>
              <label className="text-xs text-texto-tenue">Categoría <span className="text-texto-apagado">(sugiere)</span></label>
              <select value={simCat ?? ''} onChange={e => setSimCat(Number(e.target.value) || null)}
                className="mt-1 w-full border border-linea-control rounded px-3 py-2 text-sm bg-tarjeta focus:outline-none focus:ring-2 focus:ring-foco">
                <option value="">—</option>
                {cats.map(c => <option key={c.id} value={c.id}>{etiquetaCategoria(c.name, c.profit_percentage)}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-texto-tenue">Precio publicado en ML (pesos)</label>
              <input type="text" inputMode="numeric"
                value={precioPub ? fmtPeso(Number(precioPub)) : ''}
                onChange={e => setPrecioPub(e.target.value.replace(/\D/g, ''))}
                placeholder={sugeridoPesos ? fmtPeso(sugeridoPesos) : '0'}
                className="mt-1 w-full border border-linea-control rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foco" />
            </div>
          </div>
          {/* Parámetros + lo que te queda en ML Colombia */}
          <div className="mt-1 border-t border-linea-suave pt-4">
            <p className="text-sm font-semibold text-texto-medio mb-1">Costos de ML Colombia</p>
            <p className="text-[11px] text-texto-apagado mb-2">El envío se elige solo según el umbral: precios bajos pagan menos.</p>
            <div className="grid grid-cols-2 gap-2 mb-2">
              <div>
                <label className="text-[11px] text-texto-tenue">Comisión %</label>
                <input type="number" step="0.5" value={mlComision} onChange={e => setMlComision(e.target.value)}
                  className="mt-1 w-full border border-linea-control rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-foco" />
              </div>
              <div>
                <label className="text-[11px] text-texto-tenue">Umbral envío</label>
                <input type="text" inputMode="numeric" value={mlUmbral ? fmtPeso(Number(mlUmbral)) : ''}
                  onChange={e => setMlUmbral(e.target.value.replace(/\D/g, ''))}
                  className="mt-1 w-full border border-linea-control rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-foco" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 mb-2">
              <div>
                <label className="text-[11px] text-texto-tenue">Envío &lt; umbral</label>
                <input type="text" inputMode="numeric" value={mlEnvioBajo ? fmtPeso(Number(mlEnvioBajo)) : ''}
                  onChange={e => setMlEnvioBajo(e.target.value.replace(/\D/g, ''))}
                  className="mt-1 w-full border border-linea-control rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-foco" />
              </div>
              <div>
                <label className="text-[11px] text-texto-tenue">Envío ≥ umbral</label>
                <input type="text" inputMode="numeric" value={mlEnvioAlto ? fmtPeso(Number(mlEnvioAlto)) : ''}
                  onChange={e => setMlEnvioAlto(e.target.value.replace(/\D/g, ''))}
                  className="mt-1 w-full border border-linea-control rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-foco" />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
              <label className="flex items-center gap-2 text-xs text-texto-suave">
                <input type="checkbox" checked={mlReten} onChange={e => setMlReten(e.target.checked)} className="accent-foco w-4 h-4" />
                Retención
                <input type="number" step="0.01" value={mlRetenPct} onChange={e => setMlRetenPct(e.target.value)} disabled={!mlReten}
                  className="w-16 border border-linea-control rounded px-1.5 py-0.5 text-xs text-center disabled:opacity-50" />
                % <span className="text-texto-apagado">(ICA + Fuente)</span>
              </label>
              <button onClick={saveSettings} disabled={busy}
                className="text-xs px-3 py-1.5 rounded-lg border-2 border-principal/40 font-semibold text-texto hover:bg-principal hover:text-sobre-principal hover:border-principal transition-colors disabled:opacity-60 whitespace-nowrap">
                {busy ? 'Guardando…' : '💾 Guardar parámetros'}
              </button>
            </div>
            <MlBreakdown
              country="CO"
              totalCost={parseFloat(simCost) || 0}
              ml={mlParams}
              salePrice={parseFloat(precioPub) || sugeridoPesos || 0}
              coTrm={latest.trm_rate}
            />
          </div>
        </div>

        {/* Columna derecha: historial corto (los últimos días; el resto en una ventana) */}
        <div className="flex flex-col gap-4">
        {/* Historial — compacto, scroll, últimos 30 días (solo referencia) */}
        <HistorialTasas filas={history} tabla={filas => (
            <table className="w-full text-sm">
              <thead className="bg-suave text-texto-tenue text-xs sticky top-0 z-10">
                <tr>
                  <th className="px-4 py-2 text-left">Fecha</th>
                  <th className="px-4 py-2 text-right">TRM</th>
                  <th className="px-4 py-2 text-center">Fuente</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((r, i) => (
                  <tr key={r.id} className={`border-t border-linea-tenue hover:bg-suave ${i % 2 ? 'bg-suave/40' : ''}`}>
                    <td className="px-4 py-2">{r.rate_date ? parseLocalDate(r.rate_date).toLocaleDateString('es-CO') : ''}</td>
                    <td className="px-4 py-2 text-right font-medium">${fmtPeso(r.trm_rate)}</td>
                    <td className="px-4 py-2 text-center text-xs">
                      <span className={`px-2 py-0.5 rounded ${r.source === 'api' ? 'bg-listo-fondo-fuerte text-listo-texto' : 'bg-info-fondo-fuerte text-info-texto'}`}>{r.source}</span>
                    </td>
                  </tr>
                ))}
                {filas.length === 0 && (
                  <tr><td colSpan={3} className="px-4 py-6 text-center text-texto-apagado">Sin historial</td></tr>
                )}
              </tbody>
            </table>
        )} />
        </div>
      </div>

      <NegocioSettings conDespachos={false} />
    </div>
  )
}
