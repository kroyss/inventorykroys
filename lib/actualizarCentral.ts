// Central de actualización (18-11): estado de cada grupo y ejecutar uno. Usa EXACTAMENTE lo mismo que usaban los
// botones sueltos de cada pantalla (ver lib/actualizarGrupos.ts), sin consultas nuevas a MercadoLibre:
//   ventas        → sincronizarOrdenes de los últimos días (lo mismo que Por confirmar)
//   preguntas     → sincronizarEmpresa forzada (lo que hacía «Actualizar ahora» en Preguntas)
//   publicaciones → revisarStockCuenta: UNA lectura que deja al día catálogo y Stock (antes «Actualizar desde ML» y «Revisar ahora»)
//   promociones   → actualizarPromocionesCuenta, cuenta por cuenta (antes «Actualizar desde MercadoLibre» en Promociones)
//   pagosme       → UNA traída de Pagos ME con pagos, guías y (con Inventario) pesos; si ya hay una en curso, se usa esa
import type { Pool } from 'pg'
import { GRUPOS, GRUPOS_ML, type Grupo } from '@/lib/actualizarGrupos'
import { sincronizarOrdenes, DIAS_RECIENTES } from '@/lib/calificacionesML'
import { sincronizarEmpresa } from '@/lib/preguntas'
import { revisarStockCuenta } from '@/lib/alertasStock'
import { actualizarPromocionesCuenta } from '@/lib/promocionesML'
import { estadoTraida, ocupada, AYUDA_EXTENSION_TRABADA, AYUDA_SIN_SENAL, AYUDA_TRABADA } from '@/lib/meTraida'
import { esDemo } from '@/lib/demo'
import { asegurarPagosDemo, traerDemo } from '@/lib/demoDatos'

export interface EstadoGrupo {
  grupo: Grupo
  /** Última vez que quedó al día (la cuenta más atrasada). null = nunca. */
  at: string | null
  /** Pagos ME: hay una traída corriendo o esperando a la PC. */
  ocupado?: boolean
  /** Pagos ME: la traída espera y el programa de la PC no está abierto. */
  sinPC?: boolean
  /** Pagos ME: la última traída terminó con algún error. */
  error?: string | null
  /** Publicaciones y Promociones (21-12): la actualización en segundo plano, cuenta por cuenta (la última, hasta 10 min
   *  después de terminar). `cortada` = no terminó y ya pasó el tiempo (p. ej. se reinició el sistema en una subida). */
  progreso?: Progreso & { cortada?: boolean }
}

// ── Publicaciones y Promociones en segundo plano (21-12-2026, el dueño) ──────────────────────────────────────────
// Con varias cuentas tardaban más de 60 s: nginx cortaba la espera (504) y la pantalla decía «no se pudo» aunque el
// servidor seguía. Ahora el botón la arranca (after(), con su propia conexión) y la pantalla mira el avance aquí:
// app_settings 'actualizar_progreso_<grupo>' de la empresa. Una a la vez por grupo y empresa (la toma es atómica).
export const EN_SEGUNDO_PLANO: Grupo[] = ['publicaciones', 'promociones']
const CORTADA_MIN = 15
export interface Progreso {
  inicio: string
  fin: string | null
  cuentas: { id: number; nombre: string; estado: 'espera' | 'corriendo' | 'ok' | 'error'; msg?: string }[]
}
const claveProgreso = (g: Grupo) => `actualizar_progreso_${g}`

async function leerProgreso(db: Pool, g: Grupo): Promise<(Progreso & { cortada?: boolean }) | null> {
  const { rows: [r] } = await db.query(`SELECT value FROM app_settings WHERE key = $1`, [claveProgreso(g)])
  if (!r) return null
  try {
    const p = JSON.parse(r.value) as Progreso
    if (p.fin) return edadMin(p.fin) <= 10 ? p : null
    return edadMin(p.inicio) >= CORTADA_MIN ? { ...p, cortada: true } : p
  } catch { return null }
}

/** Toma el grupo para esta empresa si no hay otra corriendo (o la anterior se cortó). false = ya hay una en curso. */
async function tomarProgreso(db: Pool, g: Grupo, cuentas: { id: number; nickname: string }[]) {
  const p: Progreso = { inicio: new Date().toISOString(), fin: null, cuentas: cuentas.map(c => ({ id: c.id, nombre: c.nickname, estado: 'espera' })) }
  const { rowCount } = await db.query(
    `INSERT INTO app_settings (key, value) VALUES ($1, $2)
     ON CONFLICT (empresa_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
     WHERE (app_settings.value::jsonb ->> 'fin') IS NOT NULL
        OR (app_settings.value::jsonb ->> 'inicio')::timestamptz < NOW() - make_interval(mins => $3)`,
    [claveProgreso(g), JSON.stringify(p), CORTADA_MIN])
  return rowCount ? p : null
}

/** Corre el grupo cuenta por cuenta anotando el avance. Nunca lanza: los errores quedan en el avance y en el log. */
export async function correrEnSegundoPlano(db: Pool, g: Grupo, p: Progreso) {
  const guardar = () => db.query(`UPDATE app_settings SET value = $2, updated_at = NOW() WHERE key = $1`, [claveProgreso(g), JSON.stringify(p)])
  try {
    for (const c of p.cuentas) {
      c.estado = 'corriendo'
      await guardar()
      try {
        if (g === 'publicaciones') await revisarStockCuenta(db, c.id)
        else {
          const r = await actualizarPromocionesCuenta(db, { id: c.id, nickname: c.nombre })
          if (!r.ok) throw new Error(r.error ?? 'error')
        }
        c.estado = 'ok'
      } catch (e) {
        c.estado = 'error'
        c.msg = (e instanceof Error ? e.message : String(e)).slice(0, 200)
        console.warn('[actualizar]', g, c.nombre, c.msg)
      }
    }
  } finally {
    p.fin = new Date().toISOString()
    await guardar().catch(e => console.error('[actualizar] no se pudo anotar el final', g, e instanceof Error ? e.message : e))
  }
}

/** Estado de los grupos pedidos. Los de MercadoLibre salen solo si hay alguna cuenta conectada. */
export async function estadoCentral(db: Pool, grupos: Grupo[]): Promise<EstadoGrupo[]> {
  const { rows: [c] } = await db.query(`
    SELECT COUNT(*)::int AS cuentas,
           MIN(ordenes_sync_at) AS ventas, MIN(ultima_sync) AS preguntas,
           MIN(GREATEST(catalogo_at, stock_alertas_at)) AS publicaciones,
           (SELECT MIN(pc.actualizado_at) FROM ml_promociones_cache pc
              JOIN ml_conexiones x ON x.id = pc.conexion_id AND x.estado = 'activa') AS promociones
    FROM ml_conexiones WHERE estado = 'activa'`)
  const iso = (v: Date | string | null) => v ? new Date(v).toISOString() : null
  const res: EstadoGrupo[] = []
  for (const g of grupos) {
    if (GRUPOS_ML.includes(g)) {
      if (!c?.cuentas) continue
      const progreso = EN_SEGUNDO_PLANO.includes(g) ? await leerProgreso(db, g) : null
      res.push({ grupo: g, at: iso(c[g]), ...(progreso ? { progreso } : {}) })
    } else if (g === 'pagosme') {
      const e = await estadoTraida(db)
      const errores = e?.cuentas.filter(x => x.hecho && !x.ok).map(x => `${x.nombre}: ${x.error ?? 'error'}`) ?? []
      // 19-11: la que no terminó también se dice (antes quedaba como lista sin esa cuenta), con qué hacer.
      if (e && !ocupada(e)) for (const x of e.cuentas) if (!x.hecho) errores.push(`${x.nombre} no respondió: ${x.lenta ? AYUDA_EXTENSION_TRABADA : x.sin_senal ? AYUDA_SIN_SENAL : AYUDA_TRABADA}`)
      res.push({ grupo: g, at: e?.terminada_at ?? null, ocupado: ocupada(e), sinPC: !!e?.esperando_pc,
        error: errores.length ? errores.join(' · ').slice(0, 200) : null })
    }
  }
  return res
}

/** Edad en minutos (null = nunca). */
const edadMin = (at: string | null) => at ? (Date.now() - new Date(at).getTime()) / 60_000 : Infinity

export type ResultadoGrupo = {
  ok: boolean; errores?: string[]; pedido?: number
  /** No se releyó: ya estaba al día (`at` = cuándo). */
  omitido?: boolean; at?: string | null
  /** Publicaciones/Promociones: quedó corriendo en segundo plano (`progreso` = el avance; el route la arranca). */
  progreso?: Progreso; enCurso?: boolean
}
/** Mínimo entre dos lecturas cuando la persona toca el ↻ de una línea (a propósito): protege a MercadoLibre de clics
 *  repetidos, pero no deja esperando 10-30 min a quien acaba de cambiar algo en MercadoLibre. */
export const FORZAR_MIN = 2

/** Actualiza UN grupo. No relee lo que está al día (refrescarMin): así ni varios clics ni varias personas a la vez
 *  multiplican las consultas a MercadoLibre. */
export async function ejecutarGrupo(db: Pool, grupo: Grupo, opc: { userId: number; pesos: boolean; forzar?: boolean }): Promise<ResultadoGrupo> {
  const def = GRUPOS.find(g => g.id === grupo)!
  const [estado] = await estadoCentral(db, [grupo])
  if (!estado) return { ok: false, errores: ['No hay ninguna cuenta de MercadoLibre conectada'] }
  if (grupo === 'pagosme') {
    if (await esDemo(db)) { await asegurarPagosDemo(db); return { ok: true, pedido: await traerDemo(db, opc.userId) } }
    // UNA traída a la vez (como el botón de Pagos ME): si hay una corriendo o esperando, se usa esa.
    const e = await estadoTraida(db)
    if (ocupada(e)) return { ok: true, pedido: e!.id }
    if (edadMin(estado.at) < def.refrescarMin) return { ok: true, omitido: true }
    const { rows: [p] } = await db.query(`INSERT INTO me_pedidos (pedido_por, pesos) VALUES ($1, $2) RETURNING id`, [opc.userId, opc.pesos])
    return { ok: true, pedido: p.id }
  }
  if (edadMin(estado.at) < (opc.forzar ? FORZAR_MIN : def.refrescarMin)) return { ok: true, omitido: true, at: estado.at }

  const errores: string[] = []
  const { rows: cuentas } = await db.query<{ id: number; nickname: string }>(
    `SELECT id, nickname FROM ml_conexiones WHERE estado = 'activa' ORDER BY id`)
  if (EN_SEGUNDO_PLANO.includes(grupo)) {
    const p = await tomarProgreso(db, grupo, cuentas)
    return p ? { ok: true, progreso: p } : { ok: true, enCurso: true }
  }
  const porCuenta = async (f: (id: number) => Promise<unknown>) => {
    for (const c of cuentas) {
      try { await f(c.id) } catch (e) { errores.push(`${c.nickname}: ${e instanceof Error ? e.message : String(e)}`.slice(0, 200)) }
    }
  }
  if (grupo === 'ventas') {
    await porCuenta(async id => {
      await sincronizarOrdenes(db, id, true, DIAS_RECIENTES)
      // Con días explícitos no anota la hora (no cambia el ritmo del cron): aquí sí, la lectura reciente quedó hecha.
      await db.query(`UPDATE ml_conexiones SET ordenes_sync_at = NOW() WHERE id = $1`, [id])
    })
  } else if (grupo === 'preguntas') {
    for (const r of await sincronizarEmpresa(db, true)) {
      if (r.error) errores.push(`${r.cuenta}: ${r.error}`.slice(0, 200))
    }
  }
  return { ok: !errores.length, errores }
}
