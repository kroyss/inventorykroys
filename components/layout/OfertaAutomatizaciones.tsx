'use client'
import { useState } from 'react'
import { Ventana } from '@/components/ui/Ventana'

// 07-12 (el dueño, mig. 213): en el aviso de vencimiento de una cuenta en Esencial, «🎁 Prueba Automatizaciones gratis».
// Ventana con lo que gana y un botón Activar; se prende al instante hasta el vencimiento del plan. Al terminar decide él.
// Reglas en lib/pruebaAutomatizaciones.ts.
const TRAE: [string, string][] = [
  ['Pagos ME', 'revisa los cobros de tus envíos de MercadoEnvíos'],
  ['Respuestas con IA', 'la IA te ayuda con preguntas y mensajes (incluye 100 créditos para probarla)'],
  ['Radar', 'mira cómo se mueve el mercado en MercadoLibre'],
  ['Inventario Básico', 'tus ventas de MercadoLibre, agotadas y más, sin cargar nada'],
]

export default function OfertaAutomatizaciones({ hasta }: { hasta: string }) {
  const [abierta, setAbierta] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fecha = hasta.split('-').reverse().slice(0, 2).join('/')

  const activar = async () => {
    setEnviando(true); setError(null)
    try {
      const r = await fetch('/api/mi-plan/prueba-automatizaciones', { method: 'POST' })
      const j = await r.json().catch(() => null)
      if (!r.ok || !j?.ok) { setError(j?.error ?? `No se pudo activar (error ${r.status}). Intenta de nuevo o escríbenos.`); return }
      window.location.href = '/automatizaciones'
    } catch (e) {
      console.error('[prueba automatizaciones] activar', e)
      setError('No se pudo conectar. Revisa tu internet e intenta de nuevo.')
    } finally { setEnviando(false) }
  }

  return <>
    <button type="button" onClick={() => { setAbierta(true); setError(null) }}
      className="font-semibold underline whitespace-nowrap">🎁 Prueba Automatizaciones gratis →</button>
    {abierta && (
      <Ventana titulo="Prueba Automatizaciones gratis" onCerrar={() => { if (!enviando) setAbierta(false) }}>
        <div className="space-y-3 text-left">
          <p className="text-sm text-texto-medio">
            Tienes todo lo de Automatizaciones <b className="font-semibold text-texto-fuerte">gratis hasta el {fecha}</b>, el día que vence tu plan:
          </p>
          <ul className="space-y-1.5">
            {TRAE.map(([t, d]) => (
              <li key={t} className="flex gap-2 text-sm text-texto-medio"><span aria-hidden className="text-bien-texto-suave">✓</span>
                <span><b className="font-semibold text-texto-fuerte">{t}:</b> {d}</span></li>
            ))}
          </ul>
          <p className="rounded-lg border border-linea bg-suave px-3 py-2.5 text-sm text-texto-medio">
            Al vencer decides tú: si pagas Esencial todo vuelve como lo tienes hoy (los créditos de la prueba que no uses no se
            guardan); si pagas Automatizaciones, te quedas con todo.
          </p>
          {error && <p className="rounded-lg border border-problema-linea bg-problema-fondo px-3 py-2 text-sm text-problema-texto-medio">{error}</p>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setAbierta(false)} disabled={enviando} className="btn-secondary justify-center text-sm">Ahora no</button>
            <button type="button" onClick={activar} disabled={enviando} className="btn-primary justify-center text-sm">
              {enviando ? 'Activando…' : 'Activar gratis'}
            </button>
          </div>
        </div>
      </Ventana>
    )}
  </>
}
