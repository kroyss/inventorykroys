import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { registrarError } from '@/lib/errores'
import { normalizarRuta } from '@/lib/uso'

// POST /api/errores (21-12-2026, mig. 233) → errores del NAVEGADOR (pantalla en blanco, fallo de script, promesa sin
// atrapar). Los manda components/layout/RegistroErrores.tsx con sendBeacon. Siempre 204: es medición y nunca frena nada.
// Solo con sesión (así se sabe la empresa) y con tope por usuario para que un bucle de errores no llene nada.
const Cuerpo = z.object({ m: z.string().max(400), s: z.string().max(2000).optional(), p: z.string().max(200).default('/') })
const ritmo = new Map<number, { desde: number; n: number }>()

export async function POST(req: NextRequest) {
  const nada = new NextResponse(null, { status: 204 })
  try {
    const u = (await getServerSession(authOptions))?.user
    if (!u?.id) return nada
    const uid = Number(u.id)
    const ahora = Date.now()
    const r = ritmo.get(uid)
    if (!r || ahora - r.desde > 60_000) ritmo.set(uid, { desde: ahora, n: 1 })
    else if (++r.n > 15) return nada
    if (ritmo.size > 5_000) ritmo.clear()
    const c = Cuerpo.safeParse(JSON.parse(await req.text()))
    if (!c.success) return nada
    registrarError({ origen: 'navegador', ruta: normalizarRuta(c.data.p, '') ?? c.data.p.split('?')[0], mensaje: c.data.m, stack: c.data.s ?? null, empresaId: u.empresaId ?? null })
  } catch { /* medición: nunca rompe nada */ }
  return nada
}
