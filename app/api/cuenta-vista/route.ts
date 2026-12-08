import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { getSessionDb, unauthorized } from '@/lib/session'
import { tieneModulo, inventarioFase1 } from '@/lib/modulos'
import { leerCuentaVista } from '@/lib/cuentaVista'

// «Ver una sola cuenta» (08-12-2026, mig. 216, lib/cuentaVista.ts).
// GET → { vista: {id, nickname} | null, cuentas: activas (solo si hay 2+), fase1 } para el selector y el aviso.
// PUT { conexion_id: number | null } → la elige el propio usuario (null = todas). Queda guardada en él.
export async function GET() {
  const { session, db } = await getSessionDb()
  if (!session || !db) return unauthorized()
  const u = session.user
  if (!tieneModulo(u, 'preguntas')) return NextResponse.json({ vista: null, cuentas: [], fase1: false })
  try {
    const [vista, { rows: cuentas }] = await Promise.all([
      leerCuentaVista(db, u),
      db.query(`SELECT id, nickname FROM ml_conexiones WHERE estado = 'activa' ORDER BY nickname`),
    ])
    return NextResponse.json({ vista, cuentas: cuentas.length >= 2 ? cuentas : [], fase1: inventarioFase1(u) },
      { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    return apiError(err)
  }
}

const Body = z.object({ conexion_id: z.number().int().positive().nullable() })

export async function PUT(req: NextRequest) {
  const { session, db } = await getSessionDb()
  if (!session || !db) return unauthorized()
  const u = session.user
  if (!tieneModulo(u, 'preguntas')) return NextResponse.json({ error: 'Tu empresa no tiene cuentas de MercadoLibre' }, { status: 403 })
  if (u.verComo || u.soporte) {
    return NextResponse.json({ error: 'Mientras miras como otra persona no se cambia la cuenta que ve. Elígela desde tu propia sesión.' }, { status: 403 })
  }
  try {
    const { conexion_id } = Body.parse(await req.json())
    let nickname: string | null = null
    if (conexion_id !== null) {
      // Solo una cuenta ACTIVA de esta empresa (RLS: la de otra empresa no se ve).
      const { rows: [c] } = await db.query(`SELECT nickname FROM ml_conexiones WHERE id = $1 AND estado = 'activa'`, [conexion_id])
      if (!c) return NextResponse.json({ error: 'Esa cuenta ya no está conectada. Actualiza la página.' }, { status: 400 })
      nickname = c.nickname
    }
    const { rowCount } = await db.query(
      `UPDATE usuario_empresas SET cuenta_vista = $1 WHERE user_id = $2 AND empresa_id = $3`,
      [conexion_id, Number(u.id), u.empresaId])
    if (!rowCount) {
      console.error('[cuenta vista] sin fila en usuario_empresas', u.id, u.empresaId)
      return NextResponse.json({ error: 'No se pudo guardar. Vuelve a entrar e intenta de nuevo.' }, { status: 400 })
    }
    return NextResponse.json({ ok: true, vista: conexion_id === null ? null : { id: conexion_id, nickname } })
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: 'Cuenta no válida' }, { status: 400 })
    return apiError(err)
  }
}
