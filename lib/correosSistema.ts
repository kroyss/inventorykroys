// Correos del sistema (10-12-2026, mig. 219; Fase 1 de correos). Avisos de la CUENTA, no publicidad: llegan aunque la
// persona se haya dado de baja de las novedades. Van a los administradores de la organización con correo.
//   - bienvenida: al registrarse (prueba de 15 días o Radar), con «Confirmar mi correo».
//   - confirmar: «Enviarme el enlace» desde Mi cuenta (máximo uno cada 2 minutos).
//   - vence: la prueba o el plan vence en 3 días (si ese día cae sábado o domingo, sale el viernes) · vencio: venció ayer (si no hay un pago en revisión).
//   - creditos_10 / creditos_0 (22-12): queda el 10 % o menos de los créditos de IA / se acabaron.
//   - pago_aprobado / pago_rechazado: el mismo texto que llega por Telegram (lib/cobros.ts).
// Todo pasa por la cola (lib/correo.ts): cada aviso sale una sola vez por (tipo, clave).
import { conEmpresa, dbGlobal } from '@/lib/db'
import { SQL_CUENTA_HABILITADA } from '@/lib/cuenta'
import { errorAuto } from '@/lib/errores'
import { cupoIA, nivelCreditos } from '@/lib/ia'
import type { Country } from '@/lib/types'
import { ORGANIZACION_PLATAFORMA } from '@/lib/empresa'
import { PLANES, RECARGA_IA, creditosPago, type Plan } from '@/lib/planes'
import { esc, urlSistema } from '@/lib/telegram'
import { diaCorreo } from '@/lib/diasHabiles'
import { currentDate } from '@/lib/tz'
import { empujarCola, encolarCorreo, tokenCorreo, urlConfirmar } from '@/lib/correo'

const ddmm = (f: string) => f.split('-').reverse().slice(0, 2).join('/')
const nombrePlan = (p: string | null) => (p && PLANES.find(x => x.id === p)?.nombre) || 'tu plan'
const primerNombre = (n: string | null) => (n ?? '').trim().split(/\s+/)[0] || null

/** Bienvenida al registrarse, con el enlace para confirmar el correo. */
export async function correoBienvenida(userId: number) {
  const { rows: [u] } = await dbGlobal().query(
    `SELECT u.username, u.full_name, NULLIF(u.email, '') AS email, o.estado, to_char(o.prueba_hasta, 'YYYY-MM-DD') AS prueba_hasta
     FROM users u
     JOIN usuario_empresas ue ON ue.user_id = u.id
     JOIN empresas e ON e.id = ue.empresa_id
     JOIN organizaciones o ON o.id = e.organizacion_id
     WHERE u.id = $1 ORDER BY e.id LIMIT 1`, [userId])
  if (!u?.email) return false
  const token = await tokenCorreo(userId)
  const ok = await encolarCorreo({
    userId, para: u.email, tipo: 'bienvenida', clave: `u${userId}`,
    asunto: 'Bienvenido a El Comerciante Digital: confirma tu correo',
    contenido: {
      hola: primerNombre(u.full_name),
      parrafos: [
        u.estado === 'prueba' && u.prueba_hasta
          ? `Tu cuenta ya está lista. Tu prueba gratis está activa hasta el <b>${ddmm(u.prueba_hasta)}</b>.`
          : 'Tu cuenta ya está lista.',
        'Toca el botón para confirmar que este correo es tuyo. Con él recuperas tu clave si la olvidas y te llegan los avisos de tu cuenta.',
      ],
      boton: { texto: 'Confirmar mi correo', url: urlConfirmar(token) },
      nota: `Para entrar usa tu usuario <b>${esc(u.username)}</b> en ${esc(urlSistema('').replace(/^https?:\/\//, ''))}. Si no creaste esta cuenta, ignora este correo.`,
    },
  })
  if (ok) empujarCola()
  return ok
}

/** «Enviarme el enlace» (Mi cuenta). null = enviado; si no, el motivo para mostrar. */
export async function correoConfirmar(userId: number): Promise<string | null> {
  const { rows: [u] } = await dbGlobal().query(
    `SELECT full_name, NULLIF(email, '') AS email, email_confirmado_at IS NOT NULL AS confirmado,
            (SELECT max(creado_at) FROM correos_enviados WHERE user_id = $1 AND tipo IN ('confirmar', 'bienvenida')) > NOW() - interval '2 minutes' AS reciente
     FROM users WHERE id = $1`, [userId])
  if (!u?.email) return 'Primero guarda tu correo'
  if (u.confirmado) return 'Tu correo ya está confirmado'
  if (u.reciente) return 'Ya te lo mandamos hace un momento: revisa tu bandeja (y la carpeta de spam o promociones)'
  const token = await tokenCorreo(userId)
  await encolarCorreo({
    userId, para: u.email, tipo: 'confirmar', clave: `u${userId}:${Date.now()}`,
    asunto: 'Confirma tu correo · El Comerciante Digital',
    contenido: {
      hola: primerNombre(u.full_name),
      parrafos: ['Toca el botón para confirmar que este correo es tuyo. Con él recuperas tu clave si la olvidas y te llegan los avisos de tu cuenta.'],
      boton: { texto: 'Confirmar mi correo', url: urlConfirmar(token) },
      nota: 'Si no lo pediste tú, ignora este correo.',
    },
  })
  empujarCola()
  return null
}

/** Administradores con correo de una organización. */
async function adminsConCorreo(orgId: number) {
  const { rows } = await dbGlobal().query(
    `SELECT DISTINCT ON (u.id) u.id, u.full_name, u.email FROM users u
     JOIN usuario_empresas ue ON ue.user_id = u.id AND ue.role = 'admin'
     JOIN empresas e ON e.id = ue.empresa_id AND e.organizacion_id = $1
     WHERE u.is_active AND NULLIF(u.email, '') IS NOT NULL`, [orgId])
  return rows as { id: number; full_name: string | null; email: string }[]
}

/** 22-12: lo que recibe al renovar el mismo plan. */
const creditosDe = (o: { plan: string | null; escalon: number | null; ciclo: string | null }) => {
  const n = o.plan && o.escalon != null ? creditosPago(o.plan as Plan['id'], o.escalon, o.ciclo) : 0
  return n ? ` Al renovar recibes ${n.toLocaleString('de-DE')} créditos de IA nuevos.` : ''
}

/** Vence en 3 días y venció ayer. La llama el cron de preguntas; manda desde las 9 de la mañana (Caracas). */
export async function avisarVencimientos() {
  const hora = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Caracas', hour: 'numeric', hourCycle: 'h23' }).format(new Date()))
  if (hora < 9 || hora >= 21) return null
  const { rows } = await dbGlobal().query(
    `WITH hoy AS (SELECT (NOW() AT TIME ZONE 'America/Caracas')::date AS d)
     SELECT o.id, o.nombre, o.plan, o.escalon, o.ciclo, x.tipo, x.que, to_char(x.fecha, 'YYYY-MM-DD') AS fecha
     FROM organizaciones o, hoy,
     LATERAL (VALUES
       ('vence',  'prueba', CASE WHEN o.estado = 'prueba' AND o.prueba_hasta BETWEEN hoy.d + 2 AND hoy.d + 5 THEN o.prueba_hasta END),
       ('vence',  'plan',   CASE WHEN o.estado = 'activo' AND o.plan_hasta BETWEEN hoy.d + 2 AND hoy.d + 5 THEN o.plan_hasta END),
       ('vencio', 'prueba', CASE WHEN o.estado = 'prueba' AND o.prueba_hasta = hoy.d - 1 THEN o.prueba_hasta END),
       ('vencio', 'plan',   CASE WHEN o.estado = 'vencido' AND o.motivo_pausa = 'plan' AND o.plan_hasta = hoy.d - 1 THEN o.plan_hasta END)
     ) AS x(tipo, que, fecha)
     WHERE x.fecha IS NOT NULL AND NOT o.interna AND o.id <> $1
       AND NOT EXISTS (SELECT 1 FROM organizacion_cobros k WHERE k.organizacion_id = o.id AND k.estado = 'revision')`,
    [ORGANIZACION_PLATAFORMA])
  let n = 0
  const hoy = currentDate()
  for (const o of rows) {
    // 22-12: el día que toca (o el siguiente, si ese día no pudo salir); la clave evita que se repita.
    if (o.tipo === 'vence' && hoy < diaCorreo(o.fecha)) continue
    const f = ddmm(o.fecha)
    const prueba = o.que === 'prueba'
    const c = o.tipo === 'vence'
      ? {
        asunto: prueba ? `Tu prueba gratis termina el ${f}` : `Tu plan vence el ${f}`,
        parrafos: [prueba
          ? `La prueba gratis de <b>${esc(o.nombre)}</b> termina el <b>${f}</b>. Para seguir sin cortes, elige tu plan y paga por Pago Móvil desde Mi plan. Todos los planes incluyen créditos de IA cada mes.`
          : `El plan ${esc(nombrePlan(o.plan))} de <b>${esc(o.nombre)}</b> vence el <b>${f}</b>. Puedes renovarlo desde ya en Mi plan: el nuevo período empieza cuando termine el actual.${creditosDe(o)}`],
        boton: { texto: 'Ver Mi plan', url: urlSistema('/mi-plan') },
      }
      : {
        asunto: prueba ? 'Tu prueba gratis terminó' : 'Tu plan venció',
        parrafos: [
          prueba ? `La prueba gratis de <b>${esc(o.nombre)}</b> terminó el <b>${f}</b>.` : `El plan de <b>${esc(o.nombre)}</b> venció el <b>${f}</b>.`,
          'Tus datos siguen guardados: al pagar tu plan, todo vuelve a funcionar como lo dejaste.',
        ],
        boton: { texto: 'Elegir mi plan', url: urlSistema('/renovar') },
      }
    for (const u of await adminsConCorreo(o.id)) {
      if (await encolarCorreo({
        userId: u.id, para: u.email, tipo: o.tipo, clave: `u${u.id}:o${o.id}:${o.que}:${o.fecha}`, asunto: c.asunto,
        contenido: { hola: primerNombre(u.full_name), parrafos: c.parrafos, boton: c.boton },
      })) n++
    }
  }
  return n ? { encolados: n } : null
}

/** Asunto y texto del aviso de créditos (aparte para probarlo sin base). */
export function textoCreditos(nivel: 'poco' | 'agotado', empresa: string, quedan: number) {
  const recarga = `Puedes recargar desde $${RECARGA_IA.precio} en Mi plan, y esas recargas no vencen.`
  return nivel === 'agotado'
    ? { asunto: 'Se acabaron tus créditos de IA', parrafos: [
      `La IA de <b>${esc(empresa)}</b> ya no responde. Tus respuestas rápidas y las parecidas siguen funcionando.`,
      `${recarga} La IA vuelve cuando confirmemos tu pago.`] }
    : { asunto: `Te quedan ${quedan.toLocaleString('de-DE')} créditos de IA`, parrafos: [
      `A <b>${esc(empresa)}</b> le queda el 10 % o menos de sus créditos de IA. Cuando se acaben, la IA deja de responder.`, recarga] }
}

let ultimaCreditos = 0
/**
 * Créditos de IA (22-12, el dueño): al 10 % y al agotarse, como por Telegram (muchos no lo tienen conectado). Una vez por
 * nivel y por saldo recibido (la clave lleva lo recibido: una recarga o una cuota nueva lo reinicia). La llama el cron de
 * preguntas; mira cada 10 minutos. Si ya reportó un pago que está en revisión no se le manda.
 */
export async function avisarCreditos() {
  if (Date.now() - ultimaCreditos < 600_000) return null
  ultimaCreditos = Date.now()
  const { rows } = await dbGlobal().query(
    `SELECT e.id, e.nombre, e.country, o.id AS org FROM empresas e JOIN organizaciones o ON o.id = e.organizacion_id
     WHERE e.is_active AND ${SQL_CUENTA_HABILITADA} AND NOT o.interna AND o.id <> $1 AND e.ia_limite_mes IS NOT NULL
       AND EXISTS (SELECT 1 FROM ia_creditos c WHERE c.empresa_id = e.id)
       AND NOT EXISTS (SELECT 1 FROM organizacion_cobros k WHERE k.organizacion_id = o.id AND k.estado = 'revision')
     ORDER BY e.id`, [ORGANIZACION_PLATAFORMA])
  let n = 0
  for (const e of rows) {
    try {
      const c = await conEmpresa(e.id, e.country as Country, db => cupoIA(db, e.id))
      const nivel = nivelCreditos(c)
      if (!nivel) continue
      const t = textoCreditos(nivel, e.nombre, c.quedan ?? 0)
      for (const u of await adminsConCorreo(e.org)) {
        if (await encolarCorreo({
          userId: u.id, para: u.email, tipo: nivel === 'agotado' ? 'creditos_0' : 'creditos_10', clave: `u${u.id}:e${e.id}:${c.recibidos ?? 0}`, asunto: t.asunto,
          contenido: { hola: primerNombre(u.full_name), parrafos: t.parrafos, boton: { texto: 'Recargar créditos', url: urlSistema('/mi-plan?compra=recarga') } },
        })) n++
      }
    } catch (err) {
      console.error('[correos créditos]', e.id, err instanceof Error ? err.message : err)
      errorAuto('correos', err, e.id)
    }
  }
  return n ? { encolados: n, revisadas: rows.length } : null
}

/** Pago aprobado / rechazado: el mismo texto del aviso de Telegram (HTML con <b>), pasado a correo. */
export async function correoPago(userId: number, tipo: 'pago_aprobado' | 'pago_rechazado', clave: string, html: string) {
  const { rows: [u] } = await dbGlobal().query(
    `SELECT full_name, NULLIF(email, '') AS email FROM users WHERE id = $1 AND is_active`, [userId])
  if (!u?.email) return
  const lineas = html.split('\n').map(l => l.trim()).filter(Boolean)
  const asunto = (lineas.shift() ?? '').replace(/<[^>]+>/g, '').replace(/^[^\p{L}]+/u, '').trim() || 'Tu pago'
  await encolarCorreo({
    userId, para: u.email, tipo, clave, asunto: `${asunto} · El Comerciante Digital`,
    contenido: { hola: primerNombre(u.full_name), parrafos: lineas, boton: { texto: 'Ver Mi plan', url: urlSistema('/mi-plan') } },
  })
  empujarCola()
}
