import { NextRequest, NextResponse } from 'next/server'
import { dbGlobal } from '@/lib/db'

// Baja de las novedades por correo (mig. 219): pública, sin sesión (el token del correo identifica a la persona).
//   POST ?t=TOKEN                       → baja (así lo manda Gmail/Outlook con «Cancelar suscripción», RFC 8058)
//   POST ?t=TOKEN&accion=alta           → vuelve a recibirlas (botón de la página /correo/baja)
// Solo apaga los boletines: los avisos de la cuenta (vencimiento, pagos) siguen llegando.
export async function POST(req: NextRequest) {
  const t = req.nextUrl.searchParams.get('t') ?? ''
  const alta = req.nextUrl.searchParams.get('accion') === 'alta'
  if (t.length < 16 || t.length > 64) return NextResponse.json({ error: 'Enlace no válido' }, { status: 400 })
  try {
    const { rows: [u] } = await dbGlobal().query(
      `UPDATE users SET correo_novedades = $2 WHERE correo_token = $1 RETURNING id`, [t, alta])
    if (!u) return NextResponse.json({ error: 'Este enlace ya no sirve. Puedes cambiarlo desde Mi cuenta.' }, { status: 404 })
    console.log(`[CORREO] ${alta ? 'alta' : 'baja'} de novedades: usuario ${u.id}`)
    return NextResponse.json({ ok: true, recibe: alta })
  } catch (e) {
    console.error('[CORREO] baja', e instanceof Error ? e.message : e)
    return NextResponse.json({ error: 'No se pudo guardar. Intenta de nuevo en un momento.' }, { status: 500 })
  }
}
