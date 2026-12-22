import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { apiError } from '@/lib/apiError'
import { unauthorized } from '@/lib/session'
import { dbGlobal } from '@/lib/db'
import { puede } from '@/lib/permisos'
import { currentDate } from '@/lib/tz'
import { avisosDeCuenta } from '@/lib/avisosCuenta'

/** GET /api/cuenta-avisos → lo que tiene pendiente su cuenta (franja, tarjeta del Inicio y campana). Se pide por /api/comun. */
export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user) return unauthorized()
  try {
    const u = session.user
    return NextResponse.json({ avisos: await avisosDeCuenta({ userId: parseInt(u.id, 10), organizacionId: u.organizacionId, esAdmin: u.role === 'admin',
      empresaId: u.empresaId, country: u.country, puedeReconectar: puede(u, 'ml_cuentas') }) })
  } catch (err) {
    return apiError(err)
  }
}

const Cerrar = z.object({ id: z.enum(['vence', 'radar_pro', 'conectar', 'creditos', 'inventario-vence']) })

/** POST { id } → cierra la tarjeta del Inicio por hoy, en todos los equipos de esta persona (mig. 240). */
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return unauthorized()
  try {
    const p = Cerrar.safeParse(await req.json().catch(() => null))
    if (!p.success) return NextResponse.json({ error: 'Aviso no reconocido' }, { status: 400 })
    await dbGlobal().query(`UPDATE users SET avisos_cerrados = avisos_cerrados || jsonb_build_object($2::text, $3::text) WHERE id = $1`,
      [parseInt(session.user.id, 10), p.data.id, currentDate()])
    return NextResponse.json({ ok: true })
  } catch (err) {
    return apiError(err)
  }
}
