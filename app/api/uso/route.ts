import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { anotarUso, anotarClics, normalizarRuta, accionValida } from '@/lib/uso'

// POST /api/uso (06-12-2026, mig. 211) → Quién usa qué: la pantalla que abrió (RegistroUso.tsx) o un momento clave
// (lib/usoCliente.ts). Siempre 204: el navegador no espera ni muestra nada. «Ver como» y soporte no cuentan.
const Cuerpo = z.union([
  z.object({ t: z.literal('vista'), p: z.string().max(200), q: z.string().max(300).default('') }),
  z.object({ t: z.literal('accion'), k: z.string().max(60) }),
  // Gestor de eventos (mig. 232): lote de clics [ruta, botón, veces] juntado en el navegador.
  // Catálogo vivo: botones que se MOSTRARON en la pantalla [ruta, botón] (una vez por pantalla y día por navegador).
  z.object({ t: z.literal('catalogo'), c: z.array(z.tuple([z.string().max(200), z.string().max(80)])).max(80) }),
  z.object({ t: z.literal('clics'), c: z.array(z.tuple([z.string().max(200), z.string().max(80), z.number()])).max(40) }),
])

export async function POST(req: NextRequest) {
  const nada = new NextResponse(null, { status: 204 })
  const session = await getServerSession(authOptions)
  const u = session?.user
  if (!u?.id || !u.empresaId || u.verComo || u.soporte) return nada
  let json: unknown
  try { json = JSON.parse(await req.text()) } catch { return nada }
  const r = Cuerpo.safeParse(json)
  if (!r.success) return nada
  const d = r.data
  if (d.t === 'catalogo') {
    await anotarClics(u.empresaId, Number(u.id), d.c.map(([p, e]) => [p, e, 1] as [string, string, number]), 'boton')
  } else if (d.t === 'clics') {
    await anotarClics(u.empresaId, Number(u.id), d.c)
  } else if (d.t === 'vista') {
    const clave = normalizarRuta(d.p, d.q)
    if (clave) await anotarUso(u.empresaId, Number(u.id), 'vista', clave)
  } else if (accionValida(d.k)) {
    await anotarUso(u.empresaId, Number(u.id), 'accion', d.k)
  }
  return nada
}
