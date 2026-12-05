import { dbGlobal } from '@/lib/db'
import AvisoRadarProBarra from './AvisoRadarProBarra'
import type { ItemAviso } from './AvisosLista'

/** 12-11 (el dueño): a las cuentas con Radar PRO vigente (mes de regalo o pagado) y el Radar prendido, un aviso arriba con el
 *  botón para entrar. 05-12 (el dueño): el PRO es TODOS los días (antes sábado y domingo): sale cualquier día y se cierra
 *  por semana (lunes a domingo). */
export async function avisoRadarPro(organizacionId: number): Promise<ItemAviso | null> {
  const { rows: [o] } = await dbGlobal().query(
    `SELECT to_char(hoy - (EXTRACT(ISODOW FROM hoy)::int - 1), 'YYYY-MM-DD') AS semana, to_char(o.radar_pro_hasta, 'DD/MM') AS hasta
     FROM (SELECT (NOW() AT TIME ZONE 'America/Caracas')::date AS hoy) h, organizaciones o
     WHERE o.id = $1 AND o.radar_pro_hasta >= hoy
       AND EXISTS (SELECT 1 FROM empresas e WHERE e.organizacion_id = o.id AND 'radar' = ANY(e.modulos))`,
    [organizacionId]).catch(() => ({ rows: [] }))
  if (!o) return null
  // Se cierra con su ✕ hasta la semana siguiente (la misma llave que lee el recuadro para no contarlo).
  return { id: 'radar', nivel: 'info', orden: 80, oferta: true, cerrar: `radarpro:${o.semana}`, nodo: <AvisoRadarProBarra semana={o.semana} hasta={o.hasta} url="/api/radar/entrar" /> }
}
