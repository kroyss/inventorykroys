'use client'
import { useEffect, useState, useMemo, useRef } from 'react'
import { Chart } from 'react-chartjs-2'
import {
  Chart as ChartJS,
  CategoryScale, LinearScale, PointElement, LineElement, BarElement, BarController, LineController,
  Tooltip, Filler,
} from 'chart.js'
import type { ChartOptions, ChartData as ChartJsData, Plugin, ScriptableContext } from 'chart.js'
import Link from '@/components/ui/Link'
import type { Country } from '@/lib/types'
import { Cargando, chipCls } from '@/components/ui'
import BonusPipeline from './BonusPipeline'
import { DateField } from '@/components/ui/DateField'
import AvisoStockVerificar from './AvisoStockVerificar'
import BloquesInicio from './BloquesInicio'
import AccionesInicio, { type AccionesInicioConfig } from './AccionesInicio'
import { GRAFICO } from '@/lib/coloresGrafico'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, BarController, LineController, Tooltip, Filler)

export interface Summary {
  por_verificar?: number
  active_products: number
  sales_count_month: number
  sales_amount_month: number
  costs_month: number
  profit_month: number
  profit_pct: number
  low_stock_alerts: number
  no_stock: number
  pending_sales: number
  in_transit: number
  remate_count: number
  reposicion_count: number
  last_month_sales_amount: number
  last_month_profit_amount: number
}

interface ChartPoint { label: string; ventas: number; costos: number; cantidad: number; anterior?: number; anterior_costos?: number }
export interface ChartData {
  chart_data: ChartPoint[]
  /** 20-11: etiqueta de «ahora» en el eje (con Hoy / Mes / Año el eje sigue hasta el fin del período). */
  hoy?: string
  summary: { ventas: number; costos: number; ganancia: number; ganancia_pct: number; margen_pct?: number; rentabilidad_pct?: number | null; cantidad: number; unidades?: number; estimado_pct?: number }
  /** 19-11: el mismo tramo del período anterior (para el ▲▼ de las cifras). */
  anterior?: { ventas: number; ganancia: number; cantidad: number; unidades?: number }
}
type Metrica = 'ventas' | 'ganancia'

type Period = 'today' | 'month' | 'quarter' | 'year'

// 19-11 (Inicio nuevo, guía dataviz): dos series con colores validados (azul = ventas, naranja = ganancia; pasan las
// pruebas de daltonismo y contraste) y el período anterior en gris, sin punteados. El texto nunca va del color de la
// serie: el puntito de color al lado es el que dice cuál es.
// 20-11 (el dueño, comparando con Mercasist): el gráfico pasa a ACUMULADO contra el período anterior a la misma
// fecha, una métrica a la vez (pestañas Ventas | Ganancia): línea de color = este período, gris = el anterior.
// 07-12 (el dueño): la ganancia en verde (el naranja junto a la cifra parecía algo negativo).
const AZUL = GRAFICO.ventas, VERDE = GRAFICO.ganancia, GRIS = GRAFICO.anterior
const LAVADO: Record<Metrica, readonly [string, string]> = { ventas: GRAFICO.ventasLavado, ganancia: GRAFICO.gananciaLavado }

const money = (n: number) =>
  Number(n).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
// Bajo $1.000 con sus 2 decimales ($556,20, no $556,2); los enteros sin decimales ($0, $30).
const money0 = (n: number) => {
  const dec = Math.abs(n) >= 1000 || Number.isInteger(Math.round(n * 100) / 100) ? 0 : 2
  return Number(n).toLocaleString('de-DE', { minimumFractionDigits: dec, maximumFractionDigits: dec })
}

const todayStr = () => new Date().toISOString().slice(0, 10)
const monthStartStr = () => { const d = new Date(); d.setDate(1); return d.toISOString().slice(0, 10) }

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
/** Etiqueta del eje: día «19», hora «14 h», mes «nov». */
function etiquetaCorta(l: string) {
  if (/^\d{4}-\d{2}-\d{2}T\d{2}$/.test(l)) return `${Number(l.slice(11))} h`
  if (/^\d{4}-\d{2}-\d{2}$/.test(l)) return String(Number(l.slice(8)))
  if (/^\d{4}-\d{2}$/.test(l)) return MESES[Number(l.slice(5)) - 1] ?? l
  return l
}
/** Título del detalle al pasar el mouse: «19 nov», «19 nov, 14 h», «nov 2026». */
function etiquetaLarga(l: string) {
  if (/^\d{4}-\d{2}-\d{2}T\d{2}$/.test(l)) return `${Number(l.slice(8, 10))} ${MESES[Number(l.slice(5, 7)) - 1]}, ${Number(l.slice(11))} h`
  if (/^\d{4}-\d{2}-\d{2}$/.test(l)) return `${Number(l.slice(8))} ${MESES[Number(l.slice(5, 7)) - 1]}`
  if (/^\d{4}-\d{2}$/.test(l)) return `${MESES[Number(l.slice(5)) - 1]} ${l.slice(0, 4)}`
  return l
}

/** Montos del eje: $0 · $850 · $1,2 k · $15 k. */
const montoEje = (n: number) => {
  const a = Math.abs(n)
  if (a < 1000) return `${n < 0 ? '-' : ''}$${Math.round(a)}`
  return `${n < 0 ? '-' : ''}$${(a / 1000).toLocaleString('de-DE', { maximumFractionDigits: a >= 10000 ? 0 : 1 })} k`
}

/** «1–20 nov» para el botón de fechas. */
function textoFechas(a: string, b: string) {
  const f = (x: string) => `${Number(x.slice(8))} ${MESES[Number(x.slice(5, 7)) - 1]}`
  if (a === b) return f(a)
  return a.slice(0, 7) === b.slice(0, 7) ? `${Number(a.slice(8))}–${f(b)}` : `${f(a)} – ${f(b)}`
}

/** El valor de hoy, escrito al final de la línea de color (la única cifra sobre el gráfico). 20-11: si el eje sigue
 *  hasta el fin del período, también el monto al final de la gris, en gris (en cuánto terminó el período anterior;
 *  el dueño: la palabra «cerró» sobra, se sobreentiende). */
const valorAlFinal: Plugin<'line'> = {
  id: 'valorAlFinal',
  afterDatasetsDraw(c) {
    const meta = c.getDatasetMeta(0)
    const pts = meta?.data
    if (!pts?.length || meta.hidden) return
    const datos = c.data.datasets[0].data as (number | null)[]
    let i = datos.length - 1
    while (i > 0 && datos[i] == null) i--
    const ult = pts[i]
    const v = Number(datos[i] ?? 0)
    const { ctx, chartArea } = c
    ctx.save()
    // «cerró $X» al final de la línea gris, solo si sigue más allá de hoy.
    const gris = c.getDatasetMeta(1)?.data
    const datosGris = c.data.datasets[1]?.data as number[] | undefined
    if (gris?.length && datosGris && i < gris.length - 1) {
      const fin = gris[gris.length - 1]
      const t = `$${money0(Number(datosGris[datosGris.length - 1] ?? 0))}`
      ctx.font = '500 11px Inter, system-ui, sans-serif'
      const wg = ctx.measureText(t).width
      ctx.fillStyle = GRAFICO.cifraSuave; ctx.strokeStyle = GRAFICO.fondo; ctx.lineWidth = 4; ctx.textBaseline = 'middle'
      const yg = Math.max(chartArea.top + 8, fin.y - 10)
      ctx.strokeText(t, Math.min(fin.x - wg, chartArea.right - wg), yg)
      ctx.fillText(t, Math.min(fin.x - wg, chartArea.right - wg), yg)
    }
    ctx.fillStyle = String(c.data.datasets[0].borderColor)
    ctx.strokeStyle = GRAFICO.fondo
    ctx.lineWidth = 2
    ctx.beginPath(); ctx.arc(ult.x, ult.y, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
    const txt = '$' + money0(v)
    ctx.font = '600 12px Inter, system-ui, sans-serif'
    const w = ctx.measureText(txt).width
    // A la izquierda del punto si no entra a la derecha; arriba del punto para no tapar la línea.
    const x = ult.x + 8 + w > chartArea.right ? ult.x - 8 - w : ult.x + 8
    const y = Math.max(chartArea.top + 10, ult.y - 10)
    ctx.fillStyle = GRAFICO.cifra
    ctx.textBaseline = 'middle'
    ctx.lineWidth = 4
    ctx.strokeText(txt, x, y)
    ctx.fillText(txt, x, y)
    ctx.restore()
  },
}

const CONTRA: Record<Period | 'custom', string> = {
  today: 'que ayer a esta hora', month: 'que el mes pasado a la fecha', quarter: 'que los 3 meses anteriores',
  year: 'que el año pasado a la fecha', custom: 'que los mismos días justo antes',
}
/** Etiqueta de la línea gris: «Mes pasado a la fecha». */
const ANTERIOR_A_LA_FECHA: Record<Period | 'custom', string> = {
  today: 'Ayer a esta hora', month: 'Mes pasado a la fecha', quarter: '3 meses anteriores', year: 'Año pasado a la fecha', custom: 'Días anteriores',
}

/** ▲▼ contra el período anterior. 20-11: con bases chicas el % engaña (de 1 a 3 es «▲ 200 %»): entonces dice
 *  «▲ antes 1». `fmt` da formato al «antes» (montos con $); `chica` = base desde la que ya se muestra el %. */
function Delta({ ahora, antes, fmt = (n: number) => n.toLocaleString('es-VE'), chica = 5 }: {
  ahora: number; antes: number | undefined; fmt?: (n: number) => string; chica?: number
}) {
  if (antes == null) return null
  if (antes <= 0) return ahora > 0 ? <span className="num text-texto-tenue">antes {fmt(0)}</span> : null
  const pct = Math.round(((ahora - antes) / antes) * 1000) / 10
  if (pct === 0) return <span className="text-texto-tenue">igual</span>
  const color = pct > 0 ? 'text-bien-texto' : 'text-problema-texto-suave'
  if (antes < chica || Math.abs(pct) >= 100) {
    return <span className={`num font-medium ${color}`}>{pct > 0 ? '▲' : '▼'} <span className="font-normal">antes</span> {fmt(antes)}</span>
  }
  return (
    <span className={`num font-medium ${color}`}>
      {pct > 0 ? '▲' : '▼'} {Math.abs(pct).toLocaleString('de-DE')}%
    </span>
  )
}
const fmtMonto = (n: number) => `$${money0(n)}`

export default function DashboardAdmin({ country, bonos, reportes = false, acciones, inicial, faseUno = false }: {
  inicial?: { summary: Summary | null; chart: ChartData | null }   // 12-11: lo que ya vino en el HTML (lib/inicial.ts)
  /** 02-12: fase 1 del inventario. El mismo Inicio con las ventas de MercadoLibre (las APIs ya las devuelven): sin
   *  «Para hoy» ni ganancia (no hay costos ni ventas registradas). */
  faseUno?: boolean
  country: Country; bonos: boolean
  reportes?: boolean       // permiso Reportes: «Ver todos» de Más vendidos (14-11, el Resumen vive aquí)
  acciones: AccionesInicioConfig   // 20-11: el bloque de arriba, igual para todos (lo arma la página según permisos)
}) {
  const [summary, setSummary] = useState<Summary | null>(inicial?.summary ?? null)
  const [chart,   setChart]   = useState<ChartData | null>(inicial?.chart ?? null)
  // Lo que vino en el HTML no se vuelve a pedir al abrir (sí al cambiar el período).
  const chartInicial = useRef(!!inicial?.chart)
  const [period,  setPeriod]  = useState<Period | 'custom'>('month')
  const [dateFrom, setDateFrom] = useState(monthStartStr())
  const [dateTo,   setDateTo]   = useState(todayStr())
  const [metrica, setMetricaElegida] = useState<Metrica>('ventas')
  const setMetrica = (m: Metrica) => setMetricaElegida(faseUno ? 'ventas' : m)
  const [fechasAbiertas, setFechasAbiertas] = useState(false)
  // Mientras llega el período nuevo, el gráfico anterior queda a media luz (no salta ni se vacía).
  const [cargandoGrafico, setCargandoGrafico] = useState(false)

  const conSummary = !!inicial?.summary
  useEffect(() => {
    if (conSummary) return
    fetch('/api/dashboard/summary').then(r => r.json()).then(setSummary)
  }, [conSummary])

  useEffect(() => {
    if (chartInicial.current) { chartInicial.current = false; if (period === 'month') return }
    const url = period === 'custom'
      ? `/api/reports/chart-data?period=custom&date_from=${dateFrom}&date_to=${dateTo}`
      : `/api/reports/chart-data?period=${period}`
    let vivo = true
    setCargandoGrafico(true)
    fetch(url).then(r => r.ok ? r.json() : Promise.reject())
      .then(j => { if (vivo) setChart(j) }).catch(() => {})
      .finally(() => { if (vivo) setCargandoGrafico(false) })
    return () => { vivo = false }
  }, [period, dateFrom, dateTo])

  // Acumulados: lo que llevas hasta cada día (este período) y lo que llevabas el período anterior a esa misma altura.
  const serie = useMemo(() => {
    const d = chart?.chart_data ?? []
    const hoy = chart?.hoy
    // 20-11: la línea de este período llega hasta hoy (null después); la gris sigue hasta el fin del período.
    const out: { label: string; dia: number; actual: number | null; anterior: number; cantidad: number }[] = []
    let a = 0, b = 0
    for (const p of d) {
      const ahora = metrica === 'ventas' ? p.ventas : p.ventas - p.costos
      const antes = metrica === 'ventas' ? (p.anterior ?? 0) : (p.anterior ?? 0) - (p.anterior_costos ?? 0)
      a += ahora; b += antes
      const futuro = !!hoy && p.label > hoy
      out.push({ label: p.label, dia: ahora, actual: futuro ? null : Math.round(a * 100) / 100, anterior: Math.round(b * 100) / 100, cantidad: p.cantidad })
    }
    return out
  }, [chart, metrica])
  // Dónde está hoy en la serie (lo que llevas y lo que llevabas a esta fecha), y el cierre del período anterior.
  const iHoy = (() => { let i = serie.length - 1; while (i > 0 && serie[i].actual == null) i--; return i })()
  const enHoy = serie[iHoy]
  const cierre = iHoy < serie.length - 1 ? serie[serie.length - 1]?.anterior : null
  // 03-12: «Mes pasado a la fecha $X» de la leyenda = el MISMO número del ▲▼ de las cifras (hasta esta misma hora del
  // período anterior). Antes tomaba el punto de la línea gris de hoy, que suma el día completo: de madrugada daba
  // «$849» en la leyenda contra «▲ 6,7 %» (base ≈ $528) en la cifra grande. La línea gris sigue siendo por día.
  const antAF = chart?.anterior
  const anteriorALaFecha = antAF ? (metrica === 'ventas' ? antAF.ventas : antAF.ganancia) : (enHoy?.anterior ?? 0)
  const hayDatos = serie.some(p => p.dia !== 0 || p.anterior !== 0)
  // 20-11 (el dueño): si el período anterior no tuvo ventas (empresa nueva), la línea gris pegada a $0, su «$0» y
  // «Mes pasado a la fecha $0 · cerró $0» no dicen nada: queda solo la línea de este período.
  const sinAnterior = (chart?.chart_data ?? []).every(p => !(p.anterior ?? 0))
  const color = metrica === 'ventas' ? AZUL : VERDE

  const datosGrafico = useMemo<ChartJsData<'line'> | null>(() => {
    if (!serie.length || !hayDatos) return null
    return {
      labels: serie.map(p => p.label),
      datasets: [
        { label: metrica === 'ventas' ? 'Ventas' : 'Ganancia', data: serie.map(p => p.actual), borderColor: color, borderWidth: 2.25,
          pointBackgroundColor: color, pointBorderColor: GRAFICO.fondo, pointBorderWidth: 2, fill: 'origin', order: 1,
          backgroundColor: (ctx: ScriptableContext<'line'>) => {
            const { chartArea, ctx: c } = ctx.chart
            if (!chartArea) return LAVADO[metrica][0]
            const g = c.createLinearGradient(0, chartArea.top, 0, chartArea.bottom)
            g.addColorStop(0, LAVADO[metrica][0]); g.addColorStop(1, LAVADO[metrica][1])
            return g
          } },
        ...(sinAnterior ? [] : [{ label: ANTERIOR_A_LA_FECHA[period], data: serie.map(p => p.anterior), borderColor: GRIS, backgroundColor: GRIS, borderWidth: 1.75,
          pointBackgroundColor: GRIS, pointBorderColor: GRAFICO.fondo, pointBorderWidth: 2, fill: false, order: 2 }]),
      ],
    }
  }, [serie, hayDatos, metrica, color, period, sinAnterior])

  const chartOptions = useMemo<ChartOptions<'line'>>(() => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 350 },
    interaction: { mode: 'index', intersect: false },
    layout: { padding: { right: 8, top: 6 } },
    plugins: {
      legend: { display: false },   // la leyenda va en HTML, arriba del gráfico
      tooltip: {
        backgroundColor: GRAFICO.globo, padding: 10, cornerRadius: 8, boxWidth: 8, boxHeight: 8, boxPadding: 4, usePointStyle: true,
        titleFont: { size: 12, weight: 'bold' }, bodyFont: { size: 12 }, footerFont: { size: 11, weight: 'normal' }, footerColor: GRAFICO.globoPie,
        filter: item => item.parsed.y != null,
        callbacks: {
          title: items => etiquetaLarga(String(items[0]?.label ?? '')),
          label: ctx => ctx.datasetIndex === 0 ? ` Llevas: $${money(ctx.parsed.y ?? 0)}` : ` ${ctx.dataset.label}: $${money(ctx.parsed.y ?? 0)}`,
          afterBody: items => {
            const p = serie[items[0]?.dataIndex ?? -1]
            if (!p || p.actual == null || sinAnterior) return ''
            const dif = p.actual - p.anterior
            if (Math.abs(dif) < 0.005) return ' Igual que antes'
            return ` ${dif > 0 ? '▲' : '▼'} $${money(Math.abs(dif))} ${dif > 0 ? 'más' : 'menos'} que antes`
          },
          footer: items => {
            const p = serie[items[0]?.dataIndex ?? -1]
            if (!p || p.actual == null) return ''
            const cuando = period === 'today' ? 'Esa hora' : period === 'year' ? 'Ese mes' : 'Ese día'
            return `${cuando}: $${money(p.dia)}${metrica === 'ventas' ? ` · ${p.cantidad} venta${p.cantidad === 1 ? '' : 's'}` : ''}`
          },
        },
      },
    },
    elements: { point: { radius: 0, hoverRadius: 5, hitRadius: 14 }, line: { tension: 0.25, cubicInterpolationMode: 'monotone' } },
    scales: {
      y: {
        beginAtZero: true,
        border: { display: false },
        ticks: { maxTicksLimit: 5, font: { size: 11 }, color: GRAFICO.eje, padding: 8, callback: v => montoEje(Number(v)) },
        grid: { color: GRAFICO.rejilla },
      },
      x: {
        border: { display: false },
        grid: { display: false },
        ticks: {
          color: GRAFICO.eje, font: { size: 11 }, maxRotation: 0, autoSkipPadding: 18,
          callback(v) { return etiquetaCorta(String(this.getLabelForValue(Number(v)))) },
        },
      },
    },
  }), [serie, period, metrica, sinAnterior])

  if (!summary) return <Cargando />

  const s = chart?.summary
  const ant = chart?.anterior
  const contra = CONTRA[period]

  return (
    <div className="space-y-5">
      <h1 className="sr-only">Inicio</h1>

      {/* 20-11: Ventas · Compras · Inventario + tasa, el mismo bloque que ve el empleado (AccionesInicio). */}
      {!faseUno && <>
        <AccionesInicio cfg={acciones} stock={summary} />
        <AvisoStockVerificar n={summary.por_verificar ?? 0} />
        {country === 'VE' && bonos && <BonusPipeline detalle />}
      </>}

      {/* Cómo va el negocio: el período manda sobre todo lo de abajo */}
      <section aria-labelledby="neg-t" className="rounded-2xl border border-linea bg-tarjeta shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-linea-suave px-4 py-3 sm:px-5">
          <div>
            <h2 id="neg-t" className="font-semibold text-texto-fuerte">Cómo va tu negocio</h2>
            <p className="text-xs text-texto-tenue">{faseUno ? 'Con tus ventas de MercadoLibre. El período elegido cambia todo lo de esta página.' : 'El período elegido cambia todo lo de esta página, salvo «Para hoy».'}</p>
          </div>
          {/* 20-11: Hoy / Mes / Trim. / Año y «Fechas…», que abre las dos fechas solo cuando se necesitan. */}
          <div className="relative flex flex-wrap items-center gap-1.5" role="group" aria-label="Período">
            {(['today', 'month', 'quarter', 'year'] as Period[]).map(p => (
              <button key={p} type="button" onClick={() => { setPeriod(p); setFechasAbiertas(false) }} aria-pressed={period === p} className={chipCls(period === p)}>
                {p === 'today' ? 'Hoy' : p === 'month' ? 'Mes' : p === 'quarter' ? 'Trim.' : 'Año'}
              </button>
            ))}
            <button type="button" onClick={() => setFechasAbiertas(v => !v)} aria-expanded={fechasAbiertas} aria-pressed={period === 'custom'}
              className={chipCls(period === 'custom')}>
              {period === 'custom' ? textoFechas(dateFrom, dateTo) : 'Fechas…'}
            </button>
            {fechasAbiertas && <>
              <div className="fixed inset-0 z-10" onClick={() => setFechasAbiertas(false)} aria-hidden />
              <FechasPopover desde={dateFrom} hasta={dateTo} onAplicar={(a, b) => { setDateFrom(a); setDateTo(b); setPeriod('custom'); setFechasAbiertas(false) }} />
            </>}
          </div>
        </div>

        {/* Cifra protagonista + tres de apoyo */}
        <div className="grid gap-4 px-4 py-4 sm:px-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,2fr)] lg:items-center">
          {faseUno ? (
          <div>
            <div className="flex items-center gap-1.5 text-sm font-medium text-texto-suave">
              <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: AZUL }} />Vendiste en MercadoLibre
            </div>
            {s ? <>
              <div className="num mt-1 text-4xl font-semibold tracking-tight text-texto-fuerte sm:text-5xl">${money0(s.ventas)}</div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                <Delta ahora={s.ventas} antes={ant?.cantidad ? ant.ventas : undefined} fmt={fmtMonto} chica={(ant?.cantidad ?? 0) < 5 ? Infinity : 0} />
                {ant && ant.ventas > 0 && <span className="text-texto-tenue">{contra}</span>}
              </div>
              <p className="mt-1 text-xs text-texto-tenue">{country === 'VE' ? 'En dólares, con la tasa BCV del día de cada venta. ' : ''}Sin las canceladas.</p>
            </> : <div className="mt-2 h-12 w-48 animate-pulse rounded-lg bg-relleno" />}
          </div>
          ) : (
          // 07-12 (el dueño): lo vendido también en grande, al lado de lo que quedó (antes solo en letra chica).
          <div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {([['Vendiste', AZUL, s?.ventas, ant?.ventas], ['Te quedó', VERDE, s?.ganancia, ant?.ganancia]] as const).map(([t, c, v, a]) => (
                <div key={t} className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-medium text-texto-suave">
                    <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />{t}
                  </div>
                  {s ? <>
                    <div className="num mt-1 truncate text-3xl font-semibold tracking-tight text-texto-fuerte sm:text-4xl">${money0(v ?? 0)}</div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                      <Delta ahora={v ?? 0} antes={ant?.cantidad ? a : undefined} fmt={fmtMonto} chica={(ant?.cantidad ?? 0) < 5 ? Infinity : 0} />
                      {ant && (a ?? 0) > 0 && <span className="text-texto-tenue">{contra}</span>}
                    </div>
                  </> : <div className="mt-2 h-10 w-40 animate-pulse rounded-lg bg-relleno" />}
                </div>
              ))}
            </div>
            {s && (
              <p className="mt-2 text-xs text-texto-tenue">
                Te quedó = vendiste − costos ${money0(s.costos)}
                {s.rentabilidad_pct != null && <> · <span className="cursor-help font-medium text-texto-medio"
                  title={`Rentabilidad sobre costo: ganancia ÷ lo que te costó la mercancía vendida. Ganaste $${s.rentabilidad_pct.toLocaleString('de-DE')} por cada $100 en mercancía. Es la misma cuenta que ves en cada producto. No descuenta gastos del mes ni, en VE, la diferencia oficial/paralelo.`}>
                  rentabilidad {s.rentabilidad_pct.toLocaleString('de-DE')}%</span></>}
              </p>
            )}
          </div>
          )}
          <div className="grid grid-cols-3 gap-2.5">
            {/* 20-11: sin ventas en el período anterior (ant.cantidad = 0) no se compara: «antes 0» en todo era ruido. */}
            {/* 20-11: «Ventas $» ya está en «Vendiste …» de Te quedó y en el gráfico: en su lugar, las unidades. */}
            <Apoyo titulo={faseUno ? 'Ventas en ML' : 'Ventas registradas'} valor={s ? s.cantidad.toLocaleString('es-VE') : null} delta={s && <Delta ahora={s.cantidad} antes={ant?.cantidad || undefined} />}
              ayuda={faseUno ? 'Las ventas de tus cuentas de MercadoLibre (sin las canceladas). Por cuenta, más abajo.' : 'Las ventas procesadas en Ventas de este sistema. Las de MercadoLibre, registradas o no, están más abajo por cuenta.'} />
            <Apoyo titulo="Unidades vendidas" valor={s ? (s.unidades ?? 0).toLocaleString('es-VE') : null}
              delta={s && ant?.cantidad && ant.unidades != null ? <Delta ahora={s.unidades ?? 0} antes={ant.unidades} /> : null}
              ayuda="Cuántas unidades salieron en esas ventas" />
            <Apoyo titulo="Ticket promedio" valor={s ? (s.cantidad ? `$${money0(s.ventas / s.cantidad)}` : '—') : null}
              delta={s && ant && ant.cantidad > 0 && s.cantidad > 0 ? <Delta ahora={s.ventas / s.cantidad} antes={ant.ventas / ant.cantidad} fmt={fmtMonto} chica={ant.cantidad < 5 ? Infinity : 0} /> : null}
              ayuda="Lo que deja en promedio cada venta (vendido ÷ ventas)" />
          </div>
        </div>

        {/* Mig 180: productos importados con costo estimado → la ganancia de esas ventas es aproximada. */}
        {s && (s.estimado_pct ?? 0) > 0 && (
          <div className="mx-4 mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-atencion-linea bg-atencion-fondo/70 px-3 py-2 text-xs text-atencion-texto-fuerte sm:mx-5">
            <span>El <b>{s.estimado_pct} %</b> de lo vendido en este período usa <b>costo estimado</b>: la ganancia es aproximada.</span>
            <Link href="/productos/costos" className="font-medium underline underline-offset-2 hover:text-atencion-texto-intenso">Completar costos</Link>
          </div>
        )}

        <div className="border-t border-linea-suave px-3 pb-3 pt-3 sm:px-4">
          {/* 20-11: una métrica a la vez (pestañas) y su leyenda con el total de cada línea. */}
          <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1">
            <div className="inline-flex rounded-lg bg-relleno p-0.5 text-xs font-medium" role="tablist" aria-label="Qué mostrar en el gráfico">
              {(faseUno ? ['ventas'] as Metrica[] : ['ventas', 'ganancia'] as Metrica[]).map(m => (
                <button key={m} type="button" role="tab" aria-selected={metrica === m} onClick={() => setMetrica(m)}
                  className={`rounded-md px-3 py-1 transition ${metrica === m ? 'bg-tarjeta text-texto-fuerte shadow-sm' : 'text-texto-tenue hover:text-texto'}`}>
                  {m === 'ventas' ? 'Ventas' : 'Ganancia'}
                </button>
              ))}
            </div>
            {datosGrafico && enHoy && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-texto-suave">
                <span className="flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-4 rounded-full" style={{ background: color }} />
                  {period === 'today' ? 'Hoy' : period === 'month' ? 'Este mes' : period === 'year' ? 'Este año' : 'Este período'}
                  <b className="num font-semibold text-texto-fuerte">${money0(enHoy.actual ?? 0)}</b></span>
                {!sinAnterior && <span className="flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-4 rounded-full" style={{ background: GRIS }} />
                  {ANTERIOR_A_LA_FECHA[period]} <b className="num font-semibold text-texto-medio">${money0(anteriorALaFecha)}</b>
                  {cierre != null && <span className="text-texto-tenue">· cerró <span className="num">${money0(cierre)}</span></span>}</span>}
              </div>
            )}
          </div>
          {datosGrafico ? (
            <div className={`relative h-56 transition-opacity sm:h-64 ${cargandoGrafico ? 'opacity-50' : ''}`} role="img"
              aria-label={`${metrica === 'ventas' ? 'Ventas' : 'Ganancia'} acumulada del período: $${money0(enHoy?.actual ?? 0)}${sinAnterior ? '' : `, contra $${money0(anteriorALaFecha)} ${ANTERIOR_A_LA_FECHA[period].toLowerCase()}`}${!sinAnterior && cierre != null ? `; el período anterior cerró en $${money0(cierre)}` : ''}`}>
              <Chart type="line" data={datosGrafico} options={chartOptions} plugins={[valorAlFinal]} />
            </div>
          ) : chart ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <p className="text-sm font-medium text-texto-medio">Todavía no hay ventas en este período</p>
              {!faseUno && <Link href="/ventas?new=1" className="btn-secondary text-sm">Registrar una venta</Link>}
            </div>
          ) : <div className="h-56 animate-pulse rounded-lg bg-suave sm:h-64" />}
        </div>
      </section>

      {/* 14-11: lo que era Reportes → Resumen, con el mismo período */}
      <BloquesInicio period={period} dateFrom={period === 'custom' ? dateFrom : undefined} dateTo={period === 'custom' ? dateTo : undefined}
        reportes={reportes} cayendo={false} />
    </div>
  )
}

/** Cifra de apoyo junto a la protagonista: título (con su puntito si es una serie del gráfico), valor y ▲▼. */
function Apoyo({ punto, titulo, valor, delta, ayuda }: { punto?: string; titulo: string; valor: string | null; delta?: React.ReactNode; ayuda?: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-suave px-3 py-2.5" title={ayuda}>
      <div className="flex items-center gap-1.5 text-[11px] font-medium leading-tight text-texto-tenue sm:text-xs">
        {punto && <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: punto }} />}
        <span className="truncate">{titulo}</span>
      </div>
      {valor != null
        ? <div className="num mt-0.5 truncate text-base font-semibold tracking-tight text-texto-fuerte sm:text-xl">{valor}</div>
        : <div className="mt-1 h-6 w-16 animate-pulse rounded bg-relleno-fuerte/70" />}
      <div className="mt-0.5 min-h-[1rem] text-[11px] sm:text-xs">{delta}</div>
    </div>
  )
}

/** «Fechas…» (20-11): las dos fechas en un recuadro, se aplican juntas. */
function FechasPopover({ desde, hasta, onAplicar }: { desde: string; hasta: string; onAplicar: (a: string, b: string) => void }) {
  const [a, setA] = useState(desde)
  const [b, setB] = useState(hasta)
  return (
    <div className="absolute right-0 top-full z-20 mt-1.5 w-64 rounded-xl border border-linea bg-tarjeta p-3 shadow-lg">
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-texto-tenue">Desde
          <DateField value={a} max={b} onChange={(v: string) => setA(v)} className="mt-0.5 w-full rounded-lg border border-linea px-2 py-1 text-xs" />
        </label>
        <label className="text-xs text-texto-tenue">Hasta
          <DateField value={b} min={a} max={todayStr()} onChange={(v: string) => setB(v)} className="mt-0.5 w-full rounded-lg border border-linea px-2 py-1 text-xs" />
        </label>
      </div>
      <button type="button" disabled={!a || !b || a > b} onClick={() => onAplicar(a, b)} className="btn-primary mt-3 w-full text-sm disabled:opacity-50">Aplicar</button>
    </div>
  )
}
