import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { sesionMarketplace } from '@/lib/preguntasSesion'
import { apiError } from '@/lib/apiError'
import { MAX_DESC_FB, MAX_FOTOS_FB, MAX_TITULO_FB } from '@/lib/marketplaceFB'

const urlFoto = z.string().url().max(500).regex(/^https:\/\//)
const urlFB = z.string().trim().max(500).regex(/^https:\/\/([a-z0-9-]+\.)?facebook\.com\//i, 'El enlace tiene que ser de facebook.com')

const Cambios = z.object({
  // Editar el borrador (antes de publicarlo)
  titulo: z.string().trim().min(1).max(MAX_TITULO_FB).optional(),
  precio: z.number().positive().max(1e10).optional(),
  descripcion: z.string().max(MAX_DESC_FB).optional(),
  fotos: z.array(urlFoto).max(MAX_FOTOS_FB).optional(),
  // Pasos: abierto (la extensión llenó el formulario) · publicado (la persona lo confirma) · quitado · borrador (volver)
  accion: z.enum(['abierto', 'publicado', 'quitado', 'borrador']).optional(),
  fb_url: urlFB.or(z.literal('')).optional(),
  llenado: z.object({
    ok: z.array(z.string().max(40)).max(10),
    fallo: z.array(z.string().max(200)).max(10),
    fotos: z.number().int().min(0).max(MAX_FOTOS_FB),
    fotosFallidas: z.number().int().min(0).max(MAX_FOTOS_FB),
    version: z.string().max(20).nullable(),
  }).optional(),
}).strict()

// PUT /api/marketplace/[id] → editar el borrador o cambiar de paso (mig. 221, lib/marketplaceFB.ts).
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const s = await sesionMarketplace()
  if ('error' in s) return s.error
  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'No válido' }, { status: 400 })
  const parsed = Cambios.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 })
  const c = parsed.data
  try {
    const { rows: [f] } = await s.db.query(`SELECT estado FROM fb_marketplace WHERE id = $1`, [id])
    if (!f) return NextResponse.json({ error: 'Ya no está (¿la borró otra persona?)' }, { status: 404 })
    const editaTexto = c.titulo !== undefined || c.precio !== undefined || c.descripcion !== undefined || c.fotos !== undefined
    if (editaTexto && f.estado === 'publicado') {
      return NextResponse.json({ error: 'Ya está publicada en Facebook: los cambios hazlos allá (o márcala como quitada y vuelve a llevarla)' }, { status: 409 })
    }
    const sets: string[] = ['updated_at = NOW()']
    const vals: unknown[] = [id]
    const poner = (sql: string, v: unknown) => { vals.push(v); sets.push(sql.replace('?', `$${vals.length}`)) }
    if (c.titulo !== undefined) poner('titulo = ?', c.titulo)
    if (c.precio !== undefined) poner('precio = ?', c.precio)
    if (c.descripcion !== undefined) poner('descripcion = ?', c.descripcion)
    if (c.fotos !== undefined) poner('fotos = ?::jsonb', JSON.stringify(c.fotos))
    if (c.fb_url !== undefined) poner('fb_url = ?', c.fb_url || null)
    if (c.llenado) poner('llenado = ?::jsonb', JSON.stringify({ ...c.llenado, at: new Date().toISOString() }))
    if (c.accion === 'abierto') { sets.push(`estado = CASE WHEN estado = 'publicado' THEN estado ELSE 'abierto' END`, 'abierto_at = NOW()') }
    if (c.accion === 'publicado') sets.push(`estado = 'publicado'`, 'publicado_at = NOW()', 'quitado_at = NULL')
    if (c.accion === 'quitado') sets.push(`estado = 'quitado'`, 'quitado_at = NOW()')
    if (c.accion === 'borrador') sets.push(`estado = 'borrador'`, 'publicado_at = NULL', 'quitado_at = NULL')
    await s.db.query(`UPDATE fb_marketplace SET ${sets.join(', ')} WHERE id = $1`, vals)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return apiError(err)
  }
}

// DELETE → borra el registro del sistema (no toca nada en Facebook: si estaba publicada, se quita allá a mano).
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const s = await sesionMarketplace()
  if ('error' in s) return s.error
  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'No válido' }, { status: 400 })
  try {
    const { rowCount } = await s.db.query(`DELETE FROM fb_marketplace WHERE id = $1`, [id])
    if (!rowCount) return NextResponse.json({ error: 'Ya no está' }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return apiError(err)
  }
}
