// «Ver una sola cuenta» (08-12-2026, el dueño; migración 216). Una empresa con 2 o más cuentas de MercadoLibre puede
// mirar UNA sola: cada usuario la elige (botón «Cuentas de MercadoLibre» de Automatizaciones o el aviso «Viendo solo X»)
// y queda guardada en él (usuario_empresas.cuenta_vista), así en el celular y en la PC ve lo mismo. Por defecto: todas.
//
// Es un FILTRO DE LECTURA, explícito en cada consulta que lo usa (nada escondido en la conexión):
//   · Se filtra lo que es de una cuenta: Preguntas, Mensajes, Calificaciones, Reputación, Stock (agotadas), Publicaciones,
//     Pagos ME, los números del menú y, en el Inventario Básico, el Inicio y Reportes de ventas de ML.
//   · NO se filtra: Despachos y Reportador (la jornada es una sola para todas las cuentas), lo del negocio (productos,
//     inventario, compras, costos, Mi IA, plan), la IA automática, los crons ni Telegram.
//   · Nunca cambia lo que se guarda ni lo que se manda a ML: solo qué filas se muestran.
import type { Pool } from 'pg'
import type { Session } from 'next-auth'

export interface CuentaVista { id: number; nickname: string }

/** El usuario cuya elección vale: en «Ver como» / soporte, la de la persona que se está mirando. */
export function usuarioDeVista(u: Session['user']): number {
  return Number(u.soporte?.usuarioId ?? u.verComo?.id ?? u.id)
}

/** La cuenta elegida, o null = todas. Solo vale si esa cuenta sigue ACTIVA en la empresa (RLS) y la empresa tiene
 *  2 o más activas; si no, todas (se desconectó o quedó una sola). Si la lectura falla se ven todas y queda en el log
 *  (ver de más es preferible a esconder ventas o preguntas). */
export async function leerCuentaVista(db: Pool, u: Session['user']): Promise<CuentaVista | null> {
  try {
    const { rows: [r] } = await db.query(
      `SELECT c.id, c.nickname FROM usuario_empresas ue
       JOIN ml_conexiones c ON c.id = ue.cuenta_vista AND c.estado = 'activa'
       WHERE ue.user_id = $1 AND ue.empresa_id = $2
         AND (SELECT COUNT(*) FROM ml_conexiones WHERE estado = 'activa') >= 2`,
      [usuarioDeVista(u), u.empresaId])
    return r ? { id: Number(r.id), nickname: String(r.nickname) } : null
  } catch (e) {
    console.error('[cuenta vista] no se pudo leer (se ven todas)', u.empresaId, e instanceof Error ? e.message : e)
    return null
  }
}

/** ` AND <columna> = <id>` con la cuenta elegida, o '' con todas. El id es un número leído de la base (no del usuario). */
export function soloCuenta(columna: string, v: CuentaVista | null): string {
  return v && Number.isInteger(v.id) ? ` AND ${columna} = ${v.id}` : ''
}

/** Lo mismo para Pagos ME, que guarda la cuenta con el nombre del portal de MercadoEnvíos (me_pagos.cuenta, p. ej. el
 *  nombre de la persona): se une a la cuenta de ML por me_latidos (el Asistente de esa cuenta), igual que Reportes →
 *  Cobros de envíos ME. Una cuenta sin su Chrome conectado todavía no tiene pagos traídos: la lista sale vacía. */
export function soloCuentaPortal(columna: string, v: CuentaVista | null): string {
  return v && Number.isInteger(v.id)
    ? ` AND ${columna} IN (SELECT l.cuenta FROM me_latidos l WHERE l.conexion_id = ${v.id} AND l.cuenta IS NOT NULL)`
    : ''
}
