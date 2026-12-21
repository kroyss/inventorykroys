import { NextRequest, NextResponse } from 'next/server'
import { readFile } from 'fs/promises'
import { apiError } from '@/lib/apiError'
import { sesionDespachosML } from '@/lib/despachosMLSesion'

// [CO] GET /api/despachos-ml/tandas/:id → el PDF de la tanda, tal cual se guardó (para imprimir o reimprimir).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const s = await sesionDespachosML()
  if ('error' in s) return s.error
  const { id } = await params
  if (!/^\d+$/.test(id)) return NextResponse.json({ error: 'Tanda inválida' }, { status: 400 })
  try {
    const { rows: [t] } = await s.db.query(`SELECT pdf_path, created_at FROM despachos_ml_tandas WHERE id = $1`, [id])
    if (!t?.pdf_path) return NextResponse.json({ error: 'Tanda no encontrada' }, { status: 404 })
    const data = await readFile(t.pdf_path).catch(() => null)
    if (!data) return NextResponse.json({ error: 'El PDF de esta tanda ya no está guardado: vuelve a bajar las etiquetas' }, { status: 404 })
    return new NextResponse(new Uint8Array(data), { headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="etiquetas-flex-tanda-${id}.pdf"`,
      'Cache-Control': 'no-store',
    } })
  } catch (err) {
    return apiError(err)
  }
}
