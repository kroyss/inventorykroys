'use client'
// /precios (22-12-2026, el dueño): primero «¿Cuántas ventas haces al mes?» y cada plan muestra SOLO ese precio y los créditos
// de IA que trae. 22-12 (más simple): tarjetas cortas con botón (`destacados`), la lista entera y la tabla con todos los
// escalones se abren al tocar. En el teléfono va primero el recomendado. Montos y textos: lib/planes.ts.
import { useState } from 'react'
import { CREDITOS_PRUEBA, CUENTAS_INCLUIDAS, CUOTAS_IA, DESCUENTO_TRIMESTRAL, ESCALONES, NOTA_CREDITOS, PLANES } from '@/lib/planes'

const Check = () => (
  <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0 text-lime-600" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
)
const Flecha = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
)
const ABRIR = 'inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-lg text-sm font-semibold text-lime-800 hover:text-lime-700 [&::-webkit-details-marker]:hidden'

export default function PlanesPorVentas({ registro }: { registro: string }) {
  const [i, setI] = useState(0)
  return (
    <>
      <h2 id="ventas" className="text-2xl font-semibold tracking-tight text-neutral-900 sm:text-3xl">¿Cuántas ventas haces al mes?</h2>
      <p className="mt-1.5 text-sm text-neutral-500">Suma todas tus cuentas de MercadoLibre, sin las canceladas.</p>
      <div role="radiogroup" aria-labelledby="ventas" className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {ESCALONES.map((e, n) => (
          <button key={e.ventas} type="button" role="radio" aria-checked={n === i} onClick={() => setI(n)}
            className={`min-h-11 rounded-xl border-2 px-3 py-2.5 text-sm font-semibold transition ${n === i ? 'border-lime-500 bg-lime-50 text-neutral-900' : 'border-neutral-200 bg-white text-neutral-600 hover:border-neutral-300'}`}>
            {e.ventas}
          </button>
        ))}
      </div>
      <p className="mt-3 text-sm text-neutral-700">Paga trimestral y <b className="text-lime-800">ahorra {DESCUENTO_TRIMESTRAL} %</b>.</p>

      <ul className="mt-7 grid gap-5 lg:grid-cols-3 lg:gap-4">
        {PLANES.map(p => (
          <li key={p.id} className={`relative flex flex-col rounded-2xl border bg-white p-5 sm:p-6 ${p.destacado ? 'order-first border-lime-400 shadow-[0_0_50px_-20px_rgba(163,230,53,0.7)] lg:order-none' : 'border-neutral-200'}`}>
            {p.destacado && (
              <span className="absolute -top-3 left-5 rounded-full bg-lime-400 px-3 py-0.5 text-[11px] font-bold uppercase tracking-[0.14em] text-neutral-950">Recomendado</span>
            )}
            <h3 className="text-lg font-semibold text-neutral-900">{p.nombre}</h3>
            <p className="mt-2 flex items-baseline gap-1.5" aria-live="polite">
              <span className="text-4xl font-semibold tracking-tight tabular-nums text-neutral-900">${ESCALONES[i].precios[p.id]}</span>
              <span className="text-sm text-neutral-500">/mes</span>
            </p>
            <p className="mt-1 text-sm tabular-nums text-neutral-600">{CUOTAS_IA[p.id][i].toLocaleString('de-DE')} créditos de IA al mes</p>
            <a href={registro} aria-label={`Probar 15 días gratis (plan ${p.nombre})`}
              className={`mt-4 inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold transition ${p.destacado ? 'bg-lime-400 text-neutral-950 hover:bg-lime-300' : 'border border-neutral-300 text-neutral-900 hover:border-neutral-400 hover:bg-neutral-50'}`}>
              Probar 15 días gratis
            </a>
            {p.base && <p className="mt-5 text-sm font-medium text-neutral-900">{p.base}</p>}
            <ul className={`${p.base ? 'mt-2' : 'mt-5'} space-y-2`}>
              {p.destacados.map(x => <li key={x} className="flex gap-2 text-sm text-neutral-700"><Check />{x}</li>)}
            </ul>
            <details className="group mt-2">
              <summary className={ABRIR}>Ver todo lo que trae <Flecha /></summary>
              <ul className="mt-1 list-disc space-y-1.5 pl-5 text-sm text-neutral-600 marker:text-neutral-300">
                {p.incluye.map(x => <li key={x}>{x}</li>)}
              </ul>
            </details>
          </li>
        ))}
      </ul>

      <div className="mt-5 space-y-1 text-sm text-neutral-600">
        <p><b className="font-semibold text-neutral-900">Todos incluyen</b> {CUENTAS_INCLUIDAS} cuentas de MercadoLibre, usuarios ilimitados para tu equipo y sin permanencia.</p>
        <p><b className="font-semibold text-neutral-900">La prueba gratis</b> trae las herramientas de Automatizaciones y {CREDITOS_PRUEBA} créditos de IA. Sin tarjeta.</p>
        <p><b className="font-semibold text-neutral-900">1 crédito</b> = 1 respuesta de la IA. {NOTA_CREDITOS}</p>
      </div>

      <details className="group mt-3">
        <summary className={ABRIR}>Ver todos los precios <Flecha /></summary>
        <div className="mt-2 overflow-x-auto rounded-2xl border border-neutral-200 bg-white">
          <table className="w-full min-w-[480px] text-sm">
            <thead className="bg-neutral-50 text-neutral-500">
              <tr>
                <th className="px-4 py-3 text-left font-medium">Ventas al mes</th>
                {PLANES.map(p => <th key={p.id} className={`px-4 py-3 text-right font-medium ${p.destacado ? 'text-lime-800' : ''}`}>{p.nombre}</th>)}
              </tr>
            </thead>
            <tbody>
              {ESCALONES.map((e, n) => (
                <tr key={e.ventas} className={`border-t border-neutral-100 ${n === i ? 'bg-lime-50/60' : ''}`}>
                  <td className="whitespace-nowrap px-4 py-3 text-neutral-900">{e.ventas}</td>
                  {PLANES.map(p => <td key={p.id} className="px-4 py-3 text-right font-semibold tabular-nums text-neutral-900">${e.precios[p.id]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  )
}
