// AVISOS POR TELEGRAM (2026-10-14, decisión del dueño): lo que la app de MercadoLibre NO avisa, al
// Telegram de cada persona que lo conectó en "Mis avisos" y según lo que eligió en cada empresa:
//   - cuenta de ML desconectada (sin ella no entra nada de esa cuenta);
//   - pregunta sin responder pasados N minutos; mensaje de comprador sin responder pasados N minutos;
//   - calificación negativa recibida (neutral, opcional) y contradictoria (él dijo concretada, nosotros no);
//   - promociones de ML (2026-10-16): campaña nueva y campaña que cierra pronto, SOLO empresas con
//     Inventario + Promociones y personas con el permiso de Promociones (los Fundadores no las tienen);
//   - resumen diario a la hora elegida (ayer + lo que hizo el sistema + lo pendiente, con las guías sin
//     reportar al comprador y, a los administradores, el fin de la prueba gratis los últimos días).
// Reglas: solo lo de SU empresa y SUS permisos; horario de silencio (lo que siga pendiente llega al
// terminar); cada cosa se avisa UNA vez (avisos_enviados); varias juntas van en un solo mensaje.
// Primero solo la organización de la plataforma; a los demás cuando se prenda en Plataforma.
// Lo llama el cron de preguntas (cada minuto). Tablas: migración 089.
import { lineaTelegramInventario } from '@/lib/pruebaInventario'
import type { Pool } from 'pg'
import { conEmpresa, dbGlobal } from '@/lib/db'
import { ORGANIZACION_PLATAFORMA } from '@/lib/empresa'
import { puede, type Permiso } from '@/lib/permisos'
import { SQL_MENSAJE_VIGENTE } from '@/lib/mensajesML'
import { leerPlantillasCal, sqlBandeja, sqlLista } from '@/lib/calificacionesML'
import { sqlCaliente, SQL_VENDIDA, umbralStock, DIAS_VENDIDAS } from '@/lib/alertasStock'
import { tieneModulo, ventasDesdeML } from '@/lib/modulos'
import { ML_CONCRETA_SOLA_DIAS } from '@/lib/noConcretada'
import { SQL_CUENTA_HABILITADA } from '@/lib/cuenta'
import { SQL_PENDIENTE as SQL_SIN_REPORTAR, SQL_REPORTABLE } from '@/lib/reportador'
import { SIGUE_EN_ESPERA } from '@/lib/despachosApartados'
import { respuestaDesdeTelegram } from '@/lib/soporte'
import {
  ENTORNO, TelegramBloqueado, corto, enviarTelegram, esc, leerActualizaciones, telegramConfigurado, urlSistema,
  type Boton,
} from '@/lib/telegram'
import type { Country, UserRole } from '@/lib/types'
import { resumenAtencion, cambio, textoMinutos } from '@/lib/resumenAtencion'
import { leerReputacion } from '@/lib/reputacionML'
import { cupoIA, nivelCreditos } from '@/lib/ia'
import { leerEstadoVende } from '@/lib/vendeDeMas'

// ── Mensajes de cierre (25-10) ─────────────────────────────────────────────
/** Sin texto = mandó solo un archivo: casi siempre el comprobante del pago. */
const SIN_TEXTO = '📎 <b>Envió una imagen o archivo</b> (¿comprobante de pago?)'
/** Palabras de puro cierre o cortesía: si el mensaje es SOLO esto, no hay nada que responder. */
const CIERRE = new Set(('gracias muchas mil ok okey okay oki vale perfecto listo bueno buena buenas buenos excelente '
  + 'entendido entiendo acuerdo de muy amable amables bendiciones saludos saludo tardes noches dias dia feliz igualmente '
  + 'orden a la el al quedo atento atenta estoy estamos pendiente pendientes del envio chevere genial dale si claro amigo amiga '
  + 'senor senora hermano bien esta todo y que tenga tengan buen bendecido bendecida dios le les bendiga gusto un placer super').split(' '))
export function esCierre(texto: string | null): boolean {
  if (!texto) return false                                   // solo adjunto: se avisa (puede ser el pago)
  const t = texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  if (t.length > 90 || /[?¿\d]/.test(t)) return false        // pregunta algo o trae números → se avisa
  const palabras = t.replace(/[^a-zñ\s]/g, ' ').split(/\s+/).filter(Boolean)
  return palabras.length > 0 && palabras.every(w => CIERRE.has(w) || /^(gra+cias+|o+k+|j+a+|j+e+)$/.test(w))
}

// ── Preferencias ───────────────────────────────────────────────────────────

export interface PrefsAvisos {
  desconectada: boolean
  pregunta: boolean; pregunta_min: number
  mensaje: boolean; mensaje_min: number
  negativa: boolean; neutral: boolean
  contradictoria: boolean
  concreta_sola: boolean
  agotada: boolean; bajo: boolean
  vende_de_mas: boolean
  /** 17-11: Telegram cuando un producto con unidades queda sin ninguna publicación activa. */
  tienes_no_vendes: boolean
  /** 17-11: qué suma el numerito de Publicaciones → Stock (siempre «Vende de más» en 0). */
  numero_sinpub: boolean; numero_ajustar: boolean
  promos: boolean
  cierre: boolean; cierre_hora: number
  resumen: boolean; resumen_hora: number
  silencio: boolean; silencio_desde: number; silencio_hasta: number
}

export const PREFS_INICIALES: PrefsAvisos = {
  desconectada: true,
  pregunta: true, pregunta_min: 30,
  mensaje: true, mensaje_min: 60,
  negativa: true, neutral: false,
  contradictoria: true,
  concreta_sola: true,
  agotada: true, bajo: false,
  vende_de_mas: true,
  tienes_no_vendes: false,
  numero_sinpub: false, numero_ajustar: false,
  promos: true,
  cierre: false, cierre_hora: 18,
  resumen: true, resumen_hora: 8,
  silencio: true, silencio_desde: 22, silencio_hasta: 7,
}
export const MINUTOS_OPCIONES = [0, 15, 30, 60, 120, 240] as const   // 0 = al instante

export function leerPrefs(v: unknown): PrefsAvisos {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<PrefsAvisos>
  const p = { ...PREFS_INICIALES }
  for (const k of Object.keys(p) as (keyof PrefsAvisos)[]) {
    if (typeof o[k] === typeof p[k]) (p as Record<string, unknown>)[k] = o[k]
  }
  return p
}

/** Qué avisos le aplican a esta persona en esta empresa (módulos + permisos). */
export function avisosDisponibles(u: { role: UserRole; permisos: string[] | null; modulos: string[] }) {
  const user = { role: u.role, permisos: u.permisos ?? undefined, modulos: u.modulos }   // 03-12: modulos → permisos del Básico
  const conML = u.modulos.includes('preguntas')
  const ve = (p: Permiso) => conML && puede(user, p)
  return {
    desconectada: conML || u.modulos.includes('despachos'),
    pregunta: ve('ver_preguntas'),
    mensaje: ve('ver_mensajes'),
    negativa: ve('ver_calificaciones'),
    stock: u.modulos.includes('alertas_stock') && puede(user, 'ver_stock'),
    // Vende de más (16-11): a quien puede igualar el stock en ML (Stock en ML).
    vende: conML && u.modulos.includes('inventario') && puede(user, 'ver_inventario') && puede(user, 'reponer_stock'),
    // «Se acabó» marcado por bodega (16-11): a quien ajusta el inventario.
    sinFisico: conML && u.modulos.includes('inventario') && puede(user, 'inventario_config'),
    // Promociones: a quien ve la pantalla de Promociones (módulo prendido o incluido con el Inventario o el Inventario
    // Básico, 03-12) y tiene el permiso. Antes pedía «promociones» marcado a mano + inventario: solo le llegaba a SolucionesMC.
    promos: tieneModulo({ modulos: u.modulos }, 'promociones') && puede(user, 'promociones') && puede(user, 'ver_productos'),
    reportador: u.modulos.includes('despachos') && u.modulos.includes('reportador') && puede(user, 'ver_reportador'),
    resumen: true,
  }
}

/** ¿Esta organización ya tiene los avisos? (primero solo la de la plataforma; Plataforma los abre). */
export async function avisosHabilitados(organizacionId: number | undefined) {
  if (!telegramConfigurado()) return false
  if (organizacionId === ORGANIZACION_PLATAFORMA) return true
  const { rows: [r] } = await dbGlobal().query(`SELECT value FROM plataforma_ajustes WHERE key = 'avisos_telegram_abierto'`)
  return r?.value === 'true'
}

/** "26/10 a las 11 p. m." en hora del país de la conexión (la de la empresa). */
const fechaCorta = (f: string | Date) => new Date(f).toLocaleString('es-VE', { timeZone: 'America/Caracas', day: '2-digit', month: '2-digit', hour: 'numeric' })

const enSilencio = (p: PrefsAvisos, hora: number) =>
  p.silencio && (p.silencio_desde > p.silencio_hasta
    ? hora >= p.silencio_desde || hora < p.silencio_hasta     // cruza medianoche (22 → 7)
    : hora >= p.silencio_desde && hora < p.silencio_hasta)

// ── Conexión (/start CODIGO) ──────────────────────────────────────────────

/** Lee lo que le escribieron al bot y conecta a quien tocó "Iniciar" con su código.
 *  La cola de Telegram es una sola para staging y producción: cada uno recuerda hasta dónde leyó y
 *  solo se confirma (borra de la cola) lo que tiene más de 10 minutos, para que el otro alcance a verlo. */
export async function procesarActualizaciones() {
  if (!telegramConfigurado()) return 0
  const clave = `telegram_ultimo_update_${ENTORNO}`
  const { rows: [u] } = await dbGlobal().query(`SELECT value FROM plataforma_ajustes WHERE key = $1`, [clave])
  const ultimo = Number(u?.value ?? 0)
  const lista = await leerActualizaciones()
  let conectados = 0, mayor = ultimo
  for (const up of lista) {
    if (up.update_id <= ultimo) continue
    mayor = Math.max(mayor, up.update_id)
    const m = up.message
    if (!m || m.chat.type !== 'private') continue
    // Respuesta del dueño a un caso de Soporte ("Responder" sobre el aviso, lib/soporte.ts). Cada entorno solo
    // conoce sus casos; si no es de este, no se contesta nada (lo toma el otro entorno).
    if (m.reply_to_message) {
      const texto = (m.text ?? m.caption ?? '').trim()
      if (texto) await respuestaDesdeTelegram(m.chat.id, m.reply_to_message.message_id, texto)
        .catch(e => console.error('[soporte telegram] respuesta', e instanceof Error ? e.message : e))
      continue
    }
    if (!m.text) continue
    const codigo = /^\/start\s+([A-Za-z0-9_-]{8,64})$/.exec(m.text.trim())?.[1]
    if (codigo) {
      const nombreTG = [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' ') || null
      const { rows: [t] } = await dbGlobal().query(
        `UPDATE telegram_usuarios SET chat_id = $2, tg_usuario = $3, tg_nombre = $4, entorno = $5, vinculado_at = NOW(),
                codigo = NULL, codigo_expira = NULL, error = NULL, actualizado_at = NOW()
         WHERE codigo = $1 AND codigo_expira > NOW()
         RETURNING user_id`, [codigo, m.chat.id, m.from?.username ?? null, nombreTG, ENTORNO])
      if (t) {
        conectados++
        const { rows: [p] } = await dbGlobal().query(`SELECT COALESCE(full_name, username) AS n FROM users WHERE id = $1`, [t.user_id])
        await enviarTelegram(m.chat.id,
          `✅ <b>¡Listo, ${esc(p?.n ?? '')}!</b>\n\nTu Telegram quedó conectado a <b>El Comerciante Digital</b>`
          + `${ENTORNO === 'staging' ? ' (copia de pruebas)' : ''}.\n\nAquí te llegarán los avisos que elegiste en <i>Mis avisos</i>. `
          + `Puedes cambiarlos o desconectarte cuando quieras desde el sistema.`,
          [[{ texto: 'Abrir Mis avisos', url: urlSistema('/mis-avisos') }]]).catch(() => {})
        continue
      }
    }
    // Cualquier otra cosa (o un código de otro entorno / vencido): responde solo producción, una vez.
    if (ENTORNO === 'produccion' && !codigo) {
      await enviarTelegram(m.chat.id,
        '👋 Hola. Este bot envía los <b>avisos de El Comerciante Digital</b> (preguntas sin responder, '
        + 'cuenta de MercadoLibre desconectada, calificaciones negativas y un resumen diario).\n\n'
        + 'Para conectarlo entra al sistema → menú de tu cuenta (arriba a la derecha) → <b>Mis avisos</b> → <i>Conectar Telegram</i>.',
        [[{ texto: 'Ir a Mis avisos', url: urlSistema('/mis-avisos') }]]).catch(() => {})
    }
  }
  if (mayor > ultimo) {
    await dbGlobal().query(
      `INSERT INTO plataforma_ajustes (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [clave, String(mayor)])
  }
  // Confirmar lo viejo (>10 min): ambos entornos ya lo vieron; así la cola no se llena.
  const viejas = lista.filter(x => (x.message?.date ?? 0) * 1000 < Date.now() - 10 * 60_000)
  if (viejas.length) await leerActualizaciones(Math.max(...viejas.map(x => x.update_id)) + 1).catch(() => {})
  return conectados
}

// ── Envío ──────────────────────────────────────────────────────────────────

interface Destinatario {
  user_id: number; chat_id: string; nombre: string; role: UserRole; permisos: string[] | null
  avisos: unknown; vinculado_at: string
}
interface EmpresaAvisos { id: number; nombre: string; country: Country; modulos: string[]; organizacion_id?: number }

/** Marca el aviso como mandado ANTES de mandarlo (dos pasadas a la vez no lo repiten); si Telegram
 *  falla se desmarca para reintentar en la próxima. Devuelve las referencias nuevas. */
async function reservar(userId: number, empresaId: number, tipo: string, refs: string[]) {
  if (!refs.length) return []
  const { rows } = await dbGlobal().query(
    `INSERT INTO avisos_enviados (user_id, empresa_id, tipo, ref) SELECT $1, $2, $3, unnest($4::text[])
     ON CONFLICT DO NOTHING RETURNING ref`, [userId, empresaId, tipo, refs])
  return rows.map(r => r.ref as string)
}
const liberar = (userId: number, empresaId: number, tipo: string, refs: string[]) =>
  dbGlobal().query(`DELETE FROM avisos_enviados WHERE user_id = $1 AND empresa_id = $2 AND tipo = $3 AND ref = ANY($4::text[])`,
    [userId, empresaId, tipo, refs])

/** Manda y, si la persona bloqueó el bot, la desconecta. */
async function mandar(d: Destinatario, e: EmpresaAvisos, tipo: string, refs: string[], html: string, botones: Boton[][]) {
  const nuevas = await reservar(d.user_id, e.id, tipo, refs)
  if (!nuevas.length) return false
  try {
    await enviarTelegram(d.chat_id, html, botones)
    return true
  } catch (err) {
    if (err instanceof TelegramBloqueado) {
      await dbGlobal().query(`UPDATE telegram_usuarios SET chat_id = NULL, error = $2, actualizado_at = NOW() WHERE user_id = $1`,
        [d.user_id, 'Bloqueaste el bot o borraste el chat: vuelve a conectarlo'])
    } else {
      await liberar(d.user_id, e.id, tipo, nuevas)
    }
    console.error('[avisos telegram]', d.user_id, tipo, err instanceof Error ? err.message : err)
    return false
  }
}

const cabecera = (e: EmpresaAvisos, multi: boolean) => multi ? `<i>${esc(e.nombre)}</i>\n` : ''
const hace = (fecha: string) => {
  const min = Math.max(1, Math.round((Date.now() - new Date(fecha).getTime()) / 60_000))
  return min < 60 ? `hace ${min} min` : min < 1440 ? `hace ${Math.floor(min / 60)} h ${min % 60 ? `${min % 60} min` : ''}`.trim() : `hace ${Math.floor(min / 1440)} d`
}

/** Los avisos de UNA persona en UNA empresa (conexión de esa empresa: RLS y hora del país). */
async function avisosDe(db: Pool, e: EmpresaAvisos, d: Destinatario, multi: boolean, hora: number) {
  const p = leerPrefs(d.avisos)
  const disp = avisosDisponibles({ role: d.role, permisos: d.permisos, modulos: e.modulos })
  const silencio = enSilencio(p, hora)
  const cab = cabecera(e, multi)
  let enviados = 0

  // Créditos de IA (09-11, el dueño): al admin, cuando queda el 10% y cuando se acaban. Una vez por nivel y por saldo
  // recibido (ref = total recibido): una recarga lo reinicia. Sin horario de silencio: si se acaban, la IA se detiene.
  if (d.role === 'admin') {
    const c = await cupoIA(db, e.id).catch(() => null)
    const nivel = c ? nivelCreditos(c) : null
    if (c && nivel) {
      const total = c.limite ?? 0
      if (await mandar(d, e, nivel === 'agotado' ? 'ia_creditos_0' : 'ia_creditos_10', [String(total)],
        nivel === 'agotado'
          ? `${cab}🔴 <b>Se acabaron tus créditos de IA</b>\n\nLa IA ya no propone respuestas ni responde sola. Las respuestas rápidas y las parecidas siguen funcionando. Recarga en Mi plan (no vencen).`
          : `${cab}🟠 <b>Te quedan ${n(c.quedan ?? 0)} créditos de IA</b>\n\nEs el 10% de lo que tenías. Cuando se acaben, la IA deja de responder. Puedes recargar en Mi plan (no vencen).`,
        [[{ texto: '💳 Recargar créditos', url: urlSistema('/mi-plan') }]])) enviados++
    }
  }

  // Cuenta desconectada (una vez por desconexión).
  if (p.desconectada && disp.desconectada && !silencio) {
    const { rows } = await db.query(
      // La que alguien desconectó a propósito desde el sistema no se avisa (app/api/ml/conexiones/[id]).
      `SELECT id, nickname, extract(epoch FROM updated_at)::bigint AS t FROM ml_conexiones
       WHERE estado = 'desconectada' AND COALESCE(ultimo_error, '') <> 'Desconectada desde el sistema'
         AND updated_at > NOW() - INTERVAL '7 days'`)
    for (const c of rows) {
      const reconecta = puede({ role: d.role, permisos: d.permisos ?? undefined }, 'ml_cuentas')
      if (await mandar(d, e, 'desconectada', [`${c.id}:${c.t}`],
        `${cab}⚠️ <b>${esc(c.nickname)} se desconectó de MercadoLibre</b>\n\n`
        + 'Mientras no la reconectes no entran preguntas, mensajes ni ventas de esa cuenta, y no corre ninguna automatización.'
        + (reconecta ? '' : '\n\nAvísale a quien administra las cuentas para que la reconecte.'),
        reconecta ? [[{ texto: '🔌 Reconectar ahora', url: urlSistema('/cuentas-ml') }]] : [])) enviados++
    }
  }

  // Promociones de ML (migración 097): campaña nueva (desde que conectó Telegram) y campaña que cierra en
  // menos de 2 días con publicaciones que todavía pueden entrar. Cada una se avisa una vez.
  if (p.promos && disp.promos && !silencio && e.country === 'VE') {
    const boton = [[{ texto: '🏷️ Ver en Promociones', url: urlSistema('/productos/promociones') }]]
    const { rows: nuevas } = await db.query(
      `SELECT v.conexion_id || ':' || v.campana_id AS ref, v.nombre, v.fin, v.limite, v.candidatas, x.nickname AS cuenta
       FROM ml_campanas_vistas v JOIN ml_conexiones x ON x.id = v.conexion_id
       WHERE v.tipo <> 'SELLER_CAMPAIGN' AND v.primera_vez_at > NOW() - INTERVAL '3 days' AND v.primera_vez_at > $1
         AND (v.limite IS NULL OR v.limite > NOW())
       ORDER BY v.primera_vez_at`, [d.vinculado_at])
    const nn = await pendientes(d, e, 'promo_nueva', nuevas.map(r => r.ref))
    const listaN = nuevas.filter(r => nn.has(r.ref))
    if (listaN.length) {
      const html = `${cab}🏷️ <b>${listaN.length === 1 ? 'Campaña nueva de MercadoLibre' : `${listaN.length} campañas nuevas de MercadoLibre`}</b>\n\n`
        + listaN.map(r => `• <b>${esc(r.nombre)}</b> · ${esc(r.cuenta)}`
          + (r.limite ? ` · entrar hasta el ${fechaCorta(r.limite)}` : '')
          + (r.candidatas ? `\n   ${n(r.candidatas)} publicaci${r.candidatas === 1 ? 'ón puede' : 'ones pueden'} entrar` : '')).join('\n')
      if (await mandar(d, e, 'promo_nueva', listaN.map(r => r.ref), html, boton)) enviados++
    }
    const { rows: cierran } = await db.query(
      `SELECT v.conexion_id || ':' || v.campana_id AS ref, v.nombre, v.limite, v.candidatas, x.nickname AS cuenta
       FROM ml_campanas_vistas v JOIN ml_conexiones x ON x.id = v.conexion_id
       WHERE v.tipo <> 'SELLER_CAMPAIGN' AND v.limite BETWEEN NOW() AND NOW() + INTERVAL '48 hours' AND COALESCE(v.candidatas, 0) > 0
       ORDER BY v.limite`)
    const nc = await pendientes(d, e, 'promo_cierra', cierran.map(r => r.ref))
    const listaC = cierran.filter(r => nc.has(r.ref))
    if (listaC.length) {
      const html = `${cab}⏳ <b>${listaC.length === 1 ? 'Una campaña de MercadoLibre cierra pronto' : `${listaC.length} campañas de MercadoLibre cierran pronto`}</b>\n\n`
        + listaC.map(r => `• <b>${esc(r.nombre)}</b> · ${esc(r.cuenta)} · entrar hasta el ${fechaCorta(r.limite)}`
          + `\n   ${n(r.candidatas)} publicaci${r.candidatas === 1 ? 'ón puede' : 'ones pueden'} entrar todavía`).join('\n')
      if (await mandar(d, e, 'promo_cierra', listaC.map(r => r.ref), html, boton)) enviados++
    }
    // 11-11 (el dueño): campaña PROPIA que vence en 3 días o menos, para extenderla (Editar) o renovarla a tiempo. La ref lleva
    // la fecha de fin: si se extiende, vuelve a avisar antes del nuevo fin.
    const { rows: vencen } = await db.query(
      `SELECT v.conexion_id || ':' || v.campana_id || ':' || to_char(v.fin, 'YYYY-MM-DD') AS ref, v.nombre, v.fin, x.nickname AS cuenta
       FROM ml_campanas_vistas v JOIN ml_conexiones x ON x.id = v.conexion_id
       WHERE v.tipo = 'SELLER_CAMPAIGN' AND v.fin BETWEEN NOW() AND NOW() + INTERVAL '3 days'
       ORDER BY v.fin`)
    const nv = await pendientes(d, e, 'promo_vence', vencen.map(r => r.ref))
    const listaV = vencen.filter(r => nv.has(r.ref))
    if (listaV.length) {
      const html = `${cab}⏳ <b>${listaV.length === 1 ? 'Tu campaña vence pronto' : `${listaV.length} campañas tuyas vencen pronto`}</b>\n\n`
        + listaV.map(r => `• <b>${esc(r.nombre)}</b> · ${esc(r.cuenta)} · vence el ${fechaCorta(r.fin)}`).join('\n')
        + '\n\nEn Promociones: <b>Editar</b> para extenderla (máx. 31 días desde que empezó) o <b>Renovar</b> para seguir con las mismas publicaciones.'
      if (await mandar(d, e, 'promo_vence', listaV.map(r => r.ref), html, boton)) enviados++
    }
  }

  // Preguntas sin responder pasados N minutos (de las últimas 24 h; varias juntas en un mensaje).
  if (p.pregunta && disp.pregunta && !silencio) {
    const { rows } = await db.query(
      `SELECT p.id::text, x.nickname AS cuenta, p.item_titulo, p.texto, p.fecha
       FROM ml_preguntas p JOIN ml_conexiones x ON x.id = p.conexion_id
       WHERE p.estado = 'UNANSWERED' AND p.fecha < NOW() - make_interval(mins => $1) AND p.fecha > NOW() - INTERVAL '24 hours'
       ORDER BY p.fecha LIMIT 30`, [p.pregunta_min])
    const nuevas = await pendientes(d, e, 'pregunta', rows.map(r => r.id))
    const lista = rows.filter(r => nuevas.has(r.id))
    if (lista.length) {
      const html = lista.length === 1
        ? `${cab}❓ <b>${p.pregunta_min ? 'Pregunta sin responder' : 'Pregunta nueva'}</b> · ${esc(lista[0].cuenta)} · ${hace(lista[0].fecha)}\n`
          + `📦 ${esc(corto(lista[0].item_titulo, 80))}\n\n💬 <i>“${esc(corto(lista[0].texto, 400))}”</i>`
        : `${cab}❓ <b>${lista.length} preguntas ${p.pregunta_min ? 'sin responder' : 'nuevas'}</b>${p.pregunta_min ? ` (más de ${p.pregunta_min} min)` : ''}\n\n`
          + lista.slice(0, 6).map(r => `• <b>${esc(r.cuenta)}</b> · ${hace(r.fecha)}\n   <i>“${esc(corto(r.texto, 110))}”</i>`).join('\n')
          + (lista.length > 6 ? `\n… y ${lista.length - 6} más` : '')
      if (await mandar(d, e, 'pregunta', lista.map(r => r.id), html,
        [[{ texto: lista.length === 1 ? 'Responder en el sistema' : 'Ver preguntas', url: urlSistema('/preguntas') }]])) enviados++
    }
  }

  // Mensajes de compradores sin responder pasados N minutos: lo último es del comprador y sigue sin leer (como
  // "Por atender" en Mensajes; un "gracias" que alguien ya leyó no avisa). Un mensaje nuevo vuelve a avisar.
  if (p.mensaje && disp.mensaje && !silencio) {
    const { rows } = await db.query(
      `SELECT c.pack_id::text AS pack, c.pack_id::text || ':' || extract(epoch FROM c.ultimo_at)::bigint AS ref,
              x.nickname AS cuenta, COALESCE(c.comprador_nombre, c.comprador_nick) AS comprador, c.productos, c.ultimo_texto, c.ultimo_at
       FROM ml_conversaciones c JOIN ml_conexiones x ON x.id = c.conexion_id
       WHERE c.ultimo_de_comprador AND c.sin_leer > 0 AND c.ultimo_at < NOW() - make_interval(mins => $1) AND c.ultimo_at > NOW() - INTERVAL '24 hours'
         AND ${SQL_MENSAJE_VIGENTE.replace(/ultimo_at/g, 'c.ultimo_at')}
       ORDER BY c.ultimo_at LIMIT 30`, [p.mensaje_min])
    // Los de puro cierre ("gracias", "ok perfecto", "muy amable") no avisan (25-10): no hay nada que responder.
    // Siguen en Mensajes como siempre; si el comprador escribe algo más, ese mensaje nuevo sí avisa.
    const conRespuesta = rows.filter(r => !esCierre(r.ultimo_texto))
    const nuevas = await pendientes(d, e, 'mensaje', conRespuesta.map(r => r.ref))
    const lista = conRespuesta.filter(r => nuevas.has(r.ref))
    if (lista.length) {
      const r0 = lista[0]
      const html = lista.length === 1
        ? `${cab}✉️ <b>${p.mensaje_min ? 'Mensaje sin responder' : 'Mensaje nuevo'}</b> · ${esc(r0.cuenta)} · ${hace(r0.ultimo_at)}\n`
          + `👤 ${esc(r0.comprador ?? 'Comprador')}${r0.productos ? ` · 📦 ${esc(corto(r0.productos, 70))}` : ''}\n\n`
          + (r0.ultimo_texto ? `💬 <i>“${esc(corto(r0.ultimo_texto, 400))}”</i>` : SIN_TEXTO)
        : `${cab}✉️ <b>${lista.length} mensajes de compradores ${p.mensaje_min ? 'sin responder' : 'nuevos'}</b>${p.mensaje_min ? ` (más de ${p.mensaje_min} min)` : ''}\n\n`
          + lista.slice(0, 6).map(r => `• <b>${esc(r.comprador ?? 'Comprador')}</b> · ${esc(r.cuenta)} · ${hace(r.ultimo_at)}\n   ${r.ultimo_texto ? `<i>“${esc(corto(r.ultimo_texto, 110))}”</i>` : SIN_TEXTO}`).join('\n')
          + (lista.length > 6 ? `\n… y ${lista.length - 6} más` : '')
      if (await mandar(d, e, 'mensaje', lista.map(r => r.ref), html,
        [[lista.length === 1
          ? { texto: 'Abrir conversación', url: urlSistema(`/mensajes?pack=${r0.pack}`) }
          : { texto: 'Ver mensajes', url: urlSistema('/mensajes') }]])) enviados++
    }
  }

  // Calificación negativa (y neutral si la pidió) recibida desde que conectó Telegram.
  if ((p.negativa || p.neutral) && disp.negativa && !silencio) {
    const tipos = [p.negativa && 'negative', p.neutral && 'neutral'].filter(Boolean)
    const { rows } = await db.query(
      `SELECT o.id::text, o.cal_recibida, o.cal_recibida_msg, o.productos, COALESCE(o.comprador_nombre, o.comprador) AS comprador,
              x.nickname AS cuenta
       FROM ml_ordenes o JOIN ml_conexiones x ON x.id = o.conexion_id
       -- Detectada recién (27-10): ML puede mostrarla días después de su fecha (la esconde hasta que calificamos).
       WHERE o.cal_recibida = ANY($1) AND o.cal_recibida_at > NOW() - INTERVAL '30 days'
         AND COALESCE(o.cal_recibida_detectada_at, o.cal_recibida_at) > GREATEST(NOW() - INTERVAL '3 days', $2::timestamptz)
       ORDER BY o.cal_recibida_at LIMIT 10`, [tipos, d.vinculado_at])
    for (const r of rows) {
      const neg = r.cal_recibida === 'negative'
      if (await mandar(d, e, neg ? 'negativa' : 'neutral', [r.id],
        `${cab}${neg ? '👎 <b>Calificación NEGATIVA recibida</b>' : '😐 <b>Calificación neutral recibida</b>'} · ${esc(r.cuenta)}\n`
        + `👤 ${esc(r.comprador ?? 'Comprador')} · venta ${esc(r.id)}\n`
        + (r.productos ? `📦 ${esc(corto(r.productos, 80))}\n` : '')
        + (r.cal_recibida_msg ? `\n💬 <i>“${esc(corto(r.cal_recibida_msg, 400))}”</i>\n` : '')
        + '\nPuedes responderla en ML para que los próximos compradores vean tu versión.',
        [[{ texto: 'Ver en Reputación', url: urlSistema('/reputacion') }]])) enviados++
    }
  }

  // Stock (2026-10-15): publicación o variante QUE VENDE (últimos DIAS_VENDIDAS días) que se agotó, y si lo pidió,
  // que bajó del límite "por agotarse". Una vez por cada vez que se agota (la ref lleva desde cuándo); las que
  // marcaron "No hay, quitar" no avisan (sqlCaliente). El stock se revisa en ML cada 1 h (lib/alertasStock.ts).
  if ((p.agotada || p.bajo) && disp.stock && !silencio) {
    const umbral = await umbralStock(db)
    const vendidas = `(SELECT COUNT(*) FROM ml_ordenes o WHERE o.fecha > NOW() - INTERVAL '${DIAS_VENDIDAS} days'
                       AND (CASE WHEN a.variante_id = 0 THEN a.item_id ELSE a.item_id || ':' || a.variante_id END) = ANY(o.items))::int`
    const tipos: { tipo: 'agotada' | 'bajo'; desde: 'a.agotada_desde' | 'a.bajo_desde'; donde: string }[] = [
      ...(p.agotada ? [{ tipo: 'agotada' as const, desde: 'a.agotada_desde' as const, donde: 'a.disponible <= 0' }] : []),
      ...(p.bajo ? [{ tipo: 'bajo' as const, desde: 'a.bajo_desde' as const, donde: `a.disponible > 0 AND a.disponible < ${umbral}` }] : []),
    ]
    for (const t of tipos) {
      const { rows } = await db.query(
        `SELECT a.item_id || ':' || a.variante_id || ':' || extract(epoch FROM ${t.desde})::bigint AS ref,
                a.titulo, a.variante, a.disponible, a.estado, x.nickname AS cuenta, ${vendidas} AS ventas
         FROM ml_stock_alertas a JOIN ml_conexiones x ON x.id = a.conexion_id
         WHERE ${t.donde} AND ${sqlCaliente(t.desde)} AND ${t.desde} > GREATEST(NOW() - INTERVAL '1 day', $1::timestamptz)
           AND ${SQL_VENDIDA}
         ORDER BY ${vendidas} DESC LIMIT 30`, [d.vinculado_at])
      const nuevas = await pendientes(d, e, t.tipo, rows.map(r => r.ref))
      const lista = rows.filter(r => nuevas.has(r.ref))
      if (!lista.length) continue
      const linea = (r: typeof lista[number]) => `${esc(corto(r.titulo, 70))}${r.variante ? ` · <b>${esc(r.variante)}</b>` : ''}`
      const agot = t.tipo === 'agotada'
      const html = lista.length === 1
        ? `${cab}📦 <b>${agot ? 'Se agotó' : `Por agotarse: quedan ${lista[0].disponible}`}</b> · ${esc(lista[0].cuenta)}\n${linea(lista[0])}\n`
          + `Vendiste ${lista[0].ventas} en los últimos ${DIAS_VENDIDAS} días${agot && lista[0].estado === 'paused' ? ' · ML la pausó' : ''}`
        : `${cab}📦 <b>${lista.length} ${agot ? 'publicaciones se agotaron' : 'publicaciones por agotarse'}</b>\n\n`
          + lista.slice(0, 8).map(r => `• ${linea(r)} · ${esc(r.cuenta)}${agot ? '' : ` · quedan ${r.disponible}`} · ${r.ventas} vendidas`).join('\n')
          + (lista.length > 8 ? `\n… y ${lista.length - 8} más` : '')
      if (await mandar(d, e, t.tipo, lista.map(r => r.ref), html,
        [[{ texto: 'Reponer en Stock', url: urlSistema('/alertas-stock') }]])) enviados++
    }
  }

  // Vende de más (16-11, lib/vendeDeMas.ts): un producto quedó en 0 y alguna publicación ACTIVA sigue ofreciéndolo en ML.
  // Una vez por cada vez que entra (la ref lleva desde cuándo); el estado lo guarda el cron cada 10 min (ya releído de ML).
  if (p.vende_de_mas && disp.vende && !silencio) {
    const est = await leerEstadoVende(db)
    const lim = Math.max(Date.now() - 86_400_000, new Date(d.vinculado_at).getTime())
    const cand = (est?.lista ?? []).map(x => ({ ...x, desde: est!.desde[x.id] }))
      .filter(x => x.desde && new Date(x.desde).getTime() > lim)
      .map(x => ({ ...x, ref: `${x.id}:${Math.floor(new Date(x.desde).getTime() / 1000)}` }))
    const nuevas = await pendientes(d, e, 'vende_de_mas', cand.map(x => x.ref))
    const lista = cand.filter(x => nuevas.has(x.ref))
    if (lista.length) {
      const linea = (x: typeof lista[number]) => `<b>${esc(x.code)}</b> ${esc(corto(x.name, 60))} · ${esc(x.cuentas.join(', '))} ofrece ${x.ofrece}`
      // 27-11 (el dueño): por qué es 0 — el inventario puede tener unidades ya comprometidas en ventas de ML sin registrar.
      const porQue = (x: typeof lista[number]) => x.stock == null ? ''
        : x.comprometidas ? `\nInventario ${x.stock} − ${x.comprometidas} ${x.comprometidas === 1 ? 'venta' : 'ventas'} de ML sin registrar = ${x.disponible}`
        : `\nInventario: ${x.stock}`
      const html = lista.length === 1
        ? `${cab}🔴 <b>Quedó en 0 y sigue a la venta en ML</b>\n${linea(lista[0])}${porQue(lista[0])}\nSi alguien compra no vas a poder cumplir: ponlo en 0 en Stock en ML.`
        : `${cab}🔴 <b>${lista.length} productos en 0 siguen a la venta en ML</b>\n\n`
          + lista.slice(0, 8).map(x => `• ${linea(x)}${x.comprometidas ? ` (inventario ${x.stock}, ${x.comprometidas} sin registrar)` : ''}`).join('\n') + (lista.length > 8 ? `\n… y ${lista.length - 8} más` : '')
          + `\n\nSi alguien compra no vas a poder cumplir: pon en ML lo que hay.`
      const url = lista.length === 1 ? `/inventario/stock-ml?buscar=${encodeURIComponent(lista[0].code)}` : '/inventario/stock-ml'
      if (await mandar(d, e, 'vende_de_mas', lista.map(x => x.ref), html, [[{ texto: 'Arreglar en Stock en ML', url: urlSistema(url) }]])) enviados++
    }
  }

  // «Tienes y no vendes» (17-11): un producto con unidades se quedó sin ninguna publicación activa que lo ofrezca.
  // Una vez por cada vez que entra (la ref lleva desde cuándo), como Vende de más.
  if (p.tienes_no_vendes && disp.vende && !silencio) {
    const est = await leerEstadoVende(db)
    const lim = Math.max(Date.now() - 86_400_000, new Date(d.vinculado_at).getTime())
    const cand = (est?.lista_sinpub ?? []).map(x => ({ ...x, desde: est!.desde_sinpub?.[x.id] }))
      .filter(x => x.desde && new Date(x.desde).getTime() > lim)
      .map(x => ({ ...x, ref: `${x.id}:${Math.floor(new Date(x.desde!).getTime() / 1000)}` }))
    const nuevas = await pendientes(d, e, 'tienes_no_vendes', cand.map(x => x.ref))
    const lista = cand.filter(x => nuevas.has(x.ref))
    if (lista.length) {
      const linea = (x: typeof lista[number]) => `<b>${esc(x.code)}</b> ${esc(corto(x.name, 60))} · tienes ${x.disponible}`
      const html = lista.length === 1
        ? `${cab}🔵 <b>Tienes y no vendes</b>\n${linea(lista[0])}\nNinguna publicación activa lo ofrece en ML (pausadas o en 0).`
        : `${cab}🔵 <b>${lista.length} productos con unidades que ML no ofrece</b>\n\n`
          + lista.slice(0, 8).map(x => `• ${linea(x)}`).join('\n') + (lista.length > 8 ? `\n… y ${lista.length - 8} más` : '')
          + `\n\nSus publicaciones están pausadas o en 0.`
      const url = lista.length === 1 ? `/inventario/stock-ml?buscar=${encodeURIComponent(lista[0].code)}` : '/inventario/stock-ml'
      if (await mandar(d, e, 'tienes_no_vendes', lista.map(x => x.ref), html, [[{ texto: 'Ver en Stock en ML', url: urlSistema(url) }]])) enviados++
    }
  }

  // «Se acabó» (16-11, mig 181): alguien de bodega marcó que no hay aunque el inventario diga que sí. Al que ajusta el
  // inventario, una vez por marca (sale con la misma opción que «Vende sin tener stock»). No a quien lo marcó.
  if (p.vende_de_mas && disp.sinFisico && !silencio) {
    const { rows } = await db.query(
      `SELECT p.id || ':' || extract(epoch FROM p.sin_fisico_at)::bigint AS ref, p.code, p.name, COALESCE(i.quantity, 0)::int AS stock,
              u.full_name AS por
       FROM products p LEFT JOIN inventory i ON i.product_id = p.id LEFT JOIN users u ON u.id = p.sin_fisico_por
       WHERE p.sin_fisico_at > GREATEST(NOW() - INTERVAL '1 day', $1::timestamptz) AND p.sin_fisico_por IS DISTINCT FROM $2
         AND NOT EXISTS (SELECT 1 FROM inventory_movements mv WHERE mv.product_id = p.id AND mv.movement_type IN ('IN', 'ADJUST')
                         AND mv.created_at > p.sin_fisico_at)
       ORDER BY p.sin_fisico_at LIMIT 20`, [d.vinculado_at, d.user_id])
    const nuevas = await pendientes(d, e, 'sin_fisico', rows.map(r => r.ref))
    const lista = rows.filter(r => nuevas.has(r.ref))
    if (lista.length) {
      const linea = (r: typeof lista[number]) => `<b>${esc(r.code)}</b> ${esc(corto(r.name, 60))} · lo marcó ${esc(r.por ?? 'alguien')} · el inventario dice ${r.stock}`
      const html = lista.length === 1
        ? `${cab}📦 <b>Bodega: se acabó</b>\n${linea(lista[0])}\nSus publicaciones quedaron en 0 en ML. Ajusta el inventario si corresponde.`
        : `${cab}📦 <b>Bodega marcó ${lista.length} productos sin stock físico</b>\n\n` + lista.map(r => `• ${linea(r)}`).join('\n')
          + `\n\nSus publicaciones quedaron en 0 en ML. Ajusta el inventario si corresponde.`
      const url = lista.length === 1 ? `/inventario/stock-ml?buscar=${encodeURIComponent(lista[0].code)}` : '/inventario/stock-ml'
      if (await mandar(d, e, 'sin_fisico', lista.map(r => r.ref), html, [[{ texto: 'Ver en Stock en ML', url: urlSistema(url) }]])) enviados++
    }
  }

  // Contradictoria: el comprador dijo que la venta SÍ se concretó y nosotros que NO (se arregla con
  // "Corregir" en Reputación). Las que el sistema detecta desde que conectó Telegram.
  if (p.contradictoria && disp.negativa && !silencio) {
    const { rows } = await db.query(
      `SELECT o.id::text, o.cal_recibida, o.cal_recibida_msg, o.productos, COALESCE(o.comprador_nombre, o.comprador) AS comprador,
              x.nickname AS cuenta
       FROM ml_ordenes o JOIN ml_conexiones x ON x.id = o.conexion_id
       WHERE o.cal_contradictoria AND o.cal_recibida_concretada AND o.cal_recibida_at > NOW() - INTERVAL '30 days'
         AND o.cal_recibida_revisada_at > $1::timestamptz
       ORDER BY o.cal_recibida_at LIMIT 10`, [d.vinculado_at])
    const nuevas = await pendientes(d, e, 'contradictoria', rows.map(r => r.id))
    for (const r of rows.filter(x => nuevas.has(x.id))) {
      const tipo = r.cal_recibida === 'negative' ? 'negativa' : r.cal_recibida === 'neutral' ? 'neutral' : 'positiva'
      if (await mandar(d, e, 'contradictoria', [r.id],
        `${cab}🟣 <b>Calificación contradictoria</b> · ${esc(r.cuenta)}\n`
        + `👤 ${esc(r.comprador ?? 'Comprador')} · venta ${esc(r.id)}\n`
        + (r.productos ? `📦 ${esc(corto(r.productos, 80))}\n` : '')
        + `\nEl comprador dijo que la venta <b>SÍ se concretó</b> (te calificó ${tipo}) y tú la marcaste como <b>no concretada</b>.`
        + (r.cal_recibida_msg ? `\n💬 <i>“${esc(corto(r.cal_recibida_msg, 300))}”</i>` : '')
        + '\n\nSi de verdad se vendió, corrígela para que la venta cuente bien.',
        [[{ texto: 'Corregir en Reputación', url: urlSistema('/reputacion') }]])) enviados++
    }
  }

  // No concretadas que ML concreta sola (23-10): a los 7 días ML da la venta por concretada y cobra la comisión. Las que
  // el sistema sugiere "no concretada", sin calificar, con 5 días o más: una vez por venta.
  if (p.concreta_sola && disp.negativa && !silencio) {
    const { rows: [pl] } = await db.query(`SELECT value FROM app_settings WHERE key = 'calificaciones_plantillas'`)
    const { rows } = await db.query(
      `SELECT b.id, b.fecha, b.comprador, b.productos, b.cuenta FROM (${sqlBandeja(ventasDesdeML(e))}) b
       WHERE b.sugerencia = 'no_concretada'
         AND b.fecha < NOW() - make_interval(days => ${ML_CONCRETA_SOLA_DIAS - 2})
         AND b.fecha > NOW() - make_interval(days => ${ML_CONCRETA_SOLA_DIAS})
       ORDER BY b.fecha LIMIT 30`, [leerPlantillasCal(pl?.value).noConcretada.dias])
    const nuevas = await pendientes(d, e, 'concreta_sola', rows.map(r => r.id))
    const lista = rows.filter(r => nuevas.has(r.id))
    if (lista.length) {
      const html = `${cab}⏰ <b>${lista.length === 1 ? 'Una venta sin pago que ML concreta sola pronto' : `${lista.length} ventas sin pago que ML concreta solas pronto`}</b>\n\n`
        + 'MercadoLibre las da por concretadas a los 7 días y te cobra la comisión. Márcalas <b>no concretadas</b> antes:\n\n'
        + lista.slice(0, 10).map(r => `• ${esc(r.cuenta)} · ${esc(r.comprador ?? 'Comprador')}${r.productos ? ` · ${esc(corto(r.productos, 50))}` : ''}`
          + ` · se concreta el ${fechaCorta(new Date(new Date(r.fecha).getTime() + ML_CONCRETA_SOLA_DIAS * 86_400_000))}`).join('\n')
        + (lista.length > 10 ? `\n… y ${lista.length - 10} más` : '')
      if (await mandar(d, e, 'concreta_sola', lista.map(r => r.id), html,
        [[{ texto: '⭐ Calificar ahora', url: urlSistema('/calificaciones') }]])) enviados++
    }
  }

  // Resumen diario: una vez por día, en las 3 horas desde la hora elegida (fuera del silencio).
  if (p.resumen && !silencio && hora >= p.resumen_hora && hora < p.resumen_hora + 3) {
    const { rows: [h] } = await db.query(`SELECT CURRENT_DATE::text AS hoy`)
    if (!(await pendientes(d, e, 'resumen', [h.hoy])).size) return enviados
    const html = await resumenDiario(db, e, d, disp, cab, hora)
    if (await mandar(d, e, 'resumen', [h.hoy], html, [[{ texto: 'Abrir el sistema', url: urlSistema('/automatizaciones') }]])) enviados++
  }

  // Cierre del día (opcional, 2026-10-15): una vez por día a la hora elegida, SOLO lo que quedó pendiente.
  // Si no queda nada, no se manda (pero se da por hecho el día, para no volver a mirar).
  if (p.cierre && !silencio && hora >= p.cierre_hora && hora < p.cierre_hora + 3) {
    const { rows: [h] } = await db.query(`SELECT CURRENT_DATE::text AS hoy`)
    if ((await pendientes(d, e, 'cierre', [h.hoy])).size) {
      const pend = await pendienteAhora(db, e, d, disp)
      if (!pend.length) await reservar(d.user_id, e.id, 'cierre', [h.hoy])
      else if (await mandar(d, e, 'cierre', [h.hoy],
        `${cab}🌙 <b>Cierre del día, ${esc(d.nombre.split(/\s+/)[0])}.</b> Quedó pendiente:\n\n${pend.join('\n')}`,
        [[{ texto: 'Abrir el sistema', url: urlSistema('/automatizaciones') }]])) enviados++
    }
  }
  return enviados
}

const TERMOMETRO: Record<string, string> = {
  '5_green': '🟢 verde', '4_light_green': '🟢 verde claro', '3_yellow': '🟡 amarillo', '2_orange': '🟠 naranja', '1_red': '🔴 rojo',
}
const LIDER: Record<string, string> = { platinum: 'MercadoLíder Platinum', gold: 'MercadoLíder Gold', silver: 'MercadoLíder' }

/** «Tu semana» (los lunes, dentro del resumen diario; módulo atencion_ml): los últimos 7 días contra los 7 anteriores
 *  (ventas, preguntas, tiempo de respuesta, calificaciones y el termómetro de cada cuenta). Mismas cifras que
 *  Reportes → Atención ML. */
async function bloqueSemana(db: Pool, disp: ReturnType<typeof avisosDisponibles>) {
  const { actual: a, anterior: b } = await resumenAtencion(db, 7)
  const flecha = (ahora: number | null, antes: number | null, menosEsMejor = false) => {
    if (ahora == null || antes == null) return ''
    const c = cambio(ahora, antes)
    if (c == null || c === 0) return ''
    return ` (${c > 0 ? '▲' : '▼'} ${Math.abs(c)}%${(menosEsMejor ? c < 0 : c > 0) ? '' : ' ⚠️'})`
  }
  const lineas: string[] = [`🛒 ${n(a.ventas)} venta${a.ventas === 1 ? '' : 's'} en MercadoLibre${flecha(a.ventas, b.ventas)}`]
  if (disp.pregunta && a.preguntas) {
    lineas.push(`❓ ${n(a.preguntas)} pregunta${a.preguntas === 1 ? '' : 's'}${flecha(a.preguntas, b.preguntas)}, `
      + `${n(a.respondidas)} respondida${a.respondidas === 1 ? '' : 's'}${a.porIA ? ` (${n(a.porIA)} sola la IA)` : ''}`)
    if (a.mediana != null) lineas.push(`⏱️ La mitad respondida en menos de ${textoMinutos(a.mediana)}${flecha(a.mediana, b.mediana, true)}`)
  }
  if (disp.negativa) {
    const { rows: [c] } = await db.query(
      `SELECT COUNT(*) FILTER (WHERE cal_recibida = 'positive')::int AS pos, COUNT(*) FILTER (WHERE cal_recibida = 'neutral')::int AS neu,
              COUNT(*) FILTER (WHERE cal_recibida = 'negative')::int AS neg
       FROM ml_ordenes WHERE cal_recibida_at >= NOW() - INTERVAL '7 days'`)
    if (c.pos || c.neu || c.neg) lineas.push(`⭐ Calificaciones: ${n(c.pos)} positiva${c.pos === 1 ? '' : 's'}`
      + (c.neu ? ` · ${n(c.neu)} neutral${c.neu === 1 ? '' : 'es'}` : '') + (c.neg ? ` · <b>${n(c.neg)} negativa${c.neg === 1 ? '' : 's'}</b>` : ''))
    // Termómetro de cada cuenta (una consulta a ML por cuenta, una vez por semana; si falla, se omite).
    const { rows: cuentas } = await db.query(`SELECT id, nickname, ml_user_id FROM ml_conexiones WHERE estado = 'activa' ORDER BY nickname`)
    const rep: string[] = []
    for (const k of cuentas) {
      try {
        const r = await leerReputacion(db, k.id, k.ml_user_id)
        if (r?.level_id) rep.push(`   • ${esc(k.nickname)}: ${TERMOMETRO[r.level_id] ?? r.level_id}${r.power_seller_status && LIDER[r.power_seller_status] ? ` · ${LIDER[r.power_seller_status]}` : ''}`)
      } catch { /* sin dato de esa cuenta */ }
    }
    if (rep.length) lineas.push('<i>Termómetro</i>', ...rep)
  }
  return lineas
}

/** De estas referencias, las que todavía no se le avisaron. */
async function pendientes(d: Destinatario, e: EmpresaAvisos, tipo: string, refs: string[]) {
  if (!refs.length) return new Set<string>()
  const { rows } = await dbGlobal().query(
    `SELECT ref FROM avisos_enviados WHERE user_id = $1 AND empresa_id = $2 AND tipo = $3 AND ref = ANY($4::text[])`,
    [d.user_id, e.id, tipo, refs])
  const ya = new Set(rows.map(r => r.ref as string))
  return new Set(refs.filter(r => !ya.has(r)))
}

const n = (x: number) => x.toLocaleString('es-VE')

/** "Buenos días": ayer en números, lo que hizo el sistema solo y lo que queda pendiente hoy. */
async function resumenDiario(db: Pool, e: EmpresaAvisos, d: Destinatario, disp: ReturnType<typeof avisosDisponibles>, cab: string, hora: number) {
  const lineas: string[] = []
  const { rows: [v] } = await db.query(
    `SELECT COUNT(*) FILTER (WHERE fecha::date = CURRENT_DATE - 1 AND COALESCE(estado, '') <> 'cancelled')::int AS ventas,
            COUNT(*) FILTER (WHERE cal_recibida_at::date = CURRENT_DATE - 1 AND cal_recibida = 'positive')::int AS pos,
            COUNT(*) FILTER (WHERE cal_recibida_at::date = CURRENT_DATE - 1 AND cal_recibida = 'neutral')::int AS neu,
            COUNT(*) FILTER (WHERE cal_recibida_at::date = CURRENT_DATE - 1 AND cal_recibida = 'negative')::int AS neg
     FROM ml_ordenes WHERE fecha > NOW() - INTERVAL '120 days'`)
  const ayer: string[] = []
  if (v.ventas) ayer.push(`🛒 ${n(v.ventas)} venta${v.ventas === 1 ? '' : 's'} en MercadoLibre`)
  if (disp.pregunta) {
    const { rows: [q] } = await db.query(
      `SELECT COUNT(*)::int AS recibidas, COUNT(respuesta_fecha)::int AS respondidas,
              percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM respuesta_fecha - fecha) / 60) AS mediana
       FROM ml_preguntas WHERE fecha::date = CURRENT_DATE - 1`)
    if (q.recibidas) {
      const med = q.mediana == null ? null : Math.round(Number(q.mediana))
      ayer.push(`❓ ${n(q.recibidas)} pregunta${q.recibidas === 1 ? '' : 's'}, ${n(q.respondidas)} respondida${q.respondidas === 1 ? '' : 's'}`
        + (med != null ? ` · la mitad en menos de ${med < 60 ? `${med} min` : `${Math.round(med / 60 * 10) / 10} h`}` : ''))
    }
  }
  if (disp.negativa && (v.pos || v.neu || v.neg)) {
    ayer.push(`⭐ Calificaciones recibidas: ${n(v.pos)} positiva${v.pos === 1 ? '' : 's'}`
      + (v.neu ? ` · ${n(v.neu)} neutral${v.neu === 1 ? '' : 'es'}` : '') + (v.neg ? ` · <b>${n(v.neg)} negativa${v.neg === 1 ? '' : 's'}</b>` : ''))
  }
  if (ayer.length) lineas.push('<b>Ayer</b>', ...ayer)

  // Lo que hizo el sistema solo (ayer).
  const solo: string[] = []
  const { rows: [s] } = await db.query(
    `SELECT (SELECT COUNT(*) FROM respuestas_origen WHERE modulo = 'preguntas' AND fuente = 'automatica' AND fecha::date = CURRENT_DATE - 1)::int AS respuestas,
            (SELECT COUNT(*) FROM ml_recordatorios WHERE ultimo_at::date = CURRENT_DATE - 1)::int AS recordatorios,
            (SELECT value FROM app_settings WHERE key = 'calificaciones_auto_ultimo') AS cal`)
  let calificadas = 0
  try { const c = JSON.parse(s.cal ?? 'null'); if (c?.fecha && c.fecha === (await db.query(`SELECT (CURRENT_DATE - 1)::text AS d`)).rows[0].d) calificadas = Number(c.calificadas) || 0 } catch { /* sin dato */ }
  if (calificadas) solo.push(`✅ Calificó ${n(calificadas)} venta${calificadas === 1 ? '' : 's'} concretada${calificadas === 1 ? '' : 's'}`)
  if (s.respuestas) solo.push(`🤖 Respondió ${n(s.respuestas)} pregunta${s.respuestas === 1 ? '' : 's'} sola${s.respuestas === 1 ? '' : 's'}`)
  if (s.recordatorios) solo.push(`🔔 Mandó ${n(s.recordatorios)} recordatorio${s.recordatorios === 1 ? '' : 's'} de pago`)
  if (solo.length) lineas.push('', '<b>Lo que hizo el sistema por ti</b>', ...solo)

  // Lunes (08-11, módulo atencion_ml): la semana contra la anterior, en el mismo mensaje.
  if (tieneModulo({ modulos: e.modulos }, 'atencion_ml')) {
    const { rows: [l] } = await db.query(`SELECT EXTRACT(ISODOW FROM CURRENT_DATE)::int AS dow`)
    if (l.dow === 1) {
      const semana = await bloqueSemana(db, disp).catch(err => { console.error('[resumen semana]', err); return [] as string[] })
      if (semana.length) lineas.push('', '<b>📊 Tu semana</b> (contra la anterior)', ...semana)
    }
  }

  const pend = await pendienteAhora(db, e, d, disp)
  const prueba = d.role === 'admin' ? await finDePrueba(e.id) : null
  if (prueba) pend.unshift(prueba)
  // Prueba de Inventario (mig. 193): desde 3 días antes, una línea en este mismo resumen (no un mensaje aparte).
  const inv = d.role === 'admin' && e.organizacion_id ? await lineaTelegramInventario(e.organizacion_id).catch(() => null) : null
  if (inv) pend.unshift(inv)
  lineas.push('', '<b>Pendiente hoy</b>', ...(pend.length ? pend : ['Nada pendiente. Todo al día 👌']))
  // Dueño de la plataforma (2026-10-16): los clientes cuya prueba vence en 3 días o venció hace poco, y si a
  // ellos les llega el aviso (admin con Telegram y resumen prendido). Una sola vez: en la empresa VE.
  if (d.role === 'admin' && e.organizacion_id === ORGANIZACION_PLATAFORMA && e.country === 'VE') {
    const vencen = await clientesPorVencer()
    if (vencen.length) lineas.push('', '<b>👥 Clientes por vencer</b>', ...vencen)
  }

  const saludo = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches'
  return `${cab}☀️ <b>${saludo}, ${esc(d.nombre.split(/\s+/)[0])}.</b> Tu resumen:\n\n${lineas.join('\n')}`
}

/** Los últimos días de la prueba gratis (2026-10-15): la franja del sistema solo la ve quien entra; esto le
 *  llega aunque no entre. Mismas cuentas que components/layout/AvisoCuenta.tsx (hora Caracas); mientras
 *  la prueba espera la conexión de ML no se avisa. */
const AVISAR_FIN_PRUEBA_DIAS = 3
/** Hasta cuándo puede entrar: la prueba o el plan pagado (mig 138). */
// Interna (mig. 172): no vence → sin aviso.
const SQL_VENCE = `CASE WHEN o.interna THEN NULL WHEN o.estado = 'prueba' THEN o.prueba_hasta WHEN o.estado = 'activo' THEN o.plan_hasta END`
async function finDePrueba(empresaId: number) {
  const { rows: [o] } = await dbGlobal().query(
    `SELECT o.estado, o.fundador, o.prueba_dias, to_char(${SQL_VENCE}, 'DD/MM') AS hasta,
            ${SQL_VENCE} - (NOW() AT TIME ZONE 'America/Caracas')::date AS quedan
     FROM empresas e JOIN organizaciones o ON o.id = e.organizacion_id
     WHERE e.id = $1 AND ${SQL_VENCE} IS NOT NULL`, [empresaId])
  if (!o) return null
  const quedan = Number(o.quedan)
  if (quedan < 0 || quedan > AVISAR_FIN_PRUEBA_DIAS) return null
  // Plan pagado (mig 138): al día siguiente del vencimiento la cuenta se pausa sola (lib/planesCuenta.ts).
  if (o.estado === 'activo') return `⏳ <b>Tu plan vence ${quedan === 0 ? 'hoy' : quedan === 1 ? 'mañana' : `el ${o.hasta}`}</b>: renuévalo en Menú → Mi plan para seguir sin cortes`
  if (o.prueba_dias != null && quedan >= o.prueba_dias) return null
  const que = o.fundador ? 'Tu mes gratis de Fundador' : 'Tu prueba gratis'
  return `⏳ <b>${que} termina ${quedan === 0 ? 'hoy' : quedan === 1 ? 'mañana' : `el ${o.hasta}`}</b>: elige tu plan y págalo en Menú → Mi plan para seguir sin cortes`
}

/** Para el dueño de la plataforma: pruebas que vencen en 3 días o vencieron hace 3 días o menos (hora Caracas). */
async function clientesPorVencer() {
  const { rows } = await dbGlobal().query(
    `SELECT o.nombre, o.fundador, o.estado, to_char(${SQL_VENCE}, 'DD/MM') AS hasta,
            ${SQL_VENCE} - (NOW() AT TIME ZONE 'America/Caracas')::date AS quedan,
            EXISTS (SELECT 1 FROM telegram_usuarios t
                    JOIN usuario_empresas ue ON ue.user_id = t.user_id AND ue.role = 'admin'
                    JOIN empresas e ON e.id = ue.empresa_id AND e.organizacion_id = o.id
                    WHERE t.chat_id IS NOT NULL AND t.entorno = $2
                      AND COALESCE((ue.avisos->>'resumen')::boolean, TRUE)) AS con_telegram
     FROM organizaciones o
     WHERE o.id <> $1 AND o.estado IN ('prueba', 'activo') AND ${SQL_VENCE} IS NOT NULL
       AND ${SQL_VENCE} - (NOW() AT TIME ZONE 'America/Caracas')::date BETWEEN -3 AND $3
     ORDER BY ${SQL_VENCE}, o.nombre`, [ORGANIZACION_PLATAFORMA, ENTORNO, AVISAR_FIN_PRUEBA_DIAS])
  return rows.map(r => {
    const q = Number(r.quedan)
    const cuando = q < 0 ? `<b>venció ${q === -1 ? 'ayer' : `hace ${-q} días`}</b> (${r.hasta}) · ¿sigue o se cierra?`
      : q === 0 ? `<b>vence hoy</b> (${r.hasta})` : q === 1 ? `vence mañana (${r.hasta})` : `vence en ${q} días (${r.hasta})`
    const aviso = q < 0 ? '' : r.con_telegram ? ' · ✅ le llega el aviso por Telegram' : ' · ⚠️ sin Telegram: escríbele tú'
    return `• ${esc(r.nombre)}${r.fundador ? ' (Fundador)' : ''}${r.estado === 'activo' ? ' · plan' : ''} · ${cuando}${aviso}`
  }).concat(await radarMesPorVencer())
}

/** 18-11 (el dueño): el Radar mensual (solo Radar) también vence; mismas fechas que el plan (3 días antes a 3 después). */
async function radarMesPorVencer() {
  const { rows } = await dbGlobal().query(
    `SELECT o.nombre, to_char(o.radar_mes_hasta, 'DD/MM') AS hasta,
            o.radar_mes_hasta - (NOW() AT TIME ZONE 'America/Caracas')::date AS quedan
     FROM organizaciones o
     WHERE o.id <> $1 AND NOT o.interna AND o.radar_mes_hasta IS NOT NULL
       AND o.radar_mes_hasta - (NOW() AT TIME ZONE 'America/Caracas')::date BETWEEN -3 AND $2
     ORDER BY o.radar_mes_hasta, o.nombre`, [ORGANIZACION_PLATAFORMA, AVISAR_FIN_PRUEBA_DIAS])
  return rows.map(r => {
    const q = Number(r.quedan)
    const cuando = q < 0 ? `<b>venció ${q === -1 ? 'ayer' : `hace ${-q} días`}</b> (${r.hasta}) · quedó en solo lectura`
      : q === 0 ? `<b>vence hoy</b> (${r.hasta})` : q === 1 ? `vence mañana (${r.hasta})` : `vence en ${q} días (${r.hasta})`
    return `• ${esc(r.nombre)} · Radar mensual · ${cuando} · lo ve en el Radar`
  })
}

/** Lo que queda pendiente AHORA (resumen de la mañana y cierre del día), según sus permisos. Las agotadas
 *  van con nombre (2026-10-15): las que más venden primero, hasta 8. */
async function pendienteAhora(db: Pool, e: EmpresaAvisos, d: Destinatario, disp: ReturnType<typeof avisosDisponibles>) {
  const pend: string[] = []
  const { rows: [c] } = await db.query(
    `SELECT (SELECT COUNT(*) FROM ml_preguntas WHERE estado = 'UNANSWERED')::int AS preguntas,
            (SELECT COUNT(*) FROM ml_conversaciones WHERE sin_leer > 0 AND ${SQL_MENSAJE_VIGENTE})::int AS mensajes,
            (SELECT string_agg(nickname, ', ') FROM ml_conexiones WHERE estado = 'desconectada'
               AND COALESCE(ultimo_error, '') <> 'Desconectada desde el sistema') AS desconectadas`)
  if (c.desconectadas) pend.push(`⚠️ <b>Cuenta desconectada: ${esc(c.desconectadas)}</b>`)
  // Guías de jornadas cerradas que el comprador todavía no recibió (2026-10-15): lo mismo que el numerito
  // del Reportador en el menú (app/api/avisos).
  if (disp.reportador && e.country === 'VE') {
    const { rows: [r] } = await db.query(
      `SELECT COUNT(*)::int AS n FROM despacho_etiquetas e
       JOIN despacho_lotes l ON l.id = e.lote_id
       JOIN despacho_jornadas j ON j.id = l.jornada_id
       WHERE ${SQL_REPORTABLE} AND ${SQL_SIN_REPORTAR}`)
    if (r.n) pend.push(`🚚 ${n(r.n)} guía${r.n === 1 ? '' : 's'} sin reportar al comprador`)
  }
  // Envíos apartados en Despachos hace más de 2 días (mig. 107): que no queden en el limbo.
  if (disp.reportador) {
    const { rows: [w] } = await db.query(
      `SELECT COUNT(DISTINCT COALESCE(e.venta, e.id::text))::int AS n FROM despacho_etiquetas e
       WHERE e.apartado = 'espera' AND e.apartado_at < NOW() - INTERVAL '2 days' AND ${SIGUE_EN_ESPERA}`)
    if (w.n) pend.push(`⏸ ${n(w.n)} envío${w.n === 1 ? '' : 's'} en espera hace más de 2 días (Despachos → En espera)`)
  }
  if (disp.pregunta && c.preguntas) pend.push(`❓ ${n(c.preguntas)} pregunta${c.preguntas === 1 ? '' : 's'} sin responder`)
  if (disp.mensaje && c.mensajes) pend.push(`✉️ ${n(c.mensajes)} conversaci${c.mensajes === 1 ? 'ón' : 'ones'} con mensajes sin leer`)
  if (disp.negativa) {
    const { rows: [pl] } = await db.query(`SELECT value FROM app_settings WHERE key = 'calificaciones_plantillas'`)
    const plc = leerPlantillasCal(pl?.value)
    const { rows: [k] } = await db.query(
      `SELECT COUNT(*)::int AS n FROM (${sqlBandeja(ventasDesdeML({ modulos: e.modulos }))}) b
       WHERE sugerencia <> 'esperar' AND ${sqlLista(plc.esperaDias)}`, [plc.noConcretada.dias])
    if (k.n) pend.push(`⭐ ${n(k.n)} venta${k.n === 1 ? '' : 's'} por calificar`)
  }
  if (disp.stock) {
    // Las mismas que cuenta la pantalla Stock → Agotadas (lib/alertasStock.ts → contarAlertas).
    const { rows: ag } = await db.query(
      `SELECT a.titulo, a.variante, x.nickname AS cuenta,
              (SELECT COUNT(*) FROM ml_ordenes o WHERE o.fecha > NOW() - INTERVAL '${DIAS_VENDIDAS} days'
                AND (CASE WHEN a.variante_id = 0 THEN a.item_id ELSE a.item_id || ':' || a.variante_id END) = ANY(o.items))::int AS ventas
       FROM ml_stock_alertas a JOIN ml_conexiones x ON x.id = a.conexion_id
       WHERE a.disponible <= 0 AND ${sqlCaliente('a.agotada_desde')} AND a.actualizado_at > NOW() - INTERVAL '1 day' AND ${SQL_VENDIDA}
       ORDER BY 4 DESC, a.titulo`)
    if (ag.length) {
      pend.push(`📦 <b>Agotadas (${n(ag.length)}):</b>`, ...ag.slice(0, 8).map(r =>
        `   • ${esc(corto(r.titulo, 55))}${r.variante ? ` · ${esc(r.variante)}` : ''} · ${esc(r.cuenta)} · ${r.ventas} vendida${r.ventas === 1 ? '' : 's'}`),
        ...(ag.length > 8 ? [`   … y ${ag.length - 8} más`] : []))
    }
  }
  return pend
}

/** 12-11 (el dueño): los SÁBADOS desde las 9:00 (hora Venezuela), UNA vez, a quien tiene Radar PRO vigente (mes de regalo o
 *  pagado) y acceso al Radar: «Radar PRO activo» con el botón que entra directo (/api/radar/entrar). Lo mismo que la barra
 *  del sistema (components/layout/AvisoRadarPro.tsx). Uno por persona aunque tenga varias empresas. */
type FilaAviso = Destinatario & { empresa_id: number; empresa: string; country: Country; modulos: string[]; organizacion_id: number; con_radar: boolean }
async function avisoRadarPro(rows: FilaAviso[]) {
  const { rows: [h] } = await dbGlobal().query(
    `SELECT EXTRACT(ISODOW FROM t)::int = 6 AND EXTRACT(HOUR FROM t)::int >= 9 AS toca, to_char(t, 'YYYY-MM-DD') AS hoy
     FROM (SELECT NOW() AT TIME ZONE 'America/Caracas' AS t) x`)
  if (!h.toca) return 0
  const { rows: orgs } = await dbGlobal().query(
    `SELECT id, to_char(radar_pro_hasta, 'DD/MM') AS hasta FROM organizaciones WHERE radar_pro_hasta >= (NOW() AT TIME ZONE 'America/Caracas')::date`)
  const conPro = new Map(orgs.map(o => [Number(o.id), String(o.hasta)]))
  const vistos = new Set<number>()
  let k = 0
  for (const r of rows) {
    if (!r.con_radar || !conPro.has(Number(r.organizacion_id)) || !r.modulos.includes('radar') || vistos.has(r.user_id)) continue
    vistos.add(r.user_id)
    const e: EmpresaAvisos = { id: r.empresa_id, nombre: r.empresa, country: r.country, modulos: r.modulos, organizacion_id: r.organizacion_id }
    if (await mandar(r, e, 'radar_pro', [h.hoy],
      // 05-12 (el dueño): el PRO es todos los días; el recordatorio sigue saliendo el sábado.
      `🟢 <b>Tienes Radar PRO todos los días</b> hasta el ${conPro.get(Number(r.organizacion_id))}: sellos, filtros, Competencia y Tendencias. Aprovecha para buscar productos ganadores.`,
      [[{ texto: 'Entrar al Radar', url: urlSistema('/api/radar/entrar') }]])) k++
  }
  return k
}

/** Lo llama el cron de preguntas cada minuto: conecta a quien tocó "Iniciar" y manda los avisos. */
export async function enviarAvisosTelegram() {
  if (!telegramConfigurado()) return null
  try { await procesarActualizaciones() } catch (e) { console.error('[avisos telegram] conexiones', e instanceof Error ? e.message : e) }

  const { rows: abierto } = await dbGlobal().query(`SELECT 1 FROM plataforma_ajustes WHERE key = 'avisos_telegram_abierto' AND value = 'true'`)
  const { rows } = await dbGlobal().query(
    `SELECT t.user_id, t.chat_id::text, COALESCE(u.full_name, u.username) AS nombre, ue.role, ue.permisos, ue.avisos,
            t.vinculado_at, e.id AS empresa_id, e.nombre AS empresa, e.country, e.modulos, e.organizacion_id,
            ('radar' = ANY(u.productos)) AS con_radar
     FROM telegram_usuarios t
     JOIN users u ON u.id = t.user_id AND u.is_active
     JOIN usuario_empresas ue ON ue.user_id = t.user_id
     JOIN empresas e ON e.id = ue.empresa_id AND e.is_active
     JOIN organizaciones o ON o.id = e.organizacion_id
     WHERE t.chat_id IS NOT NULL AND t.entorno = $1 AND ${SQL_CUENTA_HABILITADA}   -- 03-12: vencida = sin avisos
       AND (e.organizacion_id = $2 OR $3)
     ORDER BY e.id, t.user_id`, [ENTORNO, ORGANIZACION_PLATAFORMA, abierto.length > 0])
  if (!rows.length) return null

  // Personas con más de una empresa: el aviso lleva el nombre de la empresa.
  const empresasPorUsuario = new Map<number, number>()
  for (const r of rows) empresasPorUsuario.set(r.user_id, (empresasPorUsuario.get(r.user_id) ?? 0) + 1)
  const porEmpresa = new Map<number, typeof rows>()
  for (const r of rows) porEmpresa.set(r.empresa_id, [...(porEmpresa.get(r.empresa_id) ?? []), r])

  let enviados = 0
  for (const [, lista] of porEmpresa) {
    const e: EmpresaAvisos = { id: lista[0].empresa_id, nombre: lista[0].empresa, country: lista[0].country, modulos: lista[0].modulos, organizacion_id: lista[0].organizacion_id }
    try {
      enviados += await conEmpresa(e.id, e.country, async db => {
        const { rows: [h] } = await db.query(`SELECT EXTRACT(HOUR FROM NOW())::int AS hora`)
        let k = 0
        for (const d of lista) {
          try { k += await avisosDe(db, e, d, (empresasPorUsuario.get(d.user_id) ?? 1) > 1, h.hora) }
          catch (err) { console.error('[avisos telegram]', e.id, d.user_id, err instanceof Error ? err.message : err) }
        }
        return k
      })
    } catch (err) {
      console.error('[avisos telegram]', e.id, err instanceof Error ? err.message : err)
    }
  }
  enviados += await avisoRadarPro(rows).catch(err => { console.error('[avisos telegram] radar pro', err instanceof Error ? err.message : err); return 0 })
  // Limpieza: lo mandado hace más de 30 días ya no hace falta para no repetir.
  if (new Date().getMinutes() === 0) await dbGlobal().query(`DELETE FROM avisos_enviados WHERE enviado_at < NOW() - INTERVAL '30 days'`).catch(() => {})
  return enviados ? { enviados } : null
}

/** "Mandar mi resumen ahora" (Mis avisos): el resumen de hoy de la empresa actual, sin esperar la hora
 *  (no cuenta como el del día: el automático igual llega). */
export async function resumenAhora(userId: number, empresaId: number) {
  const { rows: [r] } = await dbGlobal().query(
    `SELECT t.user_id, t.chat_id::text, COALESCE(u.full_name, u.username) AS nombre, ue.role, ue.permisos, ue.avisos,
            t.vinculado_at, e.id AS empresa_id, e.nombre AS empresa, e.country, e.modulos, e.organizacion_id
     FROM telegram_usuarios t JOIN users u ON u.id = t.user_id
     JOIN usuario_empresas ue ON ue.user_id = t.user_id AND ue.empresa_id = $2
     JOIN empresas e ON e.id = ue.empresa_id
     WHERE t.user_id = $1 AND t.chat_id IS NOT NULL AND t.entorno = $3`, [userId, empresaId, ENTORNO])
  if (!r) return false
  const e: EmpresaAvisos = { id: r.empresa_id, nombre: r.empresa, country: r.country, modulos: r.modulos, organizacion_id: r.organizacion_id }
  await conEmpresa(e.id, e.country, async db => {
    const { rows: [h] } = await db.query(`SELECT EXTRACT(HOUR FROM NOW())::int AS hora`)
    const html = await resumenDiario(db, e, r, avisosDisponibles({ role: r.role, permisos: r.permisos, modulos: e.modulos }), '', h.hora)
    await enviarTelegram(r.chat_id, html, [[{ texto: 'Abrir el sistema', url: urlSistema('/automatizaciones') }]])
  })
  return true
}

/** Aviso de prueba desde "Mis avisos" (así se ve uno de verdad). */
export async function avisoDePrueba(chatId: string, nombre: string) {
  await enviarTelegram(chatId,
    `🔔 <b>Aviso de prueba</b>\n\nHola ${esc(nombre.split(/\s+/)[0])}, si estás leyendo esto, tus avisos de <b>El Comerciante Digital</b> llegan bien.\n\n`
    + 'Así se ve una pregunta sin responder:\n\n❓ <b>Pregunta sin responder</b> · TU_CUENTA · hace 35 min\n📦 Cable USB C 120w Carga Rápida 1m\n\n'
    + '💬 <i>“Buenas, ¿tendrás 2 disponibles?”</i>',
    [[{ texto: 'Abrir Mis avisos', url: urlSistema('/mis-avisos') }]])
}
