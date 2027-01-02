'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Ventana } from '@/components/ui/Ventana'
import Link from '@/components/ui/Link'

// Modo Completo (03-12, el dueño): desde el Inventario Básico el admin lo activa solo, 15 días gratis. Antes del último
// clic una ventana le dice hasta cuándo va y qué tiene que hacer en su día a día para que funcione bien. Al activarlo le
// llega un Telegram al dueño de la plataforma (lib/pruebaInventario.ts activarPruebaInventario).
export default function ActivarModoCompleto({ hasta, hacer, disponible, telegram, contratar = false }: {
  hasta: string | null          // dd/mm del último día si la activa hoy
  hacer: [string, string][]
  disponible: boolean           // false = ya usó su prueba (u otra razón): se pide por Telegram
  telegram: string
  contratar?: boolean           // 05-12: ya usó su prueba → a Mi plan con el Completo elegido
}) {
  const router = useRouter()
  const [abierta, setAbierta] = useState(false)
  const [entendido, setEntendido] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [listo, setListo] = useState<{ hasta: string; destino: string } | null>(null)

  if (!disponible && contratar) return (
    <div className="flex shrink-0 flex-col items-stretch gap-1.5 sm:items-end">
      <Link href="/mi-plan?compra=completo" className="btn-primary justify-center text-sm">Contratar el Modo Completo</Link>
      <a href={telegram} target="_blank" rel="noopener noreferrer" className="text-center text-xs text-texto-tenue underline underline-offset-2 hover:text-texto">¿Dudas? Escríbenos</a>
    </div>
  )
  if (!disponible) return (
    <a href={telegram} target="_blank" rel="noopener noreferrer" className="btn-primary shrink-0 justify-center text-sm">Escríbenos para activarlo</a>
  )

  const activar = async () => {
    setEnviando(true); setError(null)
    try {
      const r = await fetch('/api/mi-plan/inventario', { method: 'POST' })
      const j = await r.json().catch(() => null)
      if (!r.ok || !j?.ok) { setError(j?.error ?? `No se pudo activar (error ${r.status}). Intenta de nuevo o escríbenos.`); return }
      setListo({ hasta: j.hasta, destino: j.destino ?? '/dashboard' })
    } catch (e) {
      console.error('[modo completo] activar', e)
      setError('No se pudo conectar. Revisa tu internet e intenta de nuevo.')
    } finally { setEnviando(false) }
  }
  const fecha = (f: string) => f.split('-').reverse().slice(0, 2).join('/')

  return <>
    <button type="button" onClick={() => { setAbierta(true); setEntendido(false); setError(null) }} className="btn-primary shrink-0 justify-center text-sm">
      Probar 15 días gratis
    </button>
    {abierta && (
      <Ventana titulo={listo ? 'Modo Completo ✦ activado' : 'Activar el Modo Completo ✦'} onCerrar={() => { if (!enviando) { setAbierta(false); if (listo) router.push(listo.destino) } }}>
        {listo ? (
          <div className="space-y-3">
            <p className="flex items-start gap-2 rounded-lg border border-bien-linea bg-bien-fondo px-3 py-2.5 text-sm text-bien-texto-fuerte">
              <span aria-hidden className="text-enlace-texto-suave">✦</span>
              <span>Listo: tienes el Modo Completo hasta el <b className="font-semibold">{fecha(listo.hasta)}</b>. Empieza por traer tus productos desde MercadoLibre.</span>
            </p>
            <div className="flex justify-end">
              <button type="button" onClick={() => { setAbierta(false); router.push(listo.destino); router.refresh() }} className="btn-primary text-sm">Empezar</button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-texto-medio">
              Se activa <b className="font-semibold text-texto-fuerte">gratis por 15 días</b>{hasta && <>, hasta el <b className="font-semibold text-texto-fuerte">{hasta}</b></>}.
              Al terminar, si no sigues, vuelves solo al Inventario Básico sin perder nada.
            </p>
            <div className="rounded-lg border border-atencion-linea bg-atencion-fondo px-3 py-2.5">
              <p className="text-sm font-medium text-atencion-texto-fuerte">Para que funcione bien, en tu día a día vas a tener que:</p>
              <ul className="mt-1.5 space-y-1.5">
                {hacer.map(([t, d]) => (
                  <li key={t} className="text-sm text-atencion-texto-fuerte"><b className="font-semibold">{t}:</b> {d}</li>
                ))}
              </ul>
            </div>
            <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-linea px-3 py-2.5 text-sm text-texto hover:bg-suave">
              <input type="checkbox" checked={entendido} onChange={e => setEntendido(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Entiendo que el Modo Completo necesita estos pasos para que mis números sean reales.</span>
            </label>
            {error && <p className="rounded-lg border border-problema-linea bg-problema-fondo px-3 py-2 text-sm text-problema-texto">{error}</p>}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setAbierta(false)} disabled={enviando} className="btn-secondary justify-center text-sm">Ahora no</button>
              <button type="button" onClick={activar} disabled={!entendido || enviando} className="btn-primary justify-center text-sm disabled:opacity-50">
                {enviando ? 'Activando…' : 'Activar 15 días gratis'}
              </button>
            </div>
          </div>
        )}
      </Ventana>
    )}
  </>
}
