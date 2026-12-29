import { NextRequest, NextResponse } from 'next/server'
import { conEmpresa } from '@/lib/db'
import { esDemo } from '@/lib/demo'
import { tieneModulo } from '@/lib/modulos'
import { sesionChatsSinBase } from '@/lib/preguntasSesion'
import { apiError } from '@/lib/apiError'
import { bajarAdjunto, SinAdjunto, ubicarAdjunto } from '@/lib/chatsAdjuntos'

// GET /api/chats/adjunto/<mensaje>?i=0 → la foto, el audio, el video o el archivo de un mensaje (lib/chatsAdjuntos.ts).
// La conexión de la base se devuelve ANTES de bajar el archivo (conEmpresa, no la del request).
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const s = await sesionChatsSinBase()
  if ('error' in s) return s.error
  const id = Number((await params).id), i = Number(req.nextUrl.searchParams.get('i') ?? 0)
  if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(i) || i < 0) return NextResponse.json({ error: 'Pedido inválido' }, { status: 400 })
  try {
    const u = s.session.user
    const a = await bajarAdjunto(await conEmpresa(u.empresaId, u.country, async db =>
      ubicarAdjunto(db, id, i, tieneModulo(u, 'marketplace_fb') && !(await esDemo(db)))))
    const cab: Record<string, string> = {
      'Content-Type': a.tipo, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=3600', 'Accept-Ranges': 'bytes',
      'Content-Disposition': `${a.visible ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(a.nombre)}`,
      'Content-Security-Policy': "default-src 'none'; sandbox",
    }
    // El iPhone pide audios y videos por partes.
    const r = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range') ?? '')
    const total = a.datos.length
    if (r && Number(r[1]) < total) {
      const de = Number(r[1]), a2 = r[2] ? Math.min(Number(r[2]), total - 1) : total - 1
      if (a2 >= de) return new NextResponse(new Uint8Array(a.datos.subarray(de, a2 + 1)), { status: 206, headers: { ...cab, 'Content-Range': `bytes ${de}-${a2}/${total}` } })
    }
    return new NextResponse(new Uint8Array(a.datos), { headers: cab })
  } catch (err) {
    if (err instanceof SinAdjunto) return NextResponse.json({ error: err.message }, { status: 404 })
    return apiError(err)
  }
}
