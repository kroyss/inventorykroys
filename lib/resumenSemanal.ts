// Resumen por correo (10-12-2026, mig. 220; el dueño: «un cierre los sábados de cómo va el negocio, que llegue solo»).
// Los SÁBADOS desde las 9 a. m. (Caracas), por cada empresa con MercadoLibre conectado y la cuenta habilitada
// (prueba vigente, plan activo o propietaria), a sus administradores con correo:
//   · semanal (predeterminado): del sábado pasado al viernes (ayer), contra la semana anterior;
//   · mensual (users.resumen_frecuencia = 'mensual'): el PRIMER sábado del mes, el mes anterior contra el de antes;
//   · 'no': nada.
// Llega en TODOS los planes: ventas, preguntas, mensajes y calificaciones salen de MercadoLibre y se sincronizan con
// «Preguntas», que traen los tres. Período sin ventas ni preguntas = no se manda.
// SUGERENCIAS (el dueño: «sin ser invasivo»): solo en el resumen del primer sábado del mes, una sola, la primera que
// aplique (lista SUGERENCIAS). Si a esa persona ya se le mostró la misma 2 veces y no la hizo, se pausa ~6 meses.
// Las de la IA automática solo a quien su plan la trae (Esencial no: no es para venderle un plan).
// Mismas cifras que Reportes → Atención ML (lib/resumenAtencion.ts). Va por la cola (lib/correo.ts), tipo 'resumen',
// clave u<persona>:e<empresa>:<s|m>:<sábado>: uno por período.
import type { Pool } from 'pg'
import { conEmpresa, dbGlobal } from '@/lib/db'
import { SQL_CUENTA_HABILITADA } from '@/lib/cuenta'
import { atencionEntre, cambio, textoMinutos } from '@/lib/resumenAtencion'
import { esc, escA } from '@/lib/correoPlantilla'
import { armarCorreo, empujarCola, encolarCorreo, enviarCorreo, tokenCorreo, urlBaja, type Contenido } from '@/lib/correo'
import { ENTORNO, urlSistema } from '@/lib/telegram'
import { configIA } from '@/lib/iaAutomatica'
import { CLAVE_AUTO as CLAVE_MENSAJES_AUTO } from '@/lib/mensajesIAPrueba'
import { faltanMiIA } from '@/lib/miIA'
import type { Country } from '@/lib/types'
import { SUGERENCIAS, type Sugerencia } from '@/lib/resumenSugerencias'

const POR_PASADA = 8                         // empresas por minuto del cron (cada una son unas pocas consultas)
const n = (x: number) => x.toLocaleString('es-VE')
const ddmm = (f: string) => f.split('-').reverse().slice(0, 2).join('/')
const sumar = (f: string, dias: number) => { const d = new Date(`${f}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + dias); return d.toISOString().slice(0, 10) }
const hoyCaracas = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Caracas' })
// 12-12: hourCycle 'h23' (con hour12:false la medianoche sale «24» y el resumen se mandó a las 00:00, no desde las 9).
const horaCaracas = () => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Caracas', hour: 'numeric', hourCycle: 'h23' }).format(new Date()))
const primerNombre = (s: string | null) => (s ?? '').trim().split(/\s+/)[0] || null
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

export type Periodo = 'semana' | 'mes'
interface Rango { desde: string; hasta: string; antesDesde: string; antesHasta: string }

/** La semana que resume el sábado `sabado`: del sábado anterior al viernes (ayer), y la de antes. */
export function semanaDe(sabado: string): Rango {
  return { desde: sumar(sabado, -7), hasta: sumar(sabado, -1), antesDesde: sumar(sabado, -14), antesHasta: sumar(sabado, -8) }
}
/** El mes anterior al de `hoy`, y el de antes. */
export function mesAnteriorDe(hoy: string): Rango {
  const [y, m] = hoy.split('-').map(Number)
  const ini = (yy: number, mm: number) => new Date(Date.UTC(yy, mm - 1, 1)).toISOString().slice(0, 10)
  const desde = ini(y, m - 1), antesDesde = ini(y, m - 2)
  return { desde, hasta: sumar(ini(y, m), -1), antesDesde, antesHasta: sumar(desde, -1) }
}
const nombreMes = (f: string) => MESES[Number(f.slice(5, 7)) - 1]

// ── Sugerencias ────────────────────────────────────────────────────────────

export { SUGERENCIAS, type Sugerencia }

interface EstadoIA { miIA: boolean; preguntas: boolean; mensajes: boolean }
/** Cuáles aplican hoy a la empresa, en orden. `preguntas`/`respondidas`/`rapidas` son del período del resumen. */
function sugerenciasQueAplican(modulos: string[], ia: EstadoIA, c: { preguntas: number; respondidas: number; rapidas: number }): Sugerencia[] {
  const s: Sugerencia[] = []
  if (modulos.includes('mi_ia') && !ia.miIA) s.push('mi_ia')
  if (modulos.includes('ia_automatica') && ia.miIA && !ia.preguntas && c.preguntas >= 5) s.push('ia_preguntas')
  if (modulos.includes('mensajes_ia') && ia.miIA && ia.preguntas && !ia.mensajes) s.push('ia_mensajes')
  if (c.respondidas >= 10 && c.rapidas / c.respondidas < 0.5) s.push('rapidez')
  return s
}
async function estadoIA(db: Pool): Promise<EstadoIA> {
  const [faltan, cfg, { rows: [m] }] = await Promise.all([
    faltanMiIA(db, 'preguntas'), configIA(db),
    db.query(`SELECT value FROM app_settings WHERE key = $1`, [CLAVE_MENSAJES_AUTO]),
  ])
  let mensajes = false
  try { mensajes = JSON.parse(m?.value ?? '{}').modo === 'real' } catch { /* apagado */ }
  return { miIA: faltan.length === 0, preguntas: cfg.modo === 'real', mensajes }
}

/** La que le toca a esta persona: la primera que aplique y no esté en pausa (2 veces en los últimos ~7,5 meses). */
async function elegirSugerencia(userId: number, empresaId: number, aplican: Sugerencia[]): Promise<Sugerencia | null> {
  if (!aplican.length) return null
  const { rows } = await dbGlobal().query(
    `SELECT sugerencia, COUNT(*)::int AS n FROM correos_enviados
     WHERE tipo = 'resumen' AND user_id = $1 AND clave LIKE $2 AND sugerencia IS NOT NULL
       AND creado_at > NOW() - INTERVAL '7 months 15 days' AND estado <> 'omitido'
     GROUP BY 1`, [userId, `u${userId}:e${empresaId}:%`])
  const veces = new Map(rows.map(r => [r.sugerencia as string, r.n as number]))
  return aplican.find(s => (veces.get(s) ?? 0) < 2) ?? null
}

function bloqueSugerencia(s: Sugerencia, periodo: Periodo, preguntas: number, c: { respondidas: number; rapidas: number }) {
  const cuando = periodo === 'semana' ? 'Esta semana' : 'El mes pasado'
  const T: Record<Sugerencia, { titulo: string; texto: string; enlace: string; ir: string }> = {
    mi_ia: { titulo: 'Tu IA todavía no conoce tu negocio.',
      texto: 'Completa Mi IA (cómo despachas, cómo cobras, tus horarios) y empieza a responder preguntas en segundos, aunque no estés.',
      enlace: 'Configurar Mi IA', ir: '/mi-ia' },
    ia_preguntas: { titulo: `${cuando} te llegaron ${n(preguntas)} preguntas.`,
      texto: 'Con la IA respondiendo sola, tus compradores tienen respuesta en menos de un minuto, también de noche.',
      enlace: 'Activar la IA en Preguntas', ir: '/mi-ia' },
    ia_mensajes: { titulo: 'Tu IA ya responde tus preguntas: súmala a Mensajes.',
      texto: 'Atiende a tus compradores después de la venta (pagos, retiro, envíos) sin que tengas que estar pendiente.',
      enlace: 'Activar la IA en Mensajes', ir: '/mi-ia' },
    rapidez: { titulo: 'Responder rápido vende más.',
      texto: `${cuando} ${n(c.rapidas)} de ${n(c.respondidas)} preguntas se respondieron en menos de 1 hora. Las respuestas rápidas y la IA te ayudan a bajar ese tiempo.`,
      enlace: 'Ir a Preguntas', ir: '/preguntas' },
  }
  const t = T[s]
  return `<div style="margin:20px 0 4px;border:1px solid #e4e4e7;border-left:3px solid #a3e635;border-radius:10px;padding:12px 14px">
<p style="margin:0 0 4px;font-size:14px;font-weight:700;color:#0a0a0a">💡 ${esc(t.titulo)}</p>
<p style="margin:0 0 8px;font-size:14px;line-height:1.5;color:#3f3f46">${esc(t.texto)}</p>
<a href="${escA(urlSistema(t.ir))}" style="font-size:14px;font-weight:700;color:#4d7c0f;text-decoration:none">${esc(t.enlace)} →</a></div>`
}

// ── Cómo se ve ─────────────────────────────────────────────────────────────

const VERDE = '#15803d', ROJO = '#b91c1c', GRIS = '#71717a'
function flecha(ahora: number | null, antes: number | null, periodo: Periodo, menosEsMejor = false) {
  if (ahora == null || antes == null) return `<span style="color:${GRIS}">sin comparar</span>`
  const c = cambio(ahora, antes)
  if (c == null) return `<span style="color:${GRIS}">${periodo === 'semana' ? 'semana anterior' : 'mes anterior'}: 0</span>`
  if (c === 0) return `<span style="color:${GRIS}">${periodo === 'semana' ? 'igual que la anterior' : 'igual que el anterior'}</span>`
  const bueno = menosEsMejor ? c < 0 : c > 0
  return `<span style="color:${bueno ? VERDE : ROJO};font-weight:600">${c > 0 ? '▲' : '▼'} ${Math.abs(c)} %</span> <span style="color:${GRIS}">vs. anterior</span>`
}
const tarjeta = (valor: string, titulo: string, sub: string) =>
  `<td width="33%" valign="top" style="padding:4px"><div style="border:1px solid #e4e4e7;border-radius:12px;padding:12px 12px 10px">
<div style="font-size:24px;font-weight:700;color:#0a0a0a;line-height:1.1">${valor}</div>
<div style="font-size:12px;font-weight:600;color:#3f3f46;margin-top:4px">${titulo}</div>
<div style="font-size:11px;margin-top:4px;line-height:1.35">${sub}</div></div></td>`
const titulo = (t: string) => `<p style="margin:22px 0 8px;font-size:12px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:#71717a">${t}</p>`
const fila = (izq: string, der: string) =>
  `<tr><td style="padding:7px 0;border-bottom:1px solid #f4f4f5;font-size:14px;color:#3f3f46">${izq}</td><td align="right" style="padding:7px 0;border-bottom:1px solid #f4f4f5;font-size:14px;font-weight:600;color:#0a0a0a;white-space:nowrap">${der}</td></tr>`

interface Datos {
  negocio: string; periodo: Periodo; rango: Rango
  a: Awaited<ReturnType<typeof atencionEntre>>
  top: { titulo: string; n: number }[]
  monto: { moneda: string; total: number } | null
  cal: { pos: number; neu: number; neg: number }
  sinResponder: number
  cuenta: string | null
  aplican: Sugerencia[]
}

/** Cifras del período de una empresa (null = sin MercadoLibre conectado). */
async function datosEmpresa(db: Pool, negocio: string, modulos: string[], periodo: Periodo, rango: Rango, cuenta: string | null): Promise<Datos | null> {
  const { rows: [k] } = await db.query(`SELECT COUNT(*)::int AS n FROM ml_conexiones WHERE estado = 'activa'`)
  if (!k.n) return null
  const W = `fecha >= $1::date AND fecha < $2::date + 1 AND COALESCE(estado, '') <> 'cancelled'`
  const [a, { rows: top }, { rows: [m] }, { rows: [cal] }, { rows: [p] }, ia] = await Promise.all([
    atencionEntre(db, rango),
    db.query(`SELECT d->>'titulo' AS titulo, SUM(COALESCE((d->>'cantidad')::int, 1))::int AS n
              FROM ml_ordenes, jsonb_array_elements(detalle) d WHERE ${W} AND d->>'titulo' IS NOT NULL
              GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 3`, [rango.desde, rango.hasta]),
    db.query(`SELECT moneda, SUM(total)::float AS total FROM ml_ordenes WHERE ${W} AND total IS NOT NULL
              GROUP BY moneda ORDER BY COUNT(*) DESC LIMIT 1`, [rango.desde, rango.hasta]),
    db.query(`SELECT COUNT(*) FILTER (WHERE cal_recibida = 'positive')::int AS pos, COUNT(*) FILTER (WHERE cal_recibida = 'neutral')::int AS neu,
                     COUNT(*) FILTER (WHERE cal_recibida = 'negative')::int AS neg
              FROM ml_ordenes WHERE cal_recibida_at >= $1::date AND cal_recibida_at < $2::date + 1`, [rango.desde, rango.hasta]),
    db.query(`SELECT COUNT(*)::int AS n FROM ml_preguntas WHERE estado = 'UNANSWERED'`),
    estadoIA(db).catch(err => { console.error('[CORREO] resumen estado IA', err instanceof Error ? err.message : err); return null }),
  ])
  const aplican = ia ? sugerenciasQueAplican(modulos, ia, a.actual) : []
  return { negocio, periodo, rango, a, top, monto: m ? { moneda: m.moneda, total: m.total } : null, cal, sinResponder: p.n, cuenta, aplican }
}

const MONEDA: Record<string, string> = { VES: 'Bs', USD: 'US$', COP: '$' }
function contenido(d: Datos, sugerencia: Sugerencia | null): { asunto: string; c: Omit<Contenido, 'hola' | 'bajaUrl' | 'bajaTexto'> } {
  const { actual: a, anterior: b } = d.a
  const r = d.rango, P = d.periodo
  const bloques: string[] = []
  // Tiempo de respuesta en minutos enteros (mínimo 1): menos de 1 minuto los dos períodos = igual.
  const medAhora = a.mediana == null ? null : Math.max(1, Math.round(a.mediana))
  const medAntes = b.mediana == null ? null : Math.max(1, Math.round(b.mediana))
  bloques.push(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px -4px 0;table-layout:fixed"><tr>
${tarjeta(n(a.ventas), a.ventas === 1 ? 'Venta' : 'Ventas', flecha(a.ventas, b.ventas, P))}
${tarjeta(n(a.preguntas), a.preguntas === 1 ? 'Pregunta' : 'Preguntas', `<span style="color:${GRIS}">${n(a.respondidas)} respondida${a.respondidas === 1 ? '' : 's'}</span>`)}
${tarjeta(a.mediana == null ? '—' : a.mediana < 1 ? '&lt; 1 min' : esc(textoMinutos(Math.round(a.mediana))), 'En responder',
    a.mediana == null ? `<span style="color:${GRIS}">sin preguntas respondidas</span>` : flecha(medAhora, medAntes, P, true))}
</tr></table>`)
  if (d.monto && d.monto.total > 0) {
    bloques.push(`<p style="margin:10px 0 0;font-size:13px;color:#52525b">Vendiste por <b style="color:#0a0a0a">${MONEDA[d.monto.moneda] ?? esc(d.monto.moneda)} ${n(Math.round(d.monto.total))}</b> en MercadoLibre.</p>`)
  }
  if (d.top.length) {
    bloques.push(titulo('Lo más vendido') + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${
      d.top.map((t, i) => fila(`${i + 1}. ${esc(t.titulo.length > 70 ? `${t.titulo.slice(0, 68)}…` : t.titulo)}`, `${n(t.n)} u.`)).join('')}</table>`)
  }
  const atencion: string[] = []
  if (a.mensajes) atencion.push(fila('Mensajes respondidos', n(a.mensajes)))
  if (a.porIA) atencion.push(fila('Preguntas que respondió la IA sola', n(a.porIA)))
  if (a.respondidas) atencion.push(fila('Respondidas en menos de 1 hora', `${n(a.rapidas)} de ${n(a.respondidas)}`))
  if (d.cal.pos || d.cal.neu || d.cal.neg) atencion.push(fila('Calificaciones recibidas',
    `${n(d.cal.pos)} positiva${d.cal.pos === 1 ? '' : 's'}${d.cal.neu ? ` · ${n(d.cal.neu)} neutral${d.cal.neu === 1 ? '' : 'es'}` : ''}${d.cal.neg ? ` · <span style="color:${ROJO}">${n(d.cal.neg)} negativa${d.cal.neg === 1 ? '' : 's'}</span>` : ''}`))
  if (atencion.length) bloques.push(titulo('Atención a tus compradores') + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${atencion.join('')}</table>`)
  const revisar: string[] = []
  if (d.sinResponder) revisar.push(`${n(d.sinResponder)} pregunta${d.sinResponder === 1 ? '' : 's'} sin responder ahora mismo`)
  if (d.cal.neg) revisar.push(`${n(d.cal.neg)} calificación${d.cal.neg === 1 ? '' : 'es'} negativa${d.cal.neg === 1 ? '' : 's'} ${P === 'semana' ? 'esta semana' : 'el mes pasado'}`)
  if (d.cuenta) revisar.push(d.cuenta)
  if (revisar.length) bloques.push(`<div style="margin:20px 0 4px;border:1px solid #fde68a;background:#fffbeb;border-radius:12px;padding:12px 14px">
<p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#92400e">Para revisar</p>${
    revisar.map(x => `<p style="margin:0 0 4px;font-size:14px;color:#78350f">• ${x}</p>`).join('')}</div>`)
  if (sugerencia) bloques.push(bloqueSugerencia(sugerencia, P, a.preguntas, a))
  const cv = cambio(a.ventas, b.ventas)
  const mes = nombreMes(r.desde)
  return {
    asunto: `${P === 'semana' ? 'Tu semana' : `Tu mes de ${mes}`}: ${n(a.ventas)} venta${a.ventas === 1 ? '' : 's'}${cv ? ` (${cv > 0 ? '▲' : '▼'} ${Math.abs(cv)} %)` : ''} · ${d.negocio}`,
    c: {
      parrafos: [P === 'semana'
        ? `Así le fue a <b>${esc(d.negocio)}</b> en MercadoLibre del sábado ${ddmm(r.desde)} al viernes ${ddmm(r.hasta)}, comparado con la semana anterior.`
        : `Así le fue a <b>${esc(d.negocio)}</b> en MercadoLibre en <b>${mes}</b>, comparado con ${nombreMes(r.antesDesde)}.`],
      bloques: bloques.join('\n'),
      boton: { texto: 'Ver mi negocio', url: urlSistema('/') },
    },
  }
}

/** «Tu prueba termina en 3 días» / «Tu plan vence el dd/mm» si falta poco (para el recuadro Para revisar). */
function lineaCuenta(o: { estado: string; prueba_hasta: string | null; plan_hasta: string | null }, hoy: string) {
  const f = o.estado === 'prueba' ? o.prueba_hasta : o.estado === 'activo' ? o.plan_hasta : null
  if (!f) return null
  const dias = Math.round((Date.parse(f) - Date.parse(hoy)) / 864e5)
  if (dias < 0 || dias > 10) return null
  const que = o.estado === 'prueba' ? 'Tu prueba gratis termina' : 'Tu plan vence'
  return `${que} ${dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : `el ${ddmm(f)} (en ${dias} días)`}: <a href="${urlSistema('/mi-plan')}" style="color:#92400e;font-weight:600">ver Mi plan</a>`
}

const PIE = 'Recibir el resumen una vez al mes o dejar de recibirlo'
const bajaDe = (token: string) => `${urlBaja(token)}&que=resumen`

// ── Envío ──────────────────────────────────────────────────────────────────

/** Empresas ya revisadas este sábado sin nada que mandar (sin ML o sin actividad): no se recalculan cada minuto. */
const sinNada = new Set<string>()

/** Lo llama el cron de preguntas cada minuto; solo hace algo los sábados desde las 9 a. m. */
export async function resumenSemanal() {
  // 12-12: staging no arma el resumen (su base es una copia vieja: al dueño le llegaba otro con cifras que no eran).
  // Para ver cómo sale está «Enviarme el de mi cuenta» (resumenDePrueba).
  if (ENTORNO === 'staging') return null
  const hoy = hoyCaracas()
  if (new Date(`${hoy}T12:00:00Z`).getUTCDay() !== 6 || horaCaracas() < 9) return null
  const primerSabado = Number(hoy.slice(8, 10)) <= 7
  const { rows } = await dbGlobal().query(
    `SELECT e.id AS empresa_id, e.country, e.nombre, e.modulos, o.estado, to_char(o.prueba_hasta, 'YYYY-MM-DD') AS prueba_hasta,
            to_char(o.plan_hasta, 'YYYY-MM-DD') AS plan_hasta, f.periodo,
            json_agg(json_build_object('id', u.id, 'nombre', u.full_name, 'email', lower(u.email))) AS personas
     FROM empresas e
     JOIN organizaciones o ON o.id = e.organizacion_id
     JOIN usuario_empresas ue ON ue.empresa_id = e.id AND ue.role = 'admin'
     JOIN users u ON u.id = ue.user_id
     CROSS JOIN LATERAL (SELECT CASE WHEN u.resumen_frecuencia = 'mensual' THEN 'mes' ELSE 'semana' END AS periodo) f
     WHERE e.is_active AND 'preguntas' = ANY(e.modulos) AND NOT o.interna AND ${SQL_CUENTA_HABILITADA}
       AND u.is_active AND NULLIF(u.email, '') IS NOT NULL AND COALESCE(u.resumen_frecuencia, 'semanal') <> 'no'
       AND (COALESCE(u.resumen_frecuencia, 'semanal') = 'semanal' OR $2)
       AND NOT EXISTS (SELECT 1 FROM correos_enviados c WHERE c.tipo = 'resumen'
                         AND c.clave = 'u' || u.id || ':e' || e.id || ':' || left(f.periodo, 1) || ':' || $1)
     GROUP BY e.id, o.id, f.periodo ORDER BY e.id, f.periodo`, [hoy, primerSabado])
  let encolados = 0, empresas = 0
  for (const e of rows.filter(r => !sinNada.has(`${hoy}:${r.empresa_id}:${r.periodo}`)).slice(0, POR_PASADA)) {
    empresas++
    const periodo = e.periodo as Periodo
    try {
      const rango = periodo === 'semana' ? semanaDe(hoy) : mesAnteriorDe(hoy)
      const d = await conEmpresa(e.empresa_id, e.country as Country,
        db => datosEmpresa(db, e.nombre, e.modulos ?? [], periodo, rango, lineaCuenta(e, hoy)))
      if (!d || (!d.a.actual.ventas && !d.a.actual.preguntas)) { sinNada.add(`${hoy}:${e.empresa_id}:${periodo}`); continue }
      for (const u of e.personas as { id: number; nombre: string | null; email: string }[]) {
        const sug = primerSabado ? await elegirSugerencia(u.id, e.empresa_id, d.aplican) : null
        const { asunto, c } = contenido(d, sug)
        const token = await tokenCorreo(u.id)
        if (await encolarCorreo({
          userId: u.id, para: u.email, tipo: 'resumen', clave: `u${u.id}:e${e.empresa_id}:${periodo[0]}:${hoy}`, asunto, sugerencia: sug,
          contenido: { ...c, hola: primerNombre(u.nombre), bajaUrl: bajaDe(token), bajaTexto: PIE },
        })) encolados++
      }
    } catch (err) {
      console.error(`[CORREO] resumen empresa ${e.empresa_id}`, err instanceof Error ? err.message : err)
    }
  }
  if (encolados) empujarCola()
  return empresas ? { empresas, encolados } : null
}

/** «Enviarme el de mi cuenta» (Plataforma → Correos → Automáticos): el resumen de la empresa en la que está, directo
 *  a su correo y aunque no haya tenido actividad. `sugerencia` fuerza una (para ver cómo se ve; null = ninguna); sin
 *  ella va la primera que le aplica. Devuelve el correo al que salió. */
export async function resumenDePrueba(userId: number, empresaId: number, country: Country,
  o: { periodo?: Periodo; sugerencia?: Sugerencia | null } = {}) {
  const { rows: [u] } = await dbGlobal().query(
    `SELECT u.full_name, NULLIF(u.email, '') AS email, e.nombre, e.modulos, o.estado, to_char(o.prueba_hasta, 'YYYY-MM-DD') AS prueba_hasta,
            to_char(o.plan_hasta, 'YYYY-MM-DD') AS plan_hasta
     FROM users u, empresas e JOIN organizaciones o ON o.id = e.organizacion_id WHERE u.id = $1 AND e.id = $2`, [userId, empresaId])
  if (!u?.email) throw new Error('Tu usuario no tiene correo: agrégalo en Mi cuenta')
  const hoy = hoyCaracas()
  const periodo = o.periodo ?? 'semana'
  const dow = new Date(`${hoy}T12:00:00Z`).getUTCDay()
  const rango = periodo === 'semana' ? semanaDe(sumar(hoy, -((dow + 1) % 7))) : mesAnteriorDe(hoy)   // el último sábado
  const d = await conEmpresa(empresaId, country, db => datosEmpresa(db, u.nombre, u.modulos ?? [], periodo, rango, lineaCuenta(u, hoy)))
  if (!d) throw new Error('Esta empresa no tiene MercadoLibre conectado')
  const sug = o.sugerencia === undefined ? d.aplican[0] ?? null : o.sugerencia
  const { asunto, c } = contenido(d, sug)
  const token = await tokenCorreo(userId)
  const { html, texto } = armarCorreo({ ...c, hola: primerNombre(u.full_name), bajaUrl: bajaDe(token), bajaTexto: PIE })
  await enviarCorreo({ para: u.email, asunto: `[Prueba] ${asunto}${sug ? ` · 💡 ${SUGERENCIAS[sug]}` : ''}`, html, texto })
  return u.email as string
}

/** Plataforma → Correos → Automáticos: cuántas veces salió cada sugerencia, a cuántas cuentas, y en cuántas ya está hecha. */
export async function estadoSugerencias() {
  const { rows } = await dbGlobal().query(
    `SELECT c.sugerencia, e.id AS empresa_id, e.country, COUNT(*)::int AS n
     FROM correos_enviados c JOIN empresas e ON e.id = NULLIF(substring(c.clave FROM ':e([0-9]+):'), '')::int
     WHERE c.tipo = 'resumen' AND c.sugerencia IS NOT NULL AND c.estado = 'enviado'
     GROUP BY 1, 2, 3`)
  const res: Record<string, { enviados: number; cuentas: number; hechas: number }> = {}
  const estados = new Map<number, EstadoIA | null>()
  for (const r of rows) {
    const x = res[r.sugerencia] ??= { enviados: 0, cuentas: 0, hechas: 0 }
    x.enviados += r.n; x.cuentas++
    if (!estados.has(r.empresa_id)) {
      estados.set(r.empresa_id, await conEmpresa(r.empresa_id, r.country as Country, db => estadoIA(db)).catch(() => null))
    }
    const ia = estados.get(r.empresa_id)
    if (ia && (r.sugerencia === 'mi_ia' ? ia.miIA : r.sugerencia === 'ia_preguntas' ? ia.preguntas : r.sugerencia === 'ia_mensajes' ? ia.mensajes : false)) x.hechas++
  }
  return res
}
