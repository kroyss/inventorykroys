import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { sesionVacaciones } from '@/lib/preguntasSesion'
import { apiError } from '@/lib/apiError'
import { activasDe, cerrarVacaciones, iniciarVacaciones, reintentarVacaciones, volverVacaciones } from '@/lib/vacacionesML'
import { cuentaConFull, repartirFull } from '@/lib/fullCO'
import { probarDeposito } from '@/lib/depositoFull'

// Modo vacaciones (22-12, mig 235, lib/vacacionesML.ts). Permiso: editar publicaciones.
//   GET  → cada cuenta conectada (activas según el catálogo, preguntas sin responder) y sus vacaciones en curso o
//          recién terminadas sin ver, con lo que no se pudo. Todas las cuentas, también las ocultas con los ojos.
//          ?full=<cuenta> [CO]: lee de ML cuántas siguen activas por estar en Full y cuántas se pausan.
//          y una muestra para «Probar con una» (depósito en 0 y de vuelta, mig 239).
//   POST → iniciar · volver · programar (poner, cambiar o quitar la fecha) · reintentar · visto
const HORA = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Fecha no válida')
const id = z.number().int().positive()
const Body = z.discriminatedUnion('accion', [
  z.object({ accion: z.literal('iniciar'), cuentas: z.array(id).min(1, 'Elige al menos una cuenta').max(50), regreso: HORA.nullable(), pausarFull: z.boolean().optional(), deposito: z.enum(['dejar', 'cero', 'pausar']).optional() }),
  z.object({ accion: z.literal('volver'), id }),
  z.object({ accion: z.literal('programar'), id, regreso: HORA.nullable() }),
  z.object({ accion: z.literal('reintentar'), id }),
  z.object({ accion: z.literal('visto'), id }),
  z.object({ accion: z.literal('probar'), cuenta: id, up: z.string().regex(/^[A-Z0-9]{5,30}$/) }),
])

export async function GET(req: NextRequest) {
  const s = await sesionVacaciones()
  if ('error' in s) return s.error
  try {
    const pedida = req.nextUrl.searchParams.get('full')
    if (pedida) {
      const { rows: [c] } = await s.db.query(`SELECT id, ml_user_id FROM ml_conexiones WHERE id = $1 AND estado = 'activa'`, [Number(pedida) || 0])
      if (!c || !await cuentaConFull(s.db, c.id)) return NextResponse.json({ error: 'Esa cuenta no tiene Full' }, { status: 404 })
      const r = await repartirFull(s.db, c.id, await activasDe(s.db, c.id, c.ml_user_id), true)
      return NextResponse.json({ full: r.full.length, pausar: r.pausar.length, conDeposito: r.conDeposito.length, sinLeer: r.sinLeer.length,
        // La de menos unidades que además tiene stock en Full: así no se queda sin vender ni un segundo.
        muestra: r.depositos.filter(d => d.enFull > 0).sort((a, b) => a.cantidad - b.cantidad)[0] ?? null })
    }
    await cerrarVacaciones(s.db)
    const { rows: cuentas } = await s.db.query(
      `SELECT k.id, k.nickname, (k.site_id IS NOT NULL AND k.site_id <> 'MLV') AS con_full,
              (SELECT COUNT(*)::int FROM ml_catalogo c WHERE c.conexion_id = k.id AND c.estado = 'active') AS activas,
              (SELECT COUNT(*)::int FROM ml_preguntas q WHERE q.conexion_id = k.id AND q.estado = 'UNANSWERED') AS preguntas
       FROM ml_conexiones k WHERE k.estado = 'activa' ORDER BY k.nickname`)
    const { rows: vacaciones } = await s.db.query(
      `SELECT v.id, v.conexion_id, v.cuenta, v.estado, v.inicio_at, v.regreso_at, v.vuelta_at, v.fin_at, v.full_activas, v.deposito_cero,
              to_char(v.regreso_at, 'YYYY-MM-DD"T"HH24:MI') AS regreso, (v.vuelta_at IS NOT NULL AND v.vuelta_por IS NULL) AS volvio_sola,
              COALESCE(u.full_name, u.username) AS por, x.*
       FROM ml_vacaciones v LEFT JOIN users u ON u.id = v.inicio_por
       CROSS JOIN LATERAL (
         SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE i.estado = 'pendiente')::int AS pendientes,
                COUNT(*) FILTER (WHERE i.estado = 'pausada')::int AS pausadas, COUNT(*) FILTER (WHERE i.estado = 'volviendo')::int AS volviendo,
                COUNT(*) FILTER (WHERE i.estado = 'reactivada')::int AS reactivadas, COUNT(*) FILTER (WHERE i.estado = 'sin_pausar')::int AS sin_pausar,
                COUNT(*) FILTER (WHERE i.tipo = 'deposito')::int AS depositos,
                COUNT(*) FILTER (WHERE i.tipo = 'deposito' AND i.estado = 'pausada')::int AS dep_en_cero, COUNT(*) FILTER (WHERE i.tipo = 'deposito' AND i.estado = 'reactivada')::int AS dep_repuestos,
                COUNT(*) FILTER (WHERE i.estado IN ('no_pausada', 'no_reactivada'))::int AS fallidas
         FROM ml_vacaciones_items i WHERE i.vacacion_id = v.id) x
       WHERE v.estado <> 'terminada' OR v.visto_at IS NULL ORDER BY v.cuenta, v.id`)
    const { rows: problemas } = vacaciones.length ? await s.db.query(
      `SELECT i.vacacion_id, i.item_id, i.mensaje, COALESCE(i.titulo, c.titulo) AS titulo FROM ml_vacaciones_items i LEFT JOIN ml_catalogo c ON c.item_id = i.item_id
       WHERE i.vacacion_id = ANY($1::int[]) AND i.estado IN ('no_pausada', 'no_reactivada') ORDER BY i.vacacion_id, COALESCE(i.titulo, c.titulo) LIMIT 500`,
      [vacaciones.map(v => v.id)]) : { rows: [] }
    return NextResponse.json({ cuentas, vacaciones: vacaciones.map(v => ({ ...v, problemas: problemas.filter(p => p.vacacion_id === v.id) })) })
  } catch (err) { return apiError(err) }
}

export async function POST(req: NextRequest) {
  const s = await sesionVacaciones()
  if ('error' in s) return s.error
  const p = Body.safeParse(await req.json().catch(() => null))
  if (!p.success) return NextResponse.json({ error: p.error.issues[0]?.message ?? 'Datos inválidos' }, { status: 400 })
  const b = p.data
  const usuario = Number(s.session.user.id) || null
  try {
    if ((b.accion === 'iniciar' || b.accion === 'programar') && b.regreso) {
      const { rows: [f] } = await s.db.query(`SELECT $1::timestamp::timestamptz > NOW() + INTERVAL '5 minutes' AS ok`, [b.regreso])
      if (!f.ok) return NextResponse.json({ error: 'La fecha de regreso tiene que ser futura' }, { status: 400 })
    }
    if (b.accion === 'iniciar') {
      const { rows: cuentas } = await s.db.query(
        `SELECT k.id, k.nickname, k.ml_user_id, EXISTS (SELECT 1 FROM ml_vacaciones v WHERE v.conexion_id = k.id AND v.estado <> 'terminada') AS ya
         FROM ml_conexiones k WHERE k.id = ANY($1::int[]) AND k.estado = 'activa' ORDER BY k.nickname`, [b.cuentas])
      const hechas: { cuenta: string; total: number; full: number; sinLeer: number; depositos: number }[] = [], errores: { cuenta: string; error: string }[] = []
      for (const c of cuentas) {
        if (c.ya) { errores.push({ cuenta: c.nickname, error: 'Ya está en modo vacaciones o volviendo' }); continue }
        try {
          const items = await activasDe(s.db, c.id, c.ml_user_id)
          if (!items.length) { errores.push({ cuenta: c.nickname, error: 'No tiene publicaciones activas' }); continue }
          // [CO] Las de Full las despacha ML: siguen activas, salvo que haya pedido pausarlas también. VE: todas a pausar.
          const f = b.pausarFull ? { full: [], conDeposito: [], pausar: items, sinLeer: [], depositos: [] }
            : await repartirFull(s.db, c.id, items, b.deposito === 'pausar' || b.deposito === 'cero')
          // Las de Full con stock también en su depósito: se pausan, o siguen activas con ese depósito en 0.
          const cero = !b.pausarFull && b.deposito === 'cero' ? f.depositos : null
          const pausar = cero ? f.pausar : [...f.pausar, ...f.conDeposito]
          const siguen = f.full.length + (cero ? f.conDeposito.length : 0)
          if (!pausar.length && !cero?.length) {
            errores.push({ cuenta: c.nickname, error: f.sinLeer.length ? 'MercadoLibre no dejó ver cuáles están en Full: no se pausó nada. Prueba de nuevo'
              : 'Todas sus activas están en Full: no hay nada que pausar' })
            continue
          }
          const v = await iniciarVacaciones(s.db, c, pausar, b.regreso, usuario, { activas: siguen, pausar: !!b.pausarFull, deposito: b.deposito === 'pausar', sinLeer: f.sinLeer, cero })
          hechas.push({ cuenta: c.nickname, total: v.total, full: siguen, sinLeer: f.sinLeer.length, depositos: cero?.length ?? 0 })
        } catch (e) {
          console.error('[vacaciones iniciar]', c.nickname, e)
          errores.push({ cuenta: c.nickname, error: (e as { code?: string }).code === '23505' ? 'Ya está en modo vacaciones o volviendo'
            : 'MercadoLibre no dejó leer sus publicaciones: no se pausó nada. Prueba de nuevo o reconecta la cuenta' })
        }
      }
      if (cuentas.length < new Set(b.cuentas).size) errores.push({ cuenta: 'Otra cuenta', error: 'Ya no está conectada' })
      return NextResponse.json({ hechas, errores })
    }
    if (b.accion === 'programar') {
      const { rowCount } = await s.db.query(
        `UPDATE ml_vacaciones SET regreso_at = $2::timestamp::timestamptz WHERE id = $1 AND estado = 'activa'`, [b.id, b.regreso])
      return rowCount ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'Estas vacaciones ya terminaron o ya se están reactivando' }, { status: 409 })
    }
    if (b.accion === 'probar') {
      const { rows: [c] } = await s.db.query(
        `SELECT k.id, EXISTS (SELECT 1 FROM ml_vacaciones v WHERE v.conexion_id = k.id AND v.estado <> 'terminada') AS ya FROM ml_conexiones k WHERE k.id = $1 AND k.estado = 'activa'`, [b.cuenta])
      if (!c || !await cuentaConFull(s.db, c.id)) return NextResponse.json({ error: 'Esa cuenta no tiene Full' }, { status: 404 })
      if (c.ya) return NextResponse.json({ error: 'La cuenta está en modo vacaciones: prueba cuando vuelvas' }, { status: 409 })
      return NextResponse.json(await probarDeposito(s.db, c.id, b.up, usuario))
    }
    if (b.accion === 'visto') {
      await s.db.query(`UPDATE ml_vacaciones SET visto_at = NOW() WHERE id = $1 AND estado = 'terminada'`, [b.id])
      return NextResponse.json({ ok: true })
    }
    const r = b.accion === 'volver' ? await volverVacaciones(s.db, b.id, usuario) : await reintentarVacaciones(s.db, b.id, usuario)
    return 'error' in r ? NextResponse.json({ error: r.error }, { status: 409 }) : NextResponse.json(r)
  } catch (err) { return apiError(err) }
}
