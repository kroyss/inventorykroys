// «Qué cuentas ver» (08-12-2026, mig. 216; 09-12 con ojos por cuenta, mig. 217). Una empresa con 2 o más cuentas de
// MercadoLibre puede ocultar algunas: cada usuario toca el ojo de cada cuenta (botón «Cuentas de MercadoLibre» de
// Automatizaciones o el aviso «Viendo 2 de 3») y queda guardado en él (usuario_empresas.cuentas_ocultas), así en el
// celular y en la PC ve lo mismo. Por defecto: todas. Siempre queda al menos una visible.
//
// Es un FILTRO DE LECTURA, explícito en cada consulta que lo usa (nada escondido en la conexión):
//   · Se filtra lo que es de una cuenta: Preguntas, Mensajes (+ Seguimiento y Pedir calificación), Calificaciones,
//     Reputación, Stock (agotadas), Publicaciones (y sus acciones en lote), Pagos ME, los números del menú y, en el
//     Inventario Básico, el Inicio y Reportes de ventas de ML.
//   · NO se filtra: Despachos y Reportador (la jornada es una sola para todas las cuentas), lo del negocio (productos,
//     inventario, compras, costos, Mi IA, plan), la IA automática, los crons ni Telegram.
//   · Nunca cambia lo que se guarda ni lo que se manda a ML: solo qué filas se muestran.
import type { Pool } from 'pg'
import type { Session } from 'next-auth'

/** Las cuentas que el usuario ve cuando ocultó alguna (null = ve todas). */
export interface CuentaVista { ids: number[]; nicknames: string[]; ocultas: string[] }

/** El usuario cuya elección vale: en «Ver como» / soporte, la de la persona que se está mirando. */
export function usuarioDeVista(u: Session['user']): number {
  return Number(u.soporte?.usuarioId ?? u.verComo?.id ?? u.id)
}

/** Lo que ve el usuario, o null = todas. Solo cuentan las cuentas ACTIVAS de la empresa (RLS): una oculta que se
 *  desconectó deja de contar, y si con eso no queda ninguna visible (o hay menos de 2 activas) se ven todas. Si la
 *  lectura falla se ven todas y queda en el log (ver de más es preferible a esconder ventas o preguntas). */
export async function leerCuentaVista(db: Pool, u: Session['user']): Promise<CuentaVista | null> {
  try {
    const { rows } = await db.query(
      `SELECT c.id, c.nickname, c.id = ANY(COALESCE(ue.cuentas_ocultas, '{}')) AS oculta
       FROM ml_conexiones c
       LEFT JOIN usuario_empresas ue ON ue.user_id = $1 AND ue.empresa_id = $2
       WHERE c.estado = 'activa' ORDER BY c.nickname`,
      [usuarioDeVista(u), u.empresaId])
    const visibles = rows.filter(r => !r.oculta)
    if (rows.length < 2 || !visibles.length || visibles.length === rows.length) return null
    return {
      ids: visibles.map(r => Number(r.id)), nicknames: visibles.map(r => String(r.nickname)),
      ocultas: rows.filter(r => r.oculta).map(r => String(r.nickname)),
    }
  } catch (e) {
    console.error('[cuenta vista] no se pudo leer (se ven todas)', u.empresaId, e instanceof Error ? e.message : e)
    return null
  }
}

/** Los ids visibles como lista SQL «1,2» (números leídos de la base, no del usuario). */
const lista = (v: CuentaVista) => v.ids.filter(Number.isInteger).join(',')

/** ` AND <columna> IN (…)` con las cuentas visibles, o '' con todas. */
export function soloCuenta(columna: string, v: CuentaVista | null): string {
  return v && v.ids.length ? ` AND ${columna} IN (${lista(v)})` : ''
}

/** Lo mismo para Pagos ME, que guarda la cuenta con el nombre del portal de MercadoEnvíos (me_pagos.cuenta, p. ej. el
 *  nombre de la persona): se une a la cuenta de ML por me_latidos (el Asistente de esa cuenta), igual que Reportes →
 *  Cobros de envíos ME. Una cuenta sin su Chrome conectado todavía no tiene pagos traídos. */
export function soloCuentaPortal(columna: string, v: CuentaVista | null): string {
  return v && v.ids.length
    ? ` AND ${columna} IN (SELECT l.cuenta FROM me_latidos l WHERE l.conexion_id IN (${lista(v)}) AND l.cuenta IS NOT NULL)`
    : ''
}

/** Para los reportes con filtro de cuenta propio (por nickname): lo pedido, si se ve; si no, las visibles. */
export function cuentasPedidas(pedida: string | null, v: CuentaVista | null): string[] | null {
  if (!v) return pedida ? [pedida] : null
  return pedida && v.nicknames.includes(pedida) ? [pedida] : v.nicknames
}
