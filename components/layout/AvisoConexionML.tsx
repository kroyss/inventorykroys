import ContactoDudas from './ContactoDudas'
import Link from '@/components/ui/Link'
import { conEmpresa } from '@/lib/db'
import type { Country } from '@/lib/types'
import { creditosPorVencer, cupoIA, nivelCreditos } from '@/lib/ia'
import type { ItemAviso } from './AvisosLista'

// Aviso arriba de todas las pantallas cuando una cuenta de MercadoLibre de la empresa quedó DESCONECTADA sola
// (ML retiró el permiso o el token no se pudo renovar, lib/ml.ts): mientras tanto no se traen ni responden preguntas,
// mensajes ni ventas de esa cuenta. Idea tomada de Mercasist (07-11, docs/analisis-mercasist.md, Fase 1.2).
// La que desconectó una persona desde el sistema no se avisa (lo hizo a propósito).
// conEmpresa (no dbEmpresa): el layout no debe tomar la conexión dedicada del request (caída 06-10).
// 09-11 (el dueño): también el aviso de créditos de IA (queda el 10% / se acabaron), en la misma conexión.
// 20-11: devuelve los avisos (créditos y cuentas caídas) para el recuadro «Avisos de tu cuenta» (AvisosArriba).
export async function avisosConexionML({ empresaId, country, puedeReconectar, esAdmin }:
  { empresaId: number; country: Country; puedeReconectar: boolean; esAdmin: boolean }): Promise<ItemAviso[]> {
  const { caidas, creditos, vencen } = await conEmpresa(empresaId, country, async db => {
    const caidas = await db.query<{ nickname: string }>(
      `SELECT nickname FROM ml_conexiones
        WHERE estado = 'desconectada' AND COALESCE(ultimo_error, '') NOT IN ('Desconectada desde el sistema', 'Pasada a otra empresa')
        ORDER BY nickname`).then(r => r.rows.map(x => x.nickname))
    const c = await cupoIA(db, empresaId).catch(() => null)
    // 22-12 (el dueño): créditos del plan que vencen en 3 días o menos (línea gris, solo al admin).
    const vencen = c && esAdmin && !nivelCreditos(c) ? await creditosPorVencer(c, empresaId).catch(e => { console.error('[aviso créditos por vencer]', e instanceof Error ? e.message : e); return null }) : null
    return { caidas, vencen, creditos: c && nivelCreditos(c) ? { nivel: nivelCreditos(c)!, quedan: c.quedan ?? 0 } : null }
  }).catch(() => ({ caidas: [] as string[], creditos: null, vencen: null }))
  const avisoCreditos = creditos && (
    <div className={`border-b text-center text-sm py-2 px-4 ${creditos.nivel === 'agotado' ? 'bg-red-50 border-red-200 text-red-900' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
      {creditos.nivel === 'agotado'
        ? <><b>Sin créditos de IA:</b> la IA dejó de responder sola.</>
        : <>Te quedan <b>{creditos.quedan.toLocaleString('de-DE')} créditos de IA</b>.</>}{' '}
      {esAdmin ? <Link href="/mi-plan?compra=recarga" className="underline font-semibold whitespace-nowrap">Recargar →</Link> : '(La recarga la hace el administrador.)'}
      {/* 07-12 (el dueño): más corto y con «¿Dudas?» (chat interno con ticket o Telegram), como los avisos de la prueba. */}
      {' '}<span className="whitespace-nowrap">·</span> <ContactoDudas />
    </div>
  )
  const items: ItemAviso[] = avisoCreditos && creditos
    ? [{ id: 'creditos', nivel: creditos.nivel === 'agotado' ? 'rojo' : 'ambar', orden: creditos.nivel === 'agotado' ? 30 : 50, nodo: avisoCreditos }]
    : []
  if (vencen) items.push({ id: 'creditos_vencen', nivel: 'gris', orden: 65, nodo: (
    <div className="border-b border-neutral-200 bg-neutral-50 px-4 py-1.5 text-center text-xs text-neutral-600">
      Te quedan <b className="num">{vencen.quedan.toLocaleString('de-DE')} créditos de IA</b> de tu plan {vencen.dias <= 0 ? 'solo por hoy' : vencen.dias === 1 ? 'hasta mañana' : `hasta el ${vencen.vence.slice(8, 10)}/${vencen.vence.slice(5, 7)}`}.{' '}
      <Link href="/preguntas" className="underline font-semibold whitespace-nowrap">Usarlos en Preguntas →</Link>
    </div>
  ) })
  if (!caidas.length) return items
  const nombres = caidas.length === 1 ? <b>{caidas[0]}</b> : <>las cuentas <b>{caidas.join(', ')}</b></>
  return [...items, { id: 'ml', nivel: 'rojo', orden: 20, nodo: (
    <div className="bg-red-50 border-b border-red-200 text-red-900 text-center text-sm py-2 px-4">
      {caidas.length === 1 ? <>La cuenta de MercadoLibre </> : null}{nombres} {caidas.length === 1 ? 'está desconectada' : 'están desconectadas'}:
      no se traen ni se responden sus preguntas, mensajes y ventas.{' '}
      {puedeReconectar
        ? <Link href="/cuentas-ml" className="underline font-semibold whitespace-nowrap">Reconectar →</Link>
        : '(Avísale al administrador para que la reconecte.)'}
    </div>
  ) }]
}
