'use client'
import { useEffect, useState } from 'react'
import type { MedicionFrenos } from '@/lib/frenosMedicion'

// Plataforma → Interno → «Frenos de la IA de Mensajes» (06-12-2026, el dueño). Por cada freno: cuántas veces frenó y qué
// hizo después el equipo. «Sobró» = mandó prácticamente lo mismo que la IA (ese freno no hacía falta).
interface Datos {
  dias: number; total: MedicionFrenos; errores: string[]
  empresas: { id: number; nombre: string; frenadas: number; sobro: number; cambio: number; sinRespuesta: number }[]
}
const pct = (a: number, b: number) => b ? `${Math.round((100 * a) / b)}%` : '—'

export default function FrenosMensajesPanel({ onResumen }: { onResumen?: (t: string) => void }) {
  const [dias, setDias] = useState(7)
  const [d, setD] = useState<Datos | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  useEffect(() => {
    setCargando(true); setError(null)
    fetch(`/api/plataforma/frenos-mensajes?dias=${dias}`).then(async r => {
      const j = await r.json().catch(() => ({}))
      if (r.ok) setD(j); else setError(j.error ?? 'No se pudo cargar')
    }).catch(() => setError('No se pudo cargar')).finally(() => setCargando(false))
  }, [dias])
  useEffect(() => {
    if (d && onResumen) onResumen(d.total.frenadas ? `${d.total.frenadas} frenadas en ${d.dias} días · sobraron ${pct(d.total.sobro, d.total.frenadas)}` : `Sin frenadas en ${d.dias} días`)
  }, [d, onResumen])

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <p className="text-sm text-texto-tenue max-w-2xl">
          Cuando la IA frena un mensaje, después responde el equipo. <b>Sobró</b> = el equipo mandó prácticamente lo mismo que
          había escrito la IA (ese freno no hacía falta). <b>Cambió</b> = mandó otra cosa. Los textos fijos que van a muchos compradores
          (bienvenida, guía, recordatorios) no cuentan como respuesta. «Solo este» = fue el único motivo de la frenada.
        </p>
        <div className="flex gap-1">
          {[7, 14, 30].map(n => (
            <button key={n} type="button" onClick={() => setDias(n)}
              className={`px-2.5 py-1 rounded-lg text-xs border ${dias === n ? 'bg-principal text-sobre-principal border-principal' : 'border-linea text-texto-suave hover:bg-suave'}`}>
              {n} días
            </button>
          ))}
        </div>
      </div>
      {error && <p className="text-sm text-problema-texto-suave">{error}</p>}
      {cargando && !d && <p className="text-sm text-texto-tenue">Cargando…</p>}
      {d && d.errores.length > 0 && <p className="text-sm text-atencion-texto">No se pudieron leer: {d.errores.join(', ')} (quedó en el log).</p>}
      {d && (
        <div className={`space-y-3 ${cargando ? 'opacity-60' : ''}`}>
          <div className="overflow-x-auto rounded-xl border border-linea bg-tarjeta">
            <table className="w-full text-sm">
              <thead className="bg-suave text-xs text-texto-tenue">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Freno</th>
                  <th className="px-3 py-2 text-right font-medium">Frenó</th>
                  <th className="px-3 py-2 text-right font-medium">Sobró</th>
                  <th className="px-3 py-2 text-right font-medium">Solo este · sobró</th>
                  <th className="px-3 py-2 text-right font-medium">Cambió</th>
                  <th className="px-3 py-2 text-right font-medium">Sin respuesta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linea-suave">
                {d.total.motivos.map(m => (
                  <tr key={m.motivo}>
                    <td className="px-3 py-2 text-texto">{m.motivo}</td>
                    <td className="px-3 py-2 text-right num">{m.frenadas}</td>
                    <td className={`px-3 py-2 text-right num ${m.frenadas >= 5 && m.sobro / m.frenadas >= 0.4 ? 'text-atencion-texto font-medium' : ''}`}>
                      {m.sobro} <span className="text-xs text-texto-tenue">({pct(m.sobro, m.frenadas)})</span></td>
                    <td className="px-3 py-2 text-right num">{m.unico ? `${m.sobroUnico} de ${m.unico}` : '—'}</td>
                    <td className="px-3 py-2 text-right num">{m.cambio}</td>
                    <td className="px-3 py-2 text-right num text-texto-tenue">{m.sinRespuesta}</td>
                  </tr>
                ))}
                {!d.total.motivos.length && <tr><td colSpan={6} className="px-3 py-4 text-center text-sm text-texto-tenue">Sin frenadas en estos días.</td></tr>}
              </tbody>
            </table>
          </div>
          {d.empresas.length > 0 && (
            <p className="text-xs text-texto-tenue">
              Por empresa: {d.empresas.map(e => `${e.nombre} ${e.frenadas} (sobraron ${pct(e.sobro, e.frenadas)})`).join(' · ')}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
