import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { sesionMiIA } from '@/lib/miIASesion'
import { iaConfigurada } from '@/lib/ia'
import { contarPrueba, ERROR_TOPE_SUGERIR, puedeProbar } from '@/lib/miIAPruebasTope'
import { EsquemaMiIA } from '@/lib/miIAEsquema'
import { MI_IA_KEY, datoDeContacto, leerMiIA } from '@/lib/miIA'
import { unirCorrecciones } from '@/lib/miIAPruebas'
import { pasarPoliticas } from '@/lib/miIAPoliticas'

// "Pasar mis Políticas a Mi IA" (08-11, lib/miIAPoliticas.ts).
// POST → propuesta (no guarda). PUT { miIA } → guarda Mi IA y deja las Políticas vacías (todo vive en Mi IA).
export async function POST() {
  const s = await sesionMiIA()
  if ('error' in s) return s.error
  if (!iaConfigurada()) return NextResponse.json({ error: 'La IA no está configurada' }, { status: 503 })
  try {
    // 12-11 (el dueño): hasta 3 por día.
    if (!(await puedeProbar(s.db, s.session.user, 'politicas'))) return NextResponse.json({ error: ERROR_TOPE_SUGERIR }, { status: 429 })
    const r = await pasarPoliticas(s.db, s.session.user.id)
    await contarPrueba(s.db, s.session.user, 'politicas')
    return NextResponse.json(r)
  } catch (err) { return apiError(err) }
}

const Cuerpo = z.object({ miIA: EsquemaMiIA, correccionesBase: z.string().nullable().optional() })

export async function PUT(req: NextRequest) {
  const s = await sesionMiIA()
  if ('error' in s) return s.error
  const p = Cuerpo.safeParse(await req.json().catch(() => null))
  if (!p.success) return NextResponse.json({ error: p.error.message }, { status: 400 })
  const p0 = p.data.miIA
  for (const [campo, v] of [['La oferta fija', p0.oferta?.texto], ['El saludo', p0.tono?.saludo], ['La despedida', p0.tono?.despedida]] as const) {
    if (datoDeContacto(v)) return NextResponse.json({ error: `${campo} tiene un teléfono, correo o link: MercadoLibre borra o sanciona esas respuestas.` }, { status: 400 })
  }
  try {
    // 02-12: no pisar las correcciones aprendidas después de cargar el formulario (lib/miIAPruebas.ts).
    const { rows: [ant] } = await s.db.query(`SELECT value FROM app_settings WHERE key = $1`, [MI_IA_KEY])
    const c = unirCorrecciones(p0, leerMiIA(ant?.value), p.data.correccionesBase)
    const guardar = `INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2, NOW())
                     ON CONFLICT (empresa_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`
    await s.db.query('BEGIN')
    await s.db.query(guardar, [MI_IA_KEY, JSON.stringify({ ...c, actualizado: new Date().toISOString() })])
    await s.db.query(guardar, ['preguntas_politicas', ''])
    await s.db.query('COMMIT')
    return NextResponse.json({ ok: true })
  } catch (err) {
    await s.db.query('ROLLBACK').catch(() => {})
    return apiError(err)
  }
}
