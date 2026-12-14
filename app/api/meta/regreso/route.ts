import { NextRequest, NextResponse } from 'next/server'
import { getSessionDb } from '@/lib/session'
import { urlSistema } from '@/lib/telegram'
import { RUTA_CHATS, RUTA_MENSAJES } from '@/lib/marketplacePC'
import { tieneModulo } from '@/lib/modulos'
import { configMeta, firmarEstado, guardarLogin, REGRESO } from '@/lib/metaMensajes'

/** Regreso de Facebook Login → vuelve a Chats (o a Marketplace → Mensajes si la empresa no tiene Chats) con ?meta=ok|elegir|error (y el motivo, que se muestra en pantalla). */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams
  const { session, db } = await getSessionDb()
  if (!session || !db) return NextResponse.redirect(urlSistema('/login'))
  const volver = (meta: string, msg?: string) => {
    const u = new URL(urlSistema(tieneModulo(session.user, 'chats') ? RUTA_CHATS : RUTA_MENSAJES))
    u.searchParams.set('meta', meta)
    if (msg) u.searchParams.set('msg', msg.slice(0, 300))
    return NextResponse.redirect(u)
  }
  if (q.get('error')) {
    console.warn('[meta] login cancelado', q.get('error_reason'))
    return volver('error', 'No se conectó: se canceló en Facebook')
  }
  const estado = q.get('state') ?? ''
  const [emp, usr, ts] = estado.split('.')
  if (!configMeta().lista || !ts || estado !== firmarEstado(Number(emp), Number(usr), Number(ts))
      || Number(emp) !== session.user.empresaId || Number(usr) !== Number(session.user.id) || Date.now() - Number(ts) > 30 * 60_000) {
    console.warn('[meta] regreso con state inválido')
    return volver('error', 'El enlace de conexión venció o no es de esta cuenta: vuelve a tocar «Conectar con Facebook»')
  }
  try {
    const paginas = await guardarLogin(db, q.get('code') ?? '', urlSistema(REGRESO), Number(session.user.id) || null)
    return volver(paginas === 1 ? 'ok' : 'elegir')
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[meta] regreso', msg)
    return volver('error', `No se pudo conectar: ${msg}`)
  }
}
