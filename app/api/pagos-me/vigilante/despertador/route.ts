import { NextRequest, NextResponse } from 'next/server'
import type { Pool } from 'pg'
import { apiError } from '@/lib/apiError'
import { autenticarVigilante, INTENTOS_ME, PEDIDO_VIGENTE_MIN } from '@/lib/pagosME'

// 14-11 (el dueño): con Chrome abierto se consultaba en 2 lados — la extensión tomaba el pedido sola y el despertador
// abría además una ventana nueva. Ahora el despertador solo despierta lo que está DORMIDO: si todos los perfiles que
// faltan dieron señal hace poco (Chrome abierto, la extensión lo toma en ≤ 1 min), no se le pasa el pedido. Si a los
// ESPERA_VIVOS_MIN siguen sin terminar, se le pasaba igual (19-11 tarde: ya NO, ver abajo). Sin perfiles conocidos, como antes.
// 19-11: si todos ya leyeron BIEN no se pasa nunca; si uno leyó con error, la extensión reintenta una vez (INTENTOS_ME) y
// el despertador solo entra si ese perfil tampoco está vivo.
const VIVO_MIN = 2
const ESPERA_VIVOS_MIN = 3
// 11-12 (el dueño: «que abra el navegador cuando no esté abierto, todo integrado al mismo disparador»): la PC de
// Marketplace es la misma de Pagos ME. Si su asistente no da señal hace MARKETPLACE_SIN_SENAL_MIN, el despertador abre
// Chrome con el perfil que tiene el Asistente de Marketplace (y lo deja abierto). No si está pausada, si Facebook pidió
// sesión o verificación (eso lo resuelve una persona: ya avisa por Telegram) o si nunca se conectó.
const MARKETPLACE_SIN_SENAL_MIN = 2

async function marketplace(db: Pool) {
  try {
    const { rows: [m] } = await db.query(
      `SELECT (latido_at < NOW() - make_interval(mins => $1)) AS abrir FROM fb_pc
       WHERE NOT pausada AND estado NOT IN ('verificacion', 'sin_sesion') AND latido_at IS NOT NULL`, [MARKETPLACE_SIN_SENAL_MIN])
    return { abrir: !!m?.abrir }
  } catch (err) {
    console.error('[despertador] marketplace', err instanceof Error ? err.message : err)
    return { abrir: false }
  }
}

/**
 * POST /api/pagos-me/vigilante/despertador (clave del vigilante, x-perfil: DESPERTADOR) → cada ~1 min
 * desde el script de la PC (tools/vigilante-pagos-me/despertador.ps1). Chrome queda cerrado: si hay un
 * "Traer pagos y guías" vigente (SOLO a demanda desde el 24-10: no hay traída automática por horario), el script abre los perfiles que todavía no lo hicieron (`hechos`), la
 * extensión trabaja y cierra su ventana.
 * `marketplace.abrir` (11-12): la PC de Marketplace lleva rato sin señal → el script abre Chrome con ese perfil.
 */
export async function POST(req: NextRequest) {
  const a = await autenticarVigilante(req)
  if ('error' in a) return a.error
  try {
    await a.db.query(
      `INSERT INTO me_latidos (perfil, visto_at) VALUES ($1, NOW())
       ON CONFLICT (empresa_id, perfil) DO UPDATE SET visto_at = NOW()`, [a.perfil])
    const { rows: [p] } = await a.db.query(
      `SELECT id, resultados, pedido_at < NOW() - make_interval(mins => $2) AS viejo,
              ARRAY(SELECT k FROM jsonb_each(avance) e(k, v) WHERE (v->>'at')::timestamptz > NOW() - make_interval(mins => $3)) AS leyendo
       FROM me_pedidos
       WHERE pedido_at > NOW() - make_interval(mins => $1)
       ORDER BY id DESC LIMIT 1`, [PEDIDO_VIGENTE_MIN, ESPERA_VIVOS_MIN, VIVO_MIN])
    const mk = await marketplace(a.db)
    const responder = (x: { pedido: number | null; hechos: string[] }) => NextResponse.json({ ...x, marketplace: mk })
    if (!p) return responder({ pedido: null, hechos: [] })
    // 19-11 (el dueño): el despertador es RESPALDO del navegador. «Hecho» = el perfil leyó bien (ok); si respondió con
    // error, cuenta como pendiente mientras le queden intentos. Si todos los perfiles de la empresa ya leyeron
    // bien, no hay nada que despertar aunque el pedido tenga más de ESPERA_VIVOS_MIN (antes se pasaba igual y el script
    // abría los Chrome de la PC que no figuraban en el pedido, p. ej. los de otra empresa).
    const res = (p.resultados ?? {}) as Record<string, { ok?: boolean; intentos?: number }>
    // Leyó bien, o falló y ya agotó sus intentos (no se insiste más: el error queda a la vista en Pagos ME).
    const hechos = Object.keys(res).filter(k => res[k]?.ok !== false || (res[k]?.intentos ?? 1) >= INTENTOS_ME)
    // Perfiles vigentes (uno por cuenta, el más reciente), como /api/promociones/pesos.
    const { rows: perfiles } = await a.db.query(
      `SELECT DISTINCT ON (COALESCE(conexion_id::text, cuenta, perfil)) perfil, visto_at > NOW() - make_interval(mins => $1) AS vivo
       FROM me_latidos WHERE perfil <> 'DESPERTADOR' AND visto_at > NOW() - INTERVAL '1 day'
       ORDER BY COALESCE(conexion_id::text, cuenta, perfil), visto_at DESC`, [VIVO_MIN])
    const faltan = perfiles.filter(x => !hechos.includes(x.perfil))
    if (perfiles.length && !faltan.length) return responder({ pedido: null, hechos: [] })
    // 19-11 tarde: un perfil con Chrome ABIERTO (dio señal hace poco) nunca se despierta, ni pasados ESPERA_VIVOS_MIN:
    // la extensión lo toma sola, y abrir otra ventana del portal en ese mismo perfil cortaba la lectura en curso
    // («Frame with ID 0 was removed» / «Failed to fetch»: SolucionesMC, Chrome abierto todo el día en la PC remota).
    // Se despiertan solo los perfiles dormidos; los vivos van en `hechos` para que el script no los abra.
    // 20-11 (el dueño): también cuenta como vivo el perfil que ya está LEYENDO este pedido (mandó avance hace poco),
    // aunque su latido venga atrasado: Chrome estaba abierto y la extensión lo tomó sola. Así nunca hay dos navegadores.
    const leyendo = new Set<string>((p.leyendo ?? []) as string[])
    const vivos = faltan.filter(x => x.vivo || leyendo.has(x.perfil)).map(x => x.perfil as string)
    if (perfiles.length && faltan.length === vivos.length) return responder({ pedido: null, hechos: [] })
    // Sin perfiles conocidos (todavía ninguno dio señal) o con alguno dormido: se le pasa el pedido para esos.
    return responder({ pedido: Number(p.id), hechos: [...hechos, ...vivos] })
  } catch (err) {
    return apiError(err)
  }
}
