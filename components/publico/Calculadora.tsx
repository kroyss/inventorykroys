'use client'

import { useMemo, useState } from 'react'
import { DEFAULT_SHIPPING_TABLE, shippingCostVE, tierFor } from '@/lib/mlShipping'

// Calculadora pública de ganancia en MercadoLibre Venezuela (02-12-2026, posicionamiento web).
// Misma cuenta que el sistema (lib/pricingVE.ts → mlNetFor): lo cobrado en bolívares a tasa BCV se lleva a la tasa a la
// que repones, se resta la comisión sobre eso, el envío (prorrateado bajo el mínimo de su peso, lib/mlShipping.ts) y el
// costo. Sin cotizaciones no oficiales: la «tasa a la que repones» la escribe cada uno (por defecto = BCV).

const f2 = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const f1 = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 })
const num = (s: string) => { const v = parseFloat(s.replace(',', '.')); return isNaN(v) ? 0 : v }

const UMBRAL_SIN_PESO = 5   // mismo default que Ajustes (ml_umbral)

function calcular(final: number, costo: number, peso: number | null, comision: number, envioBase: number, bcv: number, repo: number) {
  const factor = repo > bcv && bcv > 0 ? bcv / repo : 1
  const real = final * factor
  const perdida = final - real
  const com = real * comision / 100
  const envio = shippingCostVE(final, peso, DEFAULT_SHIPPING_TABLE, envioBase, UMBRAL_SIN_PESO)
  const queda = real - com - envio - costo
  return { perdida, com, envio, queda, rentab: costo > 0 ? queda / costo * 100 : null }
}

function Campo({ label, valor, set, sufijo, prefijo, ayuda }: { label: string; valor: string; set: (v: string) => void; sufijo?: string; prefijo?: string; ayuda?: string }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-neutral-800">{label}</span>
      <div className="mt-1 flex items-center rounded-xl border border-neutral-300 bg-white px-3 focus-within:border-lime-500 focus-within:ring-2 focus-within:ring-lime-200">
        {prefijo && <span className="text-neutral-400">{prefijo}</span>}
        <input inputMode="decimal" value={valor} onChange={e => set(e.target.value)} placeholder="0"
          className="w-full min-w-0 bg-transparent px-1.5 py-2.5 text-base tabular-nums text-neutral-900 outline-none" />
        {sufijo && <span className="shrink-0 text-sm text-neutral-400">{sufijo}</span>}
      </div>
      {ayuda && <span className="mt-1 block text-xs text-neutral-500">{ayuda}</span>}
    </label>
  )
}

function Linea({ t, v, menos, fuerte }: { t: string; v: number; menos?: boolean; fuerte?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-1.5 ${fuerte ? 'font-semibold text-neutral-900' : 'text-neutral-700'}`}>
      <span className="text-sm">{t}</span>
      <span className="tabular-nums">{menos && v > 0 ? '− ' : ''}${f2(Math.abs(v))}</span>
    </div>
  )
}

export default function Calculadora({ bcv, actualizada }: { bcv: number; actualizada: string | null }) {
  const [costo, setCosto] = useState('10')
  const [precio, setPrecio] = useState('20')
  const [desc, setDesc] = useState('0')
  const [peso, setPeso] = useState('')
  const [comision, setComision] = useState('12')
  const [envio, setEnvio] = useState('0.65')
  const [repo, setRepo] = useState(bcv > 0 ? String(Math.round(bcv * 100) / 100) : '')
  const [meta, setMeta] = useState('50')

  const r = useMemo(() => {
    const c = num(costo), p = num(precio), d = Math.min(99, num(desc)), kg = num(peso) > 0 ? num(peso) : null
    const com = num(comision), env = num(envio), tr = num(repo) || bcv
    const final = p * (1 - d / 100)
    const res = calcular(final, c, kg, com, env, bcv, tr)
    const tramo = tierFor(kg, DEFAULT_SHIPPING_TABLE)
    const topeDesc = tramo && p > 0 ? Math.max(0, (1 - tramo.minPrice / p) * 100) : null
    // Precio a publicar para ganar la rentabilidad buscada (búsqueda binaria: el envío depende del precio).
    const objetivo = num(meta) / 100 * c
    let lo = 0, hi = Math.max(50, c * 20 + 100)
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (calcular(mid, c, kg, com, env, bcv, tr).queda < objetivo) lo = mid; else hi = mid }
    const sugeridoFinal = hi
    const sugerido = d < 99 ? sugeridoFinal / (1 - d / 100) : null
    return { final, ...res, tramo, topeDesc, sugerido, c }
  }, [costo, precio, desc, peso, comision, envio, repo, meta, bcv])

  const pierdeEnvio = r.tramo && r.final < r.tramo.minPrice
  const color = r.rentab == null ? 'border-neutral-300 bg-white text-neutral-900'
    : r.rentab >= 25 ? 'border-lime-400 bg-lime-50 text-lime-900'
    : r.rentab >= 0 ? 'border-amber-300 bg-amber-50 text-amber-900'
    : 'border-red-300 bg-red-50 text-red-900'

  return (
    <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
      <div className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo label="Costo del producto" valor={costo} set={setCosto} prefijo="$" ayuda="Lo que te costó la unidad, con flete." />
          <Campo label="Precio publicado" valor={precio} set={setPrecio} prefijo="$" />
          <Campo label="Descuento (promoción)" valor={desc} set={setDesc} sufijo="%" />
          <Campo label="Peso del paquete" valor={peso} set={setPeso} sufijo="kg" ayuda="Con empaque. Opcional." />
        </div>
        <details className="rounded-xl bg-neutral-50 px-4 py-3">
          <summary className="cursor-pointer text-sm font-medium text-neutral-700">Comisión, envío y tasa</summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <Campo label="Comisión de MercadoLibre" valor={comision} set={setComision} sufijo="%" ayuda="Revisa la tuya en tu facturación." />
            <Campo label="Envío por venta" valor={envio} set={setEnvio} prefijo="$" ayuda="Lo que te toca pagar del envío gratis." />
            <div className="sm:col-span-2">
              <Campo label="Tasa a la que repones" valor={repo} set={setRepo} sufijo="Bs/$"
                ayuda={bcv > 0 ? `Tasa BCV de hoy: ${f2(bcv)} Bs/$${actualizada ? ` (${actualizada})` : ''}. Si repones a otra tasa, escríbela.` : 'Escribe la tasa BCV del día.'} />
            </div>
          </div>
        </details>
      </div>

      <div className="space-y-4">
        <div className={`rounded-2xl border-2 p-5 sm:p-6 ${color}`} aria-live="polite">
          <p className="text-xs font-semibold uppercase tracking-[0.14em]">Te queda por venta</p>
          <p className="mt-1 text-4xl font-bold tabular-nums">{r.queda < 0 ? '−' : ''}${f2(Math.abs(r.queda))}</p>
          {r.rentab != null && <p className="mt-1 text-sm">Rentabilidad sobre costo: <b>{f1(r.rentab)} %</b> ({r.rentab >= 0 ? 'ganas' : 'pierdes'} ${f2(Math.abs(r.rentab))} por cada $100 en mercancía)</p>}
          <div className="mt-4 divide-y divide-black/5 border-t border-black/10 pt-2">
            <Linea t="Precio cobrado" v={r.final} fuerte />
            {r.perdida > 0.005 && <Linea t="Diferencia de cambio" v={r.perdida} menos />}
            <Linea t={`Comisión (${f1(num(comision))} %)`} v={r.com} menos />
            <Linea t="Envío" v={r.envio} menos />
            <Linea t="Costo del producto" v={r.c} menos />
          </div>
        </div>

        {r.tramo && (
          <div className={`rounded-2xl border p-4 text-sm ${pierdeEnvio ? 'border-red-300 bg-red-50 text-red-900' : 'border-neutral-200 bg-white text-neutral-700'}`}>
            {pierdeEnvio
              ? <>Con este precio <b>pierde el envío gratis</b>: para su peso el mínimo es <b>${f2(r.tramo.minPrice)}</b>.</>
              : <>Mantiene el envío gratis (mínimo para su peso: <b>${f2(r.tramo.minPrice)}</b>). Descuento máximo sin perderlo: <b>{f1(r.topeDesc ?? 0)} %</b>.</>}
          </div>
        )}

        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <div className="flex items-end gap-3">
            <div className="w-32 shrink-0"><Campo label="Quiero ganar" valor={meta} set={setMeta} sufijo="%" /></div>
            <p className="pb-2.5 text-sm text-neutral-700">
              {r.sugerido && r.c > 0 ? <>Publica a <b className="tabular-nums text-neutral-900">${f2(r.sugerido)}</b>{num(desc) > 0 ? ' (con tu descuento)' : ''}.</> : 'Escribe el costo del producto.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
