import { NextResponse } from 'next/server'
import { apiError } from '@/lib/apiError'
import { sesionPreguntas } from '@/lib/preguntasSesion'
import { mensajesSemana } from '@/lib/resumenAtencion'

// GET /api/automatizaciones/semana-mensajes (05-12, el dueño): la línea chica de la tarjeta Mensajes del Inicio de
// Automatizaciones («7 días: N respondidas · típico X»), como la de Preguntas. Se pide después de dibujar el Inicio.
export async function GET() {
  const s = await sesionPreguntas('ver_mensajes')
  if ('error' in s) return s.error
  try {
    return NextResponse.json(await mensajesSemana(s.db, 7))
  } catch (err) { return apiError(err) }
}
