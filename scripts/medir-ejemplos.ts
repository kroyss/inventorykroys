// Comparación con y sin el filtro de ejemplos de Preguntas (lib/preguntas.ts, filtroEjemplos, 22-12). Toma preguntas ya
// respondidas, arma el contexto de las dos formas y, solo si los ejemplos cambian, pide el borrador con cada uno.
// NO publica ni guarda respuestas; el gasto queda como prueba interna. De otras empresas solo salen las decisiones.
//   npx esbuild scripts/medir-ejemplos.ts --bundle --platform=node --format=cjs --alias:next/server=<stub> --external:pg-native --outfile=<tmp>/m.js
//   docker cp m.js inventory_ecd:/tmp/ && docker exec -e NODE_PATH=/app/node_modules inventory_ecd node /tmp/m.js
import { conEmpresa, dbGlobal } from '@/lib/db'
import { comoPruebaInterna } from '@/lib/ia'
import { armarContexto, datosCompatibilidad, datosPublicacion, pedirBorrador, textoVendedor, type Contexto } from '@/lib/preguntas'
import { motivosDelContexto, motivosRevisar } from '@/lib/iaAutomatica'
import type { Country } from '@/lib/types'

const EMPRESAS = [1, 6, 36, 60]
const MIRAR = Number(process.env.MIRAR ?? 80), TOPE = Number(process.env.TOPE ?? 25)
const firma = (c: Contexto) => JSON.stringify([c.mismoItem.slice(0, 8), c.parecidas.slice(0, 6)].map(xs => xs.map(x => x.p + x.r)))

async function main() {
  for (const id of EMPRESAS) {
    const { rows: [e] } = await dbGlobal().query(`SELECT country FROM empresas WHERE id = $1`, [id])
    await conEmpresa(id, e.country as Country, async db => {
      const { rows } = await db.query(
        `SELECT id::text FROM ml_preguntas WHERE estado = 'ANSWERED' AND respuesta IS NOT NULL ORDER BY fecha DESC LIMIT $1`, [MIRAR])
      let cambiaron = 0, miradas = 0
      for (const q of rows) {
        if (cambiaron >= TOPE) break
        miradas++
        try {
          process.env.IA_EJEMPLOS_FILTRO = '0'
          const antes = await armarContexto(db, Number(q.id), e.country)
          process.env.IA_EJEMPLOS_FILTRO = '1'
          const ahora = await armarContexto(db, Number(q.id), e.country)
          if (firma(antes) === firma(ahora)) continue
          cambiaron++
          const correr = async (c: Contexto) => {
            const b = await pedirBorrador(c, false, undefined, true, true)
            const m = [...motivosRevisar(b, c.item?.status ?? null, c.pregunta.texto, datosPublicacion(c), true, textoVendedor(c), datosCompatibilidad(c)), ...(b.respuesta ? motivosDelContexto(c) : [])]
            return { d: m.length ? 'revisar' : 'sola', m, r: b.respuesta }
          }
          const a = await correr(antes), n = await correr(ahora)
          console.log('CASO ' + JSON.stringify(id === 1
            ? { e: id, id: q.id, p: antes.pregunta.texto, a, n }
            : { e: id, a: a.d, n: n.d }))
        } catch (err) { console.log('ERROR ' + id + ' ' + q.id + ' ' + (err instanceof Error ? err.message : err)) }
      }
      console.log('RESUMEN ' + JSON.stringify({ e: id, miradas, cambiaron }))
    })
  }
}
comoPruebaInterna(main, 'Ejemplos sin respuestas de la IA').then(() => process.exit(0), e => { console.error(e); process.exit(1) })
