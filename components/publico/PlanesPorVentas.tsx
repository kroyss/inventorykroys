'use client'
// /precios (22-12-2026, el dueño): primero «¿Cuántas ventas haces al mes?» y cada plan muestra SOLO ese precio y los créditos
// de IA que trae. La tabla con todos los escalones queda debajo. Montos: lib/planes.ts.
import { useState } from 'react'
import { CUOTAS_IA, ESCALONES, NOTA_CREDITOS, PLANES } from '@/lib/planes'

const Check = () => (
  <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0 text-lime-600" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
)

export default function PlanesPorVentas() {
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
      <ul className="mt-7 grid gap-4 lg:grid-cols-3">
        {PLANES.map(p => (
          <li key={p.id} className={`relative flex flex-col rounded-2xl border bg-white p-5 sm:p-6 ${p.destacado ? 'border-lime-400 shadow-[0_0_50px_-20px_rgba(163,230,53,0.7)]' : 'border-neutral-200'}`}>
            {p.destacado && (
              <span className="absolute -top-3 left-5 rounded-full bg-lime-400 px-3 py-0.5 text-[11px] font-bold uppercase tracking-[0.14em] text-neutral-950">Recomendado</span>
            )}
            <p className="text-lg font-semibold text-neutral-900">{p.nombre}</p>
            <p className="mt-1 text-sm text-neutral-500">{p.resumen}</p>
            <p className="mt-4 flex items-baseline gap-1.5" aria-live="polite">
              <span className="text-3xl font-semibold tracking-tight tabular-nums text-neutral-900">${ESCALONES[i].precios[p.id]}</span>
              <span className="text-sm text-neutral-500">/mes</span>
            </p>
            <p className="mt-1 text-sm text-neutral-700"><b className="tabular-nums">{CUOTAS_IA[p.id][i].toLocaleString('de-DE')} créditos de IA</b> al mes incluidos</p>
            {p.base && <p className="mt-4 text-sm font-medium text-neutral-900">{p.base}</p>}
            <ul className={`${p.base ? 'mt-2' : 'mt-4'} flex-1 space-y-2`}>
              {p.incluye.map(x => <li key={x} className="flex gap-2 text-sm text-neutral-700"><Check />{x}</li>)}
            </ul>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-neutral-500">1 crédito = 1 respuesta de la IA. {NOTA_CREDITOS}</p>
    </>
  )
}
