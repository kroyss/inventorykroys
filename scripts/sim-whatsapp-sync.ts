// Prueba de WhatsApp en Redes: historial, contactos y avisos de Meta (mig. 241). Entra por el webhook REAL (firmado) con un
// Postgres en memoria (PGlite) con las migraciones y RLS reales; Meta y Telegram simulados. No toca ninguna base ni la red.
// Uso: PGLITE=<carpeta con @electric-sql/pglite> npx tsx scripts/sim-whatsapp-sync.ts
import Module from 'node:module'
import { createHmac, randomBytes } from 'crypto'
import { readFileSync } from 'fs'
import { createRequire } from 'module'
Object.assign(process.env, { ML_TOKEN_KEY: randomBytes(32).toString('base64'), META_APP_ID: '111', META_APP_SECRET: 'sec', META_WA_CONFIG_ID: '222',
  DATABASE_URL: 'postgresql://x:x@127.0.0.1:1/x', TELEGRAM_BOT_TOKEN: 't:t' })
const { PGlite } = createRequire(`${process.env.PGLITE}/x.js`)('@electric-sql/pglite')
const pg = new PGlite()
type R = { rows: Record<string, unknown>[]; rowCount: number }
const correr = async (q: string, p?: unknown[]): Promise<R> => { const r = await pg.query(q, p); return { rows: r.rows, rowCount: r.affectedRows || r.rows.length } }
class Pool { totalCount = 0; waitingCount = 0; on() {} query(q: string, p?: unknown[]) { return correr(q, p) }
  async connect() { return { query: correr, release() {} } } }
type Carga = (r: string, p: unknown, m: boolean) => unknown
const M = Module as unknown as { _load: Carga }
const orig = M._load
M._load = function (r, p, m) {
  if (r === 'pg') return { Pool, types: { setTypeParser() {}, builtins: {} }, default: { Pool } }
  const x = orig.call(this, r, p, m); return r === 'next/server' ? { ...(x as object), after: () => {} } : x
}

let mal = 0
const ok = (t: string, v: boolean, extra: unknown = '') => { if (!v) mal++; console.log(v ? '✓' : '✗ MAL', t, v ? '' : JSON.stringify(extra)) }
const tg: string[] = [], metaPedidos: string[] = []
let historialFalla = false, vence = 0, envio190 = false
globalThis.fetch = (async (u: URL | string, i?: RequestInit) => {
  const s = String(u)
  if (s.includes('/salta')) return new Response(null, { status: 302, headers: { location: s.includes('mal') ? 'https://malo.example/x' : 'https://scontent.fbcdn.net/ok' } })
  if (s.includes('fbcdn') || s.includes('fbsbx')) return new Response('IMG', { headers: { 'content-type': s.includes('html') ? 'text/html' : 'image/jpeg' } })
  if (/\/m\d+\?/.test(s)) return Response.json({ url: s.includes('/m2') ? 'https://malo.example/x' : 'https://lookaside.fbsbx.com/x', file_size: 3 })
  const b = i?.body ? JSON.parse(String(i.body)) : {}
  if (s.includes('api.telegram.org')) { tg.push(b.text); return Response.json({ ok: true, result: { message_id: 1 } }) }
  if (s.includes('debug_token')) return Response.json({ data: { expires_at: vence } })
  if (s.includes('oauth/access_token')) return Response.json({ access_token: 'tok' })
  if (s.includes('/phone_numbers')) return Response.json({ data: [{ id: '900', display_phone_number: '+57 316 000 0000', verified_name: 'Mi tienda' }] })
  if (s.includes('smb_app_data')) { metaPedidos.push(b.sync_type)
    if (historialFalla && b.sync_type === 'history') return Response.json({ error: { message: 'fuera de servicio', code: 2 } }, { status: 500 })
    return Response.json({ request_id: 'r1' }) }
  if (s.includes('/messages') && envio190) return Response.json({ error: { message: 'token', code: 190 } }, { status: 401 })
  return Response.json({ success: true })
}) as typeof fetch

async function main() {
  await pg.exec(`CREATE ROLE inventory_app;
    CREATE TABLE empresas (id INT PRIMARY KEY, country TEXT, modulos TEXT[]);
    CREATE TABLE users (id INT PRIMARY KEY, is_active BOOLEAN, full_name TEXT, username TEXT);
    CREATE TABLE usuario_empresas (user_id INT, empresa_id INT, role TEXT, permisos TEXT[], avisos JSONB);
    CREATE TABLE telegram_usuarios (user_id INT, chat_id BIGINT, entorno TEXT);
    CREATE TABLE avisos_enviados (user_id INT, empresa_id INT, tipo TEXT, ref TEXT, PRIMARY KEY (user_id, empresa_id, tipo, ref));
    INSERT INTO empresas VALUES (1, 'VE', '{chats}'), (2, 'CO', '{chats}');
    INSERT INTO users VALUES (1, true, 'Marcos C', 'kroys'); INSERT INTO usuario_empresas VALUES (1, 1, 'admin', NULL, NULL);
    INSERT INTO telegram_usuarios VALUES (1, 55, 'prod'), (1, 55, 'produccion'), (1, 55, 'staging'), (1, 55, 'local'), (1, 55, 'dev');
    GRANT ALL ON ALL TABLES IN SCHEMA public TO inventory_app;`)
  const mig = (n: string) => readFileSync(`db/migrations/${n}.sql`, 'utf8')
  for (const n of ['222_marketplace_mensajes', '223_marketplace_leido', '224_meta_mensajes', '225_marketplace_actividad', '226_whatsapp', '241_whatsapp_sincronizar', '241_whatsapp_sincronizar', '242_redes_bandeja', '242_redes_bandeja', '244_whatsapp_etiqueta', '244_whatsapp_etiqueta']) {
    try { await pg.exec(mig(n)) } catch (e) { if (!/ENOENT/.test(String(e))) throw e }
  }
  ok('la migración corre dos veces', true)
  await pg.exec('SET ROLE inventory_app')
  const { NextRequest } = await import('next/server')
  const { POST } = await import('../app/api/meta/webhook/route')
  const { dbEmpresa } = await import('../lib/db')
  const W = await import('../lib/whatsapp')
  const S = await import('../lib/whatsappSync')
  const { listarChats, leerChat, chatsFuera } = await import('../lib/marketplacePC')
  const { ENTORNO } = await import('../lib/telegram') as unknown as { ENTORNO?: string }
  const db = () => dbEmpresa(1, 'VE'), db2 = () => dbEmpresa(2, 'CO')
  const AHORA = Math.floor(Date.now() / 1000)
  const mandar = async (field: string, value: object, o: { time?: number; id?: string } = {}) => {
    const c = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ id: o.id ?? '800', time: o.time ?? AHORA + 5, changes: [{ field, value }] }] })
    const r = await POST(new NextRequest('http://x/api/meta/webhook', { method: 'POST', body: c, headers: { 'x-hub-signature-256': 'sha256=' + createHmac('sha256', 'sec').update(c).digest('hex') } }))
    return r.status
  }
  const meta = { metadata: { display_phone_number: '573160000000', phone_number_id: '900' } }
  const num = async () => (await W.estadoWA(db())).numeros[0]
  const conectar = () => W.conectarNumero(db(), 1, { code: 'c', waba_id: '800', coexistencia: true }, 1)

  // 1. Conectar pide contactos y luego historial
  const c1 = await conectar()
  ok('al conectar pide contactos y después historial', metaPedidos.join() === 'smb_app_state_sync,history' && c1.historial === 'pedido', [metaPedidos, c1])
  ok('sin vencimiento no avisa', (await num()).vence_en_dias === null)

  // 2. Contactos, y un mensaje vivo de hoy
  ok('contactos 200', await mandar('smb_app_state_sync', { ...meta, state_sync: [
    { type: 'contact', action: 'add', contact: { full_name: 'Pedro Taller', phone_number: '584121111111' } },
    { type: 'contact', action: 'add', contact: { full_name: 'Sin Numero', user_id: 'VE.77' } }] }) === 200)
  await mandar('messages', { ...meta, contacts: [{ wa_id: '584122222222', profile: { name: 'Ana' } }], messages: [{ from: '584122222222', id: 'v1', timestamp: String(AHORA), type: 'text', text: { body: 'hola hoy' } }] })
  const tgAntes = tg.length

  // 3. Historial: dos tandas, la de 100 % llega primero
  const D = 86400
  const t2 = { ...meta, history: [{ metadata: { phase: 2, chunk_order: 1, progress: 100 }, threads: [{ id: '584121111111', context: { wa_id: '584121111111', user_id: 'VE.1' }, messages: [
    { from: '584121111111', from_user_id: 'VE.1', id: 'h1', timestamp: String(AHORA - 100 * D), type: 'text', text: { body: '¿tienen\u0000 bujías?' } }] }] }] }
  const t1 = { ...meta, history: [{ metadata: { phase: 0, chunk_order: 1, progress: 55 }, threads: [
    { id: '584121111111', context: { wa_id: '584121111111', user_id: 'VE.1' }, messages: [
      { from: '573160000000', id: 'h2', timestamp: String(AHORA - 3 * D), type: 'text', text: { body: 'Sí hay' } },
      { from: '584121111111', from_user_id: 'VE.1', id: 'h3', timestamp: String(AHORA - 2 * D), type: 'media_placeholder' }] },
    { id: '584122222222', context: { wa_id: '584122222222' }, messages: [{ from: '573160000000', id: 'h4', timestamp: String(AHORA - 5 * D), type: 'text', text: { body: 'te aviso' } }, { from: '584122222222', id: 'v1', timestamp: String(AHORA), type: 'text', text: { body: 'hola hoy' } }] },
    { context: { user_id: 'VE.77', username: 'sin' }, messages: [{ from_user_id: 'VE.77', id: 'h5', timestamp: String(AHORA - 9 * D), type: 'text', text: { body: 'sin teléfono' } }] },
    { id: '573160000000', context: { wa_id: '573160000000' }, messages: [{ from: '573160000000', id: 'nota', timestamp: String(AHORA), type: 'text', text: { body: 'nota mía' } }] }] }] }
  ok('tandas 200', (await mandar('history', t2)) === 200 && (await mandar('history', t1)) === 200)
  let h = (await num()).historial!
  ok('queda listo aunque lleguen al revés; 5 mensajes nuevos', h.estado === 'listo' && h.mensajes === 5 && h.progreso === 100, h)
  await mandar('history', t1); await mandar('history', t2)
  ok('si Meta repite, no duplica', (await num()).historial!.mensajes === 5)
  let cs = await listarChats(db(), false)
  const de = (x: string) => cs.find(c => c.comprador.includes(x))!
  ok('3 chats, sin las notas a uno mismo', cs.length === 3, cs.map(c => c.comprador))
  ok('nombre de la agenda', de('4121111111').comprador === 'Pedro Taller (+584121111111)' && !!de('Sin Numero'), cs.map(c => c.comprador))
  ok('historial: no por responder, no nuevo, ventana cerrada', !de('Pedro').pendiente && !de('Pedro').sin_ver && !de('Pedro').ventana_abierta)
  ok('el chat vivo sigue por responder y con ventana', de('2222222').pendiente && de('2222222').ventana_abierta && de('2222222').resumen === 'hola hoy', de('2222222'))
  ok('el historial no avisa por Telegram', tg.length === tgAntes)
  let ms = await leerChat(db(), de('Pedro').id)
  ok('orden y lado correctos', ms.map(m => (m.out ? '>' : '<') + m.texto.slice(0, 6)).join('|') === '<¿tiene|>Sí hay|<Una fo', ms)
  // 4. La foto llega aparte y reemplaza el texto; repetir la tanda no la pisa
  await mandar('history', { ...meta, messages: [{ from: '584121111111', from_user_id: 'VE.1', id: 'h3', timestamp: String(AHORA - 2 * D), type: 'image', image: { id: 'm1', mime_type: 'image/jpeg', caption: 'esta pieza' } }] })
  await mandar('history', t1)
  ms = await leerChat(db(), de('Pedro').id); cs = await listarChats(db(), false)
  ok('la foto trae su texto', ms[2].texto === 'Una foto: esta pieza' && ms.length === 3 && de('Pedro').resumen === 'Una foto: esta pieza', [ms, de('Pedro')])
  // 4b. Bandeja (mig. 242): archivos, buscador, atendido, entregado/leído y quién respondió
  const P = await import('../lib/marketplacePC'), A = await import('../lib/chatsAdjuntos')
  ok('la foto queda con su archivo y sin enlace a la vista', ms[2].adjuntos.length === 1 && Object.keys(ms[2].adjuntos[0]).join() === 'tipo,nombre', ms[2])
  const traer = async (...p: Parameters<typeof A.ubicarAdjunto>) => A.bajarAdjunto(await A.ubicarAdjunto(...p))
  const foto = await traer(db(), ms[2].id, 0, false)
  ok('trae la foto de WhatsApp', foto.datos.toString() === 'IMG' && foto.tipo === 'image/jpeg' && foto.visible)
  const falla = async (f: () => Promise<unknown>) => { try { await f(); return false } catch (e) { return e instanceof A.SinAdjunto } }
  ok('otra empresa no puede bajar la foto', await falla(() => traer(db2(), ms[2].id, 0, false)))
  await db().query(`UPDATE fb_mensajes SET adjuntos = '[{"tipo":"image","media_id":"m2"},{"tipo":"document","url":"https://cdn.fbsbx.com/html"},{"tipo":"image","url":"http://127.0.0.1/x"},{"tipo":"image","url":"https://lookaside.facebook.com/salta"},{"tipo":"image","url":"https://lookaside.facebook.com/salta-mal"}]' WHERE id = $1`, [ms[2].id])
  ok('nunca pide a un servidor que no es de Meta', await falla(() => traer(db(), ms[2].id, 0, false)) && await falla(() => traer(db(), ms[2].id, 2, false)))
  ok('20 fotos a la vez salen todas', (await Promise.all(Array.from({ length: 20 }, () => traer(db(), ms[2].id, 3, false)))).every(x => x.datos.toString() === 'IMG'))
  ok('sigue la redirección solo entre servidores de Meta', (await traer(db(), ms[2].id, 3, false)).datos.toString() === 'IMG' && await falla(() => traer(db(), ms[2].id, 4, false)))
  ok('una página web disfrazada de archivo se baja, no se abre', (await traer(db(), ms[2].id, 1, false)).tipo === 'application/octet-stream')
  const busca = async (q: string, x = db()) => (await P.buscarChats(x, q, false)).map(c => c.comprador)
  ok('busca por nombre, por mensaje sin tildes y por teléfono', (await busca('pedro')).length === 1 && (await busca('BUJIAS'))[0]?.startsWith('Pedro') && (await busca('0412-222 2222')).length === 1, [await busca('pedro'), await busca('BUJIAS'), await busca('0412-222 2222')])
  ok('% y _ no son comodines y otra empresa no encuentra nada', (await busca('%%')).length === 0 && (await busca('__')).length === 0 && (await busca('pedro', db2())).length === 0)
  const vivo = de('2222222')
  await P.marcarChat(db(), vivo.id, false); ok('marcar atendido lo saca de «por responder»', !(await P.unChat(db(), vivo.id))!.pendiente)
  ok('otra empresa no puede marcarlo', !(await P.marcarChat(db2(), vivo.id, true)))
  await mandar('messages', { ...meta, messages: [{ from: '584122222222', id: 'v2', timestamp: String(AHORA + 1), type: 'audio', audio: { id: 'm3', mime_type: 'audio/ogg; codecs=opus' } }] })
  ok('si vuelve a escribir, vuelve solo', (await P.unChat(db(), vivo.id))!.pendiente)
  await db().query(`INSERT INTO fb_mensajes (chat_id, direccion, autor, texto, estado, huella, user_id) VALUES ($1, 'out', 'Tú', 'va', 'enviado', 'mid:s1', 1)`, [vivo.id])
  for (const status of ['read', 'delivered']) await mandar('messages', { ...meta, statuses: [{ id: 's1', status }] })
  const env = (await leerChat(db(), vivo.id)).find(m => m.texto === 'va')
  ok('leído no vuelve a entregado, y se ve quién respondió', env?.entrega === 'leido' && env.autor === 'Marcos C', env)
  // 5. Aislamiento
  ok('la otra empresa no ve nada', (await listarChats(db2(), false)).length === 0 && (await W.estadoWA(db2())).numeros.length === 0
    && (await db2().query('SELECT 1 FROM wa_contactos')).rows.length === 0)

  // 6. Tanda grande
  const muchos = { ...meta, history: [{ metadata: { progress: 100 }, threads: Array.from({ length: 400 }, (_, i) => ({ id: `58414${1000000 + i}`, context: { wa_id: `58414${1000000 + i}` },
    messages: Array.from({ length: 15 }, (_, j) => ({ from: j % 2 ? '573160000000' : `58414${1000000 + i}`, id: `g${i}-${j}`, timestamp: String(AHORA - 50 * D + j), type: 'text', text: { body: `m${j}` } })) })) }] }
  const t0 = Date.now(); const st = await mandar('history', muchos); const ms6 = Date.now() - t0
  ok(`6.000 mensajes en una tanda (${ms6} ms)`, st === 200 && ms6 < 10_000 && (await num()).historial!.mensajes === 6005)
  cs = await listarChats(db(), false)
  ok('la lista se corta en 300 y dice cuántos faltan', cs.length === 300 && await chatsFuera(db(), false) === 103, [cs.length])
  // 7. Avisos de la cuenta
  const tgN = tg.length
  await mandar('account_update', { event: 'PARTNER_REMOVED', waba_info: { waba_id: '800' }, disconnection_info: { reason: 'PRIMARY_INACTIVITY' } }, { id: '999', time: AHORA - 9999 })
  ok('una desconexión vieja no cuenta', (await num()).estado === 'ok')
  const baja = { event: 'PARTNER_REMOVED', waba_info: { waba_id: '800' }, disconnection_info: { reason: 'PRIMARY_INACTIVITY' } }
  await mandar('account_update', baja, { id: '999' }); await mandar('account_update', baja, { id: '999' })
  let n = await num()
  ok('desconexión: motivo en español y UN aviso', n.estado === 'desconectado' && /14 días/.test(n.estado_detalle ?? '') && tg.length === tgN + 1, [n, tg.slice(tgN), ENTORNO])
  await mandar('account_update', { event: 'ACCOUNT_VIOLATION' }, { time: AHORA + 6 })
  ok('un aviso menor no tapa la desconexión', (await num()).estado === 'desconectado')
  ok('eventos sin efecto y otra app: nada', S.leerAvisoCuenta({ event: 'PARTNER_ADDED' }, '111') === null && S.leerAvisoCuenta({ event: 'PARTNER_APP_UNINSTALLED', waba_info: { partner_app_id: '5' } }, '111') === null)
  await mandar('account_update', { event: 'ACCOUNT_RECONNECTED' }, { time: AHORA + 7 })
  ok('reconectada → normal', (await num()).estado === 'ok')
  ok('cuenta que no es nuestra: 200 sin tocar', (await mandar('account_update', baja, { id: '1' })) === 200)
  await mandar('account_update', { ...baja, waba_info: { waba_id: '12345' } }); ok('otra cuenta no afecta', (await num()).estado === 'ok')
  // 8. Plantillas
  const tgP = tg.length, rech = (x: string) => ({ event: 'REJECTED', message_template_id: x, message_template_name: x, reason: 'INVALID_FORMAT' })
  await mandar('message_template_status_update', rech('aviso')); await mandar('message_template_status_update', rech('aviso')); await mandar('message_template_status_update', rech('promo'))
  await mandar('message_template_status_update', { event: 'APPROVED', message_template_name: 'x', reason: 'NONE' })
  ok('dos plantillas rechazadas = dos avisos, sin repetir', tg.length === tgP + 2 && /promo/.test((await num()).plantilla_aviso ?? ''), tg.slice(tgP))
  await mandar('account_update', { event: 'ACCOUNT_RESTRICTION' }, { time: AHORA + 8 }); ok('limitada', (await num()).estado === 'limitado')
  await S.vistoAvisosWA(db(), '900'); n = await num(); ok('«Entendido» limpia los dos', n.estado === 'ok' && !n.plantilla_aviso)
  // 8b. Nombre propio del número (mig. 244)
  await db().query(`UPDATE wa_numeros SET etiqueta = 'Ventas' WHERE phone_number_id = '900'`)
  ok('el nombre sale en el estado y otra empresa no lo ve ni lo cambia', (await num()).etiqueta === 'Ventas' && (await db2().query(`UPDATE wa_numeros SET etiqueta = 'X'`)).rowCount === 0)
  ok('cada chat dice por qué número va', (await listarChats(db(), false)).filter(c => c.canal === 'whatsapp').every(c => c.numero_id === '900'))
  const noEntra = async (t: string) => { try { await db().query(`UPDATE wa_numeros SET etiqueta = $1`, [t]); return false } catch (e) { return /etiqueta_check/.test(String(e)) } }
  ok('nombre vacío o de más de 30 letras no entra', await noEntra('') && await noEntra('a'.repeat(31)))
  const tgE = tg.length
  // 9. Permiso vencido al enviar
  envio190 = true
  const { rows: [m] } = await db().query(`INSERT INTO fb_mensajes (chat_id, direccion, autor, texto, estado) VALUES ($1, 'out', 'Tú', 'x', 'enviando') RETURNING id`, [cs[0].id])
  await new Promise(r => setTimeout(r, 9000 - Math.min(8900, Date.now() - AHORA * 1000)))   // después del último aviso simulado (+8 s)
  await W.enviarWA(db(), m.id); ok('permiso rechazado al enviar → desconectado', (await num()).estado === 'desconectado', await num())
  ok('el aviso de Telegram usa el nombre y el teléfono', tg.length === tgE + 1 && /WhatsApp Ventas \(/.test(tg.at(-1) ?? ''), tg.slice(tgE))
  // 10. Volver a conectar: limpia; historial negado y falla con reintento
  vence = AHORA + 5 * D; historialFalla = true; metaPedidos.length = 0
  const c2 = await conectar(); n = await num()
  ok('reconectar conserva el nombre', n.etiqueta === 'Ventas', n.etiqueta)
  ok('reconectar limpia; el fallo del historial se ve y se puede reintentar', c2.historial === 'error' && n.estado === 'ok' && n.historial?.estado === 'error' && n.historial.reintentable && /fuera de servicio/.test(n.historial.error ?? ''), n)
  ok('avisa cuando el permiso vence pronto', n.vence_en_dias === 5, n.vence_en_dias)
  historialFalla = false; await S.pedirHistorial(db(), 1, '900')
  ok('reintentar no repite los contactos', metaPedidos.join() === 'smb_app_state_sync,history,history' && (await num()).historial!.estado === 'pedido', metaPedidos)
  await mandar('history', { ...meta, history: [{ errors: [{ code: 2593109, title: 'off' }] }] })
  ok('historial no compartido', (await num()).historial!.estado === 'no_compartido')
  await W.desconectarNumero(db(), '900')
  ok('desconectar borra los contactos y deja los chats', (await db().query('SELECT 1 FROM wa_contactos')).rows.length === 0 && (await listarChats(db(), false)).length === 300)
  h = null as never
  console.log(mal ? `${mal} FALLAS` : 'TODO OK'); process.exit(mal ? 1 : 0)
}
main().catch(e => { console.error(e); process.exit(1) })
