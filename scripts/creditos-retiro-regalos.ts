// 22-12-2026 (el dueño): solo lo COMPRADO queda sin vencer. Quita lo que sobra de los regalos de las reglas viejas (500 de la
// prueba y el del primer plan) a los clientes con plan: agrega una fila negativa por lo que queda (reversible: borrar la
// fila). No toca los créditos del plan, ni cuentas internas, ni a quien haya comprado o recibido un regalo a mano (lo dice).
// Sin APLICAR=1 solo muestra. Repetirlo no hace nada: ya queda en 0.
import { conEmpresa, dbGlobal } from '../lib/db'
import { cupoIA } from '../lib/ia'
async function main() {
  const { rows } = await dbGlobal().query(
    `SELECT e.id, e.nombre, e.country, EXISTS (SELECT 1 FROM ia_creditos c WHERE c.empresa_id = e.id AND c.motivo IN ('recarga', 'regalo')) AS compro
     FROM empresas e JOIN organizaciones o ON o.id = e.organizacion_id
     WHERE o.estado IN ('activo', 'vencido') AND NOT o.interna AND e.ia_limite_mes IS NOT NULL ORDER BY e.id`)
  let total = 0, n = 0
  for (const e of rows) {
    const c = await conEmpresa(e.id, e.country, db => cupoIA(db, e.id))
    if (!c.guardados) continue
    if (e.compro) { console.log(`SE SALTA (tiene recargas o regalos a mano): ${e.nombre} ${c.guardados}`); continue }
    total += c.guardados; n++
    if (process.env.APLICAR === '1') await dbGlobal().query(
      `INSERT INTO ia_creditos (empresa_id, motivo, creditos, nota) VALUES ($1, 'transicion', $2, 'Retiro de regalos de las reglas anteriores (22-12)')`, [e.id, -c.guardados])
    console.log(`${e.nombre}: ${c.guardados} → 0 · le quedan ${c.plan?.quedan ?? 0} del plan`)
  }
  console.log(`${process.env.APLICAR === '1' ? 'APLICADO' : 'SOLO MUESTRA'}: ${n} clientes, ${total} créditos`); process.exit(0)
}
main().catch(e => { console.error(e); process.exit(1) })
