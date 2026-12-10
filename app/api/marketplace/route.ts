import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { sesionMarketplace } from '@/lib/preguntasSesion'
import { apiError } from '@/lib/apiError'
import { ErrorML } from '@/lib/ml'
import { buscarCandidatas, crearBorrador, listarFB, type Candidata, type FilaFB } from '@/lib/marketplaceFB'

export type MarketplaceRespuesta = { filas: FilaFB[] }

// Publicaciones → Marketplace (mig. 221, lib/marketplaceFB.ts).
// GET            → lo que está (o estuvo) en Marketplace, con el estado de ML para el aviso de agotada.
// GET ?buscar=   → publicaciones activas de ML con stock que todavía no se llevaron (para elegir).
export async function GET(req: NextRequest) {
  const s = await sesionMarketplace()
  if ('error' in s) return s.error
  try {
    const buscar = req.nextUrl.searchParams.get('buscar')
    if (buscar != null) {
      const candidatas: Candidata[] = await buscarCandidatas(s.db, buscar.slice(0, 80))
      return NextResponse.json({ candidatas })
    }
    return NextResponse.json({ filas: await listarFB(s.db) } satisfies MarketplaceRespuesta)
  } catch (err) {
    return apiError(err)
  }
}

const Nuevo = z.object({ item_id: z.string().regex(/^M[A-Z]{2}\d{6,15}$/) }).strict()

// POST { item_id } → arma el borrador desde la publicación de ML (lee ML en ese momento).
export async function POST(req: NextRequest) {
  const s = await sesionMarketplace()
  if ('error' in s) return s.error
  const parsed = Nuevo.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 })
  try {
    const r = await crearBorrador(s.db, parsed.data.item_id, Number(s.session.user.id) || null)
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 404 })
    return NextResponse.json(r)
  } catch (err) {
    if (err instanceof ErrorML) return NextResponse.json({ error: `MercadoLibre no respondió: ${err.message}` }, { status: 502 })
    return apiError(err)
  }
}
