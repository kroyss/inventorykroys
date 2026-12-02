import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { getSessionDb, unauthorized } from '@/lib/session'
import { despachosForbidden } from '@/lib/despachos'
import { llevaInventario, ventasDesdeML } from '@/lib/modulos'
import { puede } from '@/lib/permisos'
import { cerrarRetiro, deshacerNoRetiro, ErrorRetiro, estadoRetiro, listaApartadosLocales, listaRetiros, marcarRetiro, quitarRetiro } from '@/lib/retiros'

/**
 * Retiro personal (01-12, mig 203; lib/retiros.ts).
 *   GET  ?pack=N → estado de esa venta (cabecera de Mensajes) · GET sin pack → las por retirar (Despachos → Retiros)
 *   POST { pack, accion: marcar | quitar | entregado | no_retiro | deshacer }
 * VE con Despachos + ver Mensajes, Despachos o Ventas.
 */
async function sesion() {
  const { session, db } = await getSessionDb()
  if (!session || !db) return { error: unauthorized() } as const
  const denied = despachosForbidden(session)
  if (denied) return { error: denied } as const
  if (!puede(session.user, 'ver_mensajes') && !puede(session.user, 'ver_despachos') && !puede(session.user, 'ver_ventas')) {
    return { error: NextResponse.json({ error: 'No tienes permiso para esto (lo da un administrador en Usuarios)' }, { status: 403 }) } as const
  }
  return { session, db } as const
}

const PACK = /^\d{6,20}$/

export async function GET(req: NextRequest) {
  const s = await sesion()
  if ('error' in s) return s.error
  try {
    const pack = req.nextUrl.searchParams.get('pack')
    if (pack !== null) {
      if (!PACK.test(pack)) return NextResponse.json({ error: 'Venta inválida' }, { status: 400 })
      return NextResponse.json(await estadoRetiro(s.db, pack))
    }
    // Fase 2 (mig 204): con Inventario, también las ventas LOCAL apartadas.
    const [ml, locales] = await Promise.all([
      listaRetiros(s.db), llevaInventario(s.session.user) ? listaApartadosLocales(s.db) : Promise.resolve([])])
    return NextResponse.json({ retiros: [...ml, ...locales] })
  } catch (err) {
    return apiError(err)
  }
}

const Schema = z.object({
  pack: z.string().regex(PACK, 'Venta inválida'),
  accion: z.enum(['marcar', 'quitar', 'entregado', 'no_retiro', 'deshacer']),
})

export async function POST(req: NextRequest) {
  const s = await sesion()
  if ('error' in s) return s.error
  try {
    const b = Schema.parse(await req.json())
    const userId = parseInt(s.session.user.id, 10)
    const estado = b.accion === 'marcar' ? await marcarRetiro(s.db, b.pack, userId)
      : b.accion === 'quitar' ? await quitarRetiro(s.db, b.pack, userId)
      // 02-12: deshacer un «No retiró» marcado por error.
      : b.accion === 'deshacer' ? await deshacerNoRetiro(s.db, b.pack, userId, ventasDesdeML(s.session.user))
      : await cerrarRetiro(s.db, b.pack, b.accion, userId, llevaInventario(s.session.user))
    return NextResponse.json({ ok: true, ...estado })
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.issues[0]?.message ?? 'Datos inválidos' }, { status: 400 })
    if (err instanceof ErrorRetiro) return NextResponse.json({ error: err.message }, { status: 400 })
    return apiError(err)
  }
}
