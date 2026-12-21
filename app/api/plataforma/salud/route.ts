import { NextRequest, NextResponse } from 'next/server'
import { apiError } from '@/lib/apiError'
import { dbGlobal } from '@/lib/db'
import { soloDueno } from '@/lib/plataforma'
import { ORGANIZACION_PLATAFORMA } from '@/lib/empresa'
import { MODULOS_CAT, moduloDeAuto, type Producto } from '@/lib/catalogoModulos'

// GET /api/plataforma/salud?dias=30 (21-12-2026, Centro de control · Fase 2) → una tarjeta de salud por módulo del
// catálogo: uso (empresas, personas, visitas, clics de clientes; sin tus empresas ni las internas), automatizaciones
// (pasadas, trabajo hecho, fallos) y errores abiertos. El semáforo sale de ahí (ver `estado`). Solo el dueño.
// Pocas consultas fijas (no una por módulo): el módulo de cada fila se resuelve con el catálogo.
export type EstadoSalud = 'verde' | 'ambar' | 'rojo' | 'gris'
export interface TarjetaSalud {
  id: string; nombre: string; producto: Producto; estado: EstadoSalud; motivo: string
  empresas: number; personas: number; visitas: number; clics: number
  autos: { clave: string; pasadas: number; hizo: number; fallos: number; ultima: string }[]
  errores: { nuevos: number; graves: number; abiertos: number; veces: number; ultima: string | null }
  sinVisitas: string[]
}

export async function GET(req: NextRequest) {
  const g = await soloDueno()
  if ('error' in g) return g.error
  const d = Number(req.nextUrl.searchParams.get('dias'))
  const dias = [7, 30, 90].includes(d) ? d : 30
  try {
    const db = dbGlobal()
    const pref: { p: string; m: string }[] = []
    for (const [id, m] of Object.entries(MODULOS_CAT)) for (const r of m.rutas ?? []) pref.push({ p: r, m: id })
    const desde = `(NOW() AT TIME ZONE 'America/Caracas')::date - $1::int`
    const clientes = `o.id <> $2 AND NOT o.interna`

    const [uso, vistas, radar, activas, autos, errores] = await Promise.all([
      db.query(
        `WITH pref(p, m) AS (SELECT * FROM unnest($3::text[], $4::text[])),
              u AS (SELECT x.empresa_id, x.user_id, x.tipo, x.veces, split_part(split_part(x.clave, '#', 1), '?', 1) AS ruta
                    FROM uso_eventos x JOIN empresas e ON e.id = x.empresa_id JOIN organizaciones o ON o.id = e.organizacion_id
                    WHERE x.tipo IN ('vista', 'clic') AND x.dia >= ${desde} AND ${clientes})
         SELECT COALESCE(m.m, 'sistema') AS modulo, COUNT(DISTINCT u.empresa_id)::int AS empresas, COUNT(DISTINCT u.user_id)::int AS personas,
                COALESCE(SUM(u.veces) FILTER (WHERE u.tipo = 'vista'), 0)::int AS visitas, COALESCE(SUM(u.veces) FILTER (WHERE u.tipo = 'clic'), 0)::int AS clics
         FROM u LEFT JOIN LATERAL (SELECT p.m FROM pref p WHERE u.ruta = p.p OR u.ruta LIKE p.p || '/%' ORDER BY length(p.p) DESC LIMIT 1) m ON true
         GROUP BY 1`, [dias, ORGANIZACION_PLATAFORMA, pref.map(x => x.p), pref.map(x => x.m)]),
      db.query(
        `SELECT DISTINCT split_part(x.clave, '?', 1) AS ruta FROM uso_eventos x JOIN empresas e ON e.id = x.empresa_id
         JOIN organizaciones o ON o.id = e.organizacion_id WHERE x.tipo = 'vista' AND x.dia >= ${desde} AND ${clientes}`, [dias, ORGANIZACION_PLATAFORMA]),
      db.query(
        `SELECT COUNT(DISTINCT x.empresa_id)::int AS empresas, COUNT(DISTINCT x.user_id)::int AS personas, COALESCE(SUM(x.veces), 0)::int AS visitas
         FROM uso_eventos x JOIN empresas e ON e.id = x.empresa_id JOIN organizaciones o ON o.id = e.organizacion_id
         WHERE x.tipo = 'radar' AND x.dia >= ${desde} AND ${clientes}`, [dias, ORGANIZACION_PLATAFORMA]),
      db.query(
        `SELECT COUNT(DISTINCT x.empresa_id)::int AS n FROM uso_eventos x JOIN empresas e ON e.id = x.empresa_id
         JOIN organizaciones o ON o.id = e.organizacion_id WHERE x.dia >= ${desde} AND ${clientes}`, [dias, ORGANIZACION_PLATAFORMA]),
      db.query(
        `SELECT clave, SUM(ejecuciones)::int AS pasadas, SUM(items)::int AS hizo, SUM(fallos)::int AS fallos, MAX(ultima) AS ultima
         FROM uso_automaticos WHERE dia >= ${desde} GROUP BY clave`, [dias]),
      db.query(
        // «Grave» = lo que pone el módulo en rojo: viene del servidor, de MercadoLibre, de una automatización o del Radar, se repitió
        // 3 veces o más, o afecta a 2 o más empresas. Un error de navegador visto una vez (p. ej. un video que no cargó) no lo es.
        `SELECT g.modulo, COUNT(*) FILTER (WHERE g.estado = 'nuevo')::int AS nuevos,
                COUNT(*) FILTER (WHERE g.estado = 'nuevo' AND (g.origen <> 'navegador' OR g.veces >= 3 OR x.n >= 2))::int AS graves,
                COUNT(*) FILTER (WHERE g.estado IN ('nuevo', 'visto'))::int AS abiertos,
                COALESCE(SUM(g.veces) FILTER (WHERE g.estado IN ('nuevo', 'visto')), 0)::int AS veces, MAX(g.ultima) FILTER (WHERE g.estado IN ('nuevo', 'visto')) AS ultima
         FROM errores_grupos g
         LEFT JOIN LATERAL (SELECT COUNT(*)::int AS n FROM errores_empresas q WHERE q.huella = g.huella AND q.empresa_id <> 0) x ON true
         WHERE g.ultima >= NOW() - make_interval(days => $1) GROUP BY g.modulo`, [dias]),
    ])

    const visitadas = vistas.rows.map(r => r.ruta as string)
    const tarjetas: TarjetaSalud[] = Object.entries(MODULOS_CAT).map(([id, m]) => {
      const u = uso.rows.find(r => r.modulo === id)
      const r = id === 'radar_catalogo' ? radar.rows[0] : null
      const a = autos.rows.filter(x => moduloDeAuto(x.clave) === id)
      const e = errores.rows.find(x => x.modulo === id)
      const t: TarjetaSalud = {
        id, nombre: m.nombre, producto: m.producto, estado: 'verde', motivo: '',
        empresas: r?.empresas ?? u?.empresas ?? 0, personas: r?.personas ?? u?.personas ?? 0, visitas: r?.visitas ?? u?.visitas ?? 0, clics: u?.clics ?? 0,
        autos: a.map(x => ({ clave: x.clave, pasadas: x.pasadas, hizo: x.hizo, fallos: x.fallos, ultima: x.ultima })),
        errores: { nuevos: e?.nuevos ?? 0, graves: e?.graves ?? 0, abiertos: e?.abiertos ?? 0, veces: e?.veces ?? 0, ultima: e?.ultima ?? null },
        sinVisitas: (m.rutas ?? []).filter(p => !visitadas.some(v => v === p || v.startsWith(p + '/'))),
      }
      const pasadas = a.reduce((s, x) => s + x.pasadas, 0), fallos = a.reduce((s, x) => s + x.fallos, 0)
      const hayUso = t.visitas + t.clics + pasadas > 0
      if (t.errores.graves > 0) { t.estado = 'rojo'; t.motivo = `${t.errores.graves} ${t.errores.graves === 1 ? 'error nuevo' : 'errores nuevos'}` }
      else if (pasadas > 0 && fallos * 2 >= pasadas) { t.estado = 'rojo'; t.motivo = `Fallan ${fallos} de ${pasadas} pasadas automáticas` }
      else if (t.errores.nuevos > 0) { t.estado = 'ambar'; t.motivo = `${t.errores.nuevos} ${t.errores.nuevos === 1 ? 'error nuevo, aislado' : 'errores nuevos, aislados'}` }
      else if (t.errores.abiertos > 0) { t.estado = 'ambar'; t.motivo = `${t.errores.abiertos} ${t.errores.abiertos === 1 ? 'error abierto' : 'errores abiertos'}` }
      else if (fallos > 0) { t.estado = 'ambar'; t.motivo = `${fallos} ${fallos === 1 ? 'fallo' : 'fallos'} en ${pasadas} pasadas` }
      else if (!hayUso) { t.estado = 'gris'; t.motivo = 'Sin uso en el período' }
      else t.motivo = 'Todo bien'
      return t
    })
    // Sin datos ni errores no se muestran los módulos «de relleno» (sistema, panel, Radar · máquina).
    const visibles = tarjetas.filter(t => !['sistema', 'panel', 'radar_maquina'].includes(t.id) || t.estado !== 'gris')
    const conAuto = autos.rows.filter(x => x.pasadas > 0)
    return NextResponse.json({
      dias, tarjetas: visibles,
      resumen: {
        empresas: activas.rows[0]?.n ?? 0,
        erroresNuevos: errores.rows.reduce((s, x) => s + x.nuevos, 0),
        autosSanas: conAuto.filter(x => x.fallos === 0).length, autosTotal: conAuto.length,
        sinUso: visibles.filter(t => t.estado === 'gris').length,
        pantallasSinVisitas: visibles.reduce((s, t) => s + t.sinVisitas.length, 0),
      },
    })
  } catch (err) { return apiError(err) }
}
