// Prueba de los avisos de Redes (22-12): Meta y la base simuladas, sin red. npx tsx scripts/sim-redes-avisos.ts
import { randomBytes } from 'crypto'
import type { Pool } from 'pg'
process.env.ML_TOKEN_KEY = randomBytes(32).toString('base64')
process.env.META_WA_EN_REVISION = '1'
let fallos = 0, llamadas = 0
const ok = (n: string, c: boolean) => { console.log(c ? 'OK ' : 'MAL', n); if (!c) fallos++ }
async function main() {
  const { cifrar } = await import('../lib/ml')
  const { estadoMeta, igCerrado } = await import('../lib/metaMensajes')
  globalThis.fetch = (async (u: URL | string) => {
    llamadas++
    const s = String(u)
    if (s.includes('/lenta/')) await new Promise(r => setTimeout(r, 400))
    if (s.includes('/cerrada/')) return Response.json({ error: { message: 'apagado', code: 200, error_subcode: 2534041 } }, { status: 403 })
    if (s.includes('/vencida/')) return Response.json({ error: { message: 'token', code: 190 } }, { status: 400 })
    return Response.json({ data: [] })
  }) as typeof fetch
  const base = (demo: boolean, ids: string[]) => ({ query: async (q: string) => ({ rows:
    q.includes('modo_demo') ? (demo ? [{ value: '1' }] : [])
    : q.includes('FROM meta_paginas') ? ids.map(id => ({ page_id: id, page_nombre: id, ig_usuario: id === 'sinig' ? null : id, ultimo_evento_at: null, page_token: cifrar('secreto-' + id) }))
    : [] }) }) as unknown as Pool
  const e = await estadoMeta(base(false, ['abierta', 'cerrada', 'vencida', 'sinig']))
  ok('solo avisa la que tiene el acceso apagado', e.paginas.map(p => p.ig_cerrado).join() === 'false,true,false,false')
  ok('avisa que está en revisión', e.enRevision)
  ok('no consulta páginas sin Instagram', llamadas === 3)
  ok('el token no sale del servidor', !/token|v1:|secreto/.test(JSON.stringify(e)))
  await estadoMeta(base(false, ['abierta', 'cerrada']))
  ok('no repite la consulta en cada refresco', llamadas === 3)
  const d = await estadoMeta(base(true, ['cerrada']))
  ok('la Demo no muestra avisos', !d.enRevision && !d.paginas[0].ig_cerrado)
  const t = Date.now(); await igCerrado('lenta', cifrar('x'), 50)
  ok('Meta lenta no frena la pantalla', Date.now() - t < 300)
  process.env.META_WA_EN_REVISION = ''
  ok('aprobada la app, se va la nota', !(await estadoMeta(base(false, []))).enRevision)
  console.log(fallos ? `${fallos} FALLAS` : 'TODO OK')
  process.exit(fallos ? 1 : 0)
}
main()
