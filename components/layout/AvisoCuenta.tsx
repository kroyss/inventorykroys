import Link from '@/components/ui/Link'
import { dbGlobal } from '@/lib/db'
import { DIAS_PRUEBA } from '@/lib/cuenta'
import { corteQueLeToca } from '@/lib/fundadoresCorte'
import { textoCorte } from '@/lib/fundadoresCortes'
import AvisoCorte from './AvisoCorte'
import ContactoDudas from './ContactoDudas'
import ProbarInventario from './ProbarInventario'
import { PLANES } from '@/lib/planes'
import { OFERTA_PRUEBA_DESDE, OFERTA_PRUEBA_HASTA } from '@/lib/pruebaInventario'
import type { ItemAviso } from './AvisosLista'

// Aviso arriba de todas las pantallas sobre la cuenta de la organización (lib/cuenta.ts):
//  - prueba esperando conexión (migración 067): "tus días empiezan al conectar ML" (el número solo a
//    los Fundadores; a una prueba normal no, así los videos sirven para todos);
//  - prueba corriendo: el primer día, "¡tus días empezaron!"; después una línea discreta con lo que
//    queda (así el cliente sabe que ya corren); desde AVISAR_DESDE días antes, el aviso de vencimiento.
// Plan pagado (mig 138): el mismo aviso de vencimiento, los mismos días (05-11, el dueño: unificar, 5 días, rojo los
// últimos 2). Si ya reportó un pago que está en revisión (Mi plan → Plataforma → Cobros), en vez de "vence" un aviso
// verde de que lo recibimos (la cuenta no se pausa mientras esté en revisión).
// 25-11 (el dueño): los avisos de la PRUEBA llevan «¿Dudas? Escríbenos aquí · Telegram · Instagram» (ContactoDudas);
// 25-11 también el de vencimiento del PLAN pagado (texto corto «¿Dudas?» para no saturar).
// 30-11 (el dueño): el ámbar se acorta (fecha + Pagar + ¿Dudas?); «si no pagas se pausa…» queda para el rojo (mañana/hoy).
// Y en los últimos 7 a 2 días de la PRUEBA, el admin sin Inventario ve «📦 Activa Prueba Inventario Gratis →»
// (ProbarInventario, lib/pruebaInventario.ts): va dentro de este aviso porque arriba se ve una sola franja.
// 05-12 (el dueño): en la MISMA línea del vencimiento va el Radar: «Tu prueba gratis y la del Radar vencen…», «Tu plan y tu
// Radar PRO vencen…» o, si el PRO pagado sigue después, «…; Radar PRO hasta el …». Si solo vence el Radar PRO (plan lejos),
// una línea compacta propia (AvisoRadarPro). Solo si la cuenta tiene el Radar (módulo 'radar').
const AVISAR_DESDE = 5

function ddmm(f: string) { return `${f.slice(8, 10)}/${f.slice(5, 7)}` }
function diaSiguiente(f: string) {
  const d = new Date(`${f}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10)
}

function AvisoVence({ que, hasta, quedan, esAdmin, inventario, radar = false, radarPro = null }: {
  que: 'prueba' | 'plan'; hasta: string; quedan: number; esAdmin: boolean; inventario?: string[] | null
  radar?: boolean; radarPro?: string | null
}) {
  const rojo = quedan <= 1
  // El Radar se corta con la prueba o el plan; el PRO pagado que sigue después se nombra aparte.
  const proDespues = que === 'plan' && radar && !!radarPro && radarPro > hasta
  const junto = radar && !proDespues
  const v = junto && (que === 'prueba' || radarPro) ? 'vencen' : 'vence'
  const sujeto = que === 'prueba' ? (junto ? 'Tu prueba gratis y la del Radar' : 'Tu prueba gratis') : (junto && radarPro ? 'Tu plan y tu Radar PRO' : 'Tu plan')
  const cuando = quedan === 0 ? <b>{v} HOY</b> : quedan === 1 ? <b>{v} mañana</b> : <>{v} el <b>{ddmm(hasta)}</b> (quedan {quedan} días)</>
  return (
    <div className={`border-b text-center text-sm py-2 px-4 ${rojo ? 'bg-red-50 border-red-200 text-red-900' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
      {sujeto} {cuando}{proDespues && <>; Radar PRO hasta el <b>{ddmm(radarPro!)}</b></>}.
      {rojo && <> Si no pagas, el {ddmm(diaSiguiente(hasta))} la cuenta se pausa; tus datos se conservan.</>}{' '}
      {esAdmin ? <Link href="/mi-plan" className="underline font-semibold whitespace-nowrap">Pagar mi plan →</Link> : '(El pago lo hace el administrador de la cuenta.)'}
      {inventario && <> <span className="whitespace-nowrap">·</span> <ProbarInventario hasta={ddmm(hasta)} incluye={inventario}
        claseBoton="font-semibold text-sky-800 underline underline-offset-2 hover:text-sky-950" /></>}
      {' '}<span className="whitespace-nowrap">·</span> <ContactoDudas />
    </div>
  )
}

function AvisoRadarPro({ hasta, quedan, esAdmin }: { hasta: string; quedan: number; esAdmin: boolean }) {
  return (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 text-center text-sm py-2 px-4">
      Tu Radar PRO {quedan === 0 ? <b>vence HOY</b> : quedan === 1 ? <b>vence mañana</b> : <>vence el <b>{ddmm(hasta)}</b> ({quedan} días)</>}.{' '}
      {esAdmin ? <Link href="/mi-plan" className="underline font-semibold whitespace-nowrap">Agregar un mes →</Link> : '(Lo agrega el administrador.)'}
    </div>
  )
}

function AvisoPagoEnRevision() {
  return (
    <div className="bg-lime-50 border-b border-lime-200 text-lime-900 text-center text-sm py-2 px-4">
      ✓ Recibimos tu pago, lo estamos confirmando. Tu cuenta sigue activa.
    </div>
  )
}

/** 20-11: devuelve el aviso (o null) para el recuadro «Avisos de tu cuenta» (AvisosArriba): de estos sale uno solo a la vez. */
export async function avisoCuenta(organizacionId: number, esAdmin: boolean): Promise<ItemAviso | null> {
  // Plazo de su corte de Fundadores sin MercadoLibre (lib/fundadoresCortes.ts): reemplaza al aviso de abajo.
  const corte = await corteQueLeToca(organizacionId).catch(() => null)
  // El texto de la fecha sale del servidor (el navegador podría escribir la hora distinto y no coincidir).
  if (corte) return { id: 'corte', nivel: 'rojo', orden: 10, nodo: <AvisoCorte hasta={corte} corto={textoCorte(corte)} largo={textoCorte(corte, true)} esAdmin={esAdmin} /> }
  const { rows: [o] } = await dbGlobal().query(
    `SELECT estado, fundador, prueba_dias, to_char(prueba_hasta, 'YYYY-MM-DD') AS hasta,
            prueba_hasta - (NOW() AT TIME ZONE 'America/Caracas')::date AS quedan,
            to_char(plan_hasta, 'YYYY-MM-DD') AS plan_hasta, plan_hasta - (NOW() AT TIME ZONE 'America/Caracas')::date AS plan_quedan,
            EXISTS (SELECT 1 FROM organizacion_cobros k WHERE k.organizacion_id = organizaciones.id AND k.estado = 'revision' AND k.tipo = 'plan') AS en_revision,
            interna,
            -- 05-12: el Radar va en la misma línea del vencimiento (PRO vigente = hasta cuándo).
            EXISTS (SELECT 1 FROM empresas e WHERE e.organizacion_id = organizaciones.id AND 'radar' = ANY(e.modulos)) AS con_radar,
            CASE WHEN radar_pro_hasta >= (NOW() AT TIME ZONE 'America/Caracas')::date THEN to_char(radar_pro_hasta, 'YYYY-MM-DD') END AS radar_pro,
            radar_pro_hasta - (NOW() AT TIME ZONE 'America/Caracas')::date AS radar_pro_quedan,
            -- 30-11: ¿le toca la oferta de Inventario de las cuentas en prueba? (nunca lo probó y no lo tiene)
            (inventario_prueba_hasta IS NULL AND NOT EXISTS (SELECT 1 FROM empresas e WHERE e.organizacion_id = organizaciones.id
               AND 'inventario' = ANY(e.modulos))) AS sin_inventario
     FROM organizaciones WHERE id = $1`, [organizacionId]).catch(() => ({ rows: [] }))
  if (o?.interna) return null   // cuenta interna (mig. 172): no vence
  // Plan pagado (mig 138): aviso desde AVISAR_DESDE días antes; al día siguiente del vencimiento se pausa sola.
  if (o?.estado === 'activo' && o.plan_hasta) {
    const q = Number(o.plan_quedan)
    if (q > AVISAR_DESDE) {
      // Plan lejos de vencer pero el Radar PRO se termina: línea compacta propia (mismos días que el plan).
      const rq = Number(o.radar_pro_quedan)
      if (o.con_radar && o.radar_pro && rq >= 0 && rq <= AVISAR_DESDE)
        return { id: 'radar_pro', nivel: 'ambar', orden: 50, nodo: <AvisoRadarPro hasta={o.radar_pro} quedan={rq} esAdmin={esAdmin} /> }
      return null
    }
    if (q < 0) return null
    if (o.en_revision) return { id: 'revision', nivel: 'verde', orden: 45, nodo: <AvisoPagoEnRevision /> }
    return { id: 'vence', nivel: q <= 1 ? 'rojo' : 'ambar', orden: q <= 1 ? 15 : 40, nodo: <AvisoVence que="plan" hasta={o.plan_hasta} quedan={q} esAdmin={esAdmin} radar={o.con_radar} radarPro={o.radar_pro} /> }
  }
  if (!o || o.estado !== 'prueba' || !o.hasta) return null
  const quedan = Number(o.quedan)

  // Esperando conexión, salvo que ya pasaron los días de espera (los días corren solos).
  if (o.prueba_dias != null && quedan >= o.prueba_dias) {
    return { id: 'conectar', nivel: 'ambar', orden: 35, nodo: (
      <div className="bg-lime-50 border-b border-lime-200 text-lime-900 text-center text-sm py-2 px-4">
        {o.fundador ? <>Tus <b>{o.prueba_dias} días gratis de Fundador</b></> : <>Tus <b>días gratis</b></>} empiezan cuando conectes tu primera cuenta de MercadoLibre
        {quedan - o.prueba_dias <= 3 ? <> (si no, empiezan solos {quedan - o.prueba_dias === 0 ? 'hoy' : `en ${quedan - o.prueba_dias} día${quedan - o.prueba_dias === 1 ? '' : 's'}`})</> : null}.{' '}
        {esAdmin && <Link href="/conectar" className="underline font-semibold whitespace-nowrap">Conectar ahora →</Link>}
      </div>
    ) }
  }
  if (quedan < 0) return null
  const inventario = esAdmin && o.sin_inventario && quedan >= OFERTA_PRUEBA_HASTA && quedan <= OFERTA_PRUEBA_DESDE
    ? PLANES.find(p => p.id === 'completo')?.incluye ?? [] : null
  if (quedan > AVISAR_DESDE) {
    const total = o.fundador ? DIAS_PRUEBA.fundador : DIAS_PRUEBA.normal
    // Recién empezados (hoy o ayer): confirmación en verde.
    if (quedan >= total - 1) {
      return { id: 'empezo', nivel: 'verde', orden: 60, nodo: (
        <div className="bg-lime-50 border-b border-lime-200 text-lime-900 text-center text-sm py-2 px-4">
          ✓ ¡Listo! {o.fundador ? <>Tus <b>{total} días gratis de Fundador</b> ya empezaron</> : <>Tu <b>prueba gratis</b> ya empezó</>}: va hasta el <b>{ddmm(o.hasta)}</b>.{' '}
          <ContactoDudas texto="Si te trabas en algo:" />
        </div>
      ) }
    }
    return { id: 'prueba', nivel: 'gris', orden: 70, nodo: (
      <div className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 text-center text-xs py-1.5 px-4">
        {o.fundador ? 'Prueba gratis de Fundador' : 'Prueba gratis'}: quedan <b className="num">{quedan} días</b> (hasta el {ddmm(o.hasta)}).{' '}
        {inventario && <><ProbarInventario hasta={ddmm(o.hasta)} incluye={inventario}
          claseBoton="font-semibold text-sky-800 underline underline-offset-2 hover:text-sky-950" />{' '}<span className="whitespace-nowrap">·</span>{' '}</>}
        <ContactoDudas />
      </div>
    ) }
  }
  if (o.en_revision) return { id: 'revision', nivel: 'verde', orden: 45, nodo: <AvisoPagoEnRevision /> }
  return { id: 'vence', nivel: quedan <= 1 ? 'rojo' : 'ambar', orden: quedan <= 1 ? 15 : 40, nodo: <AvisoVence que="prueba" hasta={o.hasta} quedan={quedan} esAdmin={esAdmin} inventario={inventario} radar={o.con_radar} /> }
}
