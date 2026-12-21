import { NextResponse } from 'next/server'
import { registrarError } from '@/lib/errores'

/**
 * Red de seguridad para errores INESPERADOS (500) de los API routes.
 *
 * Antes el catch devolvía `String(err)` al cliente pero no dejaba rastro en el
 * servidor. Ahora cada 500 se registra en consola (visible en
 * `docker logs inventory_next`) con un id de referencia corto, y al cliente se
 * le devuelve un mensaje limpio con ese mismo `ref`. Así, si un usuario reporta
 * "me salió error (ref ab12cd)", se localiza el stack exacto en los logs.
 *
 * Los errores de validación (Zod) y de negocio se devuelven ANTES con su propio
 * status y mensaje; esto solo cubre lo que cae al catch.
 */
export function apiError(err: unknown) {
  const ref = Math.random().toString(36).slice(2, 8)
  console.error(`[API ERROR ${ref}]`, err instanceof Error ? (err.stack ?? err.message) : err)
  void registrarDelRequest(err)
  return NextResponse.json(
    { error: `Error interno del servidor (ref ${ref})`, ref },
    { status: 500 },
  )
}

/** Centro de control (mig. 233): guarda el error con la pantalla desde la que se pidió (Referer) y la empresa de la sesión.
 *  Todo en segundo plano y con imports dinámicos (evita ciclos con lib/auth); si algo falla, solo se pierde la medición. */
async function registrarDelRequest(err: unknown) {
  let ruta: string | null = null
  let empresaId: number | null = null
  try {
    const { headers } = await import('next/headers')
    const h = await headers()
    const r = h.get('referer')
    if (r) ruta = new URL(r).pathname
    const { getServerSession } = await import('next-auth')
    const { authOptions } = await import('@/lib/auth')
    const s = await getServerSession(authOptions)
    empresaId = s?.user?.empresaId ?? null
  } catch { /* sin contexto de request (cron, tarea de fondo) */ }
  registrarError({ origen: 'servidor', ruta, mensaje: err instanceof Error ? err.message : String(err), stack: err instanceof Error ? err.stack : null, empresaId })
}
