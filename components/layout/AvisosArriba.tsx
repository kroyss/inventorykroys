import type { Country } from '@/lib/types'
import { avisoCuenta } from './AvisoCuenta'
import { avisosConexionML } from './AvisoConexionML'
import { avisoInventario } from './AvisoInventario'
import AvisosLista, { type ItemAviso } from './AvisosLista'

// «Avisos de tu cuenta» (20-11): junta los avisos de arriba de todas las pantallas en un solo recuadro (AvisosLista).
// Orden de importancia: cortada/vencida y ML desconectada (rojo) → créditos agotados (rojo) → conectar ML para que
// arranque la prueba → por vencer / pago en revisión → créditos bajos → prueba que empezó / días que quedan → ofertas
// (Inventario). 05-12 (el dueño): sale el aviso «Radar PRO activo»; el Radar se muestra con su ícono en el menú.
// Si uno falla, los demás salen igual.
export default async function AvisosArriba({ organizacionId, esAdmin, empresaId, country, puedeReconectar }: {
  organizacionId: number; esAdmin: boolean; empresaId: number; country: Country; puedeReconectar: boolean
}) {
  const [cuenta, ml, inventario] = await Promise.all([
    avisoCuenta(organizacionId, esAdmin).catch(() => null),
    avisosConexionML({ empresaId, country, puedeReconectar, esAdmin }).catch(() => [] as ItemAviso[]),
    avisoInventario(organizacionId, esAdmin).catch(() => null),
  ])
  const items = [cuenta, ...ml, inventario].filter((x): x is ItemAviso => !!x)
  if (!items.length) return null
  return <AvisosLista items={items} />
}
