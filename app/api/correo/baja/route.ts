import { NextRequest, NextResponse } from 'next/server'
import { dbGlobal } from '@/lib/db'

// Baja por correo (mig. 219-220): pública, sin sesión (el token del correo identifica a la persona).
//   POST ?t=TOKEN                       → baja de las novedades (así lo manda Gmail/Outlook con «Cancelar suscripción», RFC 8058)
//   POST ?t=TOKEN&accion=alta           → vuelve a recibirlas (botón de la página /correo/baja)
//   &que=resumen                        → el resumen (mig. 220): sin accion = no recibirlo · accion=mensual · accion=alta (semanal)
// Solo apaga boletines/resumen: los avisos de la cuenta (vencimiento, pagos) siguen llegando.
export async function POST(req: NextRequest) {
  const t = req.nextUrl.searchParams.get('t') ?? ''
  const accion = req.nextUrl.searchParams.get('accion')
  const resumen = req.nextUrl.searchParams.get('que') === 'resumen'
  if (t.length < 16 || t.length > 64) return NextResponse.json({ error: 'Enlace no válido' }, { status: 400 })
  try {
    const { rows: [u] } = resumen
      ? await dbGlobal().query(`UPDATE users SET resumen_frecuencia = $2 WHERE correo_token = $1 RETURNING id`,
          [t, accion === 'alta' ? 'semanal' : accion === 'mensual' ? 'mensual' : 'no'])
      : await dbGlobal().query(`UPDATE users SET correo_novedades = $2 WHERE correo_token = $1 RETURNING id`, [t, accion === 'alta'])
    if (!u) return NextResponse.json({ error: 'Este enlace ya no sirve. Puedes cambiarlo desde Mi cuenta.' }, { status: 404 })
    console.log(`[CORREO] ${resumen ? `resumen → ${accion ?? 'no'}` : `${accion === 'alta' ? 'alta' : 'baja'} de novedades`}: usuario ${u.id}`)
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[CORREO] baja', e instanceof Error ? e.message : e)
    return NextResponse.json({ error: 'No se pudo guardar. Intenta de nuevo en un momento.' }, { status: 500 })
  }
}
