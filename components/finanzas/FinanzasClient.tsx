'use client'
import { useState, useEffect, useCallback } from 'react'
import { usePrimera } from '@/lib/primera'
import type { FinanceAccount, FinanceCategory, FinanceLedgerRow, FinanceKind } from '@/lib/types'
import { money, Tabs, KPICard } from '@/components/ui'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { Combobox } from '@/components/ui/Combobox'
import { parseLocalDate } from '@/lib/tz'
import { usePersistedTab } from '@/lib/usePersistedTab'
import { DateField, MonthField } from '@/components/ui/DateField'
import { EncabezadoInfo } from '@/components/ui/Info'

const CURRENCIES = ['USD', 'COP', 'VES'] as const

// Fecha/mes LOCAL del navegador (no UTC: toISOString se corre un día de noche).
const todayISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const thisMonth = () => todayISO().slice(0, 7)

interface CloseLine { label: string; usd: number; ve: number; co: number; other: number }
interface Summary {
  month: string; rates: { cop: number; ves: number }
  income: CloseLine[]; expenses: CloseLine[]
  totalIncome: number; incomeVE: number; incomeCO: number; incomeOther: number
  totalExpense: number; expenseVE: number; expenseCO: number; expenseOther: number
  surplus: number; surplusVE: number; surplusCO: number
}

// "VE $X · CO $Y · otros $Z" (omite otros si es 0)
const split = (ve: number, co: number, other = 0) => {
  const p = [`VE $${money(ve)}`, `CO $${money(co)}`]
  if (Math.abs(other) > 0.005) p.push(`otros $${money(other)}`)
  return p.join('  ·  ')
}
interface CapAccount { id: number; name: string; currency: string; balance: number; usd: number; is_reserve: boolean }
interface Capital {
  rates: { cop: number; ves: number }
  mercanciaVE_cost: number; mercanciaVE_sale: number
  mercanciaCO_cost_cop: number; mercanciaCO_sale_cop: number
  mercanciaCO_cost: number; mercanciaCO_sale: number
  mercanciaCost: number; mercanciaSale: number
  transito: number; transitoVE: number; transitoCO: number; transitoSale: number; transitoFactor: number
  accounts: CapAccount[]; liquidez: number; reservas: number
  totalCost: number; totalSale: number
}

// 04-12 (el dueño): «Costos ML» se mudó a Reportes → Cobros de envíos ME (un solo cálculo, no dos versiones).
type Tab = 'movimientos' | 'cierre' | 'capital' | 'cuentas'
const TAB_LABELS: Record<Tab, string> = {
  movimientos: 'Movimientos',
  cierre:      'Cierre mensual',
  capital:     'Capital / Liquidez',
  cuentas:     'Cuentas',
}

/** 12-11 (rapidez): la primera carga viene en el HTML (los mismos GET de la API). Movimientos y cierre solo
 *  sirven si son del mes que abre la pantalla. */
export type FinanzasInicial = { month: string; accounts: unknown; categories: unknown; movements: unknown; summary: unknown; capital: unknown }

export default function FinanzasClient({ inicial = null }: { inicial?: FinanzasInicial | null }) {
  const confirm = useConfirm()
  const [tabGuardada, setTab] = usePersistedTab<Tab>('tab:finanzas', 'movimientos')
  // Quien la tenía guardada en «Costos ML» (ya no existe) vuelve a Movimientos, con el aviso de dónde quedó.
  const tab: Tab = tabGuardada in TAB_LABELS ? tabGuardada : 'movimientos'
  const venia = !(tabGuardada in TAB_LABELS)

  const [accounts,   setAccounts]   = useState<FinanceAccount[]>([])
  const [categories, setCategories] = useState<FinanceCategory[]>([])
  const [movements,  setMovements]  = useState<FinanceLedgerRow[]>([])
  const [month,      setMonth]      = useState(thisMonth())
  const [movPais,    setMovPais]    = useState<'all' | 'VE' | 'CO'>('all')  // filtro país del libro
  const [summary,    setSummary]    = useState<Summary | null>(null)
  const [capital,    setCapital]    = useState<Capital | null>(null)
  const [error,      setError]      = useState<string | null>(null)
  const [busy,       setBusy]       = useState(false)

  // ── modales ──
  const [accModal, setAccModal] = useState<null | FinanceAccount>(null)  // null=cerrado; objeto vacío=nuevo
  const [movModal, setMovModal] = useState<null | FinanceLedgerRow>(null)
  const [showAcc,  setShowAcc]  = useState(false)
  const [showMov,  setShowMov]  = useState(false)

  /* eslint-disable @typescript-eslint/no-explicit-any */
  const mesIni = inicial?.month
  const iniStatic = usePrimera<any>(inicial?.accounts && inicial?.categories ? [inicial.accounts, inicial.categories] : null)
  const iniMov    = usePrimera<any>(inicial?.movements)
  const iniSum    = usePrimera<any>(inicial?.summary)
  const iniCap    = usePrimera<any>(inicial?.capital)
  /* eslint-enable @typescript-eslint/no-explicit-any */

  const loadStatic = useCallback(async () => {
    const [a, c] = iniStatic() ?? await Promise.all([
      fetch('/api/finance/accounts').then(r => r.json()),
      fetch('/api/finance/categories').then(r => r.json()),
    ])
    setAccounts(Array.isArray(a) ? a : [])
    setCategories(Array.isArray(c) ? c : [])
  }, [iniStatic])

  const loadMovements = useCallback(async () => {
    const pre = iniMov()
    const r = pre && month === mesIni ? pre : await fetch(`/api/finance/movements?month=${month}`).then(r => r.json())
    setMovements(r.rows ?? [])
  }, [month, mesIni, iniMov])

  const loadSummary = useCallback(async () => {
    const pre = iniSum()
    const r = pre && month === mesIni ? pre : await fetch(`/api/finance/summary?month=${month}`).then(r => r.json())
    setSummary(r)
  }, [month, mesIni, iniSum])

  const loadCapital = useCallback(async () => {
    const r = iniCap() ?? await fetch('/api/finance/capital').then(r => r.json())
    setCapital(r)
  }, [iniCap])

  useEffect(() => { loadStatic() }, [loadStatic])
  useEffect(() => { loadMovements() }, [loadMovements])
  useEffect(() => { loadSummary() }, [loadSummary])
  useEffect(() => { loadCapital() }, [loadCapital])

  // ── filtro por país (las filas sin país solo aparecen en "Ambos") ──
  const visibleMov = movPais === 'all' ? movements : movements.filter(m => m.country === movPais)

  // ── resumen del mes (consolidado en USD, según el filtro de país) ──
  const ingresos = visibleMov.filter(m => m.kind === 'income').reduce((s, m) => s + m.usd, 0)
  const gastos   = visibleMov.filter(m => m.kind === 'expense').reduce((s, m) => s + m.usd, 0)
  const neto     = ingresos - gastos

  // ── totales de cuentas por moneda ──
  const liquidezPorMoneda: Record<string, number> = {}
  const reservasPorMoneda: Record<string, number> = {}
  for (const a of accounts) {
    const bucket = a.is_reserve ? reservasPorMoneda : liquidezPorMoneda
    bucket[a.currency] = (bucket[a.currency] ?? 0) + a.balance
  }

  return (
    <div className="space-y-4">
      {/* 18-11 (el dueño): ⓘ en cada sección. */}
      <EncabezadoInfo info={<><li>De toda la organización: Venezuela y Colombia juntas, en dólares.</li><li><b className="font-medium text-texto">Movimientos</b>: ingresos y gastos del mes, por país. <b className="font-medium text-texto">Cierre mensual</b>: cómo terminó cada mes.</li><li><b className="font-medium text-texto">Capital / Liquidez</b>: cuánto hay en las cuentas, aparte las reservas. Los envíos de ML contra lo facturado están en <b className="font-medium text-texto">Reportes → Cobros de envíos ME</b>.</li></>} title="Finanzas" subtitle="De toda la organización: Venezuela y Colombia juntas, en USD" />

      {error && <div className="bg-problema-fondo border border-problema-linea text-problema-texto px-4 py-2 rounded text-sm">{error}</div>}
      {venia && (
        <div className="rounded-lg border border-info-linea bg-info-fondo px-3 py-2 text-sm text-info-texto-fuerte">
          «Costos ML» ahora está en <a href="/reportes?tab=envios" className="font-medium underline">Reportes → Cobros de envíos ME</a>, con la lista de guías y la tabla.
        </div>
      )}

      {/* Tabs */}
      <Tabs value={tab} onChange={setTab}
        items={(['movimientos', 'cierre', 'capital', 'cuentas'] as Tab[]).map(t => ({ value: t, label: TAB_LABELS[t] }))} />


      {/* ════════ MOVIMIENTOS ════════ */}
      {tab === 'movimientos' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <MonthField value={month} onChange={(v: string) => setMonth(v)} />
              {/* switch país */}
              <div className="flex rounded-lg border border-linea overflow-hidden text-sm">
                {([['all', 'Ambos'], ['VE', 'VE'], ['CO', 'CO']] as const).map(([v, label]) => (
                  <button key={v} onClick={() => setMovPais(v)}
                    className={`px-3 py-2 font-medium transition-colors ${
                      movPais === v ? 'bg-principal text-sobre-principal' : 'bg-tarjeta text-texto-tenue hover:bg-relleno'
                    }`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <button onClick={() => { setMovModal(null); setShowMov(true) }} className="btn-primary text-sm">+ Movimiento</button>
          </div>

          {/* Resumen del mes */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <KPICard compact label="Ingresos" value={`$${money(ingresos)}`} tone="bueno" />
            <KPICard compact label="Gastos" value={`$${money(gastos)}`} />
            <KPICard compact label="Sobrante" value={`$${money(neto)}`} tone={neto >= 0 ? 'neutro' : 'problema'} />
          </div>
          <p className="text-xs text-texto-apagado -mt-2">
            Ventas, compras locales e importaciones se traen automáticamente del sistema (etiqueta <span className="text-info-texto-suave">auto</span>). Agrega a mano sueldos, comisiones, envíos, etc. Todo consolidado en USD · COP/USD {capital?.rates.cop ?? '—'}.
          </p>

          {/* Tabla — libro de movimientos */}
          <div className="bg-tarjeta rounded-xl border border-linea shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-suave text-xs text-texto-tenue">
                  <tr className="border-b border-linea-suave">
                    <th className="px-3 py-2 text-left">Fecha</th>
                    <th className="px-3 py-2 text-left">Categoría</th>
                    <th className="px-3 py-2 text-left">Descripción</th>
                    <th className="px-3 py-2 text-center">País</th>
                    <th className="px-3 py-2 text-right">Monto</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {visibleMov.length === 0 && (
                    <tr><td colSpan={6} className="px-3 py-8 text-center text-texto-apagado">Sin movimientos este mes</td></tr>
                  )}
                  {visibleMov.map((m, i) => (
                    <tr key={m.key} className={`border-b border-linea-tenue hover:bg-suave ${i % 2 ? 'bg-suave/40' : ''}`}>
                      <td className="px-3 py-2 whitespace-nowrap text-texto-suave">
                        {m.date ? parseLocalDate(m.date).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit' }) : <span className="text-texto-minimo">mes</span>}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {m.category_name ?? <span className="text-texto-minimo">—</span>}
                        {m.source === 'auto' && <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-info-fondo text-info-texto-suave">auto</span>}
                      </td>
                      <td className="px-3 py-2 text-texto-tenue max-w-[16rem] truncate" title={[m.description, m.account_name].filter(Boolean).join(' · ')}>
                        {m.description ?? ''}
                        {m.account_name && <span className="text-texto-apagado"> · {m.account_name}</span>}
                      </td>
                      <td className="px-3 py-2 text-center">
                        {m.country
                          ? <span className={`text-[10px] px-1.5 py-0.5 rounded ${m.country === 'VE' ? 'bg-atencion-fondo text-atencion-texto' : 'bg-info-fondo text-info-texto'}`}>{m.country}</span>
                          : <span className="text-texto-minimo">—</span>}
                      </td>
                      <td className={`px-3 py-2 text-right font-semibold whitespace-nowrap ${m.kind === 'income' ? 'text-listo-texto-suave' : 'text-problema-texto-suave'}`}>
                        {m.kind === 'income' ? '+' : '−'}${money(m.usd)} <span className="text-texto-apagado text-xs">USD</span>
                        {m.currency !== 'USD' && <span className="block text-[10px] text-texto-apagado font-normal">{money(m.amount)} {m.currency}</span>}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        {m.source === 'manual' && (
                          <>
                            <button onClick={() => { setMovModal(m); setShowMov(true) }}
                              className="text-xs px-2 py-1 rounded hover:bg-relleno text-texto-tenue">Editar</button>
                            <button onClick={async () => {
                              if (!await confirm({ title: 'Eliminar movimiento', message: '¿Eliminar este movimiento?', confirmText: 'Eliminar', danger: true })) return
                              const r = await fetch(`/api/finance/movements/${m.id}`, { method: 'DELETE' })
                              if (r.ok) loadMovements()
                            }} className="text-xs px-2 py-1 rounded hover:bg-problema-fondo text-texto-apagado hover:text-problema-texto-suave">Eliminar</button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ════════ CIERRE MENSUAL ════════ */}
      {tab === 'cierre' && summary && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <MonthField value={month} onChange={(v: string) => setMonth(v)} />
            <span className="text-xs text-texto-apagado">
              Consolidado en USD · COP/USD {summary.rates.cop} · VES/USD {summary.rates.ves || '—'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="bg-tarjeta rounded-xl border border-linea p-3 shadow-sm">
              <div className="text-xs text-texto-tenue mb-1">Ingresos</div>
              <div className="text-xl font-bold text-listo-texto-suave">${money(summary.totalIncome)}</div>
              <div className="text-[11px] text-texto-apagado mt-0.5">{split(summary.incomeVE, summary.incomeCO, summary.incomeOther)}</div>
            </div>
            <div className="bg-tarjeta rounded-xl border border-linea p-3 shadow-sm">
              <div className="text-xs text-texto-tenue mb-1">Gastos</div>
              <div className="text-xl font-bold text-problema-texto-suave">${money(summary.totalExpense)}</div>
              <div className="text-[11px] text-texto-apagado mt-0.5">{split(summary.expenseVE, summary.expenseCO, summary.expenseOther)}</div>
            </div>
            <div className={`rounded-xl border p-3 shadow-sm ${summary.surplus >= 0 ? 'bg-listo-fondo border-listo-linea' : 'bg-problema-fondo border-problema-linea'}`}>
              <div className="text-xs text-texto-tenue mb-1">Sobrante</div>
              <div className={`text-xl font-bold ${summary.surplus >= 0 ? 'text-listo-texto' : 'text-problema-texto-suave'}`}>${money(summary.surplus)}</div>
              <div className="text-[11px] text-texto-apagado mt-0.5">{split(summary.surplusVE, summary.surplusCO, summary.incomeOther - summary.expenseOther)}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-tarjeta rounded-xl border border-linea shadow-sm overflow-hidden">
              <div className="px-4 py-2 border-b border-linea bg-suave text-sm font-semibold text-listo-texto">Ingresos</div>
              <table className="w-full text-sm">
                <tbody>
                  {summary.income.length === 0 && <tr><td className="px-4 py-3 text-texto-apagado">Sin ingresos</td></tr>}
                  {summary.income.map(l => (
                    <tr key={l.label} className="border-t border-linea-tenue" title={split(l.ve, l.co, l.other)}>
                      <td className="px-4 py-2 text-texto-medio">{l.label}</td>
                      <td className="px-4 py-2 text-right">
                        <span className="font-medium text-listo-texto-suave">${money(l.usd)}</span>
                        <span className="block text-[10px] text-texto-apagado">{split(l.ve, l.co, l.other)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="bg-tarjeta rounded-xl border border-linea shadow-sm overflow-hidden">
              <div className="px-4 py-2 border-b border-linea bg-suave text-sm font-semibold text-problema-texto">Gastos</div>
              <table className="w-full text-sm">
                <tbody>
                  {summary.expenses.length === 0 && <tr><td className="px-4 py-3 text-texto-apagado">Sin gastos</td></tr>}
                  {summary.expenses.map(l => (
                    <tr key={l.label} className="border-t border-linea-tenue" title={split(l.ve, l.co, l.other)}>
                      <td className="px-4 py-2 text-texto-medio">{l.label}</td>
                      <td className="px-4 py-2 text-right">
                        <span className="font-medium text-problema-texto-suave">${money(l.usd)}</span>
                        <span className="block text-[10px] text-texto-apagado">{split(l.ve, l.co, l.other)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="text-xs text-texto-apagado">
            Ventas (ingreso) y Compras locales / Importaciones (gastos) se traen automáticamente del sistema (VE + CO). El resto son tus movimientos manuales.
          </p>
        </div>
      )}

      {/* ════════ CAPITAL / LIQUIDEZ ════════ */}
      {tab === 'capital' && capital && (
        <div className="space-y-4">
          {/* Dos capitales: a costo y a venta (potencial) */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-principal bg-principal text-sobre-principal p-4 shadow-sm">
              <div className="text-xs text-sobre-principal/60 mb-1">Capital a costo (USD)</div>
              <div className="text-2xl md:text-3xl font-bold">${money(capital.totalCost)}</div>
            </div>
            <div className="rounded-xl border border-listo-solido-fuerte bg-listo-solido-fuerte text-sobre-color p-4 shadow-sm">
              <div className="text-xs text-sobre-color/70 mb-1">Capital a venta · potencial (USD)</div>
              <div className="text-2xl md:text-3xl font-bold">${money(capital.totalSale)}</div>
            </div>
          </div>

          {/* Mercancía (costo y venta) + tránsito + liquidez + reservas */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="bg-tarjeta rounded-xl border border-linea p-3 shadow-sm">
              <div className="text-xs text-texto-tenue mb-1">Mercancía VE</div>
              <div className="text-sm">costo <span className="font-bold text-texto-fuerte">${money(capital.mercanciaVE_cost)}</span></div>
              <div className="text-sm">venta <span className="font-bold text-listo-texto">${money(capital.mercanciaVE_sale)}</span></div>
            </div>
            <div className="bg-tarjeta rounded-xl border border-linea p-3 shadow-sm">
              <div className="text-xs text-texto-tenue mb-1">Mercancía CO</div>
              <div className="text-sm">costo <span className="font-bold text-texto-fuerte">${money(capital.mercanciaCO_cost)}</span> <span className="text-[10px] text-texto-apagado">COP {money(capital.mercanciaCO_cost_cop)}</span></div>
              <div className="text-sm">venta <span className="font-bold text-listo-texto">${money(capital.mercanciaCO_sale)}</span> <span className="text-[10px] text-texto-apagado">COP {money(capital.mercanciaCO_sale_cop)}</span></div>
            </div>
            <div className="bg-tarjeta rounded-xl border border-linea p-3 shadow-sm">
              <div className="text-xs text-texto-tenue mb-1">Mercancía en tránsito</div>
              <div className="text-sm">costo <span className="font-bold text-info-texto">${money(capital.transito)}</span></div>
              <div className="text-[10px] text-texto-apagado">VE ${money(capital.transitoVE)} · CO ${money(capital.transitoCO)}</div>
              <div className="text-sm mt-0.5">venta <span className="font-bold text-listo-texto">${money(capital.transitoSale)}</span> <span className="text-[10px] text-texto-apagado">est. ×{capital.transitoFactor}</span></div>
              <div className="text-[10px] text-texto-apagado">importac.+locales 100% pagadas, sin recibir</div>
            </div>
            <div className="bg-tarjeta rounded-xl border border-linea p-3 shadow-sm">
              <div className="text-xs text-texto-tenue mb-1">Liquidez</div>
              <div className="text-lg font-bold text-listo-texto">${money(capital.liquidez)}</div>
            </div>
            <div className="bg-tarjeta rounded-xl border border-linea p-3 shadow-sm">
              <div className="text-xs text-texto-tenue mb-1">Deudas / Reservas (−)</div>
              <div className="text-lg font-bold text-atencion-texto-suave">${money(capital.reservas)}</div>
            </div>
          </div>
          <p className="text-xs text-texto-apagado -mt-2">
            Mercancía a <b>costo</b> = inventario por su costo · a <b>venta</b> = inventario por su precio de venta (valor potencial si se vende todo). <b>En tránsito</b> = valor de importaciones <b>y</b> compras locales (VE + CO) <b>100% pagadas</b> que aún no recibís (importaciones desde "Pagada/100%", locales desde "Pagada"). Al recibirlas/finalizarlas pasan a Mercancía (por eso no incluye las finalizadas ni las que están a 50% o sin pagar). En el capital a costo va a su costo y en el potencial de venta se estima a <b>×{capital.transitoFactor}</b> (editable en Ajustes VE). Liquidez y deudas/reservas se aplican igual en ambos capitales.
          </p>

          {/* Tasas automáticas (solo lectura) */}
          <div className="bg-tarjeta rounded-xl border border-linea shadow-sm p-4 flex flex-wrap items-center gap-6">
            <div>
              <div className="text-xs text-texto-tenue mb-0.5">TRM COP/USD (Colombia)</div>
              <div className="text-lg font-bold text-texto-fuerte">{capital.rates.cop > 0 ? money(capital.rates.cop) : '—'}</div>
            </div>
            <div>
              <div className="text-xs text-texto-tenue mb-0.5">VES/USD oficial BCV (Venezuela)</div>
              <div className="text-lg font-bold text-texto-fuerte">{capital.rates.ves > 0 ? money(capital.rates.ves) : '—'}</div>
            </div>
            <span className="text-xs text-texto-apagado ml-auto">Ambas tasas se actualizan solas (cron) · TRM de co.dolarapi.com</span>
          </div>

          {/* Cuentas con su valor en USD */}
          <div className="bg-tarjeta rounded-xl border border-linea shadow-sm overflow-hidden">
            <div className="px-4 py-2 border-b border-linea bg-suave text-sm font-semibold text-texto-medio">Cuentas de liquidez</div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-suave text-xs text-texto-tenue">
                  <tr className="border-b border-linea-suave">
                    <th className="px-3 py-2 text-left">Cuenta</th>
                    <th className="px-3 py-2 text-center">Moneda</th>
                    <th className="px-3 py-2 text-right">Saldo</th>
                    <th className="px-3 py-2 text-right">En USD</th>
                  </tr>
                </thead>
                <tbody>
                  {capital.accounts.length === 0 && (
                    <tr><td colSpan={4} className="px-3 py-6 text-center text-texto-apagado">Sin cuentas (agrégalas en la pestaña Cuentas)</td></tr>
                  )}
                  {capital.accounts.map((a, i) => (
                    <tr key={a.id} className={`border-b border-linea-tenue ${i % 2 ? 'bg-suave/40' : ''}`}>
                      <td className="px-3 py-2 text-texto">
                        {a.name}{a.is_reserve && <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-atencion-fondo text-atencion-texto-suave">deuda/reserva</span>}
                      </td>
                      <td className="px-3 py-2 text-center text-texto-tenue">{a.currency}</td>
                      <td className="px-3 py-2 text-right text-texto-suave">{money(a.balance)}</td>
                      <td className={`px-3 py-2 text-right font-semibold ${a.is_reserve ? 'text-atencion-texto-suave' : 'text-texto-fuerte'}`}>${money(a.usd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ════════ CUENTAS ════════ */}
      {tab === 'cuentas' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm text-texto-suave flex flex-wrap gap-x-4 gap-y-1">
              {Object.entries(liquidezPorMoneda).map(([cur, v]) => (
                <span key={cur}>Liquidez {cur}: <span className="font-semibold text-texto-fuerte">{money(v)}</span></span>
              ))}
              {Object.entries(reservasPorMoneda).map(([cur, v]) => (
                <span key={cur}>Deuda/Reserva {cur}: <span className="font-semibold text-atencion-texto-suave">{money(v)}</span></span>
              ))}
            </div>
            <button onClick={() => { setAccModal(null); setShowAcc(true) }} className="btn-primary text-sm">+ Cuenta</button>
          </div>

          <div className="bg-tarjeta rounded-xl border border-linea shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-suave text-xs text-texto-tenue">
                  <tr className="border-b border-linea-suave">
                    <th className="px-3 py-2 text-left">Cuenta</th>
                    <th className="px-3 py-2 text-center">Moneda</th>
                    <th className="px-3 py-2 text-right">Saldo</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {accounts.length === 0 && (
                    <tr><td colSpan={4} className="px-3 py-8 text-center text-texto-apagado">Sin cuentas. Agrega tus cuentas de liquidez.</td></tr>
                  )}
                  {accounts.map((a, i) => (
                    <tr key={a.id} className={`border-b border-linea-tenue hover:bg-suave ${i % 2 ? 'bg-suave/40' : ''}`}>
                      <td className="px-3 py-2 font-medium text-texto-fuerte">
                        {a.name}
                        {a.is_reserve && <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-atencion-fondo text-atencion-texto-suave">deuda/reserva</span>}
                      </td>
                      <td className="px-3 py-2 text-center text-texto-tenue">{a.currency}</td>
                      <td className="px-3 py-2 text-right font-semibold text-texto-fuerte whitespace-nowrap">{money(a.balance)}</td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <button onClick={() => { setAccModal(a); setShowAcc(true) }}
                          className="text-xs px-2 py-1 rounded hover:bg-relleno text-texto-tenue">Editar</button>
                        <button onClick={async () => {
                          if (!await confirm({ title: 'Eliminar cuenta', message: `¿Eliminar la cuenta "${a.name}"? Si tiene movimientos, se desactiva.`, confirmText: 'Eliminar', danger: true })) return
                          const r = await fetch(`/api/finance/accounts/${a.id}`, { method: 'DELETE' })
                          if (r.ok) { loadStatic(); loadCapital() }  // el capital suma/resta los saldos
                        }} className="text-xs px-2 py-1 rounded hover:bg-problema-fondo text-texto-apagado hover:text-problema-texto-suave">Eliminar</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal cuenta ── */}
      {showAcc && (
        <AccountModal
          initial={accModal}
          names={[...new Set(accounts.map(a => a.name).filter(Boolean))]}
          busy={busy}
          onClose={() => setShowAcc(false)}
          onSave={async (body) => {
            setBusy(true); setError(null)
            const url = accModal ? `/api/finance/accounts/${accModal.id}` : '/api/finance/accounts'
            const method = accModal ? 'PUT' : 'POST'
            const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
            setBusy(false)
            if (!r.ok) { setError((await r.json()).error ?? 'Error'); return }
            setShowAcc(false); loadStatic(); loadCapital()  // saldos/deudas cambian el capital al instante
          }}
        />
      )}

      {/* ── Modal movimiento ── */}
      {showMov && (
        <MovementModal
          initial={movModal}
          categories={categories}
          accounts={accounts}
          busy={busy}
          onClose={() => setShowMov(false)}
          onSave={async (body) => {
            setBusy(true); setError(null)
            const url = movModal ? `/api/finance/movements/${movModal.id}` : '/api/finance/movements'
            const method = movModal ? 'PUT' : 'POST'
            const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
            setBusy(false)
            if (!r.ok) { setError((await r.json()).error ?? 'Error'); return }
            setShowMov(false); loadMovements(); loadStatic()  // refresca categorías nuevas
          }}
          onDeleteCategory={async (opt) => {
            if (!await confirm({ title: 'Quitar categoría', message: `¿Quitar la categoría "${opt.name}"? Si tiene movimientos, solo se oculta.`, confirmText: 'Quitar', danger: true })) return
            const r = await fetch(`/api/finance/categories/${opt.id}`, { method: 'DELETE' })
            if (r.ok) loadStatic()
          }}
        />
      )}
    </div>
  )
}

// ─────────────────────────── Modal de cuenta ───────────────────────────
function AccountModal({ initial, names = [], busy, onClose, onSave }: {
  initial: FinanceAccount | null
  names?: string[]
  busy: boolean
  onClose: () => void
  onSave: (b: Record<string, unknown>) => void
}) {
  const [name, setName]         = useState(initial?.name ?? '')
  const [currency, setCurrency] = useState(initial?.currency ?? 'USD')
  const [balance, setBalance]   = useState(String(initial?.balance ?? ''))
  const [isReserve, setReserve] = useState(initial?.is_reserve ?? false)
  const [notes, setNotes]       = useState(initial?.notes ?? '')

  return (
    <div className="fixed inset-0 z-50 bg-velo/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-tarjeta rounded-xl w-full max-w-md" onClick={e => e.stopPropagation()}>
        <div className="p-5 border-b border-linea flex justify-between">
          <h3 className="font-semibold">{initial ? 'Editar cuenta' : 'Nueva cuenta'}</h3>
          <button onClick={onClose} className="text-texto-apagado hover:text-texto-medio text-xl leading-none">×</button>
        </div>
        <div className="p-5 space-y-3">
          <div>
            <label className="block text-xs text-texto-tenue mb-1">Nombre</label>
            <Combobox
              value={name}
              options={names.map((n, i) => ({ id: i, name: n }))}
              placeholder="BOA, PayPal, Binance USDT…"
              onChange={(v) => setName(v)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-texto-tenue mb-1">Moneda</label>
              <select value={currency} onChange={e => setCurrency(e.target.value)} className="w-full border border-linea-control rounded-lg px-2 py-2 text-sm bg-tarjeta">
                {CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-texto-tenue mb-1">Saldo</label>
              <input type="number" step="0.01" value={balance} onChange={e => setBalance(e.target.value)}
                className="w-full border border-linea-control rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foco" />
            </div>
          </div>
          <div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={isReserve} onChange={e => setReserve(e.target.checked)} className="rounded" />
              <span>Es deuda / reserva (se resta del capital)</span>
            </label>
            <p className="text-[11px] text-texto-apagado mt-1 ml-6">Marca esto si es plata que <b>debés</b> o que tenés <b>apartada</b> (no cuenta como disponible).</p>
          </div>
          <div>
            <label className="block text-xs text-texto-tenue mb-1">Notas</label>
            <input value={notes ?? ''} onChange={e => setNotes(e.target.value)}
              className="w-full border border-linea-control rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foco" />
          </div>
        </div>
        <div className="p-5 border-t border-linea flex justify-end gap-2 bg-suave">
          <button onClick={onClose} className="btn-secondary text-sm">Cancelar</button>
          <button disabled={busy || !name.trim()} className="btn-primary text-sm"
            onClick={() => onSave({
              name: name.trim(), currency,
              balance: parseFloat(balance) || 0,
              is_reserve: isReserve, notes: notes.trim() || null,
            })}>
            {busy ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────── Modal de movimiento ───────────────────────────
function MovementModal({ initial, categories, accounts, busy, onClose, onSave, onDeleteCategory }: {
  initial: FinanceLedgerRow | null
  categories: FinanceCategory[]
  accounts: FinanceAccount[]
  busy: boolean
  onClose: () => void
  onSave: (b: Record<string, unknown>) => void
  onDeleteCategory?: (opt: { id: number; name: string }) => void | Promise<void>
}) {
  const [kind, setKind]         = useState<FinanceKind>(initial?.kind ?? 'expense')
  const [date, setDate]         = useState(initial?.date?.slice(0, 10) ?? todayISO())
  const [catName, setCatName]   = useState<string>(initial?.category_name ?? '')
  const [catId, setCatId]       = useState<number | null>(initial?.category_id ?? null)
  const [amount, setAmount]     = useState(String(initial?.amount ?? ''))
  const [currency, setCurrency] = useState(initial?.currency ?? 'USD')
  const [accountId, setAccId]   = useState<string>(initial?.account_id ? String(initial.account_id) : '')
  const [country, setCountry]   = useState<string>(initial?.country ?? '')
  const [description, setDesc]  = useState(initial?.description ?? '')
  const [catErr, setCatErr]     = useState<string | null>(null)

  const cats = categories.filter(c => c.kind === kind)

  // Resuelve la categoría (crea si es nueva) y dispara onSave del movimiento.
  const submit = async () => {
    setCatErr(null)
    let categoryId = catId
    const nm = catName.trim()
    if (nm && !categoryId) {
      const r = await fetch('/api/finance/categories', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: nm, kind }),
      })
      if (!r.ok) { setCatErr('No se pudo crear la categoría'); return }
      categoryId = (await r.json()).id
    }
    onSave({
      date, kind,
      amount: parseFloat(amount) || 0,
      currency,
      category_id: categoryId ?? null,
      account_id:  accountId ? Number(accountId) : null,
      country:     country || null,
      description: description || undefined,
    })
  }

  return (
    <div className="fixed inset-0 z-50 bg-velo/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-tarjeta rounded-xl w-full max-w-md" onClick={e => e.stopPropagation()}>
        <div className="p-5 border-b border-linea flex justify-between">
          <h3 className="font-semibold">{initial ? 'Editar movimiento' : 'Nuevo movimiento'}</h3>
          <button onClick={onClose} className="text-texto-apagado hover:text-texto-medio text-xl leading-none">×</button>
        </div>
        <div className="p-5 space-y-3">
          {/* tipo */}
          <div className="grid grid-cols-2 gap-2">
            {(['expense', 'income'] as const).map(k => (
              <button key={k} onClick={() => { setKind(k); setCatName(''); setCatId(null) }}
                className={`py-2 rounded-lg text-sm font-medium border ${
                  kind === k
                    ? k === 'income' ? 'bg-listo-solido border-listo-solido text-sobre-color' : 'bg-problema-solido border-problema-solido text-sobre-color'
                    : 'bg-tarjeta border-linea text-texto-suave'
                }`}>
                {k === 'income' ? 'Ingreso' : 'Gasto'}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-texto-tenue mb-1">Fecha</label>
              <DateField value={date} onChange={(v: string) => setDate(v)}
                className="w-full border border-linea rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foco" />
            </div>
            <div>
              <label className="block text-xs text-texto-tenue mb-1">Categoría</label>
              <Combobox
                value={catName}
                options={cats.map(c => ({ id: c.id, name: c.name }))}
                placeholder="Escribe o elige…"
                onChange={(name, id) => { setCatName(name); setCatId(id) }}
                onDelete={onDeleteCategory}
              />
              {catErr && <p className="mt-1 text-[11px] text-problema-texto-suave">{catErr}</p>}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-texto-tenue mb-1">Monto</label>
              <input type="number" step="0.01" value={amount} onChange={e => setAmount(e.target.value)}
                className="w-full border border-linea-control rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foco" />
            </div>
            <div>
              <label className="block text-xs text-texto-tenue mb-1">Moneda</label>
              <select value={currency} onChange={e => setCurrency(e.target.value)} className="w-full border border-linea-control rounded-lg px-2 py-2 text-sm bg-tarjeta">
                {CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-texto-tenue mb-1">País</label>
              <select value={country} onChange={e => setCountry(e.target.value)} className="w-full border border-linea-control rounded-lg px-2 py-2 text-sm bg-tarjeta">
                <option value="">—</option>
                <option value="VE">VE</option>
                <option value="CO">CO</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs text-texto-tenue mb-1">Cuenta (de dónde sale / entra)</label>
            <select value={accountId} onChange={e => setAccId(e.target.value)} className="w-full border border-linea-control rounded-lg px-2 py-2 text-sm bg-tarjeta">
              <option value="">Sin cuenta</option>
              {accounts.map(a => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-texto-tenue mb-1">Descripción</label>
            <input value={description ?? ''} onChange={e => setDesc(e.target.value)} placeholder="Sueldo Tía Mote, comisiones ML…"
              className="w-full border border-linea-control rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foco" />
          </div>
        </div>
        <div className="p-5 border-t border-linea flex justify-end gap-2 bg-suave">
          <button onClick={onClose} className="btn-secondary text-sm">Cancelar</button>
          <button disabled={busy || !amount || parseFloat(amount) <= 0} className="btn-primary text-sm"
            onClick={submit}>
            {busy ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </div>
    </div>
  )
}
