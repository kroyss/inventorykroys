import { NextRequest, NextResponse } from 'next/server'
import { dbGlobal } from '@/lib/db'
import { urlSistema } from '@/lib/telegram'

// Enlace «Confirmar mi correo» (mig. 219): público, sin sesión (el token del correo identifica a la persona).
// Marca el correo como confirmado y lleva a /correo/confirmado (ok=1, o ok=0 si el enlace no sirve).
export async function GET(req: NextRequest) {
  const t = req.nextUrl.searchParams.get('t') ?? ''
  let ok = false
  if (t.length >= 16 && t.length <= 64) {
    try {
      const { rowCount } = await dbGlobal().query(
        `UPDATE users SET email_confirmado_at = COALESCE(email_confirmado_at, NOW())
         WHERE correo_token = $1 AND NULLIF(email, '') IS NOT NULL`, [t])
      ok = (rowCount ?? 0) > 0
      if (!ok) console.warn('[CORREO] confirmar: enlace que no corresponde a nadie')
    } catch (e) {
      console.error('[CORREO] confirmar', e instanceof Error ? e.message : e)
    }
  }
  return NextResponse.redirect(urlSistema(`/correo/confirmado?ok=${ok ? 1 : 0}`), 303)
}
