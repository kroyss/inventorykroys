import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { getSessionDb, unauthorized } from '@/lib/session'
import { tieneModulo, inventarioFase1 } from '@/lib/modulos'
import { usuarioDeVista } from '@/lib/cuentaVista'

// «Qué cuentas ver» con ojos por cuenta (08-12-2026 mig. 216; 09-12 mig. 217, lib/cuentaVista.ts).
// GET → { cuentas: activas [{id, nickname, oculta}] (solo si hay 2+), fase1 } para el menú de ojos y el aviso.
// PUT { ocultas: number[] } → las oculta el propio usuario ([] = ve todas). Queda guardado en él.
export async function GET() {
  const { session, db } = await getSessionDb()
  if (!session || !db) return unauthorized()
  const u = session.user
  if (!tieneModulo(u, 'preguntas')) return NextResponse.json({ cuentas: [], fase1: false })
  try {
    const { rows } = await db.query(
      `SELECT c.id, c.nickname, c.id = ANY(COALESCE(ue.cuentas_ocultas, '{}')) AS oculta
       FROM ml_conexiones c
       LEFT JOIN usuario_empresas ue ON ue.user_id = $1 AND ue.empresa_id = $2
       WHERE c.estado = 'activa' ORDER BY c.nickname`,
      [usuarioDeVista(u), u.empresaId])
    // Si quedaron todas ocultas (p. ej. se desconectó la única visible) se ven todas: igual que leerCuentaVista.
    const cuentas = rows.every(r => r.oculta) ? rows.map(r => ({ ...r, oculta: false })) : rows
    return NextResponse.json({ cuentas: cuentas.length >= 2 ? cuentas : [], fase1: inventarioFase1(u) },
      { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    return apiError(err)
  }
}

const Body = z.object({ ocultas: z.array(z.number().int().positive()).max(50) })

export async function PUT(req: NextRequest) {
  const { session, db } = await getSessionDb()
  if (!session || !db) return unauthorized()
  const u = session.user
  if (!tieneModulo(u, 'preguntas')) return NextResponse.json({ error: 'Tu empresa no tiene cuentas de MercadoLibre' }, { status: 403 })
  if (u.verComo || u.soporte) {
    return NextResponse.json({ error: 'Mientras miras como otra persona no se cambian las cuentas que ve. Hazlo desde tu propia sesión.' }, { status: 403 })
  }
  try {
    const ocultas = [...new Set(Body.parse(await req.json()).ocultas)]
    // Solo cuentas ACTIVAS de esta empresa (RLS: las de otra empresa no se ven).
    const { rows } = await db.query(`SELECT id FROM ml_conexiones WHERE estado = 'activa'`)
    const activas = new Set(rows.map(r => Number(r.id)))
    if (ocultas.some(id => !activas.has(id))) {
      return NextResponse.json({ error: 'Una de esas cuentas ya no está conectada. Actualiza la página.' }, { status: 400 })
    }
    if (ocultas.length && ocultas.length >= activas.size) {
      return NextResponse.json({ error: 'Al menos una cuenta tiene que verse.' }, { status: 400 })
    }
    const { rowCount } = await db.query(
      `UPDATE usuario_empresas SET cuentas_ocultas = $1::int[], cuenta_vista = NULL WHERE user_id = $2 AND empresa_id = $3`,
      [ocultas.length ? ocultas.sort((a, b) => a - b) : null, Number(u.id), u.empresaId])
    if (!rowCount) {
      console.error('[cuenta vista] sin fila en usuario_empresas', u.id, u.empresaId)
      return NextResponse.json({ error: 'No se pudo guardar. Vuelve a entrar e intenta de nuevo.' }, { status: 400 })
    }
    return NextResponse.json({ ok: true, ocultas })
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: 'Cuentas no válidas' }, { status: 400 })
    return apiError(err)
  }
}
