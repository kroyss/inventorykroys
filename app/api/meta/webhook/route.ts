import { NextRequest, NextResponse } from 'next/server'
import { dbEmpresa, dbGlobal } from '@/lib/db'
import { configMeta, firmaValida, guardarEvento, type EventoMeta } from '@/lib/metaMensajes'
import { guardarCambioWA, type CambioWA } from '@/lib/whatsapp'
import { guardarContactosWA, guardarCuentaWA, guardarHistorialWA, guardarPlantillaWA } from '@/lib/whatsappSync'
import { errorAuto } from '@/lib/errores'

/**
 * Webhook de Meta (mig. 224, lib/metaMensajes.ts): Messenger de la página (object=page) e Instagram (object=instagram).
 * 14-12 (mig. 226, lib/whatsapp.ts): WhatsApp (object=whatsapp_business_account; la empresa sale del id del número).
 * GET  → verificación al configurarlo en la app de Meta (hub.verify_token = META_VERIFY_TOKEN).
 * POST → mensajes; firmado con el secreto de la app (X-Hub-Signature-256). Si algo no se pudo guardar responde 500 y
 * Meta lo vuelve a mandar (los mensajes no se duplican: se guardan por su id de Meta).
 */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams
  const { verifyToken } = configMeta()
  if (q.get('hub.mode') === 'subscribe' && verifyToken && q.get('hub.verify_token') === verifyToken) {
    return new NextResponse(q.get('hub.challenge') ?? '', { status: 200, headers: { 'Content-Type': 'text/plain' } })
  }
  console.warn('[meta webhook] verificación rechazada')
  return new NextResponse('Forbidden', { status: 403 })
}

// Los que llegan por número; los de la cuenta (WABA) van aparte (mig. 241).
const POR_NUMERO = { messages: guardarCambioWA, smb_message_echoes: guardarCambioWA, history: guardarHistorialWA, smb_app_state_sync: guardarContactosWA }
const POR_CUENTA = { account_update: guardarCuentaWA, message_template_status_update: guardarPlantillaWA }

interface Entrada { id?: string; time?: number; messaging?: EventoMeta[]; changes?: CambioWA[] }

export async function POST(req: NextRequest) {
  const cuerpo = await req.text()
  if (!firmaValida(cuerpo, req.headers.get('x-hub-signature-256'))) {
    console.warn('[meta webhook] firma inválida')
    return new NextResponse('Forbidden', { status: 403 })
  }
  let d: { object?: string; entry?: Entrada[] }
  try { d = JSON.parse(cuerpo) } catch { return NextResponse.json({ ok: true }) }
  let fallas = 0
  if (d.object === 'whatsapp_business_account') {
    for (const e of d.entry ?? []) {
      for (const c of e.changes ?? []) {
        const deCuenta = POR_CUENTA[c.field as keyof typeof POR_CUENTA]
        if (deCuenta) {
          const waba = c.value?.waba_info?.waba_id ?? e.id ?? ''
          // Meta manda la hora en segundos (en algunos avisos, milisegundos).
          const cuando = new Date(!e.time ? Date.now() : e.time > 1e11 ? e.time : e.time * 1000)
          try {
            const { rows: emps } = await dbGlobal().query(`SELECT empresa_id, country FROM wa_empresas_waba($1)`, [waba])
            if (!emps.length) console.info('[whatsapp webhook] aviso de una cuenta sin número conectado', c.field, c.value?.event, waba)
            for (const emp of emps) await deCuenta(dbEmpresa(emp.empresa_id, emp.country), emp.empresa_id, waba, c, cuando)
          } catch (err) {
            fallas++
            console.error('[whatsapp webhook] no pude guardar el aviso', c.field, waba, err instanceof Error ? err.message : err)
            errorAuto('whatsapp_avisos', err)
          }
          continue
        }
        const guardar = POR_NUMERO[c.field as keyof typeof POR_NUMERO]
        if (!guardar) {
          if (c.field) console.info('[whatsapp webhook] campo sin usar', c.field)
          continue
        }
        const phoneId = c.value?.metadata?.phone_number_id
        if (!phoneId) continue
        try {
          const { rows: [emp] } = await dbGlobal().query(`SELECT empresa_id, country, modulos FROM wa_empresa($1)`, [phoneId])
          if (!emp) { console.warn('[whatsapp webhook] número sin empresa conectada', phoneId); continue }
          if (!emp.modulos?.includes('chats')) { console.warn('[whatsapp webhook] empresa sin el módulo Chats', emp.empresa_id); continue }
          await guardar(dbEmpresa(emp.empresa_id, emp.country), emp.empresa_id, c)
        } catch (err) {
          fallas++
          console.error('[whatsapp webhook] no pude guardar', c.field, phoneId, err instanceof Error ? err.message : err)
          if (c.field === 'history' || c.field === 'smb_app_state_sync') errorAuto('whatsapp_historial', err)
        }
      }
    }
    return fallas ? NextResponse.json({ error: 'reintentar' }, { status: 500 }) : NextResponse.json({ ok: true })
  }
  const canal = d.object === 'instagram' ? 'instagram' : d.object === 'page' ? 'messenger' : null
  if (!canal) return NextResponse.json({ ok: true })
  for (const e of d.entry ?? []) {
    if (!e.id || !e.messaging?.length) continue
    try {
      const { rows: [emp] } = await dbGlobal().query(`SELECT empresa_id, country, modulos FROM meta_empresa($1)`, [e.id])
      if (!emp) { console.warn('[meta webhook] cuenta sin empresa conectada', canal, e.id); continue }
      // 14-12: llega con el módulo Chats (o Marketplace, donde nació). Sin ninguno: se descarta y queda en el log.
      if (!emp.modulos?.includes('chats') && !emp.modulos?.includes('marketplace_fb')) { console.warn('[meta webhook] empresa sin el módulo Chats ni Marketplace', emp.empresa_id); continue }
      const db = dbEmpresa(emp.empresa_id, emp.country)
      for (const ev of e.messaging) await guardarEvento(db, emp.empresa_id, canal, e.id, ev)
    } catch (err) {
      fallas++
      console.error('[meta webhook] no pude guardar', canal, e.id, err instanceof Error ? err.message : err)
    }
  }
  return fallas ? NextResponse.json({ error: 'reintentar' }, { status: 500 }) : NextResponse.json({ ok: true })
}
