// Avisos de la cuenta (22-12-2026, el dueño: «una sola línea, poco texto, sutil»; antes eran franjas apiladas arriba de todo).
// Los arma el servidor una sola vez y los usan la franja (AvisosArriba), la tarjeta del Inicio y el panel de la campana
// (GET /api/cuenta-avisos). Niveles en lib/avisosCuentaTipos.ts · cuándo se avisa en lib/diasHabiles.ts (3 días hábiles).
// Reglas que vienen de antes: la prueba que espera conectar ML no corre; pago en revisión reemplaza al «vence»; cuenta interna no
// vence; el Radar va en la misma línea del plan; una cuenta de ML que alguien desconectó a propósito no se avisa.
import { dbGlobal, conEmpresa } from '@/lib/db'
import type { Country } from '@/lib/types'
import { DIAS_PRUEBA } from '@/lib/cuenta'
import { corteQueLeToca } from '@/lib/fundadoresCorte'
import { currentDate } from '@/lib/tz'
import { creditosPorVencer, cupoIA, nivelCreditos } from '@/lib/ia'
import { DIAS_DATOS_INVENTARIO, datosHasta, fmtUsd, infoInventario, ofertaPorPrueba, pasarACompleto } from '@/lib/pruebaInventario'
import { cuandoVence, ddmm, diaSiguiente, enAviso, esUrgente } from '@/lib/diasHabiles'
import { porOrden, type AvisoCuenta } from '@/lib/avisosCuentaTipos'

export interface QuienAvisos { userId: number; organizacionId: number; esAdmin: boolean; empresaId: number; country: Country; puedeReconectar: boolean }
const mil = (n: number) => n.toLocaleString('de-DE')
const PAGO_EN_REVISION: AvisoCuenta = { id: 'revision', nivel: 'info', orden: 45, icono: 'listo', titulo: 'Recibimos tu pago', detalle: 'Lo estamos confirmando; tu cuenta sigue activa.' }

export async function avisosDeCuenta(q: QuienAvisos): Promise<AvisoCuenta[]> {
  // Si uno falla, los demás salen igual; y queda en el log (07-12: uno dejó de salir a todos sin que nadie se enterara).
  const cuidar = <T,>(que: string, p: Promise<T>, vacio: T) => p.catch(e => { console.error('[AVISO CUENTA]', que, q.organizacionId, e instanceof Error ? e.message : e); return vacio })
  const [plan, empresa, inventario, cerrados] = await Promise.all([
    cuidar('plan', delPlan(q), null), cuidar('empresa', deEmpresa(q), []), cuidar('inventario', deInventario(q), null),
    cuidar('cerrados', dbGlobal().query(`SELECT avisos_cerrados FROM users WHERE id = $1`, [q.userId]).then(r => (r.rows[0]?.avisos_cerrados ?? {}) as Record<string, string>), {} as Record<string, string>),
  ])
  const hoy = currentDate()
  return [plan, ...empresa, inventario].filter((a): a is AvisoCuenta => !!a).sort(porOrden)
    .map(a => a.nivel === 'pronto' && cerrados[a.id] >= hoy ? { ...a, cerrado: true } : a)
}

function vence(que: 'prueba' | 'plan', hasta: string, hoy: string, o: { radar: boolean; radarPro: string | null; esAdmin: boolean; autom: 'ofrecer' | 'activa' | null }): AvisoCuenta {
  const urgente = esUrgente(hasta, hoy), cuando = cuandoVence(hasta, hoy)
  // El Radar se corta con la prueba o el plan; el PRO pagado que sigue después se nombra aparte.
  const proDespues = que === 'plan' && o.radar && !!o.radarPro && o.radarPro > hasta
  const junto = que === 'plan' && o.radar && !!o.radarPro && !proDespues
  const base = que === 'prueba' ? 'Tu prueba gratis' : 'Tu plan'
  const detalle = urgente ? `El ${ddmm(diaSiguiente(hasta))} se pausa la cuenta.`
    : proDespues ? `Tu Radar PRO sigue hasta el ${ddmm(o.radarPro!)}.`
    : o.autom === 'activa' ? 'Tienes Automatizaciones gratis hasta ese día.' : undefined
  return {
    id: 'vence', nivel: urgente ? 'urgente' : 'pronto', orden: urgente ? 20 : 40, icono: 'reloj',
    titulo: junto ? `Tu plan y tu Radar PRO vencen ${cuando}` : `${base} vence ${cuando}`, corto: `${que === 'prueba' ? 'Tu prueba' : 'Tu plan'} vence ${cuando}`, detalle,
    ...(o.esAdmin ? { accion: { texto: 'Pagar mi plan', corto: 'Pagar', href: '/mi-plan' } } : { sinPermiso: true }),
    ...(o.autom === 'ofrecer' ? { ofertaAutomatizaciones: hasta } : {}),
  }
}

async function delPlan({ organizacionId, esAdmin }: QuienAvisos): Promise<AvisoCuenta | null> {
  const { rows: [o] } = await dbGlobal().query(
    `SELECT estado, fundador, prueba_dias, interna, plan, autom_prueba_hasta IS NOT NULL AS autom_prueba,
            to_char(prueba_hasta, 'YYYY-MM-DD') AS hasta, prueba_hasta - (NOW() AT TIME ZONE 'America/Caracas')::date AS quedan,
            to_char(plan_hasta, 'YYYY-MM-DD') AS plan_hasta, to_char((NOW() AT TIME ZONE 'America/Caracas')::date, 'YYYY-MM-DD') AS hoy,
            EXISTS (SELECT 1 FROM organizacion_cobros k WHERE k.organizacion_id = organizaciones.id AND k.estado = 'revision' AND k.tipo = 'plan') AS en_revision,
            EXISTS (SELECT 1 FROM empresas e WHERE e.organizacion_id = organizaciones.id AND 'radar' = ANY(e.modulos)) AS radar,
            CASE WHEN radar_pro_hasta >= (NOW() AT TIME ZONE 'America/Caracas')::date THEN to_char(radar_pro_hasta, 'YYYY-MM-DD') END AS radar_pro
     FROM organizaciones WHERE id = $1`, [organizacionId])
  if (!o || o.interna) return null
  const hoy = o.hoy as string
  if (o.estado === 'activo' && o.plan_hasta) {
    if (o.plan_hasta < hoy) return null
    if (!enAviso(o.plan_hasta, hoy)) {
      // El plan está lejos pero el Radar PRO se termina: se apaga esa parte, no la cuenta (nunca urgente).
      return o.radar && o.radar_pro && enAviso(o.radar_pro, hoy) ? {
        id: 'radar_pro', nivel: 'pronto', orden: 52, icono: 'reloj', titulo: `Tu Radar PRO vence ${cuandoVence(o.radar_pro, hoy)}`,
        ...(esAdmin ? { accion: { texto: 'Agregar un mes', href: '/mi-plan' } } : { sinPermiso: true }) } : null
    }
    if (o.en_revision) return PAGO_EN_REVISION
    // mig. 213: en Esencial, la prueba de Automatizaciones hasta el vencimiento.
    const autom = o.plan !== 'esencial' ? null : o.autom_prueba ? 'activa' as const : esAdmin ? 'ofrecer' as const : null
    return vence('plan', o.plan_hasta, hoy, { radar: o.radar, radarPro: o.radar_pro, esAdmin, autom })
  }
  if (o.estado !== 'prueba' || !o.hasta) return null
  const quedan = Number(o.quedan)
  if (o.prueba_dias != null && quedan >= o.prueba_dias) {   // esperando que conecte (los días no corren)
    if (await corteQueLeToca(organizacionId).catch(() => null)) return null   // su plazo de Fundador ya se lo dice (AvisoCorteFundador)
    const solos = quedan - o.prueba_dias
    return { id: 'conectar', nivel: 'pronto', orden: 35, icono: 'desconectado', titulo: 'Conecta tu MercadoLibre para empezar tu prueba gratis', corto: 'Conecta tu MercadoLibre',
      detalle: solos <= 3 ? `Si no, empieza sola ${solos === 0 ? 'hoy' : `en ${solos} día${solos === 1 ? '' : 's'}`}.` : o.fundador ? `Son ${o.prueba_dias} días de Fundador.` : undefined,
      ...(esAdmin ? { accion: { texto: 'Conectar ahora', corto: 'Conectar', href: '/conectar' } } : { sinPermiso: true }) }
  }
  if (quedan < 0) return null
  if (enAviso(o.hasta, hoy)) return o.en_revision ? PAGO_EN_REVISION : vence('prueba', o.hasta, hoy, { radar: o.radar, radarPro: null, esAdmin, autom: null })
  const total = o.fundador ? DIAS_PRUEBA.fundador : DIAS_PRUEBA.normal
  return { id: 'prueba', nivel: 'info', orden: 70, icono: 'reloj', titulo: quedan >= total - 1 ? 'Tu prueba gratis ya empezó' : `Prueba gratis: quedan ${quedan} días`, detalle: `Hasta el ${ddmm(o.hasta)}.` }
}

/** Cuentas de ML que se desconectaron solas y créditos de IA. conEmpresa (no dbEmpresa): caída del 06-10. */
async function deEmpresa({ empresaId, country, puedeReconectar, esAdmin }: QuienAvisos): Promise<AvisoCuenta[]> {
  const { caidas, c, vencen, auto } = await conEmpresa(empresaId, country, async db => {
    const caidas = (await db.query<{ nickname: string }>(
      `SELECT nickname FROM ml_conexiones WHERE estado = 'desconectada'
         AND COALESCE(ultimo_error, '') NOT IN ('Desconectada desde el sistema', 'Pasada a otra empresa') ORDER BY nickname`)).rows.map(r => r.nickname)
    const c = await cupoIA(db, empresaId).catch(e => { console.error('[AVISO CUENTA] créditos', empresaId, e instanceof Error ? e.message : e); return null })
    const vencen = c && esAdmin && !nivelCreditos(c) ? await creditosPorVencer(c, empresaId).catch(e => { console.error('[aviso créditos por vencer]', e instanceof Error ? e.message : e); return null }) : null
    // Quedarse sin créditos solo es urgente si la IA estaba respondiendo sola.
    const { rows } = c && nivelCreditos(c) === 'agotado'
      ? await db.query<{ value: string }>(`SELECT value FROM app_settings WHERE key IN ('preguntas_ia_auto', 'mensajes_ia_auto')`) : { rows: [] }
    const auto = rows.some(r => { try { return JSON.parse(r.value)?.modo === 'real' } catch { return false } })
    return { caidas, c, vencen, auto }
  })
  const out: AvisoCuenta[] = []
  if (caidas.length) {
    const una = caidas.length === 1
    out.push({ id: 'ml', nivel: 'urgente', orden: 10, icono: 'desconectado',
      titulo: una ? `${caidas[0]} está desconectada` : `${caidas.length} cuentas de MercadoLibre desconectadas`, corto: una ? `${caidas[0]} desconectada` : `${caidas.length} cuentas desconectadas`,
      detalle: 'No entran preguntas, mensajes ni ventas.', ...(puedeReconectar ? { accion: { texto: 'Reconectar', href: '/cuentas-ml' } } : { sinPermiso: true }) })
  }
  const nivel = c && nivelCreditos(c)
  const recargar = esAdmin ? { accion: { texto: 'Recargar', href: '/mi-plan?compra=recarga' } } : { sinPermiso: true }
  if (c && nivel === 'agotado') {
    out.push({ id: 'creditos', nivel: auto ? 'urgente' : 'info', orden: 30, icono: 'ia', titulo: 'Sin créditos de IA', detalle: auto ? 'La IA dejó de responder sola.' : 'La IA no propone respuestas.', ...recargar })
  } else if (c && nivel === 'poco') {
    out.push({ id: 'creditos', nivel: 'pronto', orden: 50, icono: 'ia', titulo: `Te quedan ${mil(c.quedan ?? 0)} créditos de IA`, creditos: { quedan: c.quedan ?? 0, total: c.limite ?? 0 }, ...recargar })
  }
  if (vencen) {
    out.push({ id: 'creditos_vencen', nivel: 'info', orden: 60, icono: 'ia', titulo: `${mil(vencen.quedan)} créditos de IA por usar`,
      detalle: `${vencen.dias <= 0 ? 'Vencen hoy' : `Vencen ${vencen.dias === 1 ? 'mañana' : `el ${ddmm(vencen.vence)}`}`}.`,
      creditos: { quedan: vencen.quedan, total: c?.plan?.total ?? vencen.quedan }, accion: { texto: 'Usarlos en Preguntas', href: '/preguntas' } })
  }
  return out
}

/** Prueba de Inventario (mig. 193): solo al admin. Al vencer se apaga esa parte, no la cuenta (nunca urgente). */
async function deInventario({ organizacionId, esAdmin }: QuienAvisos): Promise<AvisoCuenta | null> {
  if (!esAdmin) return null
  const i = await infoInventario(organizacionId)
  if (!i || ofertaPorPrueba(i)) return null
  // Con la prueba de la cuenta corriendo, su aviso ya dice cuándo vence todo (mismo día).
  if (i.estado === 'prueba' && i.hasta && i.quedan != null && i.quedan >= 0) return null
  if (!i.hasta || i.quedan == null || i.plan === 'completo') return null
  const hoy = currentDate()
  if (i.quedan >= 0) {
    if (i.completoEnRevision) return { id: 'inventario-revision', nivel: 'info', orden: 46, icono: 'listo', titulo: 'Recibimos tu pago del plan Completo', detalle: 'Lo estamos confirmando; Inventario sigue activo.' }
    if (!enAviso(i.hasta, hoy)) return { id: 'inventario-prueba', nivel: 'info', orden: 72, icono: 'reloj', titulo: `Prueba de Inventario: quedan ${i.quedan} días`, detalle: `Hasta el ${ddmm(i.hasta)}.`, accion: { texto: 'Ver en Mi plan', href: '/mi-plan' } }
    const m = pasarACompleto(i, hoy)
    return { id: 'inventario-vence', nivel: 'pronto', orden: 42, icono: 'reloj', titulo: `Tu prueba de Inventario termina ${cuandoVence(i.hasta, hoy)}`,
      detalle: `${m ? `Sigue con Completo por ${fmtUsd(m.monto)}` : 'Sigue pasando a Completo'}; si no, tus datos se guardan ${DIAS_DATOS_INVENTARIO} días.`, accion: { texto: 'Pasar a Completo', href: '/mi-plan' } }
  }
  const guarda = datosHasta(i.hasta)
  if (i.conInventario || guarda < hoy) return null
  return { id: 'inventario-fin', nivel: 'info', orden: 74, icono: 'reloj', titulo: 'Tu prueba de Inventario terminó', detalle: `Tus datos se guardan hasta el ${ddmm(guarda)}.`, accion: { texto: 'Pasar a Completo', href: '/mi-plan' } }
}
