import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { autenticarVigilante, bancoReceptor, conectarVenta, guardarArchivoME, MAX_ARCHIVO } from '@/lib/pagosME'

const txt = (n: number) => z.string().trim().max(n).nullish().transform(v => v || null)
const num = z.number().finite().nullish().transform(v => v ?? null)

const Body = z.object({
  cuenta: txt(80),
  orden_me: txt(60),   // 1.4.1: id de la orden en el portal (en un paquete puede no ser el número de venta)
  orden: z.object({
    venta: z.string().regex(/^\d{6,20}$/),
    estado_me: txt(30), fecha_orden: txt(40),
    total_orden: num, total_orden_usd: num,
    metodo_pago: txt(40), banco_emisor: txt(80), banco_receptor: txt(80),
    referencia: txt(60), fecha_pago: txt(40), monto_pagado: num,
    envio_metodo: txt(60), envio_opcion: txt(60), carrier: txt(30), guia: txt(40),
    // 1.3.7: campos con «bank» del pago (ruta → nombre). El receptor se elige aquí si el portal no lo dio donde se buscaba.
    bancos: z.array(z.object({ ruta: z.string().max(120), valor: z.string().max(80) })).max(20).nullish(),
  }),
  guia_b64: z.string().max(MAX_ARCHIVO * 1.4).nullish(),
  comprobante_b64: z.string().max(MAX_ARCHIVO * 1.4).nullish(),
  comprobante_ext: z.enum(['jpeg', 'jpg', 'png', 'webp', 'pdf']).nullish(),
})

/** POST /api/pagos-me/vigilante/orden → guarda (o completa) una orden con su guía y su comprobante. */
export async function POST(req: NextRequest) {
  const a = await autenticarVigilante(req)
  if ('error' in a) return a.error
  try {
    const b = Body.parse(await req.json())
    const o = b.orden
    const receptor = o.banco_receptor ?? bancoReceptor(o.bancos ?? [])
    const guia = b.guia_b64 ? Buffer.from(b.guia_b64, 'base64') : null
    const comp = b.comprobante_b64 ? Buffer.from(b.comprobante_b64, 'base64') : null
    if (guia && guia.subarray(0, 5).toString('latin1') !== '%PDF-') {
      return NextResponse.json({ error: 'La guía no es un PDF' }, { status: 400 })
    }
    const guiaPath = guia ? await guardarArchivoME(guia, 'pdf') : null
    const compPath = comp ? await guardarArchivoME(comp, b.comprobante_ext ?? 'jpeg') : null
    // La verificación nunca se pisa: lo que trae el portal solo actualiza los datos y completa archivos.
    await a.db.query(
      `INSERT INTO me_pagos (venta, cuenta, estado_me, fecha_orden, total_orden, total_orden_usd, metodo_pago,
                             banco_emisor, banco_receptor, referencia, fecha_pago, monto_pagado, envio_metodo,
                             envio_opcion, carrier, guia, guia_path, comprobante_path, bancos_me)
       VALUES ($1,$2,$3,$4::timestamptz,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::jsonb)
       ON CONFLICT (empresa_id, venta) DO UPDATE SET
         cuenta = EXCLUDED.cuenta, estado_me = EXCLUDED.estado_me, fecha_orden = EXCLUDED.fecha_orden,
         total_orden = EXCLUDED.total_orden, total_orden_usd = EXCLUDED.total_orden_usd,
         metodo_pago = EXCLUDED.metodo_pago, banco_emisor = EXCLUDED.banco_emisor,
         banco_receptor = EXCLUDED.banco_receptor, referencia = EXCLUDED.referencia,
         fecha_pago = EXCLUDED.fecha_pago, monto_pagado = EXCLUDED.monto_pagado,
         envio_metodo = EXCLUDED.envio_metodo, envio_opcion = EXCLUDED.envio_opcion,
         carrier = EXCLUDED.carrier, guia = EXCLUDED.guia,
         guia_path = COALESCE(EXCLUDED.guia_path, me_pagos.guia_path),
         comprobante_path = COALESCE(EXCLUDED.comprobante_path, me_pagos.comprobante_path),
         bancos_me = COALESCE(EXCLUDED.bancos_me, me_pagos.bancos_me),
         actualizado_at = NOW()
       -- 29-11 (mig 200): un pedido «Otra agencia» creado desde Mensajes no lo pisa el portal.
       WHERE me_pagos.origen <> 'agencia'`,
      [o.venta, b.cuenta ?? a.perfil, o.estado_me, o.fecha_orden, o.total_orden, o.total_orden_usd, o.metodo_pago,
       o.banco_emisor, receptor, o.referencia, o.fecha_pago, o.monto_pagado, o.envio_metodo,
       o.envio_opcion, o.carrier, o.guia, guiaPath, compPath, o.bancos?.length ? JSON.stringify(o.bancos) : null])
    // 20-11 (mig. 191): ya guardada, sale del seguimiento de pendientes (si quedó a medias, sigue por me_pagos).
    await a.db.query(`DELETE FROM me_seguimiento WHERE orden IN ($1, COALESCE($2, '')) OR venta = $1`, [o.venta, b.orden_me ?? null])

    // Completada en MercadoEnvíos y todavía sin imprimir aquí (28-10): se despachó por otro lado (Mercasist, guía
    // impresa a mano en el portal…). Se destilda con una nota para que no se imprima ni se reporte dos veces; al
    // generar no pasa al lote siguiente. Las ya impresas aquí no se tocan.
    // 29-11: si la venta es un pedido «Otra agencia» (no pasa por MercadoEnvíos), el portal no la marca despachada.
    const { rows: [deAgencia] } = o.estado_me === 'completed'
      ? await a.db.query(`SELECT 1 FROM me_pagos WHERE venta = $1 AND origen = 'agencia'`, [o.venta]) : { rows: [] }
    if (o.estado_me === 'completed' && !deAgencia) {
      await a.db.query(
        `UPDATE despacho_etiquetas e SET incluida = FALSE, nota_at = NOW(),
                nota_despacho = CONCAT_WS(' · ', NULLIF(e.nota_despacho, ''), 'Despachada por otro lado (completada en MercadoEnvíos)')
         FROM despacho_lotes l
         WHERE l.id = e.lote_id AND l.status = 'PENDIENTE' AND e.venta = $1 AND e.incluida AND NOT e.impresa AND e.apartado IS NULL`,
        [o.venta])
      // Sin inventario: queda "Despachada por fuera" (mig 120; fuera_por NULL = la marcó el sistema), sale de Por
      // confirmar y de "Por verificar". No si se imprimió aquí, ni si está marcada "No se concretó". Se deshace a mano.
      if (a.desdeML) {
        await a.db.query(
          `UPDATE ml_ordenes o SET fuera_at = NOW(), fuera_por = NULL
           WHERE (o.id::text = $1 OR o.pack_id::text = $1) AND o.fuera_at IS NULL AND o.no_concretada_at IS NULL
             AND NOT EXISTS (SELECT 1 FROM despacho_etiquetas e WHERE e.venta IN (o.id::text, o.pack_id::text) AND e.impresa
                             AND NOT (e.carrier = 'AGENCIA' AND e.apartado IS NOT DISTINCT FROM 'cancelado'))`,
          [o.venta])
      }
    }

    // Con las ventas de MercadoLibre (sin inventario, 2026-10-15): no hay venta que registrar, la guía
    // entra sola al lote pendiente de Despachos (el pago se verifica igual en Pagos ME antes de imprimir).
    // Salvo completada en MercadoEnvíos = ya despachada (28-10: al conectar, la extensión trae 7 días y un
    // cliente que cierra sus órdenes en el portal recibió 280 guías viejas en Despachos). El pago se guarda igual.
    if (a.desdeML) {
      if (o.estado_me !== 'completed') await conectarVenta(a.db, o.venta, null, true)
      return NextResponse.json({ ok: true })
    }

    // Venta ya registrada (2026-10-11): la que se verificó a mano en Ventas deja el pago VÁLIDO (si nadie
    // lo marcó antes), y su guía entra sola al lote pendiente de Despachos si todavía no está.
    const { rows: [s] } = await a.db.query(
      `SELECT id, status, COALESCE(payment_verified_by, created_by) AS usuario, payment_verified_by, payment_verified_at
       FROM sales WHERE ml_order_number = $1 ORDER BY id DESC LIMIT 1`, [o.venta])
    if (s) {
      if (!['BORRADOR', 'REABIERTA'].includes(s.status)) {
        await a.db.query(
          `UPDATE me_pagos SET verificacion = 'valido', verificado_por = $2, verificado_at = COALESCE($3, NOW()),
                  nota = COALESCE(nota, 'Verificado en Ventas'), actualizado_at = NOW()
           WHERE venta = $1 AND verificacion = 'pendiente'`, [o.venta, s.payment_verified_by, s.payment_verified_at])
      }
      if (s.usuario) await conectarVenta(a.db, o.venta, s.usuario)
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.issues[0]?.message }, { status: 400 })
    return apiError(err)
  }
}
