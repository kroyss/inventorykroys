/**
 * Rastreo ZOOM (16-12-2026, el dueño · mig 227). [VE]
 *
 * ZOOM publica su rastreo SIN clave: https://api.zoom.red/canguroazul/getZoomTrackWs?codigo=<guía>&tipo_busqueda=1&web=1
 * (la doc solo muestra el sandbox; la ruta /baaszoom/public/… no existe en producción). Devuelve:
 *   - guía procesada: entidadRespuesta.infoZoom (estado actual, oficina de destino, `referencia` = nº de venta de ML)
 *     + entidadRespuesta.tracking (TODOS los eventos, como la web de ZOOM);
 *   - guía creada y todavía no procesada en origen (pasa: horas, rara vez al día siguiente): `guiaweb: true` e infoZoom
 *     con origen/destino en texto y sin eventos;
 *   - guía que no existe: codrespuesta CODE_00x.
 * Las guías ZOOM de Despachos las crea MercadoEnvíos con su convenio; igual se pueden rastrear (probado 16-12).
 *
 * Lo usan: el cron de preguntas (de a poco, cada guía ~1 vez por hora, 6 a 22 h), Despachos → Rastreo ZOOM y el atajo
 * «#guia» / «📦 Rastreo» de Mensajes (consulta en vivo y precarga el texto para el comprador, sin enviarlo).
 * Nada de lo que devuelve ZOOM con nombres de personas (casillero = comprador, usuario = empleado de ZOOM) se guarda.
 */
import type { Pool, PoolClient } from 'pg'
import { conEmpresa, dbGlobal } from '@/lib/db'
import { esDemoEmpresa } from '@/lib/demo'
import type { Country } from '@/lib/types'

const API = process.env.ZOOM_API_URL || 'https://api.zoom.red/canguroazul'
const TZ = 'America/Caracas'

/** Página pública de ZOOM con la guía ya cargada (con guion: `nro_guia` no funciona). */
export const linkZoom = (guia: string) => `https://zoom.red/tracking-de-envios-personas/?nro-guia=${encodeURIComponent(guia)}`

export type GrupoZoom = 'espera' | 'transito' | 'oficina' | 'entregado' | 'devuelto' | 'problema' | 'no_existe'
/** Ya no cambian: el cron deja de consultarlas. */
export const GRUPOS_FINALES: GrupoZoom[] = ['entregado', 'devuelto']

export const GRUPO_TEXTO: Record<GrupoZoom, string> = {
  espera: 'Sin procesar en origen', transito: 'En tránsito', oficina: 'En oficina de destino',
  entregado: 'Entregado', devuelto: 'Devuelto', problema: 'Con novedad', no_existe: 'ZOOM no la encuentra',
}

export interface EventoZoom { at: string; estado: string; cod: number | null; oficina: string | null }
export interface RastreoZoom {
  guia: string
  grupo: GrupoZoom
  /** Estado tal cual lo da ZOOM (en mayúsculas). */
  estado: string | null
  cod: number | null
  /** Oficina de destino (donde retira el comprador). */
  oficina: string | null
  origen: string | null
  /** Fecha de creación de la guía (YYYY-MM-DD). */
  creada: string | null
  /** Último movimiento (ISO); sin eventos, la creación. */
  movidoAt: string | null
  eventos: EventoZoom[]
  /** Nº de venta de ML que ZOOM tiene en la guía (para comprobar que es la misma venta). */
  referencia: string | null
}

/** «2026-12-16 11:21:16.59» (hora de Venezuela) → ISO con su zona. */
function isoVE(fechaHora: string | null | undefined): string | null {
  if (!fechaHora) return null
  const m = String(fechaHora).match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(:\d{2})?)/)
  if (!m) return /^\d{4}-\d{2}-\d{2}$/.test(String(fechaHora)) ? `${fechaHora}T00:00:00-04:00` : null
  return `${m[1]}T${m[2].length === 5 ? `${m[2]}:00` : m[2]}-04:00`
}

/** Códigos de entrega del catálogo de ZOOM (getEstatus): ENTREGADO / ENTREGADO AL CLIENTE. Valen para los eventos del
 *  recorrido; el estado actual de la guía (infoZoom) trae textos que no están en el catálogo, p. ej. «ENTREGADO AL DESTINO». */
const COD_ENTREGADO = new Set([7, 137, 304, 328, 330, 331, 332, 334, 354, 355, 565])

/** En qué grupo cae un estado de ZOOM (por su nombre: el catálogo tiene ~270 códigos y varios repetidos).
 *  `cod` solo para eventos del recorrido (ver COD_ENTREGADO). */
export function grupoDeEstado(nombre: string, cod?: number | null): Exclude<GrupoZoom, 'espera' | 'no_existe'> {
  if (cod != null && COD_ENTREGADO.has(cod)) return 'entregado'
  const n = nombre.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  // 16-12: «ENTREGADO AL DESTINO» (lo que pone ZOOM como estado actual) quedaba en tránsito y salía «trabado».
  // Empieza por ENTREGADO/A: «MAL ENTREGADO…» y «ENTREGA DEMORADA…» no entran.
  if (/^ENTREGAD[OA]\b/.test(n.trim())) return 'entregado'
  if (/DEVUEL|DEVOLUCION|RETORNADO/.test(n)) return 'devuelto'
  if (/DESVIACION RESUELTA|RECUPERADO|CONTINUA SU PROCESO/.test(n)) return 'transito'
  if (/TAQUILLA DESTINO|RETIRO EN TAQUILLA|RETIRA POR TAQUILLA|CUSTODIA EN SUCURSAL DESTINO|ESPERA DE ENTREGA AL CLIENTE/.test(n)) return 'oficina'
  if (/RETRAS|INTERRUP|RETENID|RETENCION|DEMOR|NO PASO|NO ACEPTO|NO UBICADO|NO RECLAMADO|INCORRECTA|RECLAMO|COMUNIQUESE|CONTACTAR|COMUNICARSE|DESINCORPORADO|ERROR|AUSENTE|FALTA|NOVEDAD|DESVIACION|REDIRECCION|DANO|MALTRATO|PROHIBID|DESCONOCIDO|ESPERA DE PAGO/.test(n)) return 'problema'
  return 'transito'
}

/** Consulta una guía en ZOOM. Lanza error si ZOOM no responde (para avisar, nunca en silencio). */
export async function consultarZoom(guia: string): Promise<RastreoZoom> {
  const g = String(guia).trim()
  const vacio: RastreoZoom = { guia: g, grupo: 'no_existe', estado: null, cod: null, oficina: null, origen: null, creada: null, movidoAt: null, eventos: [], referencia: null }
  if (!/^\d{6,15}$/.test(g)) return vacio
  const r = await fetch(`${API}/getZoomTrackWs?codigo=${g}&tipo_busqueda=1&web=1`, {
    headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (rastreo de envios)' },
    signal: AbortSignal.timeout(12_000), cache: 'no-store',
  })
  if (!r.ok) throw new Error(`ZOOM respondió ${r.status}`)
  const d = await r.json().catch(() => null) as { codrespuesta?: string; entidadRespuesta?: unknown } | null
  if (!d || typeof d !== 'object') throw new Error('ZOOM devolvió una respuesta que no se entiende')
  const e = d.entidadRespuesta as Record<string, unknown> | undefined
  if (d.codrespuesta !== 'COD_000' || !e || typeof e !== 'object') {
    if (/^CODE_00[0-2]$/.test(String(d.codrespuesta))) return vacio   // no existe / parámetros (guía que no es de ZOOM)
    throw new Error(`ZOOM: ${String(d.codrespuesta ?? 'sin código')}`)
  }
  const z = (e.infoZoom ?? null) as Record<string, unknown> | null
  if (!z || !z.codguia) return vacio
  const creada = typeof z.fecha === 'string' ? z.fecha.slice(0, 10) : null

  // Creada y todavía no procesada en origen: origen/destino vienen como texto y no hay eventos.
  if (e.guiaweb || typeof z.destino === 'string') {
    return { ...vacio, grupo: 'espera', creada, movidoAt: isoVE(creada),
      origen: typeof z.origen === 'string' ? z.origen : null, oficina: typeof z.destino === 'string' ? z.destino : null }
  }

  const ofi = (z.oficinadestino ?? null) as { nombre?: string } | null
  const oficina = ofi?.nombre ?? (typeof z.oficina_destino === 'string' && z.oficina_destino ? `ZOOM ${z.oficina_destino}` : null)
  const ori = (z.oficinaorigen ?? null) as { nombre?: string } | null
  const crudos = Array.isArray(e.tracking) ? e.tracking as Record<string, unknown>[] : []
  const eventos: EventoZoom[] = crudos.map(t => {
    const est = (t.estatus ?? {}) as { nombreweb?: string; nombre?: string; codestatus?: number }
    const of = (t.oficina ?? null) as { nombre?: string } | null
    return { at: isoVE(t.fechahorareal as string) ?? isoVE(t.fechapro as string) ?? '', estado: String(est.nombreweb || est.nombre || '').trim(),
      cod: typeof t.codestatus === 'number' ? t.codestatus : est.codestatus ?? null, oficina: of?.nombre ?? null }
  }).filter(x => x.at && x.estado).sort((a, b) => b.at.localeCompare(a.at))   // el más nuevo primero

  // Solo «Ingresado a través del portal MiZoom» (528): registrada, el paquete todavía no se procesó en origen.
  const reales = eventos.filter(x => x.cod !== 528)
  const estado = (typeof z.descripcion_estatus === 'string' && z.descripcion_estatus) || reales[0]?.estado || null
  const cod = typeof z.codestatus === 'number' ? z.codestatus : reales[0]?.cod ?? null
  // Si el último movimiento es la entrega, está entregado aunque el estado actual diga otra cosa. Sin movimientos reales
  // sigue «sin procesar», salvo que ZOOM ya la dé por entregada o devuelta.
  const ultimoEntregado = !!reales[0] && grupoDeEstado(reales[0].estado, reales[0].cod) === 'entregado'
  const g0 = estado ? grupoDeEstado(estado) : null
  const grupo: GrupoZoom = ultimoEntregado ? 'entregado' : !g0 ? 'espera'
    : !reales.length && !GRUPOS_FINALES.includes(g0) ? 'espera' : g0
  return {
    guia: g, grupo, estado, cod, oficina, origen: ori?.nombre ?? null, creada,
    movidoAt: eventos[0]?.at ?? isoVE(creada), eventos,
    referencia: z.referencia ? String(z.referencia) : null,
  }
}

// ── Textos para el comprador (aprobados por el dueño el 16-12; el vendedor los revisa antes de enviar) ──

const fmtFechaHora = (iso: string | null) => {
  if (!iso) return ''
  const f = new Intl.DateTimeFormat('es-VE', { timeZone: TZ, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const p = Object.fromEntries(f.formatToParts(new Date(iso)).map(x => [x.type, x.value]))
  return `${p.day}/${p.month} ${p.hour}:${p.minute}`
}
/** «EN TRANSITO A SU DESTINO» → «En tránsito a su destino». */
export function estadoLegible(s: string | null) {
  if (!s) return ''
  const t = s.toLowerCase().replace(/\btransito\b/g, 'tránsito').replace(/\benvio\b/g, 'envío').replace(/\bguia\b/g, 'guía')
    .replace(/\boficina\b/g, 'oficina').replace(/\s+/g, ' ').trim()
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/** Texto para el comprador según el estado; null = no se le escribe nada (se avisa al vendedor). */
export function textoComprador(r: RastreoZoom): string | null {
  const link = linkZoom(r.guia)
  const cuando = fmtFechaHora(r.movidoAt)
  const destino = r.oficina ?? 'la oficina ZOOM de destino'
  if (r.grupo === 'transito') {
    return `Tu paquete va en camino 🚚 Guía ZOOM ${r.guia} · ${estadoLegible(r.estado)} · Destino final: ${destino} · Última actualización: ${cuando}. Síguelo aquí: ${link}`
  }
  if (r.grupo === 'oficina') {
    return `Tu paquete ya llegó 📦 Guía ZOOM ${r.guia} · Disponible para retirar en ${destino} · Última actualización: ${cuando}. Síguelo aquí: ${link}`
  }
  if (r.grupo === 'entregado') {
    return `Tu paquete fue entregado ✅ Guía ZOOM ${r.guia} · Entregado el ${cuando} en ${destino}. Detalle aquí: ${link}`
  }
  return null
}

/** Solo si el vendedor lo pide (guía creada que ZOOM todavía no procesa en origen). */
export function textoEspera(r: RastreoZoom): string {
  return `Tu paquete ya tiene guía ZOOM ${r.guia}${r.oficina ? ` (destino: ${r.oficina})` : ''}. Ya está registrado en ZOOM y en las próximas horas aparecerán sus movimientos. Puedes seguirlo aquí: ${linkZoom(r.guia)}`
}

/** Lo que ve el vendedor (aviso), según el grupo. */
export function avisoVendedor(r: RastreoZoom): string | null {
  const creada = r.creada ? `${r.creada.slice(8, 10)}/${r.creada.slice(5, 7)}` : null
  if (r.grupo === 'espera') return `ZOOM aún no procesa esta guía en origen${creada ? ` (creada el ${creada})` : ''}. A veces tarda horas, y muy rara vez hasta el día siguiente.`
  if (r.grupo === 'no_existe') return 'ZOOM no encuentra esta guía. Revisa que el número esté bien.'
  if (r.grupo === 'devuelto') return `ZOOM dice: «${estadoLegible(r.estado)}». Revisa el caso antes de responderle al comprador.`
  if (r.grupo === 'problema') return `ZOOM dice: «${estadoLegible(r.estado)}». Es un caso delicado: decide tú qué responder.`
  return null
}

// ── Base de datos ──────────────────────────────────────────────────────────

type Q = Pick<Pool, 'query'> | PoolClient

/** Guarda lo que dijo ZOOM en la etiqueta (sin nombres de personas). */
export async function guardarRastreo(db: Q, etiquetaId: number, r: RastreoZoom) {
  await db.query(
    `UPDATE despacho_etiquetas SET zoom_grupo = $2, zoom_estado = $3, zoom_estado_cod = $4, zoom_oficina = $5,
            zoom_movido_at = $6, zoom_consultado_at = NOW(), zoom_error = NULL, zoom_eventos = $7::jsonb
     WHERE id = $1`,
    [etiquetaId, r.grupo, r.estado, r.cod, r.oficina, r.movidoAt, JSON.stringify(r.eventos)])
}
async function guardarError(db: Q, etiquetaId: number, error: string) {
  await db.query(`UPDATE despacho_etiquetas SET zoom_consultado_at = NOW(), zoom_error = $2 WHERE id = $1`, [etiquetaId, error.slice(0, 200)])
}

/** Consulta y guarda; si ZOOM falla queda el error en la etiqueta y en el log, y se relanza. */
export async function refrescarEtiqueta(db: Q, etiquetaId: number, guia: string): Promise<RastreoZoom> {
  try {
    const r = await consultarZoom(guia)
    await guardarRastreo(db, etiquetaId, r)
    return r
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[rastreo zoom]', guia, msg)
    await guardarError(db, etiquetaId, msg).catch(() => {})
    throw err
  }
}

/** Días sin moverse para «trabado» (por empresa, app_settings.zoom_trabado_dias; 4 por defecto). */
export const TRABADO_DIAS_DEFAULT = 4
export async function diasTrabado(db: Q): Promise<number> {
  const { rows: [r] } = await db.query(`SELECT value FROM app_settings WHERE key = 'zoom_trabado_dias'`)
  const n = Number(r?.value)
  return Number.isInteger(n) && n >= 1 && n <= 30 ? n : TRABADO_DIAS_DEFAULT
}
/** Días en la oficina de destino para «sin retirar». */
export const SIN_RETIRAR_DIAS = 3

/** Guías ZOOM que se rastrean: impresas, de los últimos 30 días, no apartadas ni canceladas. `e` = despacho_etiquetas, `l` = despacho_lotes. */
export const SQL_RASTREABLE = `e.carrier = 'ZOOM' AND e.impresa AND e.guia IS NOT NULL AND l.status = 'GENERADO'
  AND e.apartado IS NULL AND l.generated_at > NOW() - INTERVAL '30 days'`
/** Trabada: sin moverse N días (en espera de procesar, en tránsito o con novedad). */
export const sqlTrabado = (dias: number) =>
  `(e.zoom_grupo IN ('espera', 'transito', 'problema') AND COALESCE(e.zoom_movido_at, l.generated_at) < NOW() - INTERVAL '${Math.trunc(dias)} days')`
/** En la oficina de destino hace SIN_RETIRAR_DIAS días o más. */
export const SQL_SIN_RETIRAR = `(e.zoom_grupo = 'oficina' AND e.zoom_movido_at < NOW() - INTERVAL '${SIN_RETIRAR_DIAS} days')`

/** Cuántas trabadas y sin retirar tiene la empresa (menú, Inicio, Telegram). */
export async function contarAlertasZoom(db: Q) {
  const dias = await diasTrabado(db)
  const { rows: [c] } = await db.query(
    `SELECT COUNT(*) FILTER (WHERE ${sqlTrabado(dias)})::int AS trabados, COUNT(*) FILTER (WHERE ${SQL_SIN_RETIRAR})::int AS sin_retirar
     FROM despacho_etiquetas e JOIN despacho_lotes l ON l.id = e.lote_id WHERE ${SQL_RASTREABLE}`)
  return { trabados: c.trabados as number, sin_retirar: c.sin_retirar as number, dias }
}

// ── Cron (lo llama el de preguntas cada minuto) ───────────────────────────

/** Guías por pasada entre todas las empresas: ~30 por minuto alcanza para ~1.800 por hora, sin cargar a ZOOM. */
const POR_PASADA = Number(process.env.ZOOM_POR_PASADA ?? (process.env.APP_ENV === 'staging' ? 8 : 30))

/** De a poco: cada guía ZOOM rastreable se consulta ~1 vez por hora, de 6 a 22 h de Venezuela. */
export async function rastrearZoomPendientes() {
  const hora = Number(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' }).format(new Date()))
  if (hora < 6 || hora >= 22 || POR_PASADA <= 0) return null
  // Una sola pasada por minuto aunque el cron se cruce.
  const { rowCount } = await dbGlobal().query(
    `INSERT INTO plataforma_ajustes (key, value) VALUES ('rastreo_zoom_at', NOW()::text)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
     WHERE plataforma_ajustes.value::timestamptz < NOW() - INTERVAL '50 seconds'`)
  if (!rowCount) return null
  const { rows: empresas } = await dbGlobal().query(
    `SELECT id, country FROM empresas WHERE is_active AND country = 'VE' AND 'despachos' = ANY(modulos) ORDER BY id`)
  if (!empresas.length) return null
  const cupo = Math.max(3, Math.ceil(POR_PASADA / empresas.length))
  let consultadas = 0, errores = 0
  for (const em of empresas) {
    if (consultadas >= POR_PASADA) break
    try {
      if (await esDemoEmpresa(em.id, em.country as Country)) continue   // guías de mentira
      await conEmpresa(em.id, em.country as Country, async db => {
        const { rows } = await db.query(
          `SELECT e.id, e.guia FROM despacho_etiquetas e JOIN despacho_lotes l ON l.id = e.lote_id
           WHERE ${SQL_RASTREABLE} AND COALESCE(e.zoom_grupo, '') NOT IN ('entregado', 'devuelto')
             AND (e.zoom_consultado_at IS NULL OR e.zoom_consultado_at < NOW() - INTERVAL '55 minutes')
           ORDER BY e.zoom_consultado_at NULLS FIRST, e.id LIMIT $1`, [Math.min(cupo, POR_PASADA - consultadas)])
        for (const r of rows) {
          consultadas++
          try { await refrescarEtiqueta(db, r.id, r.guia) } catch { errores++ }
          await new Promise(res => setTimeout(res, 250))
        }
      })
    } catch (err) {
      console.error('[rastreo zoom] empresa', em.id, err instanceof Error ? err.message : err)
    }
    // Si ZOOM está caído, no seguir golpeando en esta pasada.
    if (errores >= 5) break
  }
  return consultadas ? { consultadas, errores } : null
}
