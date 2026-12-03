import { NextResponse } from 'next/server'
import { apiError } from '@/lib/apiError'
import { soloDueno } from '@/lib/plataforma'
import { basicoATodos, resumenBasico } from '@/lib/inventarioBasico'

// Plataforma → Ofertas → Inventario Básico (03-12): cuántos clientes lo tienen y prenderlo a todos de una vez.
//   GET  → ResumenBasico
//   POST → lo prende a los que faltan (también a los que tienen el Completo: queda en espera). Devuelve a quiénes.
export async function GET() {
  const { error } = await soloDueno()
  if (error) return error
  try { return NextResponse.json(await resumenBasico()) } catch (err) { return apiError(err) }
}

export async function POST() {
  const { error, session } = await soloDueno()
  if (error) return error
  try {
    const hechos = await basicoATodos(Number(session!.user.id))
    console.log('[inventario basico] prendido a todos:', hechos.length, hechos.join(', '))
    return NextResponse.json({ ok: true, hechos })
  } catch (err) { return apiError(err) }
}
