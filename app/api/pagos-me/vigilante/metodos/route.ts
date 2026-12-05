import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { autenticarVigilante } from '@/lib/pagosME'

const Body = z.object({
  cuenta: z.string().trim().min(1).max(80),
  items: z.array(z.object({
    venta: z.string().regex(/^\d{10,20}$/),
    metodo: z.string().max(60).nullish(),
    carrier: z.string().max(40).nullish(),
    encontrado: z.boolean(),
  })).max(100),
})

/**
 * POST /api/pagos-me/vigilante/metodos (extensión 1.4.3, 04-12-2026) → el método de envío de ventas viejas que Pagos ME
 * nunca leyó (el latido manda la lista en `metodos`). Reportes → Cobros de envíos ME saca las de «Cobro a destino».
 * Una venta que el portal no tiene queda con encontrado = false y no se vuelve a pedir (migración 209).
 */
export async function POST(req: NextRequest) {
  const a = await autenticarVigilante(req)
  if ('error' in a) return a.error
  try {
    const b = Body.parse(await req.json())
    if (!b.items.length) return NextResponse.json({ ok: true, guardadas: 0 })
    await a.db.query(
      `INSERT INTO me_metodos (venta, cuenta, metodo, carrier, encontrado, consultado_at)
       SELECT x.venta, $1, x.metodo, x.carrier, x.encontrado, NOW()
       FROM jsonb_to_recordset($2::jsonb) AS x(venta text, metodo text, carrier text, encontrado boolean)
       ON CONFLICT (empresa_id, venta) DO UPDATE SET cuenta = EXCLUDED.cuenta, metodo = EXCLUDED.metodo,
         carrier = EXCLUDED.carrier, encontrado = EXCLUDED.encontrado, consultado_at = NOW()`,
      [b.cuenta, JSON.stringify(b.items.map(i => ({ ...i, metodo: i.metodo ?? null, carrier: i.carrier ?? null })))])
    const destino = b.items.filter(i => i.metodo === 'Cobro a destino').length
    const noEstan = b.items.filter(i => !i.encontrado).length
    console.log('[metodos ME]', b.cuenta, b.items.length, 'ventas ·', destino, 'cobro a destino ·', noEstan, 'no están en el portal')
    return NextResponse.json({ ok: true, guardadas: b.items.length })
  } catch (err) {
    if (err instanceof z.ZodError) {
      console.warn('[metodos ME] datos rechazados:', err.issues[0]?.path.join('.'), err.issues[0]?.message)
      return NextResponse.json({ error: err.issues[0]?.message }, { status: 400 })
    }
    return apiError(err)
  }
}
