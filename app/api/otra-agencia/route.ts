import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { getSessionDb, unauthorized } from '@/lib/session'
import { despachosForbidden } from '@/lib/despachos'
import { tieneModulo, ventasDesdeML } from '@/lib/modulos'
import { puede } from '@/lib/permisos'
import { MAX_ARCHIVO } from '@/lib/pagosME'
import { adjuntoDeHilo } from '@/lib/mensajesML'
import { ErrorML } from '@/lib/ml'
import { cambiarAMercadoEnvios, ErrorAgencia, estadoAgencia, guardarAgencia, MAX_DATOS, ocultarAgencia } from '@/lib/otraAgencia'

/**
 * «Otra agencia» (29-11, mig 200): ventas que salen por MRW, Domesa u otra agencia.
 *   GET  ?pack=N  → { disponible, motivo, pedido, sugerencias }
 *   POST (multipart) pack, agencia, cobro (destino|origen|casillero|entrega), datos, y el comprobante: `adjunto` (nombre del archivo
 *        del chat de ML) o `archivo` (subido o pegado con Ctrl+V: lo que mandó por WhatsApp); `pago_confirmado=1` = la casilla
 *        «Pago ya confirmado» (entra a Pagos ME ya verificado, sin comprobante). Crea o corrige el pedido (hasta imprimir).
 *   DELETE ?pack=N → «Cambió a MercadoEnvíos» (01-12): quita el pedido; la etiqueta de la agencia queda cancelada.
 *          &quitar=1 → «Quitar» (01-12): lo mismo, pero sin anotarla para traer el pago de MercadoEnvíos.
 *   PATCH { ocultar: 'MRW' } → la quita de los atajos del formulario (vuelve sola si se usa otra vez).
 *         { mostrar: 'MRW' } → la vuelve a mostrar.
 * Despachos (VE) + ver Mensajes o Ventas (desde Por confirmar se corrige).
 */
async function sesion() {
  const { session, db } = await getSessionDb()
  if (!session || !db) return { error: unauthorized() } as const
  const denied = despachosForbidden(session)
  if (denied) return { error: denied } as const
  if (!puede(session.user, 'ver_mensajes') && !puede(session.user, 'ver_ventas')) {
    return { error: NextResponse.json({ error: 'No tienes permiso para esto (lo da un administrador en Usuarios)' }, { status: 403 }) } as const
  }
  return { session, db } as const
}

const PACK = /^\d{6,20}$/

export async function GET(req: NextRequest) {
  const s = await sesion()
  if ('error' in s) return s.error
  const pack = req.nextUrl.searchParams.get('pack') ?? ''
  if (!PACK.test(pack)) return NextResponse.json({ error: 'Venta inválida' }, { status: 400 })
  try {
    return NextResponse.json(await estadoAgencia(s.db, pack))
  } catch (err) {
    return apiError(err)
  }
}

const Schema = z.object({
  pack: z.string().regex(PACK, 'Venta inválida'),
  agencia: z.string().trim().min(1, 'Escribe la agencia').max(40, 'La agencia es muy larga'),
  cobro: z.enum(['destino', 'origen', 'casillero', 'entrega']),   // entrega = entrega personal ya pagada (mig 205)
  // Con agencia se exigen (lo valida guardarAgencia); en «Ya pagó» son observaciones opcionales (01-12).
  datos: z.string().trim().max(MAX_DATOS, `Los datos pasan de ${MAX_DATOS} caracteres`).default(''),
  adjunto: z.string().regex(/^[\w.\-]{1,200}$/).optional(),
  pago_confirmado: z.enum(['1']).optional(),
})

const EXT_OK = new Set(['jpg', 'jpeg', 'png', 'webp', 'pdf'])
const extDe = (nombre: string, tipo: string) => {
  const e = nombre.split('.').pop()?.toLowerCase() ?? ''
  if (EXT_OK.has(e)) return e === 'jpg' ? 'jpeg' : e
  if (tipo.includes('png')) return 'png'
  if (tipo.includes('webp')) return 'webp'
  if (tipo.includes('pdf')) return 'pdf'
  if (tipo.includes('jpeg') || tipo.includes('jpg')) return 'jpeg'
  return null
}

export async function POST(req: NextRequest) {
  const s = await sesion()
  if ('error' in s) return s.error
  try {
    const form = await req.formData()
    const campo = (k: string) => { const v = form.get(k); return typeof v === 'string' && v !== '' ? v : undefined }
    const b = Schema.parse({ pack: campo('pack'), agencia: campo('agencia'), cobro: campo('cobro'), datos: campo('datos'), adjunto: campo('adjunto'), pago_confirmado: campo('pago_confirmado') })

    // Comprobante: archivo subido o adjunto del chat de esa venta.
    let comprobante: { data: Buffer; ext: string } | null = null
    const archivo = form.get('archivo')
    if (archivo && typeof archivo !== 'string' && archivo.size > 0) {
      if (archivo.size > MAX_ARCHIVO) return NextResponse.json({ error: 'El comprobante pesa más de 5 MB' }, { status: 400 })
      const ext = extDe(archivo.name, archivo.type)
      if (!ext) return NextResponse.json({ error: 'El comprobante debe ser una imagen (JPG, PNG, WEBP) o un PDF' }, { status: 400 })
      comprobante = { data: Buffer.from(await archivo.arrayBuffer()), ext }
    } else if (b.adjunto) {
      const { rows: [c] } = await s.db.query(
        `SELECT conexion_id FROM ml_conversaciones WHERE pack_id = $1::bigint
         UNION ALL SELECT conexion_id FROM ml_ordenes WHERE COALESCE(pack_id, id) = $1::bigint LIMIT 1`, [b.pack])
      if (!c) return NextResponse.json({ error: 'Conversación no encontrada' }, { status: 404 })
      const r = await adjuntoDeHilo(s.db, c.conexion_id, b.pack, b.adjunto)
      if (!r) return NextResponse.json({ error: 'Ese archivo no es de esta conversación' }, { status: 400 })
      const ext = extDe(b.adjunto, r.headers.get('content-type') ?? '')
      if (!ext) return NextResponse.json({ error: 'El comprobante debe ser una imagen o un PDF' }, { status: 400 })
      const data = Buffer.from(await r.arrayBuffer())
      if (data.length > MAX_ARCHIVO) return NextResponse.json({ error: 'El comprobante pesa más de 5 MB' }, { status: 400 })
      comprobante = { data, ext }
    }

    const estado = await guardarAgencia(s.db, {
      pack: b.pack, agencia: b.agencia, cobro: b.cobro, datos: b.datos, comprobante, pagoConfirmado: b.pago_confirmado === '1',
      userId: parseInt(s.session.user.id, 10),
      pagosME: tieneModulo(s.session.user, 'pagos_me'),
      desdeML: ventasDesdeML(s.session.user),
    })
    return NextResponse.json({ ok: true, ...estado })
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.issues[0]?.message ?? 'Datos inválidos' }, { status: 400 })
    if (err instanceof ErrorAgencia) return NextResponse.json({ error: err.message }, { status: 400 })
    if (err instanceof ErrorML) return NextResponse.json({ error: err.message }, { status: 502 })
    return apiError(err)
  }
}

export async function DELETE(req: NextRequest) {
  const s = await sesion()
  if ('error' in s) return s.error
  const pack = req.nextUrl.searchParams.get('pack') ?? ''
  if (!PACK.test(pack)) return NextResponse.json({ error: 'Venta inválida' }, { status: 400 })
  try {
    // ?quitar=1 → «Quitar» (la venta vuelve a ser normal); sin él → «Cambió a MercadoEnvíos».
    const modo = req.nextUrl.searchParams.get('quitar') === '1' ? 'quitar' as const : 'me' as const
    return NextResponse.json({ ok: true, ...(await cambiarAMercadoEnvios(s.db, pack, parseInt(s.session.user.id, 10), modo)) })
  } catch (err) {
    if (err instanceof ErrorAgencia) return NextResponse.json({ error: err.message }, { status: 400 })
    return apiError(err)
  }
}

const Ocultar = z.object({ ocultar: z.string().trim().min(1).max(40).optional(), mostrar: z.string().trim().min(1).max(40).optional() })

export async function PATCH(req: NextRequest) {
  const s = await sesion()
  if ('error' in s) return s.error
  try {
    const b = Ocultar.parse(await req.json())
    if (b.ocultar) await ocultarAgencia(s.db, b.ocultar, true)
    if (b.mostrar) await ocultarAgencia(s.db, b.mostrar, false)
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: 'Agencia inválida' }, { status: 400 })
    return apiError(err)
  }
}
