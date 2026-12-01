'use client'
import { useState } from 'react'
import { Ventana } from '@/components/ui/Ventana'

/** 30-11-2026 (el dueño): botón «Prueba Inventario gratis» DENTRO del aviso de la prueba de la cuenta (AvisoCuenta), en
 *  sus últimos 7 a 2 días. Abre la ventana con el trato (gratis hasta el mismo día que su prueba; para quedarse con él,
 *  Completo con su precio) y «Activar» → directo a «Importar desde ML». El precio se pide al abrir (no en cada pantalla). */
export default function ProbarInventario({ hasta, incluye, diasDatos, claseBoton }: {
  hasta: string; incluye: string[]; diasDatos: number; claseBoton: string
}) {
  const [abierta, setAbierta] = useState(false)
  const [precios, setPrecios] = useState<{ completo: number; automatizaciones: number } | null>(null)
  const [activando, setActivando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const abrir = () => {
    setAbierta(true); setError(null)
    if (!precios) fetch('/api/mi-plan/inventario', { cache: 'no-store' }).then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.disponible) setPrecios({ completo: d.completo, automatizaciones: d.automatizaciones }) }).catch(() => {})
  }
  const activar = async () => {
    setActivando(true); setError(null)
    const r = await fetch('/api/mi-plan/inventario', { method: 'POST' }).catch(() => null)
    const d = r ? await r.json().catch(() => ({})) : {}
    if (!r?.ok) { setActivando(false); setError(d.error ?? 'No se pudo activar. Intenta de nuevo.'); return }
    window.location.href = d.destino ?? '/dashboard'
  }
  const usd = (n: number) => `$${n.toLocaleString('de-DE', { maximumFractionDigits: 2 })}`

  return (
    <>
      <button type="button" onClick={abrir} className={claseBoton}>📦 Prueba Inventario gratis hasta el {hasta} →</button>
      {abierta && <span className="block text-left">
        <Ventana titulo="Prueba Inventario gratis" onCerrar={() => { if (!activando) setAbierta(false) }}>
          <div className="space-y-3 text-left text-sm text-neutral-700">
            <p>Todo lo que ya usas sigue igual. Se suma:</p>
            <ul className="space-y-1.5">
              {incluye.map(t => (
                <li key={t} className="flex gap-2"><span aria-hidden className="mt-0.5 text-emerald-600">✓</span><span>{t}</span></li>
              ))}
            </ul>
            <div className="space-y-1.5 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2.5">
              <p><b className="font-semibold text-neutral-900">Gratis hasta el {hasta}</b>, el mismo día que tu prueba. No se cobra nada.</p>
              <p>
                Para quedarte con él, al pagar elige <b className="font-semibold">Completo</b>
                {precios ? <> (<b className="font-semibold text-neutral-900">{usd(precios.completo)}/mes</b> en tu escalón; Automatizaciones {usd(precios.automatizaciones)}/mes)</> : null}.
                Con otro plan se apaga solo y tus datos se guardan {diasDatos} días.
              </p>
            </div>
            <p>Al activarlo vas a <b className="font-semibold">Importar desde ML</b>: marcas tus publicaciones, pones su costo y ves cuánto te queda de cada venta.</p>
            {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-red-800">{error}</p>}
            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setAbierta(false)} disabled={activando}
                className="rounded-lg border border-neutral-300 px-4 py-2.5 font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50">Ahora no</button>
              <button type="button" onClick={activar} disabled={activando}
                className="rounded-lg bg-sky-700 px-4 py-2.5 font-semibold text-white hover:bg-sky-800 disabled:opacity-60">
                {activando ? 'Activando…' : 'Activar prueba gratis'}
              </button>
            </div>
          </div>
        </Ventana>
      </span>}
    </>
  )
}
