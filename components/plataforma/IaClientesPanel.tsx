'use client'
import { useEffect, useState } from 'react'

// Plataforma → Interno → IA automática (09-11): una fila por cliente con la IA automática disponible.
interface Fila {
  id: number; nombre: string; estado: string; plan: string | null; error?: string
  preguntas?: { modo: 'apagado' | 'sombra' | 'real'; desde: string | null; total: number; solas: number }
  mensajes?: { encendido: boolean; desde: string | null; total: number; solas: number; acuses: number }
  creditos?: { usados: number; quedan: number | null }
}

const fecha = (f: string | null) => f ? new Date(f).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit' }) : ''
const pct = (a: number, b: number) => b ? `${Math.round((100 * a) / b)}%` : '—'
const miles = (n: number) => n.toLocaleString('de-DE')

function Estado({ on, prueba, desde }: { on: boolean; prueba?: boolean; desde: string | null }) {
  if (prueba) return <span className="text-xs px-2 py-0.5 rounded-full bg-info-fondo text-info-texto-medio">Modo prueba</span>
  return on
    ? <span className="text-xs px-2 py-0.5 rounded-full bg-listo-fondo text-listo-texto-medio">Encendida{desde ? ` · ${fecha(desde)}` : ''}</span>
    : <span className="text-xs px-2 py-0.5 rounded-full bg-relleno text-texto-tenue">Apagada</span>
}

export default function IaClientesPanel({ embebido = false, onResumen }: {
  /** 30-11: dentro de Interno (sección plegable), sin título propio. */
  embebido?: boolean
  onResumen?: (texto: string) => void
} = {}) {
  const [filas, setFilas] = useState<Fila[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [soloEncendidas, setSoloEncendidas] = useState(false)
  useEffect(() => {
    fetch('/api/plataforma/ia-clientes').then(async r => {
      const d = await r.json().catch(() => ({}))
      if (r.ok) setFilas(d.filas); else setError(d.error ?? 'No se pudo cargar')
    }).catch(() => setError('No se pudo cargar'))
  }, [])
  useEffect(() => {
    if (!filas || !onResumen) return
    const clientes = filas.filter(f => f.estado !== 'propietario')   // 18-12: tu equipo va en la lista pero no cuenta como cliente
    const n = clientes.filter(f => f.preguntas?.modo === 'real' || f.mensajes?.encendido).length
    onResumen(`${n} de ${clientes.length} cliente${clientes.length === 1 ? '' : 's'} con la IA encendida`)
  }, [filas, onResumen])
  if (error) return <p className="text-sm text-problema-texto-suave">{error}</p>
  if (!filas) return <p className="text-sm text-texto-tenue">Cargando…</p>
  const on = (f: Fila) => f.preguntas?.modo === 'real' || f.mensajes?.encendido
  // 12-11 (el dueño): primero las encendidas y, dentro, de la que más la usa a la que menos (respuestas de la IA en
  // preguntas + mensajes en 30 días; a igualdad, créditos usados).
  const uso = (f: Fila) => (f.preguntas?.total ?? 0) + (f.mensajes?.total ?? 0)
  const orden = [...filas].sort((a, b) => Number(!!on(b)) - Number(!!on(a)) || uso(b) - uso(a) || (b.creditos?.usados ?? 0) - (a.creditos?.usados ?? 0))
  const ver = soloEncendidas ? orden.filter(on) : orden
  const clientes = filas.filter(f => f.estado !== 'propietario')
  const encendidas = clientes.filter(on).length
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          {!embebido && <h2 className="text-base font-semibold text-texto-fuerte">IA automática por cliente</h2>}
          <p className="text-sm text-texto-tenue">Últimos 30 días. «Solas» = las que la IA mandó sin que nadie las viera. Primero las encendidas, de la que más la usa a la que menos. {encendidas} de {clientes.length} clientes la tienen encendida. Tu equipo va marcado, para comparar.</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-texto-suave">
          <input type="checkbox" checked={soloEncendidas} onChange={e => setSoloEncendidas(e.target.checked)} /> Solo las encendidas
        </label>
      </div>
      <div className="overflow-x-auto rounded-xl border border-linea bg-tarjeta">
        <table className="w-full text-sm">
          <thead className="bg-suave text-xs text-texto-tenue">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Cliente</th>
              <th className="px-3 py-2 text-left font-medium">Preguntas</th>
              <th className="px-3 py-2 text-right font-medium">Respondió / solas</th>
              <th className="px-3 py-2 text-left font-medium">Mensajes</th>
              <th className="px-3 py-2 text-right font-medium">Respondió / solas</th>
              <th className="px-3 py-2 text-right font-medium">Créditos usados</th>
              <th className="px-3 py-2 text-right font-medium">Saldo</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-linea-suave">
            {ver.map(f => (
              <tr key={f.id} className={f.estado === 'propietario' ? 'bg-atencion-fondo/60' : undefined}>
                <td className="px-3 py-2">
                  <p className="font-medium text-texto-fuerte">{f.nombre}</p>
                  <p className={`text-xs ${f.estado === 'propietario' ? 'font-medium text-atencion-texto' : 'text-texto-tenue'}`}>{f.estado === 'propietario' ? 'Tu equipo' : f.estado === 'prueba' ? 'En prueba' : f.plan ?? f.estado}</p>
                </td>
                {f.error ? <td colSpan={6} className="px-3 py-2 text-xs text-problema-texto-suave">{f.error}</td> : <>
                  <td className="px-3 py-2"><Estado on={f.preguntas!.modo === 'real'} prueba={f.preguntas!.modo === 'sombra'} desde={f.preguntas!.desde} /></td>
                  <td className="px-3 py-2 text-right num">{miles(f.preguntas!.total)} / {miles(f.preguntas!.solas)} <span className="text-xs text-texto-tenue">({pct(f.preguntas!.solas, f.preguntas!.total)})</span></td>
                  <td className="px-3 py-2"><Estado on={f.mensajes!.encendido} desde={f.mensajes!.desde} /></td>
                  <td className="px-3 py-2 text-right num">{miles(f.mensajes!.total)} / {miles(f.mensajes!.solas)} <span className="text-xs text-texto-tenue">({pct(f.mensajes!.solas, f.mensajes!.total)})</span>
                    {f.mensajes!.acuses > 0 && <p className="text-xs text-texto-tenue">{f.mensajes!.acuses} acuses</p>}</td>
                  <td className="px-3 py-2 text-right num">{miles(f.creditos!.usados)}</td>
                  <td className={`px-3 py-2 text-right num ${f.creditos!.quedan !== null && f.creditos!.quedan <= 0 ? 'text-problema-texto-suave font-medium' : ''}`}>
                    {f.creditos!.quedan === null ? 'sin límite' : miles(f.creditos!.quedan)}</td>
                </>}
              </tr>
            ))}
            {!ver.length && <tr><td colSpan={7} className="px-3 py-4 text-center text-sm text-texto-tenue">Nadie la encendió todavía.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  )
}
