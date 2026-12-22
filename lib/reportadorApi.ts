// Reportador por API: le escribe a cada comprador su guía desde el SERVIDOR, sin el
// programa de escritorio. Usa la MISMA cola (despacho_etiquetas), las MISMAS plantillas
// (Reportador → configuración) y registra el resultado igual que el programa, así los dos
// pueden convivir sin escribirle dos veces a nadie:
//   - la reserva (reporte_tomado_at) aparta los envíos mientras se procesan;
//   - antes de enviar se lee la conversación: si ya hay un mensaje nuestro con esa guía,
//     se marca ENVIADO sin repetir;
//   - si la venta es de una cuenta que NO está conectada a la API, se deja en la cola
//     (sin marcar) para el programa de escritorio.
// En STAGING siempre simula: los despachos son una copia de producción y los compradores
// son reales (repetirles la guía sería un error visible).
import type { Pool } from 'pg'
import { mlFetch, ErrorML, CuentaDesconectada } from '@/lib/ml'
import { buscarOrden, mensajesDeOrden, type MensajeML } from '@/lib/ventasML'
import { cuentaDe, cuentaPorVenta, leerConfig, mensajeEnvio, paginaML, problemasConfig, RESERVA_HORAS, SQL_CUENTA_VENTA, SQL_PENDIENTE, SQL_REPORTABLE } from '@/lib/reportador'
import { leerOriginal, remitenteConfigurado } from '@/lib/despachos'
import { subirAdjunto } from '@/lib/mensajesML'
import { ES_STAGING } from '@/lib/entorno'
import { esDemo } from '@/lib/demo'
import { registrarOrigen } from '@/lib/respuestasOrigen'

// MercadoLibre manda solo, A NOMBRE DEL VENDEDOR, "Gracias por tu compra. El número de guía
// para tu envío es: …" cuando el comprador llena el formulario. Tiene la misma guía pero NO es
// nuestro reporte: si se contara, nunca se le escribiría a nadie.
const AVISO_AUTOMATICO_ML = /n[uú]mero de gu[ií]a para tu env[ií]o es/i
// 17-11 (el dueño: «¿por qué no le reportó su guía?»): la IA (o una persona) menciona la guía ANTES del despacho («ya
// tiene la guía 1723…, sale el próximo día hábil») y eso se tomaba como el reporte: 27 compradores en 7 días se quedaron
// sin el aviso de envío. Solo cuenta un mensaje escrito DESPUÉS de cerrar la jornada (cuando el paquete ya salió).
// 01-12 (el dueño: «no le llegó la guía»): la IA de Mensajes respondió «sale hoy con la guía 1728… por ZOOM» DESPUÉS del
// cierre y antes del reporte, y se tomó como el reporte: el comprador se quedó sin el aviso con el PDF. Lo que mandó la
// IA nunca cuenta como reporte (solo una persona, el programa de escritorio o este Reportador).
const normal = (t: string) => t.replace(/\s+/g, ' ').trim()
function esReporteNuestro(m: MensajeML, guia: string, desde: string | Date | null, deIA: Set<string>) {
  return m.propio && m.texto.includes(guia) && !AVISO_AUTOMATICO_ML.test(m.texto) && !deIA.has(normal(m.texto))
    && (!desde || new Date(m.fecha).getTime() >= new Date(desde).getTime())
}
/** Textos que la IA de Mensajes envió en esa conversación (ml_mensajes_ia). */
async function textosDeIA(db: Pool, pack: number): Promise<Set<string>> {
  const { rows } = await db.query<{ respuesta: string }>(
    `SELECT respuesta FROM ml_mensajes_ia WHERE pack_id = $1 AND enviada_at IS NOT NULL AND respuesta IS NOT NULL`, [pack])
  return new Set(rows.map(r => normal(r.respuesta)))
}

export type ResultadoApi = 'ENVIADO' | 'YA_ENVIADO' | 'SIN_CHAT' | 'RECHAZADO' | 'ERROR' | 'SIN_CONEXION' | 'SIMULADO'

export interface EnvioProcesado {
  venta: string; guia: string; carrier: string; cuenta: string | null
  resultado: ResultadoApi; detalle: string | null; mensaje: string | null
}

export const SIMULA_SIEMPRE = ES_STAGING

const pausa = (ms: number) => new Promise(r => setTimeout(r, ms))

/** Pendientes de reportar por cuenta de despacho + cuántos están reservados por un equipo. */
export async function pendientesApi(db: Pool) {
  const config = await leerConfig(db)
  const remitenteDefault = await remitenteConfigurado(db)
  const { rows } = await db.query(
    `SELECT e.remitente, ${SQL_CUENTA_VENTA} AS cuenta_venta, (e.reporte_tomado_por IS NOT NULL
                          AND e.reporte_tomado_at > NOW() - make_interval(hours => $1)) AS en_equipo
     FROM despacho_etiquetas e
     JOIN despacho_lotes l ON l.id = e.lote_id
     JOIN despacho_jornadas j ON j.id = l.jornada_id
     WHERE ${SQL_REPORTABLE} AND ${SQL_PENDIENTE}`, [RESERVA_HORAS])
  // Por cuenta: la de la venta (sin cuentas configuradas) o la del remitente (configuración vieja).
  const porVenta = cuentaPorVenta(config)
  const porCuenta: Record<string, number> = porVenta ? {} : Object.fromEntries(config.cuentas.map(c => [c.nombre, 0]))
  let enEquipo = 0
  for (const r of rows) {
    if (r.en_equipo) { enEquipo++; continue }
    // 09-12: si el remitente no coincide con ninguna cuenta escrita, cuenta la de la venta (igual que al reportar).
    const nombre = (porVenta ? r.cuenta_venta : cuentaDe(r.remitente, config.cuentas, remitenteDefault)?.nombre ?? r.cuenta_venta) ?? 'Sin cuenta'
    porCuenta[nombre] = (porCuenta[nombre] ?? 0) + 1
  }
  return { porCuenta, enEquipo, total: rows.length - enEquipo, problemas: problemasConfig(config) }
}

/**
 * Procesa un lote chico (para que cada llamada dure poco; la pantalla repite hasta vaciar).
 * `simular`: arma y revisa todo pero no envía ni cambia la cola.
 */
export async function reportarLote(db: Pool, opciones: { simular: boolean; limite: number; excluir?: string[] }) {
  const simular = opciones.simular || SIMULA_SIEMPRE
  const config = await leerConfig(db)
  const problemas = problemasConfig(config)
  if (problemas.length) throw new Error(`Configuración del Reportador incompleta: ${problemas.join(' · ')}`)
  const remitenteDefault = await remitenteConfigurado(db)
  // En demostración ni la vista previa consulta MercadoLibre (las ventas sembradas no existen allá).
  const demo = await esDemo(db)

  const baseSql = `
    SELECT e.id, e.venta, COALESCE(e.guia_final, e.guia) AS guia, e.carrier, e.agencia, e.remitente, ${SQL_CUENTA_VENTA} AS cuenta_venta,
           e.file_path, e.sha256, l.archivos_borrados_at, COALESCE(j.closed_at, l.generated_at) AS despachada_at
    FROM despacho_etiquetas e
    JOIN despacho_lotes l ON l.id = e.lote_id
    JOIN despacho_jornadas j ON j.id = l.jornada_id
    WHERE ${SQL_REPORTABLE} AND ${SQL_PENDIENTE}
      AND e.venta IS NOT NULL AND NOT (e.venta = ANY($3::text[]))
      AND (e.reporte_tomado_at IS NULL OR e.reporte_tomado_at < NOW() - make_interval(hours => $2))
    ORDER BY j.closed_at, l.generated_at, e.original_name
    LIMIT $1`
  const excluir = opciones.excluir ?? []
  // Reserva (sin equipo): el programa de escritorio no los toma mientras tanto.
  const { rows } = simular
    ? await db.query(baseSql, [opciones.limite, RESERVA_HORAS, excluir])
    : await db.query(
        // WITH MATERIALIZED: se calcula una sola vez y respeta el LIMIT (ver lib/colaML.ts, 22-12).
        `WITH s AS MATERIALIZED (${baseSql} FOR UPDATE OF e SKIP LOCKED)
         UPDATE despacho_etiquetas t SET reporte_tomado_por = NULL, reporte_tomado_at = NOW() FROM s
         WHERE t.id = s.id
         RETURNING t.id, s.venta, s.guia, s.carrier, s.agencia, s.remitente, s.cuenta_venta, s.file_path, s.sha256, s.archivos_borrados_at, s.despachada_at`,
        [opciones.limite, RESERVA_HORAS, excluir])

  const procesados: EnvioProcesado[] = []
  const porVenta = cuentaPorVenta(config)
  const elegirPlantilla = () => config.plantillas[Math.floor(Math.random() * config.plantillas.length)]
  // {pagina}: la de la cuenta configurada o, sin cuentas escritas, la página oficial de la cuenta de la venta.
  const paginaDe = (c: { pagina: string } | null, nick: string | null) => c?.pagina ?? (nick ? paginaML(nick) : '')
  // Guía en PDF adjunta (28-10): el PDF original de MercadoEnvíos que ya está en Despachos. Solo ZOOM (TEALCA
  // cambia la guía por otra en la oficina). Si no se puede adjuntar, el mensaje sale igual con el número de guía.
  const conPdf = (e: { carrier: string }) => !!config.adjuntarGuia && e.carrier === 'ZOOM'
  const pdfDe = async (e: { guia: string; file_path: string; sha256: string; archivos_borrados_at: string | null }) => {
    if (e.archivos_borrados_at) throw new Error('el PDF ya se borró por antigüedad')
    return new File([new Uint8Array(await leerOriginal(e.file_path, e.sha256))], `guia-${e.guia}.pdf`, { type: 'application/pdf' })
  }
  for (const e of rows) {
    // Sin cuentas configuradas, la cuenta es la de la venta (la confirma buscarOrden al enviar).
    const cuenta = porVenta ? null : cuentaDe(e.remitente, config.cuentas, remitenteDefault)
    const base = { venta: String(e.venta), guia: String(e.guia), carrier: String(e.carrier),
                   cuenta: cuenta?.nombre ?? (e.cuenta_venta as string | null) ?? null }
    const cerrar = async (estado: 'ENVIADO' | 'SIN_CHAT' | 'RECHAZADO' | 'ERROR', detalle: string | null, texto: string | null = null) => {
      if (simular) return
      const final = estado === 'ENVIADO' || estado === 'SIN_CHAT'
      await db.query(
        `UPDATE despacho_etiquetas
         SET reporte_estado = $2, reporte_detalle = $3, reporte_intentos = reporte_intentos + 1,
             reporte_mensaje = COALESCE($5, reporte_mensaje),
             reportado_at = CASE WHEN $4 THEN NOW() ELSE reportado_at END,
             reporte_tomado_por = NULL, reporte_tomado_at = NULL
         WHERE id = $1 AND (reporte_estado IS NULL OR reporte_estado IN ('RECHAZADO', 'ERROR'))`,
        [e.id, estado, detalle ? `API: ${detalle}`.slice(0, 500) : 'API', final, texto])
    }
    const soltar = async () => {
      if (!simular) await db.query(`UPDATE despacho_etiquetas SET reporte_tomado_at = NULL WHERE id = $1`, [e.id])
    }

    // 09-12 (el dueño: «bug general»): antes, con cuentas escritas a mano, un remitente que no coincidía con ninguna
    // (p. ej. una cuenta de ML conectada después, VAPERK con remitente «VANESSA BECERRA») daba ERROR y la guía no salía
    // nunca. Ahora sale desde la cuenta de SU venta, como sin cuentas escritas; la página {pagina} es la oficial de esa
    // cuenta. Si la venta no es de una cuenta conectada, buscarOrden no la encuentra y queda para el escritorio (abajo).
    const desdeVenta = porVenta || !cuenta
    // Modo demostración (lib/demo.ts): queda como enviado, sin escribirle a nadie en MercadoLibre.
    if (demo) {
      const mensaje = mensajeEnvio(elegirPlantilla(), config.bloque, paginaDe(cuenta, base.cuenta), base.guia, base.carrier, e.agencia)
      await cerrar('ENVIADO', 'demostración: no se envió a MercadoLibre', mensaje)
      procesados.push({ ...base, resultado: simular ? 'SIMULADO' : 'ENVIADO', detalle: `Desde ${base.cuenta ?? 'la cuenta de la venta'}`, mensaje })
      await pausa(600)
      continue
    }
    try {
      const orden = await buscarOrden(db, base.venta)
      if (!orden) {
        await soltar()      // queda para el programa de escritorio
        procesados.push({ ...base, resultado: 'SIN_CONEXION', detalle: 'La cuenta de esta venta no está conectada a la API', mensaje: null })
        continue
      }
      base.cuenta ??= orden.cuenta
      const mensaje = mensajeEnvio(elegirPlantilla(), config.bloque, paginaDe(cuenta, desdeVenta ? orden.cuenta : null), base.guia, base.carrier, e.agencia)

      const [antes, deIA] = await Promise.all([
        mensajesDeOrden(db, orden.conexionId, orden.orden),
        textosDeIA(db, orden.orden.pack_id ?? orden.orden.id),
      ])
      const previo = antes.find(m => esReporteNuestro(m, base.guia, e.despachada_at, deIA))
      if (previo) {
        await cerrar('ENVIADO', 'ya tenía la guía en la conversación', previo.texto)
        procesados.push({ ...base, resultado: 'YA_ENVIADO', detalle: 'El comprador ya tenía esta guía en la conversación', mensaje: null })
        continue
      }
      if (simular) {
        // El PDF se lee igual (sin subirlo) para avisar desde ya si falta.
        let adj = ''
        if (conPdf(base)) adj = await pdfDe(e).then(() => ' · con la guía en PDF', err => ` · sin PDF: ${err instanceof Error ? err.message : err}`)
        procesados.push({ ...base, resultado: 'SIMULADO', detalle: `Se enviaría desde ${orden.cuenta}${adj}`, mensaje })
        continue
      }

      const o = orden.orden
      const adjuntos: string[] = []
      let notaPdf = ''
      if (conPdf(base)) {
        try {
          adjuntos.push(await subirAdjunto(db, orden.conexionId, await pdfDe(e)))
          notaPdf = ' · con la guía en PDF'
        } catch (err) {
          if (err instanceof CuentaDesconectada) throw err
          notaPdf = ` · sin PDF: ${err instanceof Error ? err.message : err}`
        }
      }
      await mlFetch(db, orden.conexionId, `/messages/packs/${o.pack_id ?? o.id}/sellers/${o.seller.id}?tag=post_sale`, {
        method: 'POST', body: { from: { user_id: o.seller.id }, to: { user_id: o.buyer.id }, text: mensaje,
                                ...(adjuntos.length ? { attachments: adjuntos } : {}) },
      })
      // Relectura: la moderación de ML dice si el comprador lo recibe.
      const despues = await mensajesDeOrden(db, orden.conexionId, o).catch(() => [])
      const nuestro = despues.filter(m => esReporteNuestro(m, base.guia, e.despachada_at, deIA)).pop()
      const mod = nuestro?.moderacion ?? null
      if (mod && !['clean', 'non_moderated'].includes(mod)) {
        await cerrar('RECHAZADO', `moderación ${mod}`, mensaje)
        procesados.push({ ...base, resultado: 'RECHAZADO', detalle: `MercadoLibre lo moderó (${mod})`, mensaje })
      } else {
        await registrarOrigen(db, { modulo: 'mensajes', ref: String(o.pack_id ?? o.id), fuente: 'automatica', base: mensaje, texto: mensaje })
        await cerrar('ENVIADO', [mod ? `moderación ${mod}` : '', notaPdf.slice(3)].filter(Boolean).join(' · ') || null, mensaje)
        procesados.push({ ...base, resultado: 'ENVIADO', detalle: `Desde ${orden.cuenta}${notaPdf}`, mensaje })
      }
      await pausa(1200)
    } catch (err) {
      if (err instanceof CuentaDesconectada) {
        await soltar()
        procesados.push({ ...base, resultado: 'SIN_CONEXION', detalle: err.message, mensaje: null })
      } else if (err instanceof ErrorML && err.status === 403) {
        await cerrar('SIN_CHAT', err.message)
        procesados.push({ ...base, resultado: 'SIN_CHAT', detalle: err.message, mensaje: null })
      } else {
        const msg = err instanceof Error ? err.message : String(err)
        await cerrar('ERROR', msg)
        procesados.push({ ...base, resultado: 'ERROR', detalle: msg, mensaje: null })
      }
    }
  }
  return { procesados, simulado: simular }
}
