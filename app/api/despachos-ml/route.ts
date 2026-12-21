import { NextResponse } from 'next/server'
import { apiError } from '@/lib/apiError'
import { sesionDespachosML } from '@/lib/despachosMLSesion'
import { listar, sincronizar } from '@/lib/despachosML'

// [CO] GET /api/despachos-ml → lee de ML los envíos nuevos y los pendientes, y devuelve lo que hay por despachar
// (Flex y drop-off) con el producto interno, más las últimas tandas. `errores`: lo que ML no respondió (se muestra).
export async function GET() {
  const s = await sesionDespachosML()
  if ('error' in s) return s.error
  try {
    const errores = await sincronizar(s.db)
    return NextResponse.json({ ...(await listar(s.db)), errores })
  } catch (err) {
    return apiError(err)
  }
}
