import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { apiError } from '@/lib/apiError'
import { forbidden, unauthorized } from '@/lib/session'
import { ORGANIZACION_PLATAFORMA } from '@/lib/empresa'
import { ErrorPruebaAutom, activarPruebaAutomatizaciones } from '@/lib/pruebaAutomatizaciones'

// POST /api/mi-plan/prueba-automatizaciones (07-12-2026, mig. 213) → el admin de una cuenta en Esencial activa la prueba
// de Automatizaciones hasta el vencimiento de su plan (desde el aviso de vencimiento). Prende los módulos al instante
// (la sesión relee los módulos en cada request). Reglas en lib/pruebaAutomatizaciones.ts.
export async function POST() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizacionId) return unauthorized()
  if (session.user.role !== 'admin' || session.user.organizacionId === ORGANIZACION_PLATAFORMA) return forbidden()
  if (session.user.verComo || session.user.soporte) return NextResponse.json({ error: 'Estás viendo como otra persona: la prueba la activa el cliente.' }, { status: 403 })
  try {
    const r = await activarPruebaAutomatizaciones(session.user.organizacionId, Number(session.user.id))
    return NextResponse.json({ ok: true, hasta: r.hasta })
  } catch (err) {
    if (err instanceof ErrorPruebaAutom) return NextResponse.json({ error: err.message }, { status: 400 })
    return apiError(err)
  }
}
