import { NextRequest, NextResponse } from 'next/server'
import { apiError } from '@/lib/apiError'
import { autenticarPC, REVISAR_CADA_MIN, vencerEnviando } from '@/lib/marketplacePC'

/**
 * POST /api/marketplace/pc/latido (x-fb-clave) → cada 30 s desde el Asistente de Marketplace (0.2+) en la PC de
 * Marketplace. Solo toca este servidor. Responde qué hacer: leer la bandeja (cada ~4 min o «Revisar ahora») y/o
 * enviar UNA respuesta escrita en el sistema (queda «enviando» hasta que la PC confirme).
 */
export async function POST(req: NextRequest) {
  const a = await autenticarPC(req)
  if ('error' in a) return a.error
  try {
    const body = await req.json().catch(() => ({}))
    const version = typeof body?.version === 'string' ? body.version.slice(0, 20) : null
    const { rows: [pc] } = await a.db.query(
      `UPDATE fb_pc SET latido_at = NOW(), version = COALESCE($1, version)
       RETURNING estado, pausada,
         (revisado_at IS NULL OR revisado_at < NOW() - make_interval(mins => $2) OR COALESCE(pedido_at > revisado_at, FALSE)) AS revisar`,
      [version, REVISAR_CADA_MIN])
    if (!pc) return NextResponse.json({ error: 'PC no conectada' }, { status: 401 })
    await vencerEnviando(a.db)
    if (pc.pausada) return NextResponse.json({ pausada: true })
    // Verificación o sesión cerrada: se queda quieta hasta que alguien lo resuelva en la PC y toque «Ya lo resolví».
    if (pc.estado === 'verificacion' || pc.estado === 'sin_sesion') return NextResponse.json({ detenida: true, estado: pc.estado })
    const { rows: [m] } = await a.db.query(
      `UPDATE fb_mensajes SET estado = 'enviando', enviado_at = NOW(), intentos = intentos + 1
       WHERE id = (SELECT m.id FROM fb_mensajes m JOIN fb_chats ch ON ch.id = m.chat_id AND ch.canal = 'marketplace'
                   WHERE m.estado = 'pendiente' AND NOT EXISTS (SELECT 1 FROM fb_mensajes x JOIN fb_chats xc ON xc.id = x.chat_id
                                                                 WHERE x.estado = 'enviando' AND xc.canal = 'marketplace')
                   ORDER BY m.id LIMIT 1 FOR UPDATE OF m SKIP LOCKED)
       RETURNING id, chat_id, texto`)
    let enviar = null
    if (m) {
      const { rows: [c] } = await a.db.query(`SELECT comprador, publicacion FROM fb_chats WHERE id = $1`, [m.chat_id])
      enviar = { id: m.id, comprador: c.comprador, publicacion: c.publicacion, texto: m.texto }
    }
    return NextResponse.json({ revisar: pc.revisar, enviar })
  } catch (err) {
    return apiError(err)
  }
}
