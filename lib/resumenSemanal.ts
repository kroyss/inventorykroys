// Resumen semanal por correo (10-12-2026, mig. 220; el dueño: «un cierre los sábados de cómo va el negocio, que llegue
// solo»). Los SÁBADOS desde las 9 a. m. (Caracas), por cada empresa con MercadoLibre conectado y la cuenta habilitada
// (prueba vigente, plan activo o propietaria), a sus administradores con correo que no lo apagaron (users.correo_resumen).
// Semana = sábado pasado → viernes (ayer), contra la semana anterior. Llega a TODOS los planes: ventas, preguntas,
// mensajes y calificaciones salen de MercadoLibre y se sincronizan con «Preguntas», que traen los tres planes; lo que
// depende del plan (la IA respondiendo sola) aparece solo si hubo. Semana sin ventas ni preguntas = no se manda.
// Mismas cifras que Reportes → Atención ML y el «Tu semana» de Telegram (lib/resumenAtencion.ts).
// Va por la cola (lib/correo.ts), tipo 'resumen', clave u<persona>:e<empresa>:<sábado>: uno por semana.
import type { Pool } from 'pg'
import { conEmpresa, dbGlobal } from '@/lib/db'
import { SQL_CUENTA_HABILITADA } from '@/lib/cuenta'
import { atencionEntre, cambio, textoMinutos } from '@/lib/resumenAtencion'
import { esc } from '@/lib/correoPlantilla'
import { armarCorreo, empujarCola, encolarCorreo, enviarCorreo, tokenCorreo, urlBaja, type Contenido } from '@/lib/correo'
import { urlSistema } from '@/lib/telegram'
import type { Country } from '@/lib/types'

const POR_PASADA = 8                         // empresas por minuto del cron (cada una son unas pocas consultas)
const n = (x: number) => x.toLocaleString('es-VE')
const ddmm = (f: string) => f.split('-').reverse().slice(0, 2).join('/')
const sumar = (f: string, dias: number) => { const d = new Date(`${f}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + dias); return d.toISOString().slice(0, 10) }
const hoyCaracas = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Caracas' })
const horaCaracas = () => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Caracas', hour: 'numeric', hour12: false }).format(new Date()))
const primerNombre = (s: string | null) => (s ?? '').trim().split(/\s+/)[0] || null

/** La semana que resume el sábado `sabado`: del sábado anterior al viernes (ayer), y la de antes. */
export function semanaDe(sabado: string) {
  return { desde: sumar(sabado, -7), hasta: sumar(sabado, -1), antesDesde: sumar(sabado, -14), antesHasta: sumar(sabado, -8) }
}

// ── Cómo se ve ─────────────────────────────────────────────────────────────

const VERDE = '#15803d', ROJO = '#b91c1c', GRIS = '#71717a'
function flecha(ahora: number | null, antes: number | null, menosEsMejor = false) {
  if (ahora == null || antes == null) return `<span style="color:${GRIS}">sin comparar</span>`
  const c = cambio(ahora, antes)
  if (c == null) return `<span style="color:${GRIS}">semana anterior: 0</span>`
  if (c === 0) return `<span style="color:${GRIS}">igual que la anterior</span>`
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
  negocio: string; semana: ReturnType<typeof semanaDe>
  a: Awaited<ReturnType<typeof atencionEntre>>
  top: { titulo: string; n: number }[]
  monto: { moneda: string; total: number } | null
  cal: { pos: number; neu: number; neg: number }
  sinResponder: number
  cuenta: string | null
}

/** Cifras de la semana de una empresa (null = sin MercadoLibre conectado). */
async function datosEmpresa(db: Pool, negocio: string, semana: ReturnType<typeof semanaDe>, cuenta: string | null): Promise<Datos | null> {
  const { rows: [k] } = await db.query(`SELECT COUNT(*)::int AS n FROM ml_conexiones WHERE estado = 'activa'`)
  if (!k.n) return null
  const W = `fecha >= $1::date AND fecha < $2::date + 1 AND COALESCE(estado, '') <> 'cancelled'`
  const [a, { rows: top }, { rows: [m] }, { rows: [cal] }, { rows: [p] }] = await Promise.all([
    atencionEntre(db, semana),
    db.query(`SELECT d->>'titulo' AS titulo, SUM(COALESCE((d->>'cantidad')::int, 1))::int AS n
              FROM ml_ordenes, jsonb_array_elements(detalle) d WHERE ${W} AND d->>'titulo' IS NOT NULL
              GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 3`, [semana.desde, semana.hasta]),
    db.query(`SELECT moneda, SUM(total)::float AS total FROM ml_ordenes WHERE ${W} AND total IS NOT NULL
              GROUP BY moneda ORDER BY COUNT(*) DESC LIMIT 1`, [semana.desde, semana.hasta]),
    db.query(`SELECT COUNT(*) FILTER (WHERE cal_recibida = 'positive')::int AS pos, COUNT(*) FILTER (WHERE cal_recibida = 'neutral')::int AS neu,
                     COUNT(*) FILTER (WHERE cal_recibida = 'negative')::int AS neg
              FROM ml_ordenes WHERE cal_recibida_at >= $1::date AND cal_recibida_at < $2::date + 1`, [semana.desde, semana.hasta]),
    db.query(`SELECT COUNT(*)::int AS n FROM ml_preguntas WHERE estado = 'UNANSWERED'`),
  ])
  return { negocio, semana, a, top, monto: m ? { moneda: m.moneda, total: m.total } : null, cal, sinResponder: p.n, cuenta }
}

const MONEDA: Record<string, string> = { VES: 'Bs', USD: 'US$', COP: '$' }
function contenido(d: Datos): { asunto: string; c: Omit<Contenido, 'hola' | 'bajaUrl' | 'bajaTexto'> } {
  const { actual: a, anterior: b } = d.a
  const s = d.semana
  const bloques: string[] = []
  bloques.push(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px -4px 0;table-layout:fixed"><tr>
${tarjeta(n(a.ventas), a.ventas === 1 ? 'Venta' : 'Ventas', flecha(a.ventas, b.ventas))}
${tarjeta(n(a.preguntas), a.preguntas === 1 ? 'Pregunta' : 'Preguntas', `<span style="color:${GRIS}">${n(a.respondidas)} respondida${a.respondidas === 1 ? '' : 's'}</span>`)}
${tarjeta(a.mediana == null ? '—' : a.mediana < 1 ? '&lt; 1 min' : esc(textoMinutos(Math.round(a.mediana))), 'En responder',
    a.mediana == null ? `<span style="color:${GRIS}">sin preguntas respondidas</span>`
      // Menos de 1 minuto las dos semanas = igual (la IA responde en segundos: comparar 0,1 contra 0,2 min no dice nada).
      : flecha(Math.max(1, Math.round(a.mediana)), b.mediana == null ? null : Math.max(1, Math.round(b.mediana)), true))}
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
  if (d.cal.neg) revisar.push(`${n(d.cal.neg)} calificación${d.cal.neg === 1 ? '' : 'es'} negativa${d.cal.neg === 1 ? '' : 's'} esta semana`)
  if (d.cuenta) revisar.push(d.cuenta)
  if (revisar.length) bloques.push(`<div style="margin:20px 0 4px;border:1px solid #fde68a;background:#fffbeb;border-radius:12px;padding:12px 14px">
<p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#92400e">Para revisar</p>${
    revisar.map(r => `<p style="margin:0 0 4px;font-size:14px;color:#78350f">• ${r}</p>`).join('')}</div>`)
  return {
    asunto: `Tu semana: ${n(a.ventas)} venta${a.ventas === 1 ? '' : 's'}${cambio(a.ventas, b.ventas) ? ` (${(cambio(a.ventas, b.ventas) ?? 0) > 0 ? '▲' : '▼'} ${Math.abs(cambio(a.ventas, b.ventas) ?? 0)} %)` : ''} · ${d.negocio}`,
    c: {
      parrafos: [`Así le fue a <b>${esc(d.negocio)}</b> en MercadoLibre del sábado ${ddmm(s.desde)} al viernes ${ddmm(s.hasta)}, comparado con la semana anterior.`],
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

// ── Envío ──────────────────────────────────────────────────────────────────

/** Empresas ya revisadas este sábado sin nada que mandar (sin ML o sin actividad): no se recalculan cada minuto. */
const sinNada = new Set<string>()

/** Lo llama el cron de preguntas cada minuto; solo hace algo los sábados desde las 9 a. m. */
export async function resumenSemanal() {
  const hoy = hoyCaracas()
  if (new Date(`${hoy}T12:00:00Z`).getUTCDay() !== 6 || horaCaracas() < 9) return null
  const semana = semanaDe(hoy)
  const { rows } = await dbGlobal().query(
    `SELECT e.id AS empresa_id, e.country, e.nombre, o.estado, to_char(o.prueba_hasta, 'YYYY-MM-DD') AS prueba_hasta,
            to_char(o.plan_hasta, 'YYYY-MM-DD') AS plan_hasta,
            json_agg(json_build_object('id', u.id, 'nombre', u.full_name, 'email', lower(u.email))) AS personas
     FROM empresas e
     JOIN organizaciones o ON o.id = e.organizacion_id
     JOIN usuario_empresas ue ON ue.empresa_id = e.id AND ue.role = 'admin'
     JOIN users u ON u.id = ue.user_id
     WHERE e.is_active AND 'preguntas' = ANY(e.modulos) AND NOT o.interna AND ${SQL_CUENTA_HABILITADA}
       AND u.is_active AND NULLIF(u.email, '') IS NOT NULL AND u.correo_resumen IS NOT FALSE
       AND NOT EXISTS (SELECT 1 FROM correos_enviados c WHERE c.tipo = 'resumen' AND c.clave = 'u' || u.id || ':e' || e.id || ':' || $1)
     GROUP BY e.id, o.id ORDER BY e.id`, [hoy])
  let encolados = 0, empresas = 0
  for (const e of rows.filter(r => !sinNada.has(`${hoy}:${r.empresa_id}`)).slice(0, POR_PASADA)) {
    empresas++
    try {
      const d = await conEmpresa(e.empresa_id, e.country as Country, db => datosEmpresa(db, e.nombre, semana, lineaCuenta(e, hoy)))
      if (!d || (!d.a.actual.ventas && !d.a.actual.preguntas)) { sinNada.add(`${hoy}:${e.empresa_id}`); continue }
      const { asunto, c } = contenido(d)
      for (const u of e.personas as { id: number; nombre: string | null; email: string }[]) {
        const token = await tokenCorreo(u.id)
        if (await encolarCorreo({
          userId: u.id, para: u.email, tipo: 'resumen', clave: `u${u.id}:e${e.empresa_id}:${hoy}`, asunto,
          contenido: { ...c, hola: primerNombre(u.nombre), bajaUrl: `${urlBaja(token)}&que=resumen`, bajaTexto: 'Dejar de recibir el resumen semanal' },
        })) encolados++
      }
    } catch (err) {
      console.error(`[CORREO] resumen empresa ${e.empresa_id}`, err instanceof Error ? err.message : err)
    }
  }
  if (encolados) empujarCola()
  return empresas ? { empresas, encolados } : null
}

/** «Enviarme el de mi cuenta» (Plataforma → Correos → Automáticos): el resumen de la semana pasada de la empresa en
 *  la que está, directo a su correo y aunque no haya tenido actividad. Devuelve el correo al que salió. */
export async function resumenDePrueba(userId: number, empresaId: number, country: Country) {
  const { rows: [u] } = await dbGlobal().query(
    `SELECT u.full_name, NULLIF(u.email, '') AS email, e.nombre, o.estado, to_char(o.prueba_hasta, 'YYYY-MM-DD') AS prueba_hasta,
            to_char(o.plan_hasta, 'YYYY-MM-DD') AS plan_hasta
     FROM users u, empresas e JOIN organizaciones o ON o.id = e.organizacion_id WHERE u.id = $1 AND e.id = $2`, [userId, empresaId])
  if (!u?.email) throw new Error('Tu usuario no tiene correo: agrégalo en Mi cuenta')
  const hoy = hoyCaracas()
  // El último sábado (hoy, si es sábado).
  const dow = new Date(`${hoy}T12:00:00Z`).getUTCDay()
  const sabado = sumar(hoy, -((dow + 1) % 7))
  const d = await conEmpresa(empresaId, country, db => datosEmpresa(db, u.nombre, semanaDe(sabado), lineaCuenta(u, hoy)))
  if (!d) throw new Error('Esta empresa no tiene MercadoLibre conectado')
  const { asunto, c } = contenido(d)
  const token = await tokenCorreo(userId)
  const { html, texto } = armarCorreo({ ...c, hola: primerNombre(u.full_name), bajaUrl: `${urlBaja(token)}&que=resumen`, bajaTexto: 'Dejar de recibir el resumen semanal' })
  await enviarCorreo({ para: u.email, asunto: `[Prueba] ${asunto}`, html, texto })
  return u.email as string
}
