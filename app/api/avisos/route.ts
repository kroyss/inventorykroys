import { leerCuentaVista, soloCuenta } from '@/lib/cuentaVista'
import { NextResponse } from 'next/server'
import { SQL_MENSAJE_VIGENTE, sqlPendienteIA } from '@/lib/mensajesML'
import { getSessionDb, unauthorized } from '@/lib/session'
import { tieneModulo, ventasDesdeML } from '@/lib/modulos'
import { SQL_PENDIENTE, SQL_REPORTABLE } from '@/lib/reportador'
import { contarAlertasZoom } from '@/lib/rastreoZoom'
import { SQL_ES_ENTREGA } from '@/lib/entregaPersonal'
import { leerPlantillasCal, sqlBandeja, sqlLista } from '@/lib/calificacionesML'
import { contarAlertas } from '@/lib/alertasStock'
import { SQL_AVISO_REPUTACION } from '@/lib/reputacionML'
import { puede } from '@/lib/permisos'
import { leerEstadoVende } from '@/lib/vendeDeMas'
import { dbGlobal } from '@/lib/db'
import { leerPrefs } from '@/lib/avisosTelegram'

// GET /api/avisos → contadores para los numeritos del menú (se piden cada minuto).
//   preguntas: sin responder · mensajes: conversaciones con mensajes sin leer
//   chats: conversaciones de Instagram / Messenger (y Marketplace) con un mensaje del cliente sin abrir (módulo chats)
//   reportador: guías de jornadas cerradas que todavía no se le avisaron al comprador
//   calificaciones: ventas de ML listas para calificar
//   stock: productos a reponer en ML o publicados de más (stock real vs publicado)
//   alertas: publicaciones/variantes de ML agotadas o por agotarse (Alertas de stock)
//   despachos: envíos ya impresos en la jornada ABIERTA (falta cerrar jornada → manifiesto;
//              hasta entonces el Reportador no tiene nada que avisar)
// Solo cuenta lo de los módulos que tiene la empresa. Nunca falla en voz alta: con un
// error devuelve ceros (es un adorno del menú, no puede romper la página).
export async function GET() {
  const { session, db } = await getSessionDb()
  if (!session || !db) return unauthorized()
  const u = session.user
  const out = { preguntas: 0, mensajes: 0, reportador: 0, calificaciones: 0, despachos: 0, alertas: 0, negativas: 0, neutrales: 0, vende_de_mas: 0, chats: 0, zoom_trabados: 0, zoom_sin_retirar: 0 }
  try {
    if (tieneModulo(u, 'preguntas')) {
      // 08-12 (mig. 216): con «Qué cuentas ver» (ojos, mig. 217), los números del menú son los de esa cuenta, como sus pantallas.
      // Despachos y Reportador siguen completos (la jornada es una sola). Telegram no cambia (lib/cuentaVista.ts).
      const cv = await leerCuentaVista(db, u)
      const { rows: [r] } = await db.query(
        `SELECT (SELECT COUNT(*) FROM ml_preguntas WHERE estado = 'UNANSWERED'${soloCuenta('conexion_id', cv)})::int AS p,
                (SELECT COUNT(*) FROM ml_conversaciones WHERE (sin_leer > 0 OR ${sqlPendienteIA()}) AND ${SQL_MENSAJE_VIGENTE}${soloCuenta('conexion_id', cv)})::int AS m`)
      out.preguntas = r.p; out.mensajes = r.m
      if (tieneModulo(u, 'alertas_stock')) { out.alertas = (await contarAlertas(db, false, cv?.ids ?? null)).agotadas }  // solo agotadas (= pestaña Agotadas); «Llegó mercancía» no suma (24-11, el dueño)
      {
        const { rows: [pl] } = await db.query(`SELECT value FROM app_settings WHERE key = 'calificaciones_plantillas'`)
        // Solo las que se pueden calificar ya: las que siguen en días de espera no cuentan (salen solas).
        const plc = leerPlantillasCal(pl?.value)
        const { rows: [c] } = await db.query(
          `SELECT COUNT(*)::int AS n FROM (${sqlBandeja(ventasDesdeML(u))}) b
           WHERE sugerencia <> 'esperar' AND ${sqlLista(plc.esperaDias)} AND ($2::text[] IS NULL OR cuenta = ANY($2::text[]))`,
          [plc.noConcretada.dias, cv?.nicknames ?? null])
        out.calificaciones = c.n
      }
      // Reputación: neutrales y negativas recibidas en los últimos 30 días que nadie marcó como vistas.
      if (puede(u, 'ver_calificaciones')) {
        const { rows: [r] } = await db.query(
          `SELECT COUNT(*) FILTER (WHERE cal_recibida = 'negative')::int AS neg, COUNT(*) FILTER (WHERE cal_recibida = 'neutral')::int AS neu
           FROM ml_ordenes WHERE ${SQL_AVISO_REPUTACION}${soloCuenta('conexion_id', cv)}`)
        out.negativas = r.neg; out.neutrales = r.neu
      }
      // Vende de más (16-11): lo guardado por el cron / Stock en ML; solo los que tienen 0 (lo urgente).
      // 17-11: cada persona elige en Mis avisos si suma también «Tienes y no vendes» y «Por ajustar».
      if (tieneModulo(u, 'inventario') && puede(u, 'ver_inventario')) {
        const [est, { rows: [ue] }] = await Promise.all([leerEstadoVende(db),
          dbGlobal().query(`SELECT avisos FROM usuario_empresas WHERE user_id = $1 AND empresa_id = $2`, [Number(u.id), u.empresaId])])
        const pr = leerPrefs(ue?.avisos)
        out.vende_de_mas = (est?.sin ?? 0) + (pr.numero_sinpub ? est?.sinpub ?? 0 : 0) + (pr.numero_ajustar ? est?.ajustar ?? 0 : 0)
      }
    }
    // 14-12: Chats → conversaciones con un mensaje del cliente sin abrir en el sistema (Marketplace solo con su módulo).
    if (tieneModulo(u, 'chats') && puede(u, 'ver_chats')) {
      const { rows: [c] } = await db.query(
        `SELECT COUNT(*)::int AS n FROM fb_chats
         WHERE ultimo_in_at IS NOT NULL AND (leido_sistema_at IS NULL OR leido_sistema_at < ultimo_in_at)
           AND ($1::boolean OR canal <> 'marketplace')`, [tieneModulo(u, 'marketplace_fb')])
      out.chats = c.n
    }
    if (u.country === 'VE' && tieneModulo(u, 'despachos')) {
      const { rows: [d] } = await db.query(
        `SELECT COUNT(*)::int AS n FROM despacho_etiquetas e
         JOIN despacho_lotes l ON l.id = e.lote_id AND l.status = 'GENERADO'
         JOIN despacho_jornadas j ON j.id = l.jornada_id AND j.status = 'ABIERTA'
         WHERE e.impresa AND e.apartado IS NULL AND NOT COALESCE(${SQL_ES_ENTREGA('e')}, false)`)
      // 02-12 (QA): igual que «Manifiesto (N)» y el cierre: sin canceladas / en espera / enviadas por fuera ni entregas personales.
      out.despachos = d.n
      // 16-12 (mig. 227): paquetes ZOOM trabados (N días sin moverse) y sin retirar (3+ días en la oficina de destino).
      const z = await contarAlertasZoom(db).catch(e => { console.error('[avisos] zoom', e instanceof Error ? e.message : e); return null })
      if (z) { out.zoom_trabados = z.trabados; out.zoom_sin_retirar = z.sin_retirar }
    }
    if (u.country === 'VE' && tieneModulo(u, 'despachos') && tieneModulo(u, 'reportador')) {
      const { rows: [r] } = await db.query(
        `SELECT COUNT(*)::int AS n FROM despacho_etiquetas e
         JOIN despacho_lotes l ON l.id = e.lote_id
         JOIN despacho_jornadas j ON j.id = l.jornada_id
         WHERE ${SQL_REPORTABLE} AND ${SQL_PENDIENTE}`)
      out.reportador = r.n
    }
  } catch (e) {
    console.error('[avisos]', e instanceof Error ? e.message : e)
  }
  // Versión del server (Dockerfile → DEPLOYMENT_ID): si no es la que tiene cargada el navegador, hubo una actualización.
  return NextResponse.json({ ...out, version: process.env.DEPLOYMENT_ID || null }, { headers: { 'Cache-Control': 'no-store' } })
}
