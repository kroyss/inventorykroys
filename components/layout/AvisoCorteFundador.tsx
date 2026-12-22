import { corteQueLeToca } from '@/lib/fundadoresCorte'
import { textoCorte } from '@/lib/fundadoresCortes'
import AvisoCorte from './AvisoCorte'

/** Plazo de su corte de Fundadores sin MercadoLibre (lib/fundadoresCortes.ts). El texto de la fecha sale del servidor (el navegador
 *  podría escribir la hora distinto y no coincidir). */
export default async function AvisoCorteFundador({ organizacionId, esAdmin }: { organizacionId: number; esAdmin: boolean }) {
  const corte = await corteQueLeToca(organizacionId).catch(e => { console.error('[AVISO CUENTA] corte', organizacionId, e instanceof Error ? e.message : e); return null })
  return corte ? <AvisoCorte hasta={corte} corto={textoCorte(corte)} largo={textoCorte(corte, true)} esAdmin={esAdmin} /> : null
}
