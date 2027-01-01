// Duplicar publicaciones (29-12, mig 243). SOLO staging, con MercadoLibre simulado (no sale a internet) y una empresa de prueba que se borra.
// npx esbuild scripts/sim-duplicar.ts --bundle --platform=node --external:pg-native --outfile=<tmp>.cjs → dentro del contenedor.
import { conEmpresa, dbGlobal } from '../lib/db'
import { cifrar } from '../lib/ml'
import { procesarItemDuplicar, revisarDuplicar, copiasDeHoy, comprobarDuplicar, SQL_COPIA, SQL_COPIA_PENDIENTE } from '../lib/duplicarML'
import { whereFiltro } from '../lib/publicacionesLista'
if (process.env.APP_ENV !== 'staging') { console.error('Solo en staging'); process.exit(1) }
let mal = 0
const ok = (n: string, c: boolean, x: unknown = '') => { console.log(c ? 'OK ' : 'MAL', n, c ? '' : JSON.stringify(x)); if (!c) mal++ }
const g = dbGlobal()

// ── MercadoLibre de mentira ──
type Resp = [number, unknown]
const items = new Map<string, Record<string, unknown>>(), descs = new Map<string, string>()
const altas: Record<string, unknown>[] = []
let modo: '' | 'rechaza' | 'cae' | 'fotos' | 'nopausa' = '', sig = 900000001, validadas = 0
const ml = (metodo: string, ruta: string, body: Record<string, unknown> | null): Resp => {
  const u = ruta.split('?')[0]
  let m: RegExpExecArray | null
  if (u === '/categories/MLV1/attributes') return [200, [{ id: 'PRODUCT_TYPE', name: 'Tipo de producto', value_type: 'string', values: [{ id: '51', name: 'Bolsa' }] }, { id: 'BRAND', name: 'Marca', value_type: 'string' }]]
  if (metodo === 'POST' && u === '/items/validate') {
    validadas++
    if (modo === 'cae') return [500, {}]
    const as = body!.attributes as { id: string }[]
    if (body!.title === 'Camisa') return [400, { cause: [{ type: 'error', message: 'Título no permitido' }] }]
    return as.some(a => a.id === 'PRODUCT_TYPE') ? (validadas % 2 ? [204, null] : [400, { cause: [{ type: 'warning', message: 'User has not mode me1' }] }]) : [400, { cause: [{ type: 'error', message: 'El campo "PRODUCT_TYPE" es obligatorio' }] }]
  }
  if (metodo === 'POST' && u === '/items') {
    altas.push(body!)
    if (modo === 'cae') return [500, { message: 'internal' }]
    if (modo === 'rechaza') return [400, { message: 'Validation error', cause: [{ type: 'warning', message: 'x' }, { type: 'error', message: 'MATERIALS is a required attribute for channel marketplace' }] }]
    if (modo === 'fotos' && (body!.pictures as { id?: string }[])[0].id) return [400, { message: 'v', cause: [{ type: 'error', code: 'item.pictures.invalid', message: 'picture not found' }] }]
    const id = `MLV${sig++}`
    const it = { ...body, id, status: 'active', permalink: `https://x/${id}`, variations: ((body!.variations ?? []) as object[]).map((v, i) => ({ ...v, id: 7000 + i })),
      available_quantity: body!.available_quantity ?? 1, price: body!.price ?? 1 }
    items.set(id, it); return [201, it]
  }
  if ((m = /^\/items\/(MLV\d+)\/description$/.exec(u))) {
    if (metodo === 'GET') return descs.has(m[1]) ? [200, { plain_text: descs.get(m[1]) }] : [404, { message: 'not found' }]
    descs.set(m[1], String(body!.plain_text)); return [200, {}]
  }
  if (/\/compatibilities$/.test(u)) return [404, {}]
  if ((m = /^\/items\/(MLV\d+)$/.exec(u))) {
    const it = items.get(m[1]); if (!it) return [404, { message: 'no existe' }]
    if (metodo === 'PUT') { if (modo === 'nopausa') return [409, { message: 'conflict' }]; Object.assign(it, body) }
    return [200, it]
  }
  return [404, { message: `sin simular ${metodo} ${u}` }]
}
globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
  const s = String(url)
  if (!s.includes('mercadolibre')) throw new Error(`fuera de la simulación: ${s}`)
  const [st, d] = ml(init?.method ?? 'GET', s.replace(/^https:\/\/[^/]+/, ''), init?.body ? JSON.parse(String(init.body)) : null)
  return new Response(st === 204 ? null : JSON.stringify(d), { status: st, headers: { 'Content-Type': 'application/json' } })
}) as typeof fetch

async function main() {
  const { rows: [o] } = await g.query(`INSERT INTO organizaciones (nombre) VALUES ($1) RETURNING id`, [`ZZ SIM DUP ${Date.now()}`])
  const { rows: [e] } = await g.query(`INSERT INTO empresas (organizacion_id, nombre, country, modulos) VALUES ($1, 'ZZ SIM DUP', 'VE', '{preguntas,inventario}') RETURNING id`, [o.id])
  try {
    await conEmpresa(e.id, 'VE', async db => {
      const cx = async (n: string, u: number) => (await db.query(`INSERT INTO ml_conexiones (ml_user_id, nickname, site_id, access_token_enc, refresh_token_enc, expira_en)
        VALUES ($1, $2, 'MLV', $3, $3, NOW() + INTERVAL '5 hours') RETURNING id`, [u, n, cifrar('sim')])).rows[0].id as number
      const A = await cx('ZZ_A', 990000001), B = await cx('ZZ_B', 990000002)
      const prod = async (c: string) => (await db.query(`INSERT INTO products (code, name) VALUES ($1, $1) RETURNING id`, [c])).rows[0].id as number
      const [p1, p2, p3] = [await prod('S1'), await prod('S2'), await prod('S3')]
      const cat = (id: string, con: number, t: string, sku: string | null = null) => db.query(`INSERT INTO ml_catalogo (item_id, conexion_id, titulo, precio, moneda, disponible, estado, sku) VALUES ($1,$2,$3,10,'USD',5,'active',$4)`, [id, con, t, sku])
      const vin = (p: number, code: string, u = 1, kit = false) => db.query(`INSERT INTO product_ml_codes (product_id, ml_account, ml_code, unidades, kit) VALUES ($1,'ZZ_A',$2,$3,$4)`, [p, code, u, kit])
      const base = { category_id: 'MLV1', currency_id: 'USD', buying_mode: 'buy_it_now', listing_type_id: 'gold_special', condition: 'new', status: 'active',
        pictures: [{ id: 'F1', secure_url: 'https://http2.mlstatic.com/D_F1-O.jpg' }], attributes: [{ id: 'BRAND', name: 'Marca', value_id: '9', value_name: 'Acme' }, { id: 'MATERIALS', name: 'Materiales', value_id: '-1' }] }
      items.set('MLV800000001', { ...base, id: 'MLV800000001', title: 'Taladro', price: 8, original_price: 10, available_quantity: 5 })
      items.set('MLV800000002', { ...base, id: 'MLV800000002', title: 'Camisa', price: 10, variations: [
        { id: 11, price: 10, available_quantity: 3, picture_ids: ['F1'], attribute_combinations: [{ id: 'COLOR', name: 'Color', value_name: 'Rojo' }] },
        { id: 12, price: 10, available_quantity: 0, picture_ids: ['F1'], attribute_combinations: [{ id: 'COLOR', name: 'Color', value_name: 'Azul' }] }] })
      for (const n of [3, 4, 5, 6, 7]) items.set(`MLV80000000${n}`, { ...base, id: `MLV80000000${n}`, title: `Otra ${n}`, price: 10, available_quantity: n === 4 ? 0 : 5, catalog_listing: n === 7 })
      descs.set('MLV800000001', 'Texto de la original')
      await cat('MLV800000001', A, 'Taladro'); await cat('MLV800000002', A, 'Camisa'); for (const n of [3, 4, 5, 6, 7]) await cat(`MLV80000000${n}`, A, `Otra ${n}`, n === 5 ? 'SKU5' : null)
      await cat('MLV800000008', A, 'Taladro'); await cat('MLV810000001', B, 'OTRA  3'); await cat('MLV810000002', B, 'Distinta', 'sku5'); await cat('MLV810000003', B, 'Vinculada')
      await vin(p1, '800000001', 2); await vin(p2, '800000002:11'); await vin(p3, '800000002:12'); await vin(p3, '800000002'); 
      const pX = await prod('SX'); await vin(pX, '800000006'); await vin(pX, '810000003')

      const rev = await revisarDuplicar(db, { id: B, nickname: 'ZZ_B' }, [1, 2, 3, 5, 6, 8].map(n => `MLV80000000${n}`).concat('MLV810000001'))
      const av = (id: string) => rev.find(r => r.item_id === id)?.aviso
      ok('nueva sin aviso', av('MLV800000002') === null, av('MLV800000002'))
      ok('mismo título allá', av('MLV800000003')?.tipo === 'esta' && /título/.test(av('MLV800000003')!.texto), av('MLV800000003'))
      ok('mismo SKU allá', /SKU/.test(av('MLV800000005')?.texto ?? ''), av('MLV800000005'))
      ok('mismo producto allá', /producto/.test(av('MLV800000006')?.texto ?? ''), av('MLV800000006'))
      ok('repetida en la lista', [av('MLV800000001'), av('MLV800000008')].filter(a => a?.tipo === 'repetida').length === 1)
      ok('es de esa cuenta', av('MLV810000001')?.tipo === 'bloqueada')
      const w = whereFiltro({ faltaEn: B })
      const falta = (await db.query(`SELECT m.item_id ${w.sql} ORDER BY 1`, w.args)).rows.map(r => r.item_id.slice(-1)).join('')
      ok('filtro «Que faltan»', falta === '12478', falta)

      const par = { destino: B, cuenta: 'ZZ_B', pct: 10, stock: { modo: 'fijo', n: 1 } }
      const { rows: [l] } = await db.query(`INSERT INTO ml_pub_lotes (tipo, titulo, parametros, total) VALUES ('duplicar', 'sim', $1, 9) RETURNING id::int`, [JSON.stringify(par)])
      const correr = async (id: string, datos: Record<string, unknown> = {}) => {
        await db.query(`INSERT INTO ml_pub_lote_items (lote_id, item_id, datos, conexion_id) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`, [l.id, id, JSON.stringify(datos), B])
        return procesarItemDuplicar(db, { tipo: 'duplicar', parametros: par, user_id: null }, { lote_id: l.id, item_id: id, datos, intentos: 0 })
      }
      const cods = async (nuevo: string) => (await db.query(`SELECT product_id, ml_code, unidades, ml_account, pausa_mano_at IS NOT NULL AS mano FROM product_ml_codes WHERE split_part(ml_code, ':', 1) = $1 ORDER BY ml_code`, [nuevo.slice(3)])).rows
      const r1 = await correr('MLV800000001', { titulo: 'Taladro pro' }), n1 = r1.resultado?.nuevo as string
      ok('se crea y queda pausada', r1.estado === 'ok' && items.get(n1)?.status === 'paused', r1)
      ok('título nuevo, precio de lista +10 %, 1 unidad', altas[0].title === 'Taladro pro' && altas[0].price === 11 && altas[0].available_quantity === 1, altas[0])
      ok('avisa que no lleva la promoción', /promoción/.test(r1.mensaje ?? ''), r1.mensaje)
      ok('característica con id y nombre', JSON.stringify((altas[0].attributes as object[])[0]) === '{"id":"BRAND","value_id":"9","value_name":"Acme"}', altas[0].attributes)
      ok('descripción copiada', descs.get(n1) === 'Texto de la original')
      const c1 = await cods(n1); ok('vínculo «trae 2 u.» y pausada a mano', c1.length === 1 && c1[0].product_id === p1 && c1[0].unidades === 2 && c1[0].mano && c1[0].ml_account === 'ZZ_B', c1)
      ok('entra al catálogo', (await db.query(`SELECT estado FROM ml_catalogo WHERE item_id = $1 AND conexion_id = $2`, [n1, B])).rows[0]?.estado === 'paused')
      const antes = altas.length; await correr('MLV800000001'); ok('repetir la misma tarea no crea otra', altas.length === antes)
      const av1 = (await revisarDuplicar(db, { id: B, nickname: 'ZZ_B' }, ['MLV800000001']))[0].aviso
      ok('ahora dice «ya la duplicaste»', /duplicaste/.test(av1?.texto ?? ''), av1)
      const r2 = await correr('MLV800000002'), v2 = altas.at(-1)!.variations as { available_quantity: number; price: number }[]
      ok('variantes: la agotada sigue en 0', v2[0].available_quantity === 1 && v2[1].available_quantity === 0 && v2[0].price === 11, v2)
      const c2 = await cods(r2.resultado!.nuevo as string); ok('cada variante a su producto (sin el vínculo viejo)', c2.map(c => `${c.product_id}:${c.ml_code.split(':')[1]}`).join() === `${p2}:7000,${p3}:7001`, c2)
      const r4 = await correr('MLV800000004'); ok('original sin stock: 1 y avisa', r4.estado === 'ok' && altas.at(-1)!.available_quantity === 1 && /no tiene stock/.test(r4.mensaje ?? ''), r4)
      modo = 'rechaza'; const r3 = await correr('MLV800000003'); ok('rechazo en claro', r3.estado === 'error' && /Materiales/.test(r3.mensaje ?? ''), r3)
      modo = 'fotos'; const r3b = await correr('MLV800000003'); ok('tras un rechazo se puede repetir; fotos por dirección', r3b.estado === 'ok' && /-F\.jpg$/.test((altas.at(-1)!.pictures as { source: string }[])[0].source), [r3b, altas.at(-1)!.pictures])
      modo = 'cae'; let k = altas.length; const r5 = await correr('MLV800000005'); ok('si ML se cae, un solo intento y avisa', altas.length === k + 1 && r5.estado === 'error' && /búscala/.test(r5.mensaje ?? ''), [altas.length - k, r5])
      modo = ''; k = altas.length; const r5b = await correr('MLV800000005'); ok('y al retomar NO crea otra', altas.length === k && r5b.estado === 'error', r5b)
      modo = 'nopausa'; const r6 = await correr('MLV800000006'); ok('si no se pudo pausar, lo dice', r6.resultado?.pausada === false && /ACTIVA/.test(r6.mensaje ?? ''), r6)
      modo = ''; const r7 = await correr('MLV800000007'); ok('las de catálogo se saltan', r7.estado === 'saltada', r7)
      ok('tope diario cuenta', await copiasDeHoy(db, B) === 7, await copiasDeHoy(db, B))
      // 01-01: lo que ML exige y a la original le falta
      items.set('MLV800000009', { ...base, id: 'MLV800000009', title: 'Con tipo', price: 10, available_quantity: 5, attributes: [...base.attributes, { id: 'PRODUCT_TYPE', value_name: 'Bolsa' }] })
      await cat('MLV800000009', A, 'Con tipo')
      k = altas.length; const cp = await comprobarDuplicar(db, B, ['MLV800000001', 'MLV800000002', 'MLV800000007', 'MLV800000009', 'MLV810000001'])
      const de = (n: number) => cp.find(x => x.item_id === `MLV80000000${n}`)
      ok('comprobar no crea nada y no toca las del destino', altas.length === k && validadas === 3 && cp.length === 4, [validadas, cp])
      ok('falta con nombre y opciones', de(1)?.faltan[0]?.nombre === 'Tipo de producto' && de(1)?.faltan[0]?.valores[0]?.nombre === 'Bolsa' && !de(1)?.motivo, de(1))
      ok('la completa pasa limpia', de(9)?.faltan.length === 0 && !de(9)?.motivo && !de(9)?.sinRespuesta, de(9))
      ok('otro motivo se dice', /Título no permitido/.test(de(2)?.motivo ?? '') && /catálogo/.test(de(7)?.motivo ?? ''), [de(2), de(7)])
      const dos9 = [0, 1].map(() => comprobarDuplicar(db, B, ['MLV800000009'])); ok('solo advertencias = aceptada', (await Promise.all(dos9)).every(x => !x[0].sinRespuesta && !x[0].motivo))
      modo = 'cae'; ok('si ML no responde, no se inventa nada', (await comprobarDuplicar(db, B, ['MLV800000001']))[0].sinRespuesta === true); modo = ''
      // 01-01 (mig 245): copias por activar
      const pend = async () => (await db.query(`SELECT COUNT(*)::int n FROM ml_catalogo m WHERE m.item_id = $1 AND ${SQL_COPIA_PENDIENTE}`, [n1])).rows[0].n
      const dato = (await db.query(`SELECT ${SQL_COPIA} AS c FROM ml_catalogo m WHERE m.item_id = $1`, [n1])).rows[0].c
      ok('recién duplicada: pendiente, con su original', await pend() === 1 && dato?.origen === 'MLV800000001' && dato?.cuenta === 'ZZ_A', dato)
      const est = (x: string) => db.query(`UPDATE ml_catalogo SET estado = $2 WHERE item_id = $1`, [n1, x])
      await est('active'); await est('paused'); ok('lectura vieja de ML mientras nace: sigue pendiente', await pend() === 1)
      await db.query(`UPDATE ml_publicaciones_copias SET creado_at = NOW() - INTERVAL '5 minutes' WHERE nuevo_item = $1`, [n1])
      await est('active'); ok('activada: deja de estar', await pend() === 0); await est('paused'); ok('pausada después: no vuelve', await pend() === 0)
      const r9 = await correr('MLV800000008', {}); ok('(sin original en ML: error claro)', r9.estado === 'error', r9)
      items.set('MLV800000008', { ...base, id: 'MLV800000008', title: 'Falta tipo', price: 10, available_quantity: 5 })
      const r8 = await correr('MLV800000008', { atributos: [{ id: 'PRODUCT_TYPE', value_id: '51', value_name: 'Bolsa' }, { id: 'MATERIALS', value_name: 'Tela' }] }), at = altas.at(-1)!.attributes as { id: string }[]
      ok('el dato elegido va en la copia, sin repetir, y la original no cambia', r8.estado === 'ok' && at.filter(a => a.id === 'PRODUCT_TYPE').length === 1 && at.filter(a => a.id === 'MATERIALS').length === 1
        && !(items.get('MLV800000008')!.attributes as { id: string }[]).some(a => a.id === 'PRODUCT_TYPE'), [r8, at])
    })
  } finally {
    await conEmpresa(e.id, 'VE', async db => {
      for (const t of ['ml_publicaciones_copias', 'ml_pub_lotes', 'product_ml_codes', 'ml_conexiones', 'inventory', 'product_pricing', 'products', 'app_settings', 'uso_acciones']) await db.query(`DELETE FROM ${t}`).catch(x => console.log('limpiar', t, x.message))
    })
    // La app no puede borrar empresas: DELETE FROM empresas/organizaciones WHERE nombre LIKE 'ZZ SIM DUP%' como postgres.
  }
  console.log(mal ? `${mal} MAL` : 'TODO OK'); process.exit(mal ? 1 : 0)
}
main().catch(x => { console.error(x); process.exit(1) })
