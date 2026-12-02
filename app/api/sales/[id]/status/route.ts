import { NextRequest, NextResponse } from 'next/server'
import { tablasEnvioGlobales } from '@/lib/tablasEnvioGlobal'
import { SQL_RETIRO_EN_TIENDA } from '@/lib/pagosMEComun'
import { apiError } from '@/lib/apiError'
import { z } from 'zod'
import { getSessionDb, unauthorized } from '@/lib/session'
import { tieneModulo } from '@/lib/modulos'
import { requestConnection } from '@/lib/requestConnection'
import { localCostFactor } from '@/lib/localCost'
import { parseShippingTable, shippingCostVE } from '@/lib/mlShipping'
import { conectarVenta } from '@/lib/pagosME'

const Schema = z.object({
  // 'REABIERTA' action → reverts sale to BORRADOR
  // 'PAGO_VERIFICADO' → verifies payment (LOCAL sales skip to DESCARGADA_LOCAL)
  // 'PROCESADA' → processes sale, deducts inventory (FLEX: espera descarga del Excel)
  // 'DESCARGADA' → CO no-FLEX: procesa y marca descargada en un paso
  status:  z.enum(['PAGO_VERIFICADO', 'PROCESADA', 'REABIERTA', 'DESCARGADA']),
  is_flex: z.boolean().optional(),
})

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const { session, db: pool } = await getSessionDb()
  if (!session || !pool) return unauthorized()
  // Una sola conexión para todo el request: las transacciones son atómicas.
  const db = await requestConnection(pool)

  try {
    const { status: newStatus, is_flex: isFlexBody } = Schema.parse(await req.json())
    const userId = parseInt(session.user.id, 10)
    // Factor para congelar el costo en la moneda de la venta (CO: USD×TRM; VE: USD).
    const costFactor = await localCostFactor(session.user.country)
    // Snapshot del costo unitario de todas las líneas de la venta (se llama al procesar).
    const snapshotCost = () => db.query(
      // Mig 180: si el costo del producto es estimado, la línea queda marcada y se corrige sola al poner el real.
      `UPDATE sale_items si SET unit_cost = ROUND(COALESCE(pp.total_cost, 0) * $1, 2), costo_estimado = p.costo_estimado
       FROM product_pricing pp JOIN products p ON p.id = pp.product_id
       WHERE pp.product_id = si.product_id AND si.sale_id = $2`,
      [costFactor, id]
    )

    // Snapshot de la comisión estimada de ML por línea (ganancia neta en dashboard/reportes).
    // Parámetros editables en Ajustes (app_settings). Misma moneda que la venta (VE USD, CO pesos).
    // Resiliente: si app_settings no existe (migración pendiente), usa defaults y no rompe la venta.
    const mlp: Record<string, number> = {}
    let shipTableRaw: string | null = null
    try {
      const { rows: setRows } = await db.query(`SELECT key, value FROM app_settings`)
      for (const r of setRows) {
        if (r.key === 'ml_shipping_table') shipTableRaw = r.value   // JSON, no numérico
        const v = parseFloat(r.value); if (!isNaN(v)) mlp[r.key] = v
      }
      shipTableRaw = (await tablasEnvioGlobales()).ml_shipping_table ?? shipTableRaw   // 14-11: tabla global
    } catch { /* app_settings ausente → defaults */ }
    const saleIsCO = session.user.country === 'CO'
    const snapshotCommission = async () => {
      if (saleIsCO) {
        await db.query(
          // $1 = comisión% + retención% (precomputado para evitar "unknown + unknown").
          `UPDATE sale_items SET unit_commission = ROUND(
             unit_price * $1::numeric / 100
             + CASE WHEN unit_price >= $2::numeric THEN $3::numeric ELSE $4::numeric END
           , 2) WHERE sale_id = $5`,
          [(mlp.ml_comision ?? 15.5) + (mlp.ml_reten ?? 1.91),
           mlp.ml_umbral_envio ?? 60000, mlp.ml_envio_alto ?? 8000, mlp.ml_envio_bajo ?? 2600, id]
        )
        return
      }
      // VE: el envío depende del mínimo de envío gratis del RANGO DE PESO de cada
      // producto (misma tabla de MercadoEnvíos que limita el descuento), así que se
      // calcula por línea. Sin peso registrado cae al umbral global de Ajustes.
      const table = parseShippingTable(shipTableRaw)
      const { rows: lines } = await db.query(
        `SELECT si.id, si.unit_price::float AS unit_price, p.weight_kg::float AS weight_kg
         FROM sale_items si JOIN products p ON p.id = si.product_id
         WHERE si.sale_id = $1`,
        [id]
      )
      for (const l of lines) {
        const price = Number(l.unit_price) || 0
        const envio = shippingCostVE(price, l.weight_kg, table, mlp.ml_envio ?? 0.65, mlp.ml_umbral ?? 5)
        const commission = Math.round((price * (mlp.ml_comision ?? 12) / 100 + envio) * 100) / 100
        await db.query(`UPDATE sale_items SET unit_commission = $1 WHERE id = $2`, [commission, l.id])
      }
    }

    const { rows: [sale] } = await db.query(
      `SELECT s.id, s.status, s.ml_order_number, s.customer_name, s.notes,
              COALESCE(s.reopen_count, 0) AS reopen_count,
              (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = s.id) AS item_count
       FROM sales s WHERE s.id = $1`,
      [id]
    )
    if (!sale) return NextResponse.json({ error: 'Venta no encontrada' }, { status: 404 })

    // Integridad mínima para AVANZAR (reabrir es una reversión y no la exige):
    // número de orden, cliente y al menos un producto. Atrapa también las ventas
    // viejas que se crearon sin nombre, antes de que el campo fuera obligatorio.
    if (newStatus !== 'REABIERTA') {
      const missing: string[] = []
      if (!String(sale.ml_order_number ?? '').trim()) missing.push('el número de orden')
      if (!String(sale.customer_name   ?? '').trim()) missing.push('el nombre del cliente')
      if (parseInt(sale.item_count, 10) === 0)        missing.push('al menos un producto')
      if (missing.length > 0) {
        return NextResponse.json(
          { error: `No se puede avanzar: falta ${missing.join(', ')}. Editá la venta y completá los datos.` },
          { status: 400 }
        )
      }
    }

    const current     = sale.status as string
    const reopenCount = parseInt(sale.reopen_count, 10)

    await db.query('BEGIN')
    try {
      if (newStatus === 'REABIERTA') {
        // Cannot reopen what is already open/draft
        if (['BORRADOR', 'REABIERTA'].includes(current)) {
          await db.query('ROLLBACK')
          return NextResponse.json(
            { error: 'La venta ya está abierta' },
            { status: 409 }
          )
        }

        // Revert inventory if stock was deducted
        if (['PROCESADA', 'DESCARGADA', 'DESCARGADA_LOCAL'].includes(current)) {
          const { rows: items } = await db.query(
            `SELECT product_id, quantity FROM sale_items WHERE sale_id = $1`,
            [id]
          )
          for (const item of items) {
            await db.query(
              `UPDATE inventory SET quantity = quantity + $1, last_updated = NOW()
               WHERE product_id = $2`,
              [item.quantity, item.product_id]
            )
            await db.query(
              `INSERT INTO inventory_movements
                 (product_id, movement_type, quantity, reference, notes, created_by)
               VALUES ($1, 'IN', $2, $3, $4, $5)`,
              [item.product_id, item.quantity, `Venta reabierta #${id}`,
               'Reversión por reapertura', userId]
            )
          }
        }

        const newCount   = reopenCount + 1
        const reopenTag  = newCount > 1 ? `[REABIERTA x${newCount}]` : '[REABIERTA]'
        const existingNotes = sale.notes || ''
        let updatedNotes: string
        if (!existingNotes) {
          updatedNotes = reopenTag
        } else if (!existingNotes.includes('[REABIERTA')) {
          updatedNotes = `${existingNotes} | ${reopenTag}`
        } else {
          updatedNotes = existingNotes.replace(/\[REABIERTA[^\]]*\]/, reopenTag)
        }

        // 02-12 (QA): una local apartada que ya se entregó, al reabrirla, NO vuelve a «por retirar» en Retiros (el
        // comprador ya se la llevó y «No retiró» borraría una venta real). Reabrir es para corregir: queda borrador sin
        // apartado. (Una apartada siempre está en BORRADOR y no se puede reabrir, así que esto solo toca entregadas.)
        await db.query(
          `UPDATE sales
           SET status='BORRADOR', reopened_at=NOW(), updated_at=NOW(),
               reopen_count=$1, notes=$2, apartado_hasta=NULL
           WHERE id=$3`,
          [newCount, updatedNotes, id]
        )

      } else if (newStatus === 'PAGO_VERIFICADO') {
        if (current !== 'BORRADOR') {
          await db.query('ROLLBACK')
          return NextResponse.json({ error: 'Solo se puede verificar desde BORRADOR' }, { status: 409 })
        }

        // LOCAL orders skip directly to DESCARGADA_LOCAL
        if ((sale.ml_order_number as string).startsWith('LOCAL-')) {
          const { rows: items } = await db.query(
            `SELECT si.product_id, si.quantity, p.name AS product_name
             FROM sale_items si JOIN products p ON p.id = si.product_id
             WHERE si.sale_id = $1`,
            [id]
          )
          // Validate stock first
          for (const item of items) {
            const { rows: [inv] } = await db.query(
              `SELECT quantity FROM inventory WHERE product_id = $1`,
              [item.product_id]
            )
            if (!inv) {
              await db.query('ROLLBACK')
              return NextResponse.json(
                { error: `Producto ${item.product_name} no tiene inventario` },
                { status: 400 }
              )
            }
            if (inv.quantity < item.quantity) {
              await db.query('ROLLBACK')
              return NextResponse.json(
                { error: `Stock insuficiente para '${item.product_name}'. Disponible: ${inv.quantity}, requerido: ${item.quantity}` },
                { status: 400 }
              )
            }
          }
          // Deduct stock
          for (const item of items) {
            await db.query(
              `UPDATE inventory SET quantity = quantity - $1, last_updated = NOW()
               WHERE product_id = $2`,
              [item.quantity, item.product_id]
            )
            await db.query(
              `INSERT INTO inventory_movements
                 (product_id, movement_type, quantity, reference, notes, created_by)
               VALUES ($1, 'OUT', $2, $3, $4, $5)`,
              [item.product_id, -item.quantity, `Venta LOCAL #${id}`,
               'Entrega personal / cobro destino', userId]
            )
          }
          await snapshotCost()
          // Ventas LOCAL: entrega directa / cobro en destino, SIN comisión ni
          // envío de ML → la comisión congelada debe ser 0 (venta neta). No se
          // llama snapshotCommission; se fuerza 0 por si venía de un reproceso.
          await db.query(`UPDATE sale_items SET unit_commission = 0 WHERE sale_id = $1`, [id])
          await db.query(
            `UPDATE sales
             SET status='DESCARGADA_LOCAL',
                 payment_verified_by=$1, payment_verified_at=NOW(),
                 processed_by=$1, processed_at=NOW(), updated_at=NOW()
             WHERE id=$2`,
            [userId, id]
          )
          await db.query('COMMIT')
          return NextResponse.json({ ok: true, skip_to: 'DESCARGADA_LOCAL' })
        }

        await db.query(
          `UPDATE sales
           SET status='PAGO_VERIFICADO', payment_verified_by=$1, payment_verified_at=NOW(), updated_at=NOW()
           WHERE id=$2`,
          [userId, id]
        )
        // Pagos ME: verificar el pago en Ventas (a mano, contra el banco) lo deja Válido también en
        // Pagos ME, por número de venta (o de las órdenes de su paquete). Solo los pendientes: un
        // "inválido" puesto a mano no se pisa. Así Despachos no frena esa guía.
        if (tieneModulo(session.user, 'pagos_me')) {
          await db.query(
            `UPDATE me_pagos SET verificacion = 'valido', verificado_por = $1, verificado_at = NOW(),
                    nota = COALESCE(nota, 'verificado en Ventas')
             WHERE verificacion = 'pendiente'
               AND (venta = $2 OR venta IN (SELECT id::text FROM ml_ordenes WHERE pack_id::text = $2))`,
            [userId, sale.ml_order_number])
        }

      } else if (newStatus === 'PROCESADA') {
        // CO no usa "verificar pago": se procesa directo desde BORRADOR. VE mantiene el paso
        // PAGO_VERIFICADO obligatorio si la empresa tiene "verificar_pagos" (Inventario simple: no).
        const isCO = session.user.country === 'CO'
        const directo = isCO || !tieneModulo(session.user, 'verificar_pagos')
        const allowedFrom = directo ? ['BORRADOR', 'PAGO_VERIFICADO'] : ['PAGO_VERIFICADO']
        if (!allowedFrom.includes(current)) {
          await db.query('ROLLBACK')
          return NextResponse.json(
            { error: directo ? 'Solo se puede procesar desde borrador' : 'Debe verificar el pago primero' },
            { status: 409 }
          )
        }

        const { rows: items } = await db.query(
          `SELECT si.product_id, si.quantity, p.name AS product_name
           FROM sale_items si JOIN products p ON p.id = si.product_id
           WHERE si.sale_id = $1`,
          [id]
        )
        // Validate stock first
        for (const item of items) {
          const { rows: [inv] } = await db.query(
            `SELECT quantity FROM inventory WHERE product_id = $1`,
            [item.product_id]
          )
          if (!inv) {
            await db.query('ROLLBACK')
            return NextResponse.json(
              { error: `Producto ${item.product_name} no tiene inventario registrado` },
              { status: 400 }
            )
          }
          if (inv.quantity < item.quantity) {
            await db.query('ROLLBACK')
            return NextResponse.json(
              { error: `Stock insuficiente para '${item.product_name}'. Disponible: ${inv.quantity}, requerido: ${item.quantity}` },
              { status: 400 }
            )
          }
        }
        // Deduct stock
        for (const item of items) {
          await db.query(
            `UPDATE inventory SET quantity = quantity - $1, last_updated = NOW()
             WHERE product_id = $2`,
            [item.quantity, item.product_id]
          )
          await db.query(
            `INSERT INTO inventory_movements
               (product_id, movement_type, quantity, reference, notes, created_by)
             VALUES ($1, 'OUT', $2, $3, $4, $5)`,
            [item.product_id, -item.quantity, `Venta ML #${id}`,
             'Descuento por venta procesada', userId]
          )
        }
        await snapshotCost()
          await snapshotCommission()
        // Retiro en tienda (2026-10-12): sin guía no pasa por Despachos; pagada y procesada queda cerrada.
        const { rows: [retiro] } = (sale.ml_order_number as string).startsWith('LOCAL-') ? { rows: [] } : await db.query(
          `SELECT 1 FROM me_pagos WHERE venta = $1 AND ${SQL_RETIRO_EN_TIENDA} LIMIT 1`, [sale.ml_order_number])
        // Reabierta con la guía ya impresa (22-10, Drystar 2000019110155834): al procesarla de nuevo la guía no se
        // vuelve a imprimir, así que quedaba para siempre en "Por descargar". Ya salió: queda descargada.
        const { rows: [impresa] } = await db.query(
          `SELECT 1 FROM despacho_etiquetas WHERE venta = $1 AND impresa AND apartado IS DISTINCT FROM 'cancelado' LIMIT 1`, [sale.ml_order_number])
        const guiaYaImpresa = !!impresa
        await db.query(
          `UPDATE sales
           SET status=$4, processed_by=$1, processed_at=NOW(), updated_at=NOW(),
               is_flex = COALESCE($3, is_flex)
           WHERE id=$2`,
          [userId, id, isFlexBody ?? null, retiro || guiaYaImpresa ? 'DESCARGADA' : 'PROCESADA']
        )

      } else if (newStatus === 'DESCARGADA') {
        // CO sin FLEX: procesa y marca descargada en un solo paso (descuenta inventario).
        if (session.user.country !== 'CO') {
          await db.query('ROLLBACK')
          return NextResponse.json({ error: 'Transición no permitida' }, { status: 409 })
        }
        if (!['BORRADOR', 'PAGO_VERIFICADO'].includes(current)) {
          await db.query('ROLLBACK')
          return NextResponse.json({ error: 'Solo se puede descargar desde borrador' }, { status: 409 })
        }
        const { rows: items } = await db.query(
          `SELECT si.product_id, si.quantity, p.name AS product_name
           FROM sale_items si JOIN products p ON p.id = si.product_id
           WHERE si.sale_id = $1`, [id]
        )
        for (const item of items) {
          const { rows: [inv] } = await db.query(`SELECT quantity FROM inventory WHERE product_id = $1`, [item.product_id])
          if (!inv) {
            await db.query('ROLLBACK')
            return NextResponse.json({ error: `Producto ${item.product_name} no tiene inventario` }, { status: 400 })
          }
          if (inv.quantity < item.quantity) {
            await db.query('ROLLBACK')
            return NextResponse.json({ error: `Stock insuficiente para '${item.product_name}'. Disponible: ${inv.quantity}, requerido: ${item.quantity}` }, { status: 400 })
          }
        }
        for (const item of items) {
          await db.query(`UPDATE inventory SET quantity = quantity - $1, last_updated = NOW() WHERE product_id = $2`, [item.quantity, item.product_id])
          await db.query(
            `INSERT INTO inventory_movements (product_id, movement_type, quantity, reference, notes, created_by)
             VALUES ($1, 'OUT', $2, $3, $4, $5)`,
            [item.product_id, -item.quantity, `Venta #${id}`, 'Venta directa (no FLEX)', userId]
          )
        }
        await snapshotCost()
          await snapshotCommission()
        await db.query(
          `UPDATE sales
           SET status='DESCARGADA', is_flex=FALSE, processed_by=$1, processed_at=NOW(), updated_at=NOW()
           WHERE id=$2`,
          [userId, id]
        )
      }

      await db.query('COMMIT')
      // Pagos ME (2026-10-11): verificar o procesar desde aquí también manda la guía traída del portal
      // al lote pendiente de Despachos (antes solo lo hacía el formulario y el "Traer"). Ya confirmado
      // el cambio de estado; si falla, la venta queda igual y la guía entra con el próximo "Traer".
      if (tieneModulo(session.user, 'pagos_me') && ['PAGO_VERIFICADO', 'PROCESADA'].includes(newStatus)
          && !(sale.ml_order_number as string).startsWith('LOCAL-')) {
        await conectarVenta(pool, sale.ml_order_number as string, userId)
          .catch(e => console.error('[pagos-me guia al lote]', sale.ml_order_number, e))
      }
      return NextResponse.json({ ok: true })
    } catch (e) {
      await db.query('ROLLBACK')
      throw e
    }
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.message }, { status: 400 })
    return apiError(err)
  }
}
