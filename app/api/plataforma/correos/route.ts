import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { dbGlobal } from '@/lib/db'
import { soloDueno } from '@/lib/plataforma'
import { correoConfigurado, cupoHoy, TOPE_DIA } from '@/lib/correo'
import { estadoSugerencias, resumenDePrueba, SUGERENCIAS, type Sugerencia } from '@/lib/resumenSemanal'
import type { Country } from '@/lib/types'
import { conteoDestinos, DESTINOS, enviarBoletin, enviarPrueba, ErrorBoletin, vistaPrevia, type Destino } from '@/lib/boletines'

// Plataforma → Comunicación → Correos (10-12-2026, mig. 219). Solo el dueño de la plataforma.
//   GET                                  → boletines (con su avance), últimos correos del sistema, cupo de hoy y conteo por destino
//   GET ?vista=ID                        → HTML del boletín como llega (vista previa)
//   POST { asunto, cuerpo, boton_texto, boton_url, destino }          → borrador nuevo
//   PUT  { id, accion: 'guardar', ...campos } | { id, accion: 'prueba' } | { id, accion: 'enviar' }
//   PUT  { accion: 'resumen_prueba', periodo?, sugerencia? } → el resumen de tu empresa, a tu correo (mig. 220)
//   GET ?sugerencias=1                  → cuántas cuentas recibieron cada sugerencia y cuántas ya la hicieron
//   DELETE ?id=ID                        → borra un borrador
const Campos = z.object({
  asunto: z.string().trim().min(3, 'Escribe el asunto').max(120),
  cuerpo: z.string().trim().min(10, 'Escribe el texto del correo').max(8000),
  boton_texto: z.string().trim().max(40).nullable().optional(),
  boton_url: z.string().trim().max(300).regex(/^https:\/\/\S+$/, 'El enlace del botón empieza con https://').nullable().optional().or(z.literal('')),
  destino: z.enum(Object.keys(DESTINOS) as [Destino, ...Destino[]]),
}).refine(b => !b.boton_texto === !b.boton_url, { message: 'El botón necesita texto y enlace (o ninguno de los dos)' })

const Put = z.object({ id: z.number().int().optional(), accion: z.enum(['guardar', 'prueba', 'enviar', 'resumen_prueba']),
  periodo: z.enum(['semana', 'mes']).optional(),
  sugerencia: z.enum(Object.keys(SUGERENCIAS) as [Sugerencia, ...Sugerencia[]]).nullable().optional() })

export async function GET(req: NextRequest) {
  const g = await soloDueno()
  if ('error' in g) return g.error
  try {
    const vista = Number(req.nextUrl.searchParams.get('vista'))
    if (req.nextUrl.searchParams.get('sugerencias')) return NextResponse.json({ sugerencias: await estadoSugerencias() })
    if (vista) return new NextResponse(await vistaPrevia(vista, Number(g.session.user.id)), { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
    const db = dbGlobal()
    const [{ rows: boletines }, { rows: sistema }, { rows: [resumen] }, cupo, conteo] = await Promise.all([
      db.query(`SELECT b.id, b.asunto, b.cuerpo, b.boton_texto, b.boton_url, b.destino, b.estado, b.total, b.creado_at, b.enviado_at,
                       count(c.id) FILTER (WHERE c.estado = 'enviado')::int AS enviados,
                       count(c.id) FILTER (WHERE c.estado IN ('pendiente', 'enviando'))::int AS pendientes,
                       count(c.id) FILTER (WHERE c.estado IN ('error', 'omitido'))::int AS fallidos
                FROM correo_boletines b LEFT JOIN correos_enviados c ON c.boletin_id = b.id
                GROUP BY b.id ORDER BY (b.estado = 'borrador') DESC, b.creado_at DESC LIMIT 50`),
      db.query(`SELECT c.id, c.tipo, c.para, c.asunto, c.estado, c.error, c.intentos, c.creado_at, c.enviado_at,
                       COALESCE(u.full_name, u.username) AS persona
                FROM correos_enviados c LEFT JOIN users u ON u.id = c.user_id
                WHERE c.boletin_id IS NULL ORDER BY c.id DESC LIMIT 60`),
      db.query(`SELECT count(*) FILTER (WHERE NULLIF(email, '') IS NOT NULL AND is_active)::int AS con_correo,
                       count(*) FILTER (WHERE email_confirmado_at IS NOT NULL AND is_active)::int AS confirmados,
                       (SELECT count(*)::int FROM correos_enviados WHERE estado IN ('pendiente', 'enviando')) AS en_cola,
                       (SELECT count(*)::int FROM correos_enviados WHERE estado = 'error' AND creado_at > NOW() - interval '7 days') AS errores_7d
                FROM users`),
      cupoHoy(), conteoDestinos(),
    ])
    return NextResponse.json({ boletines, sistema, resumen, cupo: { ...cupo, tope: TOPE_DIA }, conteo, configurado: correoConfigurado() })
  } catch (err) {
    return apiError(err)
  }
}

export async function POST(req: NextRequest) {
  const g = await soloDueno()
  if ('error' in g) return g.error
  try {
    const b = Campos.parse(await req.json())
    const { rows: [n] } = await dbGlobal().query(
      `INSERT INTO correo_boletines (asunto, cuerpo, boton_texto, boton_url, destino, creado_por) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [b.asunto, b.cuerpo, b.boton_texto || null, b.boton_url || null, b.destino, g.session.user.id])
    return NextResponse.json({ ok: true, id: n.id })
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.issues[0]?.message }, { status: 400 })
    return apiError(err)
  }
}

export async function PUT(req: NextRequest) {
  const g = await soloDueno()
  if ('error' in g) return g.error
  try {
    const cuerpo = await req.json()
    const b = Put.parse(cuerpo)
    // Resumen semanal de la empresa en la que estás, a tu correo (mig. 220).
    if (b.accion === 'resumen_prueba') {
      const u = g.session.user
      return NextResponse.json({ ok: true, para: await resumenDePrueba(Number(u.id), u.empresaId, u.country as Country,
        { periodo: b.periodo, sugerencia: b.sugerencia }) })
    }
    if (!b.id) return NextResponse.json({ error: 'Falta el boletín' }, { status: 400 })
    const id = b.id
    if (b.accion === 'guardar') {
      const c = Campos.parse(cuerpo)
      const { rowCount } = await dbGlobal().query(
        `UPDATE correo_boletines SET asunto = $2, cuerpo = $3, boton_texto = $4, boton_url = $5, destino = $6
         WHERE id = $1 AND estado = 'borrador'`, [id, c.asunto, c.cuerpo, c.boton_texto || null, c.boton_url || null, c.destino])
      if (!rowCount) return NextResponse.json({ error: 'Solo se editan los borradores' }, { status: 400 })
      return NextResponse.json({ ok: true })
    }
    if (b.accion === 'prueba') return NextResponse.json({ ok: true, para: await enviarPrueba(id, Number(g.session.user.id)) })
    const n = await enviarBoletin(id)
    console.log(`[CORREO] boletín #${id} en la cola: ${n} correo(s)`)
    return NextResponse.json({ ok: true, encolados: n })
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.issues[0]?.message }, { status: 400 })
    if (err instanceof ErrorBoletin) return NextResponse.json({ error: err.message }, { status: 400 })
    if (err instanceof Error && err.message.startsWith('Resend')) return NextResponse.json({ error: `No salió: ${err.message}` }, { status: 502 })
    if (err instanceof Error && /^(Tu usuario no tiene correo|Esta empresa no tiene MercadoLibre)/.test(err.message)) return NextResponse.json({ error: err.message }, { status: 400 })
    if (err instanceof Error && err.message.startsWith('Correo sin configurar')) return NextResponse.json({ error: 'El correo no está configurado en este servidor' }, { status: 400 })
    return apiError(err)
  }
}

export async function DELETE(req: NextRequest) {
  const g = await soloDueno()
  if ('error' in g) return g.error
  try {
    const { rowCount } = await dbGlobal().query(`DELETE FROM correo_boletines WHERE id = $1 AND estado = 'borrador'`, [Number(req.nextUrl.searchParams.get('id'))])
    if (!rowCount) return NextResponse.json({ error: 'Solo se borran los borradores' }, { status: 400 })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return apiError(err)
  }
}
