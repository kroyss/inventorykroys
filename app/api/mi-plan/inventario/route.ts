import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { apiError } from '@/lib/apiError'
import { forbidden, unauthorized } from '@/lib/session'
import { ORGANIZACION_PLATAFORMA } from '@/lib/empresa'
import { ErrorPrueba, activarPruebaInventario, hastaSiActiva, infoInventario, puedeActivar } from '@/lib/pruebaInventario'
import { ventasOrganizacion, escalonSugerido } from '@/lib/cobros'
import { CUENTAS_INCLUIDAS, montoPlan } from '@/lib/planes'

// POST /api/mi-plan/inventario (21-11-2026, mig. 193) → el admin de la organización activa su prueba de Inventario de
// 15 días (solo si en Plataforma le prendieron «Ofrecer Inventario»; una sola vez). Prende el módulo al instante (la
// sesión relee los módulos en cada request).
// 30-11: también las cuentas EN PRUEBA en sus últimos 7 a 2 días (vence el mismo día que su prueba). La respuesta trae
// `destino`: en prueba, «Importar desde ML».
// GET → para la ventana de la cuenta en prueba: hasta cuándo iría y cuánto es Completo (y Automatizaciones) por mes en
// su escalón, con su descuento de Fundador si lo tiene. Se pide al abrir la ventana (no en cada pantalla).
export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizacionId) return unauthorized()
  if (session.user.role !== 'admin') return forbidden()
  try {
    const org = session.user.organizacionId
    const i = await infoInventario(org)
    if (!i || !puedeActivar(i)) return NextResponse.json({ disponible: false })
    const { vMes, cuentas } = await ventasOrganizacion(org)
    const esc = escalonSugerido(vMes)
    const extra = Math.max(0, cuentas - CUENTAS_INCLUIDAS)
    return NextResponse.json({
      disponible: true, hasta: hastaSiActiva(i),
      completo: montoPlan('completo', esc, 'mensual', i.fundador, extra).total,
      automatizaciones: montoPlan('automatizaciones', esc, 'mensual', i.fundador, extra).total,
    }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    return apiError(err)
  }
}

export async function POST() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizacionId) return unauthorized()
  if (session.user.role !== 'admin' || session.user.organizacionId === ORGANIZACION_PLATAFORMA) return forbidden()
  if (session.user.verComo || session.user.soporte) return NextResponse.json({ error: 'Estás viendo como otra persona: la prueba la activa el cliente.' }, { status: 403 })
  try {
    const r = await activarPruebaInventario(session.user.organizacionId, Number(session.user.id))
    return NextResponse.json({ ok: true, hasta: r.hasta, destino: r.destino })
  } catch (err) {
    if (err instanceof ErrorPrueba) return NextResponse.json({ error: err.message }, { status: 400 })
    return apiError(err)
  }
}
