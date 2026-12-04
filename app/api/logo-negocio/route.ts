import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getSessionDb, unauthorized, forbidden } from '@/lib/session'
import { apiError } from '@/lib/apiError'
import { tieneModulo, inventarioFase1 } from '@/lib/modulos'
import { puede } from '@/lib/permisos'
import { LogoSchema, guardarLogo } from '@/lib/logoNegocio'

// PUT { logo: dataURL | null } → el logo del negocio (lib/logoNegocio.ts), compartido por Catálogo PDF y Presupuestos.
// Se guarda apenas se sube o se quita (04-12: antes el del catálogo solo con «Recordar estos datos» y se perdía).
// Quién: el que puede armar el catálogo o los presupuestos.
export async function PUT(req: NextRequest) {
  const { session, db } = await getSessionDb()
  if (!session || !db) return unauthorized()
  const u = session.user
  const catalogo = tieneModulo(u, 'catalogo_pdf') && puede(u, 'ver_productos')
  const presupuestos = tieneModulo(u, 'presupuestos') && puede(u, inventarioFase1(u) ? 'ver_productos' : 'ver_ventas')
  if (!catalogo && !presupuestos) return forbidden()
  const p = z.object({ logo: LogoSchema }).safeParse(await req.json().catch(() => null))
  if (!p.success) return NextResponse.json({ error: p.error.issues[0]?.message ?? 'Logo inválido' }, { status: 400 })
  try {
    await guardarLogo(db, p.data.logo)
    return NextResponse.json({ ok: true })
  } catch (err) { return apiError(err) }
}
