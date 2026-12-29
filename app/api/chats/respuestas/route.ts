import { NextResponse } from 'next/server'
import { z } from 'zod'
import { sesionChats } from '@/lib/preguntasSesion'
import { puede } from '@/lib/permisos'
import { apiError } from '@/lib/apiError'

// Respuestas rápidas de Redes (29-12): textos propios de la empresa, aparte de los de MercadoLibre (allá hay reglas de ML).
// GET → todas las que usan Redes · PUT { respuestas } → la lista completa (permiso «Configurar automatizaciones»).
const CLAVE = 'redes_respuestas'
const Lista = z.object({ respuestas: z.array(z.object({
  id: z.string().min(1).max(40), titulo: z.string().trim().min(1).max(40), texto: z.string().trim().min(1).max(2000),
}).strict()).max(60) }).strict()

export async function GET() {
  const s = await sesionChats()
  if ('error' in s) return s.error
  try {
    const { rows: [r] } = await s.db.query(`SELECT value FROM app_settings WHERE key = $1`, [CLAVE])
    let respuestas: unknown = []
    try { respuestas = r?.value ? JSON.parse(r.value) : [] } catch (err) { console.error('[redes respuestas] guardadas ilegibles', err) }
    return NextResponse.json({ respuestas, editable: puede(s.session.user, 'automatizaciones_config') })
  } catch (err) { return apiError(err) }
}

export async function PUT(req: Request) {
  const s = await sesionChats()
  if ('error' in s) return s.error
  if (!puede(s.session.user, 'automatizaciones_config')) {
    return NextResponse.json({ error: 'Para cambiar las respuestas rápidas hace falta el permiso «Configurar automatizaciones» (Usuarios → Permisos)' }, { status: 403 })
  }
  const p = Lista.safeParse(await req.json().catch(() => null))
  if (!p.success) return NextResponse.json({ error: 'Revisa la respuesta: nombre de hasta 40 letras y texto de hasta 2.000 (máximo 60 respuestas)' }, { status: 400 })
  try {
    await s.db.query(`INSERT INTO app_settings (key, value) VALUES ($1, $2) ON CONFLICT (empresa_id, key) DO UPDATE SET value = EXCLUDED.value`,
      [CLAVE, JSON.stringify(p.data.respuestas)])
    return NextResponse.json({ ok: true })
  } catch (err) { return apiError(err) }
}
