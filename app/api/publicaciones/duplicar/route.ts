import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { sesionPublicaciones } from '@/lib/preguntasSesion'
import { puedeDuplicar } from '@/lib/colaPermisos'
import { apiError } from '@/lib/apiError'
import { crearLote } from '@/lib/lotesPublicaciones'
import { seleccion } from '@/lib/publicacionesLista'
import { leerCuentaVista } from '@/lib/cuentaVista'
import { cuentaDeVacaciones } from '@/lib/vacacionesML'
import { comprobarDuplicar, copiasDeHoy, LARGO_TITULO, MAX_POR_DIA, MAX_POR_VEZ, revisarDuplicar, type ParametrosDuplicar } from '@/lib/duplicarML'

// 29-12 (el dueño, mig 243) [VE]: duplicar publicaciones en otra cuenta conectada (lib/duplicarML.ts). Las crea la cola, pausadas.
//   { accion: 'revisar' } → cada elegida, con aviso si ya está allá o se repite. No toca MercadoLibre.
//   { accion: 'comprobar' } → lo que ML exige y a la original le falta (su comprobación previa: no crea nada).
//   { accion: 'revisada' } → «Ya la revisé»: deja de salir en «Copias por activar» (mig 245).
//   { accion: 'crear' }   → el lote. Se vuelve a revisar aquí: lo que ya está solo va con `repetir`.
const ITEM = z.string().regex(/^MLV\d{6,15}$/)
const Pedido = z.discriminatedUnion('accion', [
  z.object({ accion: z.literal('revisar'), destino: z.number().int().positive(), seleccion: z.object({
    items: z.array(ITEM).max(3000).optional(),
    filtro: z.object({ q: z.string().max(3000).optional(), cuenta: z.number().int().nullable().optional(), estado: z.string().nullable().optional(),
                       faltaEn: z.number().int().nullable().optional() }).optional() }) }),
  z.object({ accion: z.literal('revisada'), item: ITEM, deshacer: z.boolean().optional() }),
  z.object({ accion: z.literal('comprobar'), destino: z.number().int().positive(), items: z.array(ITEM).min(1).max(MAX_POR_VEZ) }),
  z.object({ accion: z.literal('crear'), destino: z.number().int().positive(),
    filas: z.array(z.object({ item: ITEM, titulo: z.string().trim().min(5).max(LARGO_TITULO), precio: z.number().positive().max(1e7).nullable(), repetir: z.boolean(),
      atributos: z.array(z.object({ id: z.string().regex(/^[A-Z0-9_]{2,60}$/), value_id: z.string().max(60).nullish(), value_name: z.string().trim().min(1).max(255) })).max(20).optional() })).min(1).max(MAX_POR_VEZ),
    pct: z.number().min(-90).max(500), stock: z.object({ modo: z.enum(['fijo', 'igual']), n: z.number().int().min(1).max(9999) }) }),
])

export async function POST(req: NextRequest) {
  const s = await sesionPublicaciones()
  if ('error' in s) return s.error
  if (!puedeDuplicar(s.session.user)) return NextResponse.json({ error: 'Tu empresa no tiene «Duplicar publicaciones»' }, { status: 403 })
  const p = Pedido.safeParse(await req.json().catch(() => null))
  if (!p.success) return NextResponse.json({ error: p.error.issues[0]?.message ?? 'Datos no válidos' }, { status: 400 })
  const d = p.data
  try {
    const visibles = (await leerCuentaVista(s.db, s.session.user))?.ids ?? null
    if (d.accion === 'revisada') {
      const { rowCount } = await s.db.query(
        `UPDATE ml_publicaciones_copias c SET revisada_at = ${d.deshacer ? 'NULL' : 'NOW()'}
         WHERE c.nuevo_item = $1 AND EXISTS (SELECT 1 FROM ml_catalogo m WHERE m.item_id = c.nuevo_item AND ($2::int[] IS NULL OR m.conexion_id = ANY($2::int[])))`, [d.item, visibles])
      return rowCount ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'No se encontró esa copia' }, { status: 404 })
    }
    const { rows: [dest] } = await s.db.query<{ id: number; nickname: string }>(
      `SELECT id, nickname FROM ml_conexiones WHERE id = $1 AND estado = 'activa'`, [d.destino])
    if (!dest || (visibles && !visibles.includes(dest.id))) return NextResponse.json({ error: 'Esa cuenta no está conectada' }, { status: 404 })
    if (d.accion === 'comprobar') {
      const elegidas = await seleccion(s.db, { items: d.items }, visibles)
      const deMisCuentas = elegidas.filter(f => !visibles || visibles.includes(f.conexion_id)).map(f => f.item_id as string)
      return NextResponse.json({ filas: await comprobarDuplicar(s.db, dest.id, deMisCuentas) })
    }
    const cerrada = await cuentaDeVacaciones(s.db, dest.id)
    const quedan = Math.max(0, MAX_POR_DIA - await copiasDeHoy(s.db, dest.id))

    if (d.accion === 'revisar') {
      if (!d.seleccion.items?.length && !d.seleccion.filtro) return NextResponse.json({ error: 'No hay publicaciones elegidas' }, { status: 400 })
      const elegidas = await seleccion(s.db, d.seleccion, visibles)
      const ids = elegidas.map(f => f.item_id as string)
      return NextResponse.json({ filas: await revisarDuplicar(s.db, dest, ids.slice(0, MAX_POR_VEZ)), total: ids.length, max: MAX_POR_VEZ, quedan, porDia: MAX_POR_DIA, cerrada })
    }

    if (cerrada) return NextResponse.json({ error: cerrada }, { status: 409 })
    const pedidas = new Map(d.filas.map(f => [f.item, f]))
    if (pedidas.size > quedan) return NextResponse.json({ error: quedan
      ? `Hoy quedan ${quedan} copias para ${dest.nickname} (máximo ${MAX_POR_DIA} por día): elige menos` : `Hoy ya se pidieron ${MAX_POR_DIA} copias en ${dest.nickname}: sigue mañana` }, { status: 409 })
    const rev = await revisarDuplicar(s.db, dest, [...pedidas.keys()])
    const van = rev.filter(r => r.aviso?.tipo !== 'bloqueada' && (!r.aviso || pedidas.get(r.item_id)!.repetir))
    const fuera = pedidas.size - van.length
    if (!van.length) return NextResponse.json({ error: `Ninguna se puede duplicar: ya están en ${dest.nickname}` }, { status: 409 })
    const par: ParametrosDuplicar = { destino: dest.id, cuenta: dest.nickname, pct: d.pct, stock: d.stock }
    const lote = await crearLote(s.db, 'duplicar', `Duplicar ${van.length} en ${dest.nickname}`, par, van.map(r => {
      const f = pedidas.get(r.item_id)!
      return { item: r.item_id, conexionId: dest.id, datos: { titulo: f.titulo, ...(f.precio ? { precio: f.precio } : {}), ...(f.atributos?.length ? { atributos: f.atributos } : {}) } }
    }), Number(s.session.user.id) || null)
    return NextResponse.json({ lote, van: van.length, fuera })
  } catch (err) { return apiError(err) }
}
