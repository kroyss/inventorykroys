import { NextResponse } from 'next/server'
import { apiError } from '@/lib/apiError'
import { conectarVenta, sesionPagosME } from '@/lib/pagosME'

// POST /api/pagos-me/[id]/a-despachos → «Volver a Despachos» (02-12, plan ZOOM/TEALCA del dueño): un pago con guía
// cuya guía quedó fuera de Despachos (se descartó su lote) vuelve al lote pendiente sin tener que «Volver a sin
// verificar» y verificar otra vez. Mismo camino que al verificar (conectarVenta → guiaALote): ZOOM, TEALCA y otra agencia.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^\d+$/.test(id)) return NextResponse.json({ error: 'ID inválido' }, { status: 400 })
  const s = await sesionPagosME()
  if ('error' in s) return s.error
  try {
    const { rows: [p] } = await s.db.query(`SELECT venta, guia_path FROM me_pagos WHERE id = $1`, [id])
    if (!p) return NextResponse.json({ error: 'Pago no encontrado' }, { status: 404 })
    if (!p.guia_path) return NextResponse.json({ error: 'Este pago todavía no tiene guía' }, { status: 409 })
    const c = await conectarVenta(s.db, p.venta, s.userId, s.desdeML)
    if (!('venta' in c) || !c.venta) {
      return NextResponse.json({ error: 'La venta todavía no está registrada en Ventas: regístrala y la guía entra sola a Despachos' }, { status: 409 })
    }
    if (c.guia === 'retiro') return NextResponse.json({ error: 'Es un retiro en tienda: no va a Despachos' }, { status: 409 })
    return NextResponse.json({ ok: true, guia: c.guia })
  } catch (err) {
    return apiError(err)
  }
}
