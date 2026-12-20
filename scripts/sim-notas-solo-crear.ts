// Simulación de notas en cuentas donde MercadoLibre solo deja CREAR (20-12, mig 230), con una base y un ML falsos.
// El ML «segmentado» responde como respondió el real a SHOPIT_VE: PUT/DELETE por la orden 404, por el pack 403
// «Segmented sales notes API authorization denied». El «normal» deja editar y borrar.
// Uso: npx tsx scripts/sim-notas-solo-crear.ts
process.env.ML_TOKEN_KEY = Buffer.alloc(32, 7).toString('base64')
import { borrarNota, editarNota, leerNotas, probarNotasSoloCrear, sincronizarNotaDeVenta } from '@/lib/notasML'
import { cifrar } from '@/lib/ml'

type Nota = { id: string; note: string; date_created: string }
let fallos = 0
const ok = (cond: boolean, msg: string) => { console.log(`${cond ? 'OK   ' : 'FALLA'} ${msg}`); if (!cond) fallos++ }

function escenario(segmentada: boolean) {
  const notas: Record<string, Nota[]> = { '200': [{ id: 'a1', note: 'texto original', date_created: '2026-12-20T10:00:00Z' }] }
  let n = 0, seg = segmentada
  const cuenta = { notas_solo_crear_at: null as string | null, notas_probado_at: null as string | null }
  const ocultas: { venta: string; nota_id: string; motivo: string }[] = []
  const tok = cifrar('token')
  const db = {
    query: async (sql: string, p: unknown[] = []) => {
      if (/SELECT access_token_enc/.test(sql)) return { rows: [{ access_token_enc: tok, expira_en: new Date(Date.now() + 3600e3), estado: 'activa' }], rowCount: 1 }
      if (/SELECT nota_id FROM ml_notas_ocultas/.test(sql)) return { rows: ocultas.filter(o => o.venta === p[1]).map(o => ({ nota_id: o.nota_id })), rowCount: 0 }
      if (/notas_solo_crear_at IS NOT NULL AS sc/.test(sql)) return { rows: [{ sc: !!cuenta.notas_solo_crear_at }], rowCount: 1 }
      if (/SET notas_solo_crear_at = NOW\(\)/.test(sql)) { if (cuenta.notas_solo_crear_at) return { rows: [], rowCount: 0 }; cuenta.notas_solo_crear_at = 'ya'; return { rows: [], rowCount: 1 } }
      if (/INSERT INTO ml_notas_ocultas/.test(sql)) { ocultas.push({ venta: String(p[1]), nota_id: String(p[2]), motivo: String(p[3]) }); return { rows: [], rowCount: 1 } }
      if (/FROM ml_conexiones\s+WHERE estado = 'activa' AND notas_solo_crear_at/.test(sql)) return { rows: cuenta.notas_solo_crear_at ? [{ id: 1, nickname: 'PRUEBA' }] : [], rowCount: 0 }
      if (/SET notas_probado_at = NOW\(\) WHERE/.test(sql)) { cuenta.notas_probado_at = 'hoy'; return { rows: [], rowCount: 1 } }
      if (/SELECT venta FROM ml_notas_ocultas/.test(sql)) return { rows: ocultas.length ? [{ venta: ocultas[ocultas.length - 1].venta }] : [], rowCount: 0 }
      if (/SET notas_solo_crear_at = NULL/.test(sql)) { cuenta.notas_solo_crear_at = null; return { rows: [], rowCount: 1 } }
      return { rows: [], rowCount: 0 }   // copias (ml_conversaciones, sales)
    },
  }
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    const u = new URL(url); const m = u.pathname.match(/^\/(orders|packs)\/(\d+)\/notes(?:\/(\w+))?$/)
    const res = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
    if (!m) return res(404, { message: 'no' })
    const [, tipo, venta, id] = m; const lista = (notas[venta] ??= []); const metodo = init?.method ?? 'GET'
    if (metodo === 'GET') return res(200, [{ [tipo === 'orders' ? 'order_id' : 'pack_id']: Number(venta), results: lista }])
    if (metodo === 'POST') { const nota = { id: `n${++n}`, note: JSON.parse(String(init!.body)).note, date_created: `2026-12-20T11:0${n}:00Z` }; lista.push(nota); return res(201, { note: nota }) }
    if (seg) return tipo === 'orders' ? res(404, { code: 'not_found', message: url }) : res(403, { code: 'forbidden', message: 'Segmented sales notes API authorization denied' })
    const i = lista.findIndex(x => x.id === id); if (i < 0) return res(404, { code: 'not_found', message: url })
    if (metodo === 'PUT') { lista[i].note = JSON.parse(String(init!.body)).note; return res(200, lista[i]) }
    lista.splice(i, 1); return res(200, {})
  }) as typeof fetch
  return { db: db as never, notas, cuenta, ocultas, arreglarML: () => { seg = false } }
}

async function main() {
  console.log('— Cuenta normal (ML deja editar y borrar) —')
  {
    const s = escenario(false)
    ok(await editarNota(s.db, 1, '200', { id: 'a1', fuente: 'orden' }, 'texto corregido') === 'editada', 'editar → editada en el lugar')
    ok(s.notas['200'].length === 1 && s.notas['200'][0].note === 'texto corregido', 'en ML queda 1 nota, corregida')
    ok(!s.cuenta.notas_solo_crear_at && !s.ocultas.length, 'no marca la cuenta ni oculta nada')
    ok(await borrarNota(s.db, 1, '200', { id: 'a1', fuente: 'orden' }) === 'borrada', 'borrar → borrada en ML')
  }
  console.log('— Cuenta segmentada (como SHOPIT_VE) —')
  {
    const s = escenario(true)
    ok(await editarNota(s.db, 1, '200', { id: 'a1', fuente: 'orden' }, 'texto corregido') === 'reemplazada', 'editar → reemplazada (nota nueva)')
    ok(!!s.cuenta.notas_solo_crear_at, 'la cuenta queda marcada sola')
    const v1 = (await leerNotas(s.db, 1, '200')).notas
    ok(v1.length === 1 && v1[0].texto === 'texto corregido', 'el sistema ve solo la última («texto corregido»)')
    ok(s.notas['200'].length === 2, 'en ML quedan las dos (no se pueden borrar)')
    ok(await editarNota(s.db, 1, '200', { id: v1[0].id, fuente: 'orden' }, 'otra vez') === 'reemplazada', '2ª edición: va directo a nota nueva')
    const v2 = (await leerNotas(s.db, 1, '200')).notas
    ok(v2.length === 1 && v2[0].texto === 'otra vez', 'sigue viéndose solo la última')
    ok(await borrarNota(s.db, 1, '200', { id: v2[0].id, fuente: 'orden' }) === 'oculta', 'borrar → oculta en el sistema')
    ok((await leerNotas(s.db, 1, '200')).notas.length === 0, 'el sistema ya no muestra notas en esa venta')
    // Ventas / Despachos: una sola nota con el texto nuevo.
    await sincronizarNotaDeVenta(s.db, '200', 'desde despachos', 1)
    const v3 = (await leerNotas(s.db, 1, '200')).notas
    ok(v3.length === 1 && v3[0].texto === 'desde despachos', 'Despachos/Ventas: queda una sola nota visible')
    await sincronizarNotaDeVenta(s.db, '200', 'despachos 2', 1)
    const v4 = (await leerNotas(s.db, 1, '200')).notas
    ok(v4.length === 1 && v4[0].texto === 'despachos 2', 'Despachos/Ventas al cambiarla: sigue una sola visible')
    console.log('— Prueba diaria —')
    await probarNotasSoloCrear(s.db)
    ok(!!s.cuenta.notas_solo_crear_at, 'ML sigue igual → la marca se mantiene')
    s.arreglarML()
    await probarNotasSoloCrear(s.db)
    ok(!s.cuenta.notas_solo_crear_at, 'ML lo arregló → la marca se quita sola')
    ok((await leerNotas(s.db, 1, '200')).notas.length === 1, 'lo ya ocultado sigue oculto (se ve solo la última)')
    ok(await editarNota(s.db, 1, '200', { id: v4[0].id, fuente: 'orden' }, 'normal de nuevo') === 'editada', 'después edita normal')
  }
  console.log(fallos ? `\n${fallos} FALLA(S)` : '\nTodo OK')
  process.exit(fallos ? 1 : 0)
}
main()
