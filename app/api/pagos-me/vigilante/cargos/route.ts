import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { autenticarVigilante } from '@/lib/pagosME'
import { requestConnection } from '@/lib/requestConnection'

const n = z.number().finite().nullish()
const Fila = z.object({
  tipo: z.enum(['charge', 'overweight']),
  guia: z.string().max(60).nullish(),
  orden: z.string().max(40).nullish(),
  publicacion: z.string().max(30).nullish(),
  titulo: z.string().max(300).nullish(),
  carrier: z.string().max(60).nullish(),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
  peso_orden: n, peso_final: n, monto: n, venta_usd: n,
  umbral: z.string().max(60).nullish(),
  unidades: z.number().int().nullish(),
})
const Body = z.object({
  cuenta: z.string().trim().min(1).max(80),
  periodo: z.string().regex(/^\d{4}-\d{2}$/),
  seller_id: z.number().int().nullish(),
  completo: z.boolean(),            // se leyeron todas las páginas de los dos tipos
  totales: z.object({ envios: z.number().int().nullish(), cargos: n, especiales: n, total: n }),
  filas: z.array(Fila).max(20000),
})

/**
 * POST /api/pagos-me/vigilante/cargos (extensión 1.4.2, 04-12-2026) → los Cargos del portal de MercadoEnvíos de un mes
 * (vendedor/cargos-especiales), guía por guía, como los muestra ML. Reportes → Cobros de envíos ME los muestra y los
 * compara con Despachos. Una lectura completa reemplaza lo de esa cuenta y ese mes; a medias no toca lo anterior.
 */
export async function POST(req: NextRequest) {
  const a = await autenticarVigilante(req)
  if ('error' in a) return a.error
  try {
    const b = Body.parse(await req.json())
    if (!b.completo) {
      console.warn('[cargos ME] lectura a medias, no se guarda:', b.cuenta, b.periodo, b.filas.length, 'filas')
      return NextResponse.json({ ok: true, guardadas: 0, motivo: 'incompleta' })
    }
    const db = await requestConnection(a.db)
    await db.query('BEGIN')
    await db.query(`DELETE FROM me_cargos WHERE cuenta = $1 AND periodo = $2`, [b.cuenta, b.periodo])
    if (b.filas.length) {
      await db.query(
        `INSERT INTO me_cargos (cuenta, seller_id, periodo, tipo, guia, orden, publicacion, titulo, carrier, fecha,
                                peso_orden, peso_final, monto, umbral, venta_usd, unidades)
         SELECT $1, $2, $3, x.tipo, x.guia, x.orden, x.publicacion, x.titulo, x.carrier, x.fecha::date,
                x.peso_orden, x.peso_final, x.monto, x.umbral, x.venta_usd, x.unidades
         FROM jsonb_to_recordset($4::jsonb) AS x(tipo text, guia text, orden text, publicacion text, titulo text,
              carrier text, fecha text, peso_orden numeric, peso_final numeric, monto numeric, umbral text,
              venta_usd numeric, unidades int)`,
        [b.cuenta, b.seller_id ?? null, b.periodo, JSON.stringify(b.filas)])
    }
    await db.query(
      `INSERT INTO me_cargos_totales (cuenta, periodo, seller_id, envios, cargos, especiales, total, leido_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
       ON CONFLICT (empresa_id, cuenta, periodo) DO UPDATE SET seller_id = EXCLUDED.seller_id, envios = EXCLUDED.envios,
         cargos = EXCLUDED.cargos, especiales = EXCLUDED.especiales, total = EXCLUDED.total, leido_at = NOW()`,
      [b.cuenta, b.periodo, b.seller_id ?? null, b.totales.envios ?? null, b.totales.cargos ?? null,
       b.totales.especiales ?? null, b.totales.total ?? null])
    await db.query('COMMIT')
    console.log('[cargos ME]', b.cuenta, b.periodo, b.filas.length, 'filas · total', b.totales.total)
    return NextResponse.json({ ok: true, guardadas: b.filas.length })
  } catch (err) {
    if (err instanceof z.ZodError) {
      console.warn('[cargos ME] datos rechazados:', err.issues[0]?.path.join('.'), err.issues[0]?.message)
      return NextResponse.json({ error: err.issues[0]?.message }, { status: 400 })
    }
    return apiError(err)
  }
}
