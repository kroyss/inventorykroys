'use client'
import { useState } from 'react'

// Página de baja (mig. 219-220): un botón (no se da de baja solo con abrir el enlace: los antivirus de correo abren los
// enlaces para revisarlos). Del resumen ofrece primero «Mejor una vez al mes» (el dueño, 10-12). Después, deshacer.
type Accion = 'baja' | 'mensual' | 'alta'
export default function BajaCorreo({ token, resumen = false }: { token: string; resumen?: boolean }) {
  const [estado, setEstado] = useState<'inicio' | Accion>('inicio')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<Accion | null>(null)

  const cambiar = async (a: Accion) => {
    setBusy(a); setError(null)
    try {
      const r = await fetch(`/api/correo/baja?t=${encodeURIComponent(token)}${a !== 'baja' ? `&accion=${a}` : ''}${resumen ? '&que=resumen' : ''}`, { method: 'POST' })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) setError(d.error ?? 'No se pudo guardar'); else setEstado(a)
    } catch { setError('Sin conexión. Intenta de nuevo.') }
    setBusy(null)
  }

  const titulo = estado === 'baja' ? (resumen ? 'Listo, ya no te enviaremos el resumen' : 'Listo, ya no te enviaremos novedades')
    : estado === 'mensual' ? 'Listo: te llegará una vez al mes'
    : resumen ? 'Te volverá a llegar el resumen cada semana' : 'Te volverán a llegar las novedades'
  return (
    <main className="min-h-dvh bg-suave flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl border border-linea bg-tarjeta p-6 text-center shadow-sm">
        <p className="text-xs font-bold tracking-wide text-texto-fuerte">El Comerciante <span className="text-marca-texto-suave">Digital</span></p>
        {estado === 'inicio' ? <>
          <h1 className="mt-4 text-lg font-semibold text-texto-fuerte">{resumen ? '¿Mucho correo?' : '¿Dejar de recibir novedades por correo?'}</h1>
          <p className="mt-2 text-sm text-texto-suave">
            {resumen ? 'Puedes recibir el resumen una vez al mes (el primer sábado, con el mes completo) o dejar de recibirlo. '
              : ''}Los avisos de tu cuenta (vencimiento y pagos) te siguen llegando.
          </p>
          {resumen && (
            <button onClick={() => cambiar('mensual')} disabled={!!busy || !token}
              className="mt-5 w-full rounded-lg bg-marca-solido-apagado px-4 py-2.5 text-sm font-semibold text-sobre-marca-medio hover:bg-marca-solido-suave disabled:opacity-50">
              {busy === 'mensual' ? 'Guardando…' : 'Mejor una vez al mes'}
            </button>
          )}
          <button onClick={() => cambiar('baja')} disabled={!!busy || !token}
            className={resumen ? 'mt-2 w-full rounded-lg border border-linea-control px-4 py-2.5 text-sm font-medium text-texto-medio hover:bg-suave disabled:opacity-50'
              : 'mt-5 w-full rounded-lg bg-principal px-4 py-2.5 text-sm font-medium text-sobre-principal hover:bg-principal-fuerte disabled:opacity-50'}>
            {busy === 'baja' ? 'Guardando…' : resumen ? 'Dejar de recibirlo' : 'Darme de baja'}
          </button>
        </> : <>
          <p className="mt-4 text-4xl" aria-hidden>✅</p>
          <h1 className="mt-2 text-lg font-semibold text-texto-fuerte">{titulo}</h1>
          <p className="mt-2 text-sm text-texto-suave">Puedes cambiarlo cuando quieras desde Mi cuenta → Mis datos.</p>
          {estado !== 'alta' && (
            <button onClick={() => cambiar('alta')} disabled={!!busy} className="mt-4 text-sm text-texto-medio underline disabled:opacity-50">
              {resumen ? 'Fue sin querer: seguir recibiéndolo cada semana' : 'Fue sin querer: volver a recibirlas'}
            </button>
          )}
        </>}
        {!token && <p className="mt-3 text-sm text-problema-texto">Este enlace está incompleto. Puedes cambiarlo desde Mi cuenta.</p>}
        {error && <p role="alert" className="mt-3 text-sm text-problema-texto">{error}</p>}
      </div>
    </main>
  )
}
