import { NextResponse } from 'next/server'
import { z } from 'zod'
import { sesionChats } from '@/lib/preguntasSesion'
import { puede } from '@/lib/permisos'
import { apiError } from '@/lib/apiError'
import { ETIQUETA_MAX } from '@/lib/nombreNumero'
import { pedirHistorial, PLAZO_HISTORIAL_H, vistoAvisosWA } from '@/lib/whatsappSync'

// 29-12 (mig. 241): acciones sobre un número de WhatsApp ya conectado. Pide el permiso «Conectar cuentas».
//  historial → volver a pedirle a Meta los contactos y chats del celular (solo si falló y en las primeras 24 h)
//  visto     → «Entendido»: quita el aviso de una plantilla o de cuenta limitada
//  etiqueta  → el nombre que le pone la empresa (30-12, mig. 244); vacío = vuelve a mostrarse el teléfono
const Id = z.string().regex(/^\d{5,30}$/)
const Cuerpo = z.discriminatedUnion('accion', [
  z.object({ phone_number_id: Id, accion: z.enum(['historial', 'visto']) }).strict(),
  z.object({ phone_number_id: Id, accion: z.literal('etiqueta'), etiqueta: z.string().max(200).transform(t => t.replace(/\s+/g, ' ').trim()).pipe(z.string().max(ETIQUETA_MAX)) }).strict(),
])

export async function POST(req: Request) {
  const s = await sesionChats()
  if ('error' in s) return s.error
  if (!puede(s.session.user, 'ml_cuentas')) {
    return NextResponse.json({ error: 'Para esto hace falta el permiso «Conectar cuentas» (Usuarios → Permisos)' }, { status: 403 })
  }
  const p = Cuerpo.safeParse(await req.json().catch(() => null))
  if (!p.success) return NextResponse.json({ error: `Revisa el nombre: máximo ${ETIQUETA_MAX} letras` }, { status: 400 })
  const id = p.data.phone_number_id
  try {
    if (p.data.accion === 'etiqueta') {
      const etiqueta = p.data.etiqueta || null
      const { rowCount: repetida } = await s.db.query(
        `SELECT 1 FROM wa_numeros WHERE phone_number_id <> $1 AND lower(etiqueta) = lower($2)`, [id, etiqueta])
      if (repetida) return NextResponse.json({ error: `Ya tienes otro número con el nombre «${etiqueta}»: usa uno distinto para no confundirlos` }, { status: 409 })
      const { rowCount } = await s.db.query(`UPDATE wa_numeros SET etiqueta = $2 WHERE phone_number_id = $1`, [id, etiqueta])
      return rowCount ? NextResponse.json({ ok: true, etiqueta }) : NextResponse.json({ error: 'Ese número ya no está conectado' }, { status: 404 })
    }
    if (p.data.accion === 'visto') {
      if (!(await vistoAvisosWA(s.db, id))) return NextResponse.json({ error: 'Ese número ya no está conectado' }, { status: 404 })
      return NextResponse.json({ ok: true })
    }
    const { rows: [w] } = await s.db.query(
      `SELECT coexistencia, conectado_at > NOW() - make_interval(hours => $2) AS a_tiempo FROM wa_numeros WHERE phone_number_id = $1`, [id, PLAZO_HISTORIAL_H])
    if (!w) return NextResponse.json({ error: 'Ese número ya no está conectado' }, { status: 404 })
    if (!w.coexistencia) return NextResponse.json({ error: 'Este número no viene de la app del celular: no tiene historial que traer' }, { status: 409 })
    if (!w.a_tiempo) {
      return NextResponse.json({ error: `Pasaron más de ${PLAZO_HISTORIAL_H} horas desde que se conectó: Meta ya no deja pedir el historial. Para traerlo hay que desconectar el número y conectarlo de nuevo.` }, { status: 409 })
    }
    const r = await pedirHistorial(s.db, s.session.user.empresaId, id)
    return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: `Meta no aceptó el pedido (${r.error})` }, { status: 502 })
  } catch (err) {
    return apiError(err)
  }
}
