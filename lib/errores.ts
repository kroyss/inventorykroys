import { createHash } from 'crypto'
import { dbGlobal } from '@/lib/db'
import { moduloDeAuto, moduloDeRuta } from '@/lib/catalogoModulos'

// Centro de control · Errores (21-12-2026, el dueño, mig. 233). UN solo lugar donde caen los errores: servidor (apiError),
// navegador (/api/errores), API de MercadoLibre (mlFetch), automatizaciones (errorAuto) y Radar (radar_error_anotar).
// Pensado para NO pesar ni romper nada:
//  · registrar es síncrono y barato (solo suma en un Map); nunca lanza ni espera a la base;
//  · lo acumulado se escribe en UN lote cada 30 s (dos INSERT con unnest, sin importar cuántos errores hubo);
//  · tope de huellas distintas nuevas por hora (si algo se desboca, se cuenta pero no llena la tabla);
//  · mensajes limpios: sin correos, tokens ni números largos (privacidad); stack recortado a 1500.

export type OrigenError = 'servidor' | 'navegador' | 'ml' | 'auto' | 'radar'
export interface EntradaError { origen: OrigenError; modulo?: string; ruta?: string | null; mensaje: string; stack?: string | null; empresaId?: number | null }

const FLUSH_MS = 30_000
const MAX_NUEVAS_HORA = 300
const MAX_PENDIENTES = 400
const RETENCION_DIAS = 90

interface Pend { huella: string; origen: OrigenError; modulo: string; ruta: string | null; mensaje: string; stack: string | null; n: number; porEmpresa: Map<number, number> }
const pendientes = new Map<string, Pend>()
const conocidas = new Set<string>()
let ventana = { desde: Date.now(), nuevas: 0 }
let timer: ReturnType<typeof setTimeout> | null = null
let ultimoFallo = 0
let limpiadoDia = ''

/** Quita lo que no debe guardarse: correos, tokens/llaves, números largos, rutas de disco. */
export function limpiarTexto(t: unknown, max: number): string {
  let s = typeof t === 'string' ? t : t instanceof Error ? t.message : (() => { try { return JSON.stringify(t) } catch { return String(t) } })()
  s = s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
  s = s.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '<correo>')
    .replace(/(APP_USR|TG|TEST)-[\w-]{10,}/g, '<token>')
    .replace(/Bearer\s+[\w.~+/=-]{10,}/gi, 'Bearer <token>')
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, '<clave>')
    .replace(/\b\d{6,}\b/g, '#')
    .replace(/(?:[A-Za-z]:)?[\\/](?:Users|home|app|opt)[\\/][^\s)'"]+/g, '<ruta>')
  return s.slice(0, max)
}

/** Para agrupar: igual al mensaje pero sin números ni ids (así «orden 123» y «orden 456» son el mismo error). */
const paraHuella = (m: string) => m.replace(/\d+/g, '#').replace(/[0-9a-f]{8}-[0-9a-f-]{20,}/gi, '<id>').slice(0, 160)

export function registrarError(e: EntradaError): void {
  try {
    const mensaje = limpiarTexto(e.mensaje, 300).trim()
    if (!mensaje) return
    const ruta = e.ruta ? e.ruta.split('?')[0].slice(0, 120) : null
    const modulo = e.modulo ?? moduloDeRuta(ruta)
    const huella = createHash('sha1').update(`${e.origen}|${modulo}|${ruta ?? ''}|${paraHuella(mensaje)}`).digest('hex').slice(0, 16)
    let p = pendientes.get(huella)
    if (!p) {
      if (!conocidas.has(huella)) {
        const ahora = Date.now()
        if (ahora - ventana.desde > 3_600_000) ventana = { desde: ahora, nuevas: 0 }
        if (ventana.nuevas >= MAX_NUEVAS_HORA || pendientes.size >= MAX_PENDIENTES) return
        ventana.nuevas++
        if (conocidas.size > 5_000) conocidas.clear()
        conocidas.add(huella)
      }
      p = { huella, origen: e.origen, modulo, ruta, mensaje, stack: e.stack ? limpiarTexto(e.stack, 1500) : null, n: 0, porEmpresa: new Map() }
      pendientes.set(huella, p)
    }
    p.n++
    const emp = e.empresaId && e.empresaId > 0 ? e.empresaId : 0
    p.porEmpresa.set(emp, (p.porEmpresa.get(emp) ?? 0) + 1)
    if (!timer) { timer = setTimeout(() => { timer = null; void escribir() }, FLUSH_MS); timer.unref?.() }
  } catch { /* medir nunca rompe nada */ }
}

/** Error de una automatización: el módulo sale del catálogo (`autos`). */
export function errorAuto(clave: string, err: unknown, empresaId?: number | null) {
  registrarError({ origen: 'auto', modulo: moduloDeAuto(clave), ruta: `auto:${clave}`, mensaje: err instanceof Error ? err.message : String(err), stack: err instanceof Error ? err.stack : null, empresaId })
}

async function escribir() {
  const lote = [...pendientes.values()]
  pendientes.clear()
  if (!lote.length) return
  try {
    const db = dbGlobal()
    const version = (process.env.DEPLOYMENT_ID || '').slice(0, 20) || null
    await db.query(
      `INSERT INTO errores_grupos (huella, origen, modulo, ruta, mensaje, stack, veces, version)
       SELECT t.h, t.o, t.m, t.r, t.msg, t.s, t.n, $8 FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::int[]) AS t(h, o, m, r, msg, s, n)
       ON CONFLICT (huella) DO UPDATE SET veces = errores_grupos.veces + EXCLUDED.veces, ultima = NOW(),
         estado = CASE WHEN errores_grupos.estado = 'resuelto' THEN 'nuevo' ELSE errores_grupos.estado END,
         reaparecio = errores_grupos.reaparecio + (CASE WHEN errores_grupos.estado = 'resuelto' THEN 1 ELSE 0 END),
         stack = COALESCE(errores_grupos.stack, EXCLUDED.stack)`,
      [lote.map(x => x.huella), lote.map(x => x.origen), lote.map(x => x.modulo), lote.map(x => x.ruta), lote.map(x => x.mensaje), lote.map(x => x.stack), lote.map(x => x.n), version])
    const filas = lote.flatMap(x => [...x.porEmpresa].map(([emp, n]) => ({ h: x.huella, e: emp, n })))
    await db.query(
      `INSERT INTO errores_empresas (huella, empresa_id, veces)
       SELECT t.h, t.e, t.n FROM unnest($1::text[], $2::int[], $3::int[]) AS t(h, e, n)
       ON CONFLICT (huella, empresa_id) DO UPDATE SET veces = errores_empresas.veces + EXCLUDED.veces, ultima = NOW()`,
      [filas.map(f => f.h), filas.map(f => f.e), filas.map(f => f.n)])
    const hoy = new Date().toISOString().slice(0, 10)
    if (limpiadoDia !== hoy) {
      limpiadoDia = hoy
      await db.query(`DELETE FROM errores_grupos WHERE ultima < NOW() - make_interval(days => $1)`, [RETENCION_DIAS])
    }
  } catch (err) {
    // Si la base falla se pierde este lote (es medición); se avisa una vez por minuto en el log.
    if (Date.now() - ultimoFallo > 60_000) { ultimoFallo = Date.now(); console.error('[ERRORES] no se pudo guardar el lote:', (err as Error).message) }
  }
}
