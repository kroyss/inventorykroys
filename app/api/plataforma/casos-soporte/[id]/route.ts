import { NextResponse } from 'next/server'
import { apiError } from '@/lib/apiError'
import { dbGlobal } from '@/lib/db'
import { soloDueno } from '@/lib/plataforma'
import { responderCaso, MAX_ADJUNTOS, MAX_MB, TIPOS_ADJUNTO, type Adjunto } from '@/lib/soporte'

// POST /api/plataforma/casos-soporte/[id] { texto } o multipart (texto, archivos[]) → responder al cliente (le llega en
// la burbuja y por Telegram). 16-12: el dueño también adjunta imágenes o PDF, con los mismos límites que el cliente.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { session, error } = await soloDueno()
  if (error) return error
  const { id } = await params
  try {
    let texto = ''
    const adjuntos: Adjunto[] = []
    if ((req.headers.get('content-type') ?? '').includes('multipart/form-data')) {
      const f = await req.formData()
      texto = String(f.get('texto') ?? '').trim().slice(0, 4000)
      const archivos = f.getAll('archivos').filter((x): x is File => typeof x !== 'string' && x.size > 0)
      if (archivos.length > MAX_ADJUNTOS) return NextResponse.json({ error: `Máximo ${MAX_ADJUNTOS} archivos` }, { status: 400 })
      for (const a of archivos) {
        if (!TIPOS_ADJUNTO[a.type]) return NextResponse.json({ error: `«${a.name}»: solo imágenes (PNG, JPG, WEBP) o PDF` }, { status: 400 })
        if (a.size > MAX_MB * 1024 * 1024) return NextResponse.json({ error: `«${a.name}» pesa más de ${MAX_MB} MB` }, { status: 400 })
        adjuntos.push({ nombre: a.name || 'captura', tipo: a.type, datos: Buffer.from(await a.arrayBuffer()) })
      }
    } else {
      const b = await req.json().catch(() => null) as { texto?: string } | null
      texto = (b?.texto ?? '').trim().slice(0, 4000)
    }
    if (!texto && !adjuntos.length) return NextResponse.json({ error: 'Escribe la respuesta o adjunta un archivo' }, { status: 400 })
    await responderCaso(Number(id), texto, Number(session.user.id), adjuntos)
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof Error && err.message === 'Caso no encontrado') return NextResponse.json({ error: err.message }, { status: 404 })
    return apiError(err)
  }
}

// PUT /api/plataforma/casos-soporte/[id] { estado: 'resuelto' | 'abierto' }
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { error } = await soloDueno()
  if (error) return error
  const { id } = await params
  const b = await req.json().catch(() => null) as { estado?: string } | null
  if (b?.estado !== 'resuelto' && b?.estado !== 'abierto') return NextResponse.json({ error: 'Estado inválido' }, { status: 400 })
  try {
    await dbGlobal().query(`UPDATE soporte_casos SET estado = $2, updated_at = NOW() WHERE id = $1`, [Number(id), b.estado])
    return NextResponse.json({ ok: true })
  } catch (err) {
    return apiError(err)
  }
}
