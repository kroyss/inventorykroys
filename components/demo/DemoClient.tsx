'use client'
import Link from '@/components/ui/Link'
import { recargarFotos } from '@/components/ui/FotoProducto'
import type { SeccionDemo } from '@/lib/demoDatos'
import { useCallback, useEffect, useState } from 'react'
import { Cargando, PageHeader } from '@/components/ui'

interface Seccion { id: SeccionDemo; titulo: string; texto: string; pendientes: number }

// Con el tipo de las secciones: una sección nueva sin ruta no compila (16-11: «Inventario» sin ruta tiraba la página).
const RUTA: Record<SeccionDemo, string> = {
  despachos: '/despachos', reportador: '/reportador', preguntas: '/preguntas',
  mensajes: '/mensajes', calificaciones: '/calificaciones', stock: '/alertas-stock', pagos: '/pagos-me', inventario: '/dashboard',
}

// Cuenta de demostración: lo pendiente de cada sección y un botón para dejarla como al principio
// (para repetir una toma). Cada sección se restaura sola; "Restaurar todo" deja la cuenta entera.
export default function DemoClient() {
  const [datos, setDatos] = useState<{ secciones: Seccion[]; esAdmin: boolean; max: Record<string, number>; pagosVacio?: boolean } | null>(null)
  // Pagos ME «vacío para grabar Traer» (26-10): las 20 de hoy llegan al tocar Traer pagos y guías.
  const [pagosVacio, setPagosVacio] = useState(false)
  // Reportador en 0 (26-10): el ciclo Traer → Despachos → Reportador en un solo video.
  const [reportadorVacio, setReportadorVacio] = useState(false)
  // Cuántas preguntas / conversaciones sin leer deja cada restauración (vacío = todas).
  const [cantidad, setCantidad] = useState<Record<string, number | null>>({ preguntas: null, mensajes: null })
  const [trabajando, setTrabajando] = useState<string | null>(null)
  const [listo, setListo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(() => fetch('/api/demo', { cache: 'no-store' })
    .then(async r => ({ ok: r.ok, d: await r.json() }))
    .then(({ ok, d }) => { if (ok) setDatos(d); else setError(d.error ?? 'No se pudo leer la demo') }), [])
  useEffect(() => { cargar() }, [cargar])

  async function restaurar(ids: string[], clave: string) {
    setTrabajando(clave); setListo(null); setError(null)
    try {
      const r = await fetch('/api/demo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        secciones: ids, preguntas: cantidad.preguntas ?? undefined, mensajes: cantidad.mensajes ?? undefined,
        pagosVacio: ids.includes('pagos') && pagosVacio,
        reportadorVacio: ids.includes('reportador') && reportadorVacio,
      }) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error ?? 'No se pudo restaurar')
      await cargar()
      recargarFotos()   // Inventario se vuelve a crear con productos nuevos: la lista de fotos guardada ya no sirve
      setListo(clave)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setTrabajando(null)
    }
  }

  const todas = datos?.secciones.map(s => s.id) ?? []
  return (
    <div>
      <PageHeader title="Demo" subtitle="Cuenta de demostración: datos ficticios que se ven reales. Nada sale a MercadoLibre."
        actions={datos?.esAdmin ? (
          <button onClick={() => restaurar(todas, 'todo')} disabled={!!trabajando}
            className="px-4 py-2 rounded-lg bg-principal text-sobre-principal text-sm font-semibold hover:bg-principal-hover disabled:opacity-50">
            {trabajando === 'todo' ? 'Restaurando…' : listo === 'todo' ? '✓ Todo restaurado' : 'Restaurar todo'}
          </button>
        ) : undefined} />

      {error && <p className="mb-4 rounded-lg bg-problema-fondo border border-problema-linea px-4 py-3 text-sm text-problema-texto">{error}</p>}
      {!datos ? <Cargando /> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {datos.secciones.map(s => (
            <div key={s.id} className="bg-tarjeta rounded-xl border border-linea shadow-sm p-4 flex flex-col">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-semibold text-texto-fuerte">{s.titulo}</h2>
                <span className={`text-sm font-semibold num ${s.pendientes ? 'text-atencion-texto' : 'text-bien-texto'}`}>
                  {s.pendientes ? `${s.pendientes} pendientes` : '✓ al día'}
                </span>
              </div>
              <p className="mt-1 text-sm text-texto-tenue flex-1">{s.texto}</p>
              {datos.esAdmin && datos.max[s.id] && (
                <label className="mt-3 flex items-center gap-2 text-sm text-texto-suave">
                  Al restaurar, dejar
                  <select value={cantidad[s.id] ?? datos.max[s.id]}
                    onChange={e => setCantidad(c => ({ ...c, [s.id]: Number(e.target.value) }))}
                    className="border border-linea-control rounded-lg px-2 py-1 text-sm num">
                    {Array.from({ length: datos.max[s.id] }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                  {s.id === 'preguntas' ? 'preguntas' : 'conversaciones sin leer'}
                </label>
              )}
              {datos.esAdmin && s.id === 'pagos' && (
                <label className="mt-3 flex items-start gap-2 text-sm text-texto-suave">
                  <input type="checkbox" checked={pagosVacio} onChange={e => setPagosVacio(e.target.checked)} className="mt-0.5 h-4 w-4 accent-principal" />
                  <span>Empezar vacío para grabar «Traer»: al tocar <b>Traer pagos y guías</b> llegan 20 ventas de hoy en unos 5 segundos.</span>
                </label>
              )}
              {datos.esAdmin && s.id === 'reportador' && (
                <label className="mt-3 flex items-start gap-2 text-sm text-texto-suave">
                  <input type="checkbox" checked={reportadorVacio} onChange={e => setReportadorVacio(e.target.checked)} className="mt-0.5 h-4 w-4 accent-principal" />
                  <span>Empezar en 0 para grabar el ciclo: <b>Traer</b> en Pagos ME → despachar en Despachos → reportar aquí.</span>
                </label>
              )}
              {s.id === 'pagos' && datos.pagosVacio && (
                <p className="mt-2 text-xs font-medium text-marca-texto-medio">Lista para grabar: las ventas llegan al tocar «Traer pagos y guías».</p>
              )}
              <div className="mt-3 flex items-center gap-2">
                {datos.esAdmin && (
                  <button onClick={() => restaurar([s.id], s.id)} disabled={!!trabajando}
                    className="px-3 py-1.5 rounded-lg border border-linea-control text-sm font-medium hover:bg-suave disabled:opacity-50">
                    {trabajando === s.id ? 'Restaurando…' : listo === s.id ? '✓ Restaurada' : 'Restaurar'}
                  </button>
                )}
                <Link href={RUTA[s.id]} className="px-3 py-1.5 rounded-lg text-sm font-medium text-marca-texto-medio hover:bg-marca-fondo">Ir →</Link>
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="mt-6 text-xs text-texto-apagado">
        Las etiquetas PDF de Despachos (50: ZOOM y TEALCA) están en la carpeta «Demo videos/Despachos». Restaurar borra lo que se hizo
        en vivo en esa sección y la deja como al principio; las demás no se tocan.
      </p>
    </div>
  )
}
