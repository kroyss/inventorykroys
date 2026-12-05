// Inventario Básico (03-12-2026, el dueño: «activarlo fácil a los que están como SHOPIT_VE y pasarlos a la fase 2 sin
// interrumpir el básico ni cambiar muchas opciones»).
//
// Cómo encaja: el Básico es el módulo `negocio_ml`; el Completo, `inventario`. El Básico solo rige SIN `inventario`
// (lib/modulos.ts inventarioFase1), así que una empresa puede tener los dos: con `inventario` se comporta como el
// Completo y el Básico queda «en espera»; si pierde `inventario` (termina la prueba o baja de plan) vuelve sola al
// Básico. Pasar a la fase 2 = prender `inventario` (prueba de 15 días, plan Completo o a mano): no se toca nada más.
// Los permisos de los empleados son aparte (basico_* en lib/permisos.ts): pasar no les da costos.
import { dbGlobal } from '@/lib/db'

/** Organizaciones que pueden tener el Básico: los clientes (no la dueña de la plataforma) con Automatizaciones o Completo.
 *  05-12 (el dueño): Esencial NO (antes entraba porque también tiene Preguntas): se reconoce por Pagos ME, que traen
 *  Automatizaciones, Completo y la prueba gratis, y Esencial no. */
const SQL_CLIENTES = `
  SELECT o.id, o.nombre,
         bool_and('negocio_ml' = ANY(e.modulos)) AS basico,
         bool_or('inventario' = ANY(e.modulos)) AS completo
  FROM organizaciones o JOIN empresas e ON e.organizacion_id = o.id
  WHERE o.estado <> 'propietario' AND e.is_active AND 'preguntas' = ANY(e.modulos) AND 'pagos_me' = ANY(e.modulos)
  GROUP BY o.id, o.nombre`

export interface ResumenBasico { total: number; conBasico: number; conCompleto: number; faltan: { id: number; nombre: string; completo: boolean }[] }

export async function resumenBasico(): Promise<ResumenBasico> {
  const { rows } = await dbGlobal().query(`${SQL_CLIENTES} ORDER BY o.nombre`)
  return {
    total: rows.length,
    conBasico: rows.filter(r => r.basico).length,
    conCompleto: rows.filter(r => r.completo).length,
    faltan: rows.filter(r => !r.basico).map(r => ({ id: Number(r.id), nombre: String(r.nombre), completo: !!r.completo })),
  }
}

/** Prende o apaga el Básico en las empresas (con Automatizaciones) de una organización. No toca `inventario`. */
export async function ponerBasico(organizacionId: number, prender: boolean, por: number | null) {
  const { rowCount } = await dbGlobal().query(
    prender
      ? `UPDATE empresas SET modulos = ARRAY(SELECT DISTINCT unnest(modulos || ARRAY['negocio_ml']::text[]))
         WHERE organizacion_id = $1 AND is_active AND 'preguntas' = ANY(modulos) AND 'pagos_me' = ANY(modulos) AND NOT 'negocio_ml' = ANY(modulos)`
      : `UPDATE empresas SET modulos = array_remove(modulos, 'negocio_ml') WHERE organizacion_id = $1 AND 'negocio_ml' = ANY(modulos)`,
    [organizacionId])
  if (rowCount) await dbGlobal().query(
    `INSERT INTO organizacion_eventos (organizacion_id, tipo, detalle, por) VALUES ($1, 'inventario_basico', $2, $3)`,
    [organizacionId, prender ? 'Inventario Básico prendido' : 'Inventario Básico apagado', por])
  return rowCount ?? 0
}

/** Lo prende a TODOS los clientes con Automatizaciones que no lo tienen (también a los que ya tienen el Completo:
 *  ahí queda en espera y los sostiene si algún día pierden el Completo). Devuelve a quiénes se les prendió. */
export async function basicoATodos(por: number | null) {
  const { faltan } = await resumenBasico()
  const hechos: string[] = []
  for (const o of faltan) if (await ponerBasico(o.id, true, por)) hechos.push(o.nombre)
  return hechos
}
