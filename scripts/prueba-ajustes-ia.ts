/* eslint-disable @typescript-eslint/no-explicit-any -- script de medición: filas sueltas de la base */
// Prueba de los ajustes de la IA (22-12, el dueño: «400 casos de todos los clientes, una buena base de decisión»).
// Mensajes: corre la v2 (verificador + corrector, lo que hoy usa solo la propietaria) CON los ajustes de lib/iaAjustes.ts
// sobre mensajes reales de todas las empresas, con la conversación solo hasta ese momento (historico). Preguntas: vuelve a
// pasar por la IA las frenadas por el verificador (y un grupo de control de las que salieron solas) con los ajustes.
// NO manda ni publica nada, no toca ml_mensajes_ia ni ml_preguntas; el gasto queda como prueba interna (no son créditos).
// Se compara con lo que decidió la IA en su momento, sin contar horario ni tope (son elección de cada cliente).
//   npx esbuild scripts/prueba-ajustes-ia.ts --bundle --platform=node --format=cjs --external:next --external:pg-native --outfile=<tmp>/prueba.js
//   docker cp prueba.js inventory_ecd:/tmp/ && docker exec -e IA_AJUSTES_2212=1 -e NODE_PATH=/app/node_modules inventory_ecd node /tmp/prueba.js > salida.jsonl
import { conEmpresa, dbGlobal } from '@/lib/db'
import { evaluarMensajeV2 } from '@/lib/mensajesIAPrueba'
import { comoPruebaInterna, costoDe } from '@/lib/ia'
import { leerMiIA, MI_IA_KEY } from '@/lib/miIA'
import { textoPlano } from '@/lib/mensajesML'
import { ventasDesdeML } from '@/lib/modulos'
import { armarContexto, datosCompatibilidad, datosPublicacion, pedirBorrador, textoVendedor } from '@/lib/preguntas'
import { corregirPregunta, motivosDelContexto, motivosRevisar } from '@/lib/iaAutomatica'
import { AJUSTES_2212 } from '@/lib/iaAjustes'
import type { Country } from '@/lib/types'

const PARALELO = 4
// Mensajes por empresa (todas las que tienen la IA de Mensajes con uso en 30 días): ~60 % frenadas, ~40 % salieron solas.
const CUPO_MSJ: Record<number, number> = process.env.SOLO_PAGOS
  // 2ª prueba (22-12): avisos de pago o de formulario, donde entra el DÍA DE DESPACHO calculado.
  ? { 1: 45, 27: 30, 60: 25, 6: 25, 8: 10, 77: 6, 36: 5, 79: 2, 81: 2 }
  : { 1: 70, 27: 60, 60: 40, 6: 40, 8: 25, 77: 20, 36: 12, 79: 8, 81: 8 }
const PAGOS = `(i.comprador ~* '(pag[oué]|transfer|comprobante|captur|formulario|llen[eé]|listo|deposit)')`
// PREG_HORAS=48: prueba limpia de Preguntas (las de las últimas N horas, con la publicación casi igual que entonces).
const PREG_HORAS = Number(process.env.PREG_HORAS ?? 0)
const N_PREG_FRENADAS = PREG_HORAS ? 70 : 95, N_PREG_CONTROL = PREG_HORAS ? 30 : 30
const CONFIG = /^(Tope por comprador|Fuera del horario)/

async function main() {
  if (!AJUSTES_2212) throw new Error('Los ajustes están apagados (IA_AJUSTES_2212=0)')
  const SIN_MSJ = !!process.env.SIN_MENSAJES, SIN_PREG = !!process.env.SIN_PREGUNTAS
  const { rows: empresas } = await dbGlobal().query(`SELECT id, country, modulos FROM empresas`)
  const emp = new Map(empresas.map(e => [Number(e.id), e as { id: number; country: Country; modulos: string[] }]))

  // ── Mensajes ──
  const casosMsj: Record<string, any>[] = []
  for (const [id, n] of Object.entries(SIN_MSJ ? {} : CUPO_MSJ)) {
    const e = emp.get(Number(id))!
    const filas = await conEmpresa(e.id, e.country, async db => (await db.query(
      `(SELECT i.id::text, i.pack_id::text AS pack, i.conexion_id, i.mensaje_at, i.respuesta AS antes, i.decision AS decision_antes, i.motivos AS motivos_antes, x.ml_user_id
        FROM ml_mensajes_ia i JOIN ml_conexiones x ON x.id = i.conexion_id
        WHERE i.creado_at > NOW() - interval '30 days' AND i.estado = 'listo' AND i.decision = 'revisar' AND (${process.env.SOLO_PAGOS ? PAGOS : 'TRUE'})
          AND EXISTS (SELECT 1 FROM unnest(i.motivos) m WHERE m !~ '^(Tope por comprador|Fuera del horario)')
        ORDER BY random() LIMIT $1)
       UNION ALL
       (SELECT i.id::text, i.pack_id::text, i.conexion_id, i.mensaje_at, i.respuesta, i.decision, i.motivos, x.ml_user_id
        FROM ml_mensajes_ia i JOIN ml_conexiones x ON x.id = i.conexion_id
        WHERE i.creado_at > NOW() - interval '30 days' AND i.estado = 'listo' AND i.decision = 'sola' AND (${process.env.SOLO_PAGOS ? PAGOS : 'TRUE'})
        ORDER BY random() LIMIT $2)`, [Math.round(n * 0.6), n - Math.round(n * 0.6)])).rows)
    for (const f of filas) casosMsj.push({ ...f, empresa: e.id })
  }
  // ── Preguntas ──
  const casosPreg: Record<string, any>[] = []
  for (const e of SIN_PREG ? [] : empresas) {
    const r = await conEmpresa(Number(e.id), e.country, async db => (await db.query(
      `SELECT id::text, empresa_id, ia_auto->>'decision' AS decision_antes, ia_auto->'motivos' AS motivos_antes, ia_auto->>'respuesta' AS antes,
              texto, respuesta AS equipo, CASE WHEN ia_auto->>'decision' = 'sola' THEN 'control' ELSE 'frenada' END AS grupo
       FROM ml_preguntas WHERE fecha > NOW() - make_interval(hours => $1) AND ia_auto->>'modo' = 'real' AND estado = 'ANSWERED'
         AND ((ia_auto->>'decision' <> 'sola' AND NOT (ia_auto->>'motivos' ~ '(Fuera del horario|Tope por comprador)') AND ($2 OR (ia_auto->>'verificacion' IS NOT NULL AND ia_auto->>'verificacion' <> 'ok')))
              OR ia_auto->>'decision' = 'sola')`, [PREG_HORAS || 720, PREG_HORAS > 0])).rows).catch(() => [])
    casosPreg.push(...r)
  }
  const mezclar = <T,>(a: T[]) => a.map(x => [Math.random(), x] as const).sort((p, q) => p[0] - q[0]).map(x => x[1])
  const preg = [...mezclar(casosPreg.filter(c => c.grupo === 'frenada')).slice(0, N_PREG_FRENADAS), ...mezclar(casosPreg.filter(c => c.grupo === 'control')).slice(0, N_PREG_CONTROL)]
  console.error(`mensajes: ${casosMsj.length} · preguntas: ${preg.length}`)

  const miIA = new Map<number, ReturnType<typeof leerMiIA>>()
  for (const id of new Set([...casosMsj.map(c => c.empresa), ...preg.map(c => Number(c.empresa_id))])) {
    const e = emp.get(id)!
    miIA.set(id, await conEmpresa(id, e.country, async db => leerMiIA((await db.query(`SELECT value FROM app_settings WHERE key = $1`, [MI_IA_KEY])).rows[0]?.value)))
  }
  const sinConfig = (m: string[] | null) => (m ?? []).filter(x => !CONFIG.test(x))

  const unoMsj = async (c: Record<string, any>) => {
    const e = emp.get(c.empresa)!, mi = miIA.get(c.empresa)
    const hasta = new Date(c.mensaje_at).toISOString()
    const r = await conEmpresa(e.id, e.country, async db => {
      const { rows: msgs } = await db.query(
        `SELECT propio, texto FROM ml_mensajes WHERE pack_id = $1 AND fecha <= $2::timestamptz + interval '1 second' ORDER BY fecha DESC LIMIT 10`, [c.pack, hasta])
      const corte = msgs.findIndex(m => m.propio)
      const comprador = (corte < 0 ? msgs : msgs.slice(0, corte)).reverse().map(m => String(m.texto)).join('\n').slice(0, 1000)
      const vendedor = msgs.filter(m => m.propio).map(m => String(m.texto)).join('\n')
      const { rows: eq } = await db.query(
        `SELECT texto FROM ml_mensajes WHERE pack_id = $1 AND propio AND fecha > $2::timestamptz ORDER BY fecha LIMIT 2`, [c.pack, hasta])
      const ev = await evaluarMensajeV2(db as never, { conexionId: c.conexion_id, seller: Number(c.ml_user_id), pack: c.pack, country: e.country,
        conInventario: !ventasDesdeML(e), comprador, persona: mi?.persona ?? [], vendedor, hasta, historico: true, mensajeAt: hasta, tono: mi?.tono })
      const decision = !ev.b.respuesta && ev.b.confianza === 'alta' && !ev.motivos.length ? 'nada' : ev.motivos.length ? 'revisar' : 'sola'
      const antesSin = sinConfig(c.motivos_antes)
      return {
        tipo: 'mensaje', empresa: e.id, id: c.id, pack: c.pack, fecha: hasta, comprador: textoPlano(comprador).slice(0, 500),
        decision_antes: c.decision_antes === 'revisar' && !antesSin.length ? 'sola' : c.decision_antes, motivos_antes: antesSin, antes: c.antes,
        decision, motivos: ev.motivos, ahora: ev.b.respuesta, conf: ev.b.confianza, verif: ev.verificacion, corregida: ev.corregida,
        equipo: eq.map(x => textoPlano(String(x.texto))).join(' / ').slice(0, 500),
        costo: ev.llamadas.reduce((s, l) => s + costoDe(l.modelo, l.uso), 0),
      }
    })
    return r
  }
  const unoPreg = async (c: Record<string, any>) => {
    const e = emp.get(Number(c.empresa_id))!
    return conEmpresa(e.id, e.country, async db => {
      const ctx = await armarContexto(db as never, Number(c.id), e.country)
      let b: Awaited<ReturnType<typeof pedirBorrador>> = await pedirBorrador(ctx, false, undefined, true, true)
      let motivos = [...motivosRevisar(b, ctx.item?.status ?? null, ctx.pregunta.texto, datosPublicacion(ctx), true, textoVendedor(ctx), datosCompatibilidad(ctx)),
        ...(b.respuesta ? motivosDelContexto(ctx) : [])]
      let llamadas = [...b.llamadas]
      const k = await corregirPregunta(ctx, b, motivos, ctx.item?.status ?? null)
      if (k) { llamadas = [...llamadas, ...k.llamadas]; if (!k.motivos.length) { b = { ...b, ...k.b }; motivos = [] } }
      const antesSin = sinConfig(c.motivos_antes)
      return {
        tipo: 'pregunta', empresa: e.id, id: c.id, grupo: c.grupo, pregunta: String(c.texto).slice(0, 400),
        decision_antes: c.decision_antes === 'revisar' && !antesSin.length ? 'sola' : c.decision_antes, motivos_antes: antesSin, antes: c.antes,
        decision: motivos.length ? 'revisar' : 'sola', motivos, ahora: b.respuesta, conf: b.confianza, verif: b.verificacion,
        equipo: String(c.equipo ?? '').slice(0, 500), costo: llamadas.reduce((s, l) => s + costoDe(l.modelo, l.uso), 0),
      }
    })
  }

  const trabajos: (() => Promise<unknown>)[] = [...casosMsj.map(c => () => unoMsj(c)), ...preg.map(c => () => unoPreg(c))]
  let i = 0, hechos = 0
  await comoPruebaInterna(async () => {
    await Promise.all(Array.from({ length: PARALELO }, async () => {
      while (i < trabajos.length) {
        const t = trabajos[i++]
        try { process.stdout.write(JSON.stringify(await t()) + '\n') }
        catch (err) { process.stdout.write(JSON.stringify({ error: String(err).slice(0, 300) }) + '\n') }
        if (++hechos % 25 === 0) console.error(`${hechos}/${trabajos.length}`)
      }
    }))
  }, 'Prueba ajustes IA 22-12')
  await new Promise(r => setTimeout(r, 3000))   // deja terminar los registros de gasto
  console.error('listo')
  process.exit(0)
}
main().catch(e => { console.error(e); process.exit(1) })
