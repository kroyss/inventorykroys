'use client'
import { useCallback, useEffect, useState } from 'react'
import { useConfirm } from '@/components/ui/ConfirmProvider'

// Plataforma → Ofertas → Inventario Básico (03-12-2026): cuántos clientes con Automatizaciones lo tienen y un botón
// para prenderlo a todos los que faltan. A los que tienen el Completo no les cambia nada (queda en espera).
interface Resumen { total: number; conBasico: number; conCompleto: number; faltan: { id: number; nombre: string; completo: boolean }[] }

export default function InventarioBasicoTodos() {
  const confirm = useConfirm()
  const [d, setD] = useState<Resumen | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const cargar = useCallback(() => {
    fetch('/api/plataforma/inventario-basico').then(async r => {
      const j = await r.json().catch(() => null)
      if (!r.ok || !j) throw new Error(j?.error ?? `Error ${r.status}`)
      setD(j)
    }).catch(e => { console.error('[inventario basico]', e); setError(`No se pudo leer: ${e.message}`) })
  }, [])
  useEffect(() => { cargar() }, [cargar])

  const prenderTodos = async () => {
    if (!d || !d.faltan.length) return
    if (!await confirm({ title: `¿Prender el Inventario Básico a ${d.faltan.length} ${d.faltan.length === 1 ? 'cuenta' : 'cuentas'}?`, message: 'Lo ven al instante en su menú (espacio Inventario). A las que tienen el Completo no les cambia nada.', confirmText: 'Prender' })) return
    setGuardando(true); setError(null); setAviso(null)
    const r = await fetch('/api/plataforma/inventario-basico', { method: 'POST' }).catch(() => null)
    const j = await r?.json().catch(() => null)
    setGuardando(false)
    if (!r?.ok) { setError(j?.error ?? 'No se pudo prender'); return }
    setAviso(`Listo: prendido a ${j.hechos.length} ${j.hechos.length === 1 ? 'cuenta' : 'cuentas'}.`)
    cargar()
  }

  return (
    <div className="bg-tarjeta rounded-xl border border-linea shadow-sm p-4 space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-texto-fuerte">Inventario Básico</h3>
        <p className="text-sm text-texto-tenue">
          El espacio Inventario llenado solo desde MercadoLibre, sin cargar nada. Para pasar a alguien al Completo se usa
          «Ofrecer Inventario Completo» (o su plan): el Básico queda en espera y vuelve solo si pierde el Completo.
          Uno por uno: ficha del cliente → Plan y pagos → Inventario.
        </p>
      </div>
      {error && <p className="rounded-lg border border-problema-linea bg-problema-fondo px-3 py-2 text-sm text-problema-texto">{error}</p>}
      {aviso && <p className="rounded-lg border border-bien-linea bg-bien-fondo px-3 py-2 text-sm text-bien-texto-medio">{aviso}</p>}
      {!d ? (!error && <div className="h-16 animate-pulse rounded-lg bg-relleno" />) : <>
        <div className="grid grid-cols-3 gap-2 text-center">
          <Dato t="Clientes con Automatizaciones" v={d.total} />
          <Dato t="Con el Básico" v={d.conBasico} />
          <Dato t="Con el Completo" v={d.conCompleto} />
        </div>
        {d.faltan.length > 0 ? <>
          <p className="text-xs text-texto-tenue">
            Sin el Básico: {d.faltan.map(f => f.nombre + (f.completo ? ' (Completo)' : '')).join(', ')}.
          </p>
          <button type="button" onClick={prenderTodos} disabled={guardando} className="btn-primary text-sm disabled:opacity-60">
            {guardando ? 'Prendiendo…' : `Prender a los ${d.faltan.length} que faltan`}
          </button>
        </> : <p className="text-sm text-bien-texto">Todos los clientes con Automatizaciones ya lo tienen.</p>}
      </>}
    </div>
  )
}

function Dato({ t, v }: { t: string; v: number }) {
  return (
    <div className="rounded-lg border border-linea px-2 py-2">
      <div className="num text-lg font-semibold text-texto-fuerte">{v}</div>
      <div className="text-[11px] leading-tight text-texto-tenue">{t}</div>
    </div>
  )
}
