'use client'
import { useEffect } from 'react'
import { enviarError } from '@/lib/usoCliente'

// Centro de control · Errores del navegador (21-12-2026, mig. 233): captura los errores de script y las promesas sin
// atrapar y los manda UNA vez cada uno (máx. 5 por pantalla abierta) en segundo plano. No dibuja nada ni cambia el
// comportamiento. Se ignora lo que no es un fallo del sistema: extensiones del navegador, "Script error." de otros
// orígenes, el ResizeObserver y las caídas de red (el usuario sin conexión).
const MAX = 5
const RUIDO = /ResizeObserver loop|^Script error|Failed to fetch|Load failed|NetworkError|AbortError|The operation was aborted|chrome-extension|moz-extension|safari-extension|Non-Error promise rejection/i

export default function RegistroErrores() {
  useEffect(() => {
    const vistos = new Set<string>()
    const mandar = (mensaje: string, stack?: string) => {
      if (vistos.size >= MAX || !mensaje || RUIDO.test(mensaje) || (stack && RUIDO.test(stack.split('\n')[1] ?? ''))) return
      const k = mensaje.replace(/\d+/g, '#')
      if (vistos.has(k)) return
      vistos.add(k)
      enviarError(mensaje, stack)
    }
    const alError = (e: ErrorEvent) => {
      if (e.filename && !e.filename.startsWith(window.location.origin)) return   // script de otro sitio o extensión
      mandar(e.message || String(e.error), e.error instanceof Error ? e.error.stack : undefined)
    }
    const alRechazo = (e: PromiseRejectionEvent) => {
      const r = e.reason
      mandar(r instanceof Error ? r.message : typeof r === 'string' ? r : 'Promesa rechazada', r instanceof Error ? r.stack : undefined)
    }
    window.addEventListener('error', alError)
    window.addEventListener('unhandledrejection', alRechazo)
    return () => { window.removeEventListener('error', alError); window.removeEventListener('unhandledrejection', alRechazo) }
  }, [])
  return null
}
