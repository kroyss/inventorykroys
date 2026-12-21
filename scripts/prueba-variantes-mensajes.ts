/* eslint-disable @typescript-eslint/no-explicit-any -- script de medición */
// Prueba de «las variantes mandan» en la IA de Mensajes (22-12, caso bolso). Solo la empresa 1. Repite el caso real con la
// descripción VIEJA puesta a mano (la de ML ya se corrigió) y pasa mensajes reales que hablan de color/talla/modelo más un
// grupo de control. NO manda nada ni toca ml_mensajes_ia. Se corre como scripts/prueba-ajustes-ia.ts.
import { conEmpresa } from '@/lib/db'
import { evaluarMensajeV2 } from '@/lib/mensajesIAPrueba'
import { comoPruebaInterna, costoDe } from '@/lib/ia'
import { textoPlano } from '@/lib/mensajesML'

const VIEJA = 'BOLSO TRIANGULAR PARA CUADRO DE BICICLETA. Material: tela tipo Oxford resistente al agua · Medidas: aprox. 20 x 18.5 x 4 cm · Colores disponibles: negro, amarillo/verde.'
const real = globalThis.fetch
globalThis.fetch = (async (u: any, i: any) => /MLV1027288032\/description/.test(String(u?.url ?? u))
  ? new Response(JSON.stringify({ plain_text: VIEJA }), { status: 200, headers: { 'content-type': 'application/json' } }) : real(u, i)) as typeof fetch
const BOLSO = '2000020382610128'

async function main() {
  const casos = await conEmpresa(1, 'VE', async db => (await db.query(
    `WITH b AS (SELECT i.id, i.pack_id::text AS pack, i.conexion_id, i.mensaje_at, i.comprador, i.respuesta AS antes, i.decision AS d, x.ml_user_id,
                       i.comprador ~* '(colou?r|talla|modelo|negr[oa]|blanc[oa]|azul|roj[oa]|verde|amarill|rosad)' AS habla
                FROM ml_mensajes_ia i JOIN ml_conexiones x ON x.id = i.conexion_id
                WHERE i.estado = 'listo' AND i.respuesta IS NOT NULL AND i.creado_at > NOW() - interval '15 days')
     (SELECT *, 'bolso' AS grupo FROM b WHERE pack = $1 AND id IN (7103, 7105, 7110)) UNION ALL
     (SELECT *, 'color' FROM b WHERE habla AND pack <> $1 ORDER BY id DESC LIMIT 14) UNION ALL
     (SELECT *, 'control' FROM b WHERE NOT habla ORDER BY id DESC LIMIT 8)`, [BOLSO])).rows)
  const trabajos = casos.flatMap(c => c.grupo === 'bolso' || c.id === '6986' || Number(c.id) === 6986 ? [c, c, c] : [c])
  let i = 0
  await comoPruebaInterna(() => Promise.all(Array.from({ length: 6 }, async () => {
    while (i < trabajos.length) {
      const c = trabajos[i++]
      try {
        await conEmpresa(1, 'VE', async db => {
          const hasta = new Date(c.mensaje_at).toISOString()
          const { rows: msj } = await db.query(`SELECT texto, propio FROM ml_mensajes WHERE pack_id = $1 AND fecha <= $2::timestamptz + interval '1 second' ORDER BY fecha`, [c.pack, hasta])
          const ult = msj.map(m => m.propio).lastIndexOf(true)
          const ev = await evaluarMensajeV2(db, { conexionId: c.conexion_id, seller: Number(c.ml_user_id), pack: c.pack, country: 'VE', conInventario: true,
            comprador: msj.slice(ult + 1).map(m => textoPlano(m.texto)).join('\n') || c.comprador, persona: [],
            vendedor: msj.filter(m => m.propio).map(m => m.texto).join('\n'), hasta, historico: true, mensajeAt: hasta })
          console.log(JSON.stringify({ grupo: c.grupo, id: c.id, comprador: String(c.comprador).slice(0, 250), antes: [c.d, c.antes], ahora: [ev.motivos.length ? 'revisar' : 'sola', ev.b.respuesta],
            motivos: ev.motivos, contra: ev.b.contradiccion, vars: (/VARIANTES \(disp[^\n]*\n((?:- .*\n?)*)/.exec(ev.b.contexto)?.[1] ?? '').slice(0, 300),
            costo: ev.llamadas.reduce((s, l) => s + costoDe(l.modelo, l.uso), 0) }))
        })
      } catch (e) { console.log(JSON.stringify({ grupo: c.grupo, id: c.id, error: String(e).slice(0, 300) })) }
    }
  })), 'Prueba variantes 22-12')
  await new Promise(r => setTimeout(r, 1500))
  process.exit(0)
}
main().catch(e => { console.error(e); process.exit(1) })
