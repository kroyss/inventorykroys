import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { sesionDespachosML } from '@/lib/despachosMLSesion'
import { bajarTanda } from '@/lib/despachosML'

const Schema = z.object({ envios: z.array(z.string().regex(/^\d{5,20}$/)).min(1).max(60) })

// [CO] POST /api/despachos-ml/bajar { envios } → baja de ML las etiquetas, les agrega producto/cantidad/nota y arma
// la tanda (PDF 4 por hoja). Las que ML no entregó vuelven en `errores` (la tanda sale con las demás).
export async function POST(req: NextRequest) {
  const s = await sesionDespachosML()
  if ('error' in s) return s.error
  try {
    const body = Schema.safeParse(await req.json().catch(() => null))
    if (!body.success) return NextResponse.json({ error: 'Elige al menos un envío (máximo 60 por tanda)' }, { status: 400 })
    const r = await bajarTanda(s.db, body.data.envios, Number(s.session.user.id))
    if (!r.tanda) return NextResponse.json({ error: 'No se pudo bajar ninguna etiqueta', errores: r.errores }, { status: 502 })
    return NextResponse.json(r)
  } catch (err) {
    return apiError(err)
  }
}
