import { NextRequest, NextResponse } from 'next/server'
import { apiError } from '@/lib/apiError'
import { sesionPreguntas } from '@/lib/preguntasSesion'
import { avisoVendedor, consultarZoom, guardarRastreo, linkZoom, textoComprador, textoEspera } from '@/lib/rastreoZoom'

/**
 * GET /api/mensajes/[pack]/rastreo [VE] — atajo «#guia» / «📦 Rastreo» de Mensajes (16-12, mig. 227).
 * Busca la guía impresa en Despachos de esa venta (o de cualquier venta del carrito) y, si es ZOOM, consulta a ZOOM
 * en vivo y arma el texto para el comprador. El texto se PRECARGA en la caja: el vendedor lo revisa y lo envía él.
 * TEALCA (sin acceso a su rastreo todavía): solo el número de guía, sin estado.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ pack: string }> }) {
  const s = await sesionPreguntas('ver_mensajes')
  if ('error' in s) return s.error
  const { pack } = await params
  if (!/^\d{6,20}$/.test(pack)) return NextResponse.json({ error: 'Conversación inválida' }, { status: 400 })
  try {
    const { rows: [e] } = await s.db.query(
      `SELECT e.id, e.venta, e.carrier, e.guia, e.guia_final
       FROM despacho_etiquetas e JOIN despacho_lotes l ON l.id = e.lote_id
       WHERE e.impresa AND e.guia IS NOT NULL AND l.status = 'GENERADO' AND e.apartado IS DISTINCT FROM 'cancelado'
         AND e.carrier IN ('ZOOM', 'TEALCA')
         AND (e.venta = $1 OR e.venta IN (SELECT o.id::text FROM ml_ordenes o WHERE o.pack_id = $1::bigint))
       ORDER BY l.generated_at DESC, e.id DESC LIMIT 1`, [pack])
    if (!e) {
      return NextResponse.json({ encontrada: false,
        aviso: 'Esta venta no tiene guía ZOOM ni TEALCA impresa en Despachos. Si se envió por otra vía, escribe la guía a mano.' })
    }
    if (e.carrier === 'TEALCA') {
      const guia = e.guia_final || e.guia
      return NextResponse.json({ encontrada: true, carrier: 'TEALCA', guia,
        texto: e.guia_final ? `Tu paquete va por TEALCA 🚚 Guía ${guia}. Puedes seguirlo en tealca.com con ese número.` : null,
        aviso: e.guia_final
          ? 'De TEALCA todavía no podemos leer el estado (esperamos su acceso): revisa en tealca.com antes de enviar.'
          : 'Esta guía TEALCA aún no tiene su número final (se completa en Despachos → Guías TEALCA).' })
    }
    let r
    try {
      r = await consultarZoom(e.guia)
    } catch (err) {
      console.error('[rastreo zoom] mensajes', e.guia, err instanceof Error ? err.message : err)
      return NextResponse.json({ encontrada: true, carrier: 'ZOOM', guia: e.guia, grupo: null, texto: null, link: linkZoom(e.guia),
        aviso: 'ZOOM no respondió en este momento. Prueba de nuevo en un rato o revisa el link.' })
    }
    await guardarRastreo(s.db, e.id, r).catch(err => console.error('[rastreo zoom] guardar', err instanceof Error ? err.message : err))
    // Si ZOOM tiene otra venta en la guía, que el vendedor lo sepa (no se le manda nada raro al comprador).
    const otraVenta = r.referencia && r.referencia !== e.venta && r.referencia !== pack
    return NextResponse.json({
      encontrada: true, carrier: 'ZOOM', guia: e.guia, grupo: r.grupo, estado: r.estado, oficina: r.oficina,
      movido_at: r.movidoAt, link: linkZoom(e.guia),
      texto: textoComprador(r),
      texto_espera: r.grupo === 'espera' ? textoEspera(r) : null,
      aviso: [avisoVendedor(r), otraVenta ? `Ojo: en ZOOM esta guía figura con la venta ${r.referencia}.` : null].filter(Boolean).join(' ') || null,
    })
  } catch (err) {
    return apiError(err)
  }
}
