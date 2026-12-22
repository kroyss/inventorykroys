// Aviso al dueño (22-12-2026): la IA de los CLIENTES pasó del 20 % de lo que nos queda en el mes. «Lo que nos queda» = lo que
// pagan los planes vigentes por mes, menos la pérdida del cambio (se cobra a BCV y la IA se paga en dólares). Una vez por mes.
// Lo llama el cron de preguntas; como mucho mira cada hora por copia (una consulta que suma el mes).
import { dbGlobal } from '@/lib/db'
import { chatsDuenoPlataforma } from '@/lib/registro'
import { enviarTelegram, telegramConfigurado } from '@/lib/telegram'
import { currentDate } from '@/lib/tz'

export const TOPE_GASTO_IA = 0.2
const CLAVE = 'alerta_gasto_ia_mes'
let ultima = 0

export async function gastoIAClientes() {
  const db = dbGlobal()
  const inicio = `${currentDate().slice(0, 7)}-01`
  const [{ rows: [g] }, { rows: [i] }, { rows: [t] }] = await Promise.all([
    db.query(
      `SELECT COALESCE(SUM(d.costo), 0)::float AS costo FROM plataforma_ia_costo_detalle($1::date) d
       JOIN empresas e ON e.id = d.empresa_id JOIN organizaciones o ON o.id = e.organizacion_id
       WHERE o.estado <> 'propietario' AND NOT o.interna`, [inicio]),
    db.query(
      `SELECT COALESCE(SUM(p.monto / CASE WHEN p.ciclo = 'trimestral' THEN 3 ELSE 1 END), 0)::float AS mes
       FROM organizaciones o JOIN LATERAL (SELECT monto, ciclo FROM organizacion_pagos WHERE organizacion_id = o.id AND tipo = 'plan'
         ORDER BY fecha DESC, id DESC LIMIT 1) p ON TRUE
       WHERE o.estado = 'activo' AND NOT o.interna`),
    db.query(
      `SELECT (official_rate / NULLIF(parallel_rate, 0))::float AS queda FROM venezuela_exchange_rates
       WHERE parallel_rate > 0 ORDER BY rate_date DESC, created_at DESC LIMIT 1`),
  ])
  const neto = i.mes * Math.min(1, t?.queda ?? 1)
  return { costo: g.costo as number, neto, parte: neto > 0 ? g.costo / neto : 0, mes: inicio.slice(0, 7) }
}

export async function alertaGastoIA() {
  if (Date.now() - ultima < 3600_000) return null
  ultima = Date.now()
  const r = await gastoIAClientes()
  if (r.parte < TOPE_GASTO_IA || !telegramConfigurado()) return null
  const chats = await chatsDuenoPlataforma()
  if (!chats.length) return null
  // La marca se toma antes de enviar: con dos copias de la app avisa una sola.
  const { rowCount } = await dbGlobal().query(
    `INSERT INTO plataforma_ajustes (key, value) VALUES ($1, $2)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value WHERE plataforma_ajustes.value <> EXCLUDED.value`, [CLAVE, r.mes])
  if (!rowCount) return null
  const usd = (n: number) => `$${n.toFixed(2).replace('.', ',')}`
  const html = `🤖 <b>La IA de los clientes pasó del ${TOPE_GASTO_IA * 100} %</b>\n\nEste mes va en <b>${usd(r.costo)}</b>, el ${Math.round(r.parte * 100)} % de los ${usd(r.neto)} que te quedan de los planes después del cambio a BCV. Revisa Plataforma → Interno para ver qué cuenta la usa más.`
  let ok = false
  for (const chat of chats) ok = await enviarTelegram(chat, html).then(() => true).catch(e => { console.error('[alerta gasto IA]', e instanceof Error ? e.message : e); return ok })
  if (!ok) await dbGlobal().query(`DELETE FROM plataforma_ajustes WHERE key = $1`, [CLAVE])   // no salió: se reintenta
  return r
}
