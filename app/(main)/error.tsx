'use client'
import { useEffect } from 'react'
import { enviarError } from '@/lib/usoCliente'

// Centro de control (mig. 233): si una pantalla falla al dibujarse, en vez de la página de error genérica se avisa con
// calma, se puede reintentar y el fallo queda anotado (Plataforma → Centro de control → Errores). Solo cambia el caso que antes
// terminaba en pantalla rota.
export default function ErrorDePantalla({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { enviarError(error.message || 'Error al dibujar la pantalla', error.stack) }, [error])
  return (
    <div className="mx-auto max-w-md space-y-3 px-4 py-16 text-center">
      <h1 className="text-lg font-semibold text-texto-fuerte">Algo falló al abrir esta pantalla</h1>
      <p className="text-sm text-texto-suave">Ya quedó anotado. Intenta de nuevo; si sigue igual, recarga la página.</p>
      <div className="flex justify-center gap-2">
        <button type="button" onClick={reset} className="btn-primary">Reintentar</button>
        <button type="button" onClick={() => window.location.reload()} className="btn-secondary">Recargar</button>
      </div>
      {error.digest && <p className="text-xs text-texto-apagado">Ref {error.digest}</p>}
    </div>
  )
}
