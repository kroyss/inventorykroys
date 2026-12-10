import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { sesionMarketplace } from '@/lib/preguntasSesion'
import { apiError } from '@/lib/apiError'
import { hashClave, nuevaClave } from '@/lib/marketplacePC'

const Accion = z.object({ accion: z.enum(['conectar', 'resuelto', 'pausar', 'reanudar', 'revisar', 'desconectar']) }).strict()

// POST { accion } → la PC de Marketplace desde el sistema (sesión):
//  conectar    → clave nueva (la anterior deja de valer); se entrega a la extensión desde esta misma página en la PC.
//  resuelto    → «Ya lo resolví» (verificación / sesión cerrada): la PC sigue.
//  pausar / reanudar · revisar (leer la bandeja ya) · desconectar (borra la clave).
export async function POST(req: NextRequest) {
  const s = await sesionMarketplace()
  if ('error' in s) return s.error
  const p = Accion.safeParse(await req.json().catch(() => null))
  if (!p.success) return NextResponse.json({ error: p.error.message }, { status: 400 })
  try {
    const { accion } = p.data
    if (accion === 'conectar') {
      const clave = nuevaClave()
      await s.db.query(
        `INSERT INTO fb_pc (token_hash, creada_por) VALUES ($1, $2)
         ON CONFLICT (empresa_id) DO UPDATE SET token_hash = EXCLUDED.token_hash, creada_por = EXCLUDED.creada_por,
           creada_at = NOW(), estado = 'nueva', estado_detalle = NULL, estado_at = NOW(), pausada = FALSE, pedido_at = NOW()`,
        [hashClave(clave), Number(s.session.user.id) || null])
      return NextResponse.json({ ok: true, clave })
    }
    const sql = {
      resuelto: `UPDATE fb_pc SET estado = 'ok', estado_detalle = NULL, estado_at = NOW(), pedido_at = NOW()`,
      pausar: `UPDATE fb_pc SET pausada = TRUE`,
      reanudar: `UPDATE fb_pc SET pausada = FALSE, pedido_at = NOW()`,
      revisar: `UPDATE fb_pc SET pedido_at = NOW()`,
      desconectar: `DELETE FROM fb_pc`,
    }[accion]
    const r = await s.db.query(sql)
    if (!r.rowCount) return NextResponse.json({ error: 'No hay una PC de Marketplace conectada' }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return apiError(err)
  }
}
