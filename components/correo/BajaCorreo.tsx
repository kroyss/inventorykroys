'use client'
import { useState } from 'react'

// Página de baja (mig. 219): un botón (no se da de baja solo con abrir el enlace: los antivirus de correo abren los
// enlaces para revisarlos). Después, «Volver a recibirlas» por si fue sin querer.
export default function BajaCorreo({ token, resumen = false }: { token: string; resumen?: boolean }) {
  const que = resumen ? 'el resumen semanal' : 'novedades'
  const [estado, setEstado] = useState<'inicio' | 'baja' | 'alta'>('inicio')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const cambiar = async (alta: boolean) => {
    setBusy(true); setError(null)
    try {
      const r = await fetch(`/api/correo/baja?t=${encodeURIComponent(token)}${alta ? '&accion=alta' : ''}${resumen ? '&que=resumen' : ''}`, { method: 'POST' })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) setError(d.error ?? 'No se pudo guardar'); else setEstado(alta ? 'alta' : 'baja')
    } catch { setError('Sin conexión. Intenta de nuevo.') }
    setBusy(false)
  }

  return (
    <main className="min-h-dvh bg-neutral-50 flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl border border-neutral-200 bg-white p-6 text-center shadow-sm">
        <p className="text-xs font-bold tracking-wide text-sky-700">El Comerciante Digital</p>
        {estado === 'inicio' ? <>
          <h1 className="mt-4 text-lg font-semibold text-neutral-900">¿Dejar de recibir {que} por correo?</h1>
          <p className="mt-2 text-sm text-neutral-600">Los avisos de tu cuenta (vencimiento y pagos) te siguen llegando.</p>
          <button onClick={() => cambiar(false)} disabled={busy || !token}
            className="mt-5 w-full rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50">
            {busy ? 'Guardando…' : 'Darme de baja'}
          </button>
        </> : estado === 'baja' ? <>
          <p className="mt-4 text-4xl" aria-hidden>✅</p>
          <h1 className="mt-2 text-lg font-semibold text-neutral-900">Listo, ya no te enviaremos {que}</h1>
          <p className="mt-2 text-sm text-neutral-600">Puedes volver a activarlo cuando quieras desde Mi cuenta.</p>
          <button onClick={() => cambiar(true)} disabled={busy} className="mt-4 text-sm text-sky-700 underline disabled:opacity-50">
            Fue sin querer: volver a recibirlo
          </button>
        </> : <>
          <p className="mt-4 text-4xl" aria-hidden>✅</p>
          <h1 className="mt-2 text-lg font-semibold text-neutral-900">Te volverá a llegar {resumen ? 'el resumen semanal' : 'las novedades'}</h1>
        </>}
        {!token && <p className="mt-3 text-sm text-red-700">Este enlace está incompleto. Puedes cambiarlo desde Mi cuenta.</p>}
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      </div>
    </main>
  )
}
