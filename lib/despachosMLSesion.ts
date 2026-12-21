// [CO] Sesión de Despachos ML (mig. 231): empresa de Colombia + módulo despachos_ml + permiso «Despachos (Flex y drop-off)».
// Venezuela nunca entra: allá Despachos es otra pantalla (lib/despachos.ts).
import { NextResponse } from 'next/server'
import { getSessionDb } from '@/lib/session'
import { tieneModulo } from '@/lib/modulos'
import { puede } from '@/lib/permisos'

export async function sesionDespachosML() {
  const { session, db } = await getSessionDb()
  if (!session || !db) return { error: NextResponse.json({ error: 'No autorizado' }, { status: 401 }) } as const
  const u = session.user
  if (u.country !== 'CO' || !tieneModulo(u, 'despachos_ml') || !puede(u, 'ver_despachos_ml')) {
    return { error: NextResponse.json({ error: 'Despachos ML es para empresas de Colombia con el módulo prendido' }, { status: 403 }) } as const
  }
  return { session, db } as const
}
