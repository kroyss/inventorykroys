import { NextResponse } from 'next/server'
import { z } from 'zod'
import { sesionChats } from '@/lib/preguntasSesion'
import { puede } from '@/lib/permisos'
import { apiError } from '@/lib/apiError'
import { ErrorMeta } from '@/lib/metaMensajes'
import { conectarNumero, desconectarNumero } from '@/lib/whatsapp'

// WhatsApp en Redes (14-12, mig. 226, lib/whatsapp.ts). Conectar pide el módulo Chats y el permiso «Conectar cuentas».
async function sesion() {
  const s = await sesionChats()
  if ('error' in s) return s
  if (!puede(s.session.user, 'ml_cuentas')) {
    return { error: NextResponse.json({ error: 'Para conectar WhatsApp hace falta el permiso «Conectar cuentas» (Usuarios → Permisos)' }, { status: 403 }) } as const
  }
  return s
}

const Conectar = z.object({
  code: z.string().min(10).max(2000),
  waba_id: z.string().regex(/^\d{5,30}$/),
  phone_number_id: z.string().regex(/^\d{5,30}$/).optional(),
  coexistencia: z.boolean(),
}).strict()

// POST { code, waba_id, phone_number_id, coexistencia } → lo que devolvió el registro integrado de Meta en el navegador.
export async function POST(req: Request) {
  const s = await sesion()
  if ('error' in s) return s.error
  const p = Conectar.safeParse(await req.json().catch(() => null))
  if (!p.success) {
    console.warn('[whatsapp] conectar: datos del registro incompletos', p.error.message)
    return NextResponse.json({ error: 'Meta no devolvió los datos del número: vuelve a tocar «Conectar WhatsApp»' }, { status: 400 })
  }
  try {
    return NextResponse.json({ ok: true, ...(await conectarNumero(s.db, s.session.user.empresaId, p.data, Number(s.session.user.id) || null)) })
  } catch (err) {
    if (err instanceof ErrorMeta) {
      console.error('[whatsapp] conectar', err.codigo, err.message)
      return NextResponse.json({ error: err.message }, { status: 502 })
    }
    return apiError(err)
  }
}

const Numero = z.object({ phone_number_id: z.string().regex(/^\d{5,30}$/) }).strict()

// DELETE { phone_number_id } → desconectar ese número (los chats quedan en la bandeja).
export async function DELETE(req: Request) {
  const s = await sesion()
  if ('error' in s) return s.error
  const p = Numero.safeParse(await req.json().catch(() => null))
  if (!p.success) return NextResponse.json({ error: 'Número inválido' }, { status: 400 })
  try {
    if (!(await desconectarNumero(s.db, p.data.phone_number_id))) return NextResponse.json({ error: 'Ese número ya no estaba conectado' }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return apiError(err)
  }
}
