import { NextRequest, NextResponse } from 'next/server'
import { apiError } from '@/lib/apiError'
import { getSessionDb, unauthorized } from '@/lib/session'
import { despachosForbidden, impresionEtiqueta } from '@/lib/despachos'
import { puede } from '@/lib/permisos'
import { FORMATOS_RETIRO, etiquetasRetiro, listaApartadosLocales, listaRetiros, marcarImpresos, type FormatoRetiro } from '@/lib/retiros'
import { llevaInventario } from '@/lib/modulos'

/** GET ?packs=a,b&formato=8|6|termica → PDF con la etiqueta de cada retiro por retirar y las marca impresas.
 *  8 o 6 por hoja A4, o térmica de 100 × 75 mm. Sin packs: todas las que faltan imprimir. */
export async function GET(req: NextRequest) {
  const { session, db } = await getSessionDb()
  if (!session || !db) return unauthorized()
  const denied = despachosForbidden(session)
  if (denied) return denied
  if (!puede(session.user, 'ver_despachos') && !puede(session.user, 'ver_mensajes')) {
    return NextResponse.json({ error: 'No tienes permiso para esto (lo da un administrador en Usuarios)' }, { status: 403 })
  }
  try {
    const pedidos = (req.nextUrl.searchParams.get('packs') ?? '').split(',').map(x => x.trim()).filter(x => /^(\d{6,20}|LOCAL-\d{1,12})$/.test(x))
    const todas = [...await listaRetiros(db), ...(llevaInventario(session.user) ? await listaApartadosLocales(db) : [])]
    const filas = pedidos.length ? todas.filter(f => pedidos.includes(f.pack)) : todas.filter(f => !f.impreso)
    if (!filas.length) return NextResponse.json({ error: 'No hay etiquetas de retiro para imprimir' }, { status: 404 })
    const f = req.nextUrl.searchParams.get('formato') as FormatoRetiro | null
    const formato: FormatoRetiro = f && FORMATOS_RETIRO.includes(f) ? f : '8'
    const pdf = await etiquetasRetiro(filas, formato, await impresionEtiqueta(db))
    await marcarImpresos(db, filas.map(f => f.pack))
    return new NextResponse(pdf as unknown as BodyInit, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="retiros-${filas.length}.pdf"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (err) {
    return apiError(err)
  }
}
