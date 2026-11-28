import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { OrigenRespuesta, registrarOrigen } from '@/lib/respuestasOrigen'
import { apiError } from '@/lib/apiError'
import { sesionPreguntas } from '@/lib/preguntasSesion'
import { CuentaDesconectada, ErrorML } from '@/lib/ml'
import { itemsDeVenta, leerHilo, responderHilo, sqlPendienteIA, subirAdjunto } from '@/lib/mensajesML'
import { preguntasDeComprador } from '@/lib/preguntasComprador'
import { problemasDelTexto } from '@/lib/preguntasTexto'
import { tieneModulo } from '@/lib/modulos'
import { leerConfigDb } from '@/lib/recordatoriosPago'
import { autoresDelHilo } from '@/lib/mensajesAutor'
import { tasaBCVHoy } from '@/lib/tasaDia'
import { puede } from '@/lib/permisos'

async function conversacion(db: import('pg').Pool, pack: string) {
  const { rows: [c] } = await db.query(
    `SELECT c.conexion_id, x.ml_user_id, x.nickname FROM ml_conversaciones c JOIN ml_conexiones x ON x.id = c.conexion_id
     WHERE c.pack_id = $1`, [pack])
  return c as { conexion_id: number; ml_user_id: string; nickname: string } | undefined
}

// GET  /api/mensajes/[pack]            → la conversación completa (no la marca como leída)
// GET  /api/mensajes/[pack]?leida=1    → y la marca como leída en ML
// POST /api/mensajes/[pack] { texto, dejarSinLeer? } → responde (y queda leída, salvo dejarSinLeer)
export async function GET(req: NextRequest, { params }: { params: Promise<{ pack: string }> }) {
  const s = await sesionPreguntas()
  if ('error' in s) return s.error
  const { pack } = await params
  if (!/^\d+$/.test(pack)) return NextResponse.json({ error: 'Conversación inválida' }, { status: 400 })
  try {
    const c = await conversacion(s.db, pack)
    if (!c) return NextResponse.json({ error: 'Conversación no encontrada' }, { status: 404 })
    const marcar = new URL(req.url).searchParams.get('leida') === '1'
    const [h, venta] = await Promise.all([
      leerHilo(s.db, c.conexion_id, pack, Number(c.ml_user_id), marcar),
      itemsDeVenta(s.db, c.conexion_id, pack).catch(() => null),   // para el link a cada publicación
    ])
    if (marcar) await s.db.query(`UPDATE ml_conversaciones SET sin_leer = 0, sin_leer_ml = 0, actualizada_at = NOW() WHERE pack_id = $1`, [pack])
    // Lo que este comprador preguntó antes (de lo ya sincronizado en Preguntas).
    const preguntas = venta?.comprador.id ? await preguntasDeComprador(s.db, venta.comprador.id).catch(() => []) : []
    // Recordatorios de pago (solo con Pagos ME): si ya se le mandaron, el botón "Ya pagó, no recordar".
    let recordatorio: { enviados: number; detenido: string | null } | null = null
    const cfgRec = tieneModulo(s.session.user, 'pagos_me') ? await leerConfigDb(s.db) : null
    // Quién mandó cada mensaje propio (registro del sistema; lib/mensajesAutor.ts).
    const autores = await autoresDelHilo(s.db, pack, h.mensajes, cfgRec ? [cfgRec.texto, cfgRec.final?.texto ?? ''] : [])
      .catch(e => { console.error('[mensajes autor]', e); return h.mensajes.map(() => null) })
    const mensajes = h.mensajes.map((m, i) => ({ ...m, autor: autores[i] }))
    if (cfgRec?.activo) {
      const { rows: [r] } = await s.db.query(`SELECT enviados, detenido FROM ml_recordatorios WHERE pack_id = $1::bigint`, [pack])
      if (r && (r.enviados > 0 || r.detenido)) recordatorio = r
    }
    // 24-11 (el dueño): ícono IA junto al sobre — morado = la IA dejó algo pendiente sin revisar; gris = la IA intervino.
    const { rows: [ia] } = await s.db.query(
      `SELECT ${sqlPendienteIA('c')} AS pendiente, c.pendiente_ia AS que,
              EXISTS (SELECT 1 FROM ml_mensajes_ia j WHERE j.pack_id = c.pack_id AND j.enviada_at IS NOT NULL) AS intervino
         FROM ml_conversaciones c WHERE c.pack_id = $1::bigint`, [pack]).catch(() => ({ rows: [] as { pendiente: boolean; que: string | null; intervino: boolean }[] }))
    return NextResponse.json({ cuenta: c.nickname, ...h, mensajes, items: venta?.items ?? null, comprador: venta?.comprador ?? null, preguntas, recordatorio,
      ia: ia && (ia.pendiente || ia.intervino) ? { pendiente: ia.pendiente ? (ia.que ?? '') : null } : null,
      // 28-11 (el dueño): «Corregir a la IA» en lo que respondió la IA, igual que en Preguntas (mismo permiso que Mi IA).
      corregir_ia: tieneModulo(s.session.user, 'mi_ia') && puede(s.session.user, 'automatizaciones_config'),
      tasa_bcv: s.session.user.country === 'VE' ? await tasaBCVHoy(s.db) : null })   // variables de las respuestas rápidas
  } catch (err) {
    return apiError(err)
  }
}

// El texto puede ir vacío si va un archivo (2026-10-11: a veces solo se manda la foto).
const Body = z.object({ texto: z.string().trim().max(350), dejarSinLeer: z.boolean().optional() })
  .merge(OrigenRespuesta)
const MAX_MB = 15
const EXT_OK = /\.(jpe?g|png|pdf|txt)$/i

// POST: JSON { texto } o multipart (texto + `archivo` repetido, hasta 5) para mandar fotos/PDF.
export async function POST(req: NextRequest, { params }: { params: Promise<{ pack: string }> }) {
  const s = await sesionPreguntas()
  if ('error' in s) return s.error
  const { pack } = await params
  if (!/^\d+$/.test(pack)) return NextResponse.json({ error: 'Conversación inválida' }, { status: 400 })
  try {
    let raw: unknown, archivos: File[] = []
    if ((req.headers.get('content-type') ?? '').includes('multipart/form-data')) {
      const form = await req.formData()
      raw = { texto: form.get('texto') ?? '', fuente: form.get('fuente') ?? undefined, base: form.get('base') ?? undefined }
      archivos = form.getAll('archivo').filter((f): f is File => f instanceof File && f.size > 0)
    } else raw = await req.json()
    const { texto, dejarSinLeer, fuente, base } = Body.parse(raw)
    if (!texto && archivos.length === 0) return NextResponse.json({ error: 'Escribe un mensaje' }, { status: 400 })
    if (archivos.length > 5) return NextResponse.json({ error: 'Máximo 5 archivos por mensaje' }, { status: 400 })
    for (const f of archivos) {
      if (!EXT_OK.test(f.name)) return NextResponse.json({ error: `"${f.name}": solo fotos JPG/PNG, PDF o TXT` }, { status: 400 })
      if (f.size > MAX_MB * 1024 * 1024) return NextResponse.json({ error: `"${f.name}" pesa más de ${MAX_MB} MB` }, { status: 400 })
    }
    const problemas = texto ? problemasDelTexto(texto, 'mensaje') : []
    if (problemas.length) return NextResponse.json({ error: 'MercadoLibre rechazaría este mensaje', problemas }, { status: 422 })
    const c = await conversacion(s.db, pack)
    if (!c) return NextResponse.json({ error: 'Conversación no encontrada' }, { status: 404 })
    try {
      const ids: string[] = []
      for (const f of archivos) ids.push(await subirAdjunto(s.db, c.conexion_id, f))
      const h = await responderHilo(s.db, c.conexion_id, pack, texto, dejarSinLeer, ids)
      // También los que van solo con archivo (texto vacío): así queda quién los mandó.
      await registrarOrigen(s.db, { modulo: 'mensajes', ref: pack, fuente: texto ? fuente : undefined, base, texto, usuarioId: s.session.user.id })
      const autores = await autoresDelHilo(s.db, pack, h.mensajes).catch(() => h.mensajes.map(() => null))
      return NextResponse.json({ cuenta: c.nickname, ...h, mensajes: h.mensajes.map((m, i) => ({ ...m, autor: autores[i] })) })
    } catch (e) {
      // Que nunca parezca que "se cayó el sistema" (2026-10-17, caso de un comprador que bloqueó el chat):
      // ML no avisa el bloqueo en el estado de la conversación (sigue "active"); solo rechaza el envío.
      if (e instanceof CuentaDesconectada) {
        return NextResponse.json({ error: `La cuenta ${c.nickname} se desconectó de MercadoLibre: vuelve a conectarla en Cuentas de MercadoLibre.` }, { status: 502 })
      }
      if (e instanceof ErrorML) {
        // Registro interno con la respuesta exacta de ML (sin el texto del mensaje): para conocer el código
        // del bloqueo por el comprador y poder decirlo tal cual.
        console.warn('[ML mensaje rechazado]', JSON.stringify({ pack, cuenta: c.nickname, status: e.status, datos: e.datos }).slice(0, 800))
        const error = !texto && archivos.length && e.status === 400
          // Por si MercadoLibre exige texto junto al archivo: se dice claro en vez del error crudo.
          ? 'MercadoLibre no aceptó el archivo sin texto: escribe al menos una palabra y vuelve a enviar'
          : e.status === 401
          ? `La cuenta ${c.nickname} se desconectó de MercadoLibre: vuelve a conectarla en Cuentas de MercadoLibre.`
          : e.status === 429 || e.status >= 500
          ? 'MercadoLibre está con fallas en este momento (no es el sistema): intenta de nuevo en unos minutos.'
          : 'MercadoLibre no dejó enviar este mensaje. Suele pasar cuando el comprador bloqueó el chat o cuando ML cerró '
            + 'la conversación (por un reclamo o porque pasó el plazo). El sistema sigue conectado: revisa esta conversación en la app de MercadoLibre.'
        return NextResponse.json({ error, detalleML: e.message, detalle: e.datos }, { status: 502 })
      }
      throw e
    }
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.issues[0]?.message ?? err.message }, { status: 400 })
    return apiError(err)
  }
}
