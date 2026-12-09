import { leerTablasEnvio } from '@/lib/mlShippingDb'
import { NextRequest, NextResponse } from 'next/server'
import { sinEnteraVieja } from '@/lib/vinculoEntero'
import { sqlDisponible, sqlPesoPublicacion, sqlPesosVinculados, sqlSituacion } from '@/lib/promocionesSesion'
import { moduloPrendido, tieneModulo } from '@/lib/modulos'
import { sugerenciasPara } from '@/lib/sugerenciasServidor'
import { apiError } from '@/lib/apiError'
import { sesionPreguntas } from '@/lib/preguntasSesion'
import { mlConfigurado } from '@/lib/ml'
import { iaConfigurada } from '@/lib/preguntas'
import { leerPlantillas } from '@/lib/preguntasTexto'
import { tasaBCVHoy } from '@/lib/tasaDia'
import { leerCuentaVista, soloCuenta } from '@/lib/cuentaVista'

// GET /api/preguntas?vista=pendientes|respondidas&page=1&q=
// Bandeja de la empresa + contadores + cuentas conectadas + qué falta configurar.
export async function GET(req: NextRequest) {
  const s = await sesionPreguntas()
  if ('error' in s) return s.error
  const url = new URL(req.url)
  const vista = url.searchParams.get('vista') === 'respondidas' ? 'respondidas' : 'pendientes'
  const page = Math.max(1, Number(url.searchParams.get('page')) || 1)
  const q = (url.searchParams.get('q') ?? '').trim()
  const TAM = 25

  try {
    // Envío gratis por transportista junto al precio: solo empresas con Promociones (las demás, como antes).
    const conEnvio = s.session.user.country === 'VE' && moduloPrendido(s.session.user, 'promociones')
    // 08-12 (mig. 216): «Qué cuentas ver» (ojos, mig. 217) → la bandeja, los contadores y las cuentas, solo de esa (lib/cuentaVista.ts).
    const cv = await leerCuentaVista(s.db, s.session.user)
    const filtroEstado = (vista === 'pendientes' ? `p.estado = 'UNANSWERED'` : `p.estado <> 'UNANSWERED'`) + soloCuenta('p.conexion_id', cv)
    const params: unknown[] = []
    let filtroTexto = ''
    if (q) { params.push(`%${q}%`); filtroTexto = ` AND (p.texto ILIKE $1 OR p.item_titulo ILIKE $1 OR p.respuesta ILIKE $1 OR p.item_id ILIKE $1)` }
    const { rows } = await s.db.query(
      `SELECT p.id::text, p.item_id, p.item_titulo, p.item_permalink, p.item_estado, p.item_imagen, p.item_variantes, p.texto, p.estado,
              p.item_precio::float, p.item_precio_original::float, p.item_moneda,
              ${conEnvio ? sqlPesoPublicacion('p.item_id') : 'NULL::float'} AS item_peso, ${conEnvio ? 'TRUE' : 'FALSE'} AS envio_activo,
              ${conEnvio ? sqlPesosVinculados('p.item_id') : 'NULL::jsonb'} AS item_pesos,
              ${sqlSituacion('p.item_id', 'p.item_estado')} AS item_situacion, ${sqlDisponible('p.item_id')} AS item_disponible,
              p.fecha, p.respuesta, p.respuesta_estado, p.respuesta_fecha, p.comprador_id::text,
              (SELECT COUNT(*)::int FROM ml_preguntas q WHERE q.comprador_id = p.comprador_id AND q.id <> p.id) AS previas,
              (SELECT COUNT(*)::int FROM ml_item_notas n WHERE n.item_id = p.item_id) AS datos_guardados,
              p.borrador, p.borrador_confianza, p.borrador_falta, p.borrador_web, p.borrador_at,
              c.nickname AS cuenta, u.full_name AS respondida_por,
              -- 10-11: la marca «Respondió la IA» (respuesta automática publicada sola).
              COALESCE(p.ia_auto->>'publicada', '') = 'true' AS por_ia, COALESCE(p.ia_auto->>'sinSeguro', '') = 'true' AS por_ia_total,
              -- 12-11: frase de escape de la IA (se frenó y contestó con la frase): su motivo y lo que la IA había escrito.
              COALESCE(p.ia_auto->>'escape', '') = 'true' AS por_escape,
              (SELECT string_agg(m, ' · ') FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(p.ia_auto->'motivos') = 'array' THEN p.ia_auto->'motivos' ELSE '[]'::jsonb END) m) AS escape_motivos,
              pr.code AS producto_code, pr.name AS producto_nombre, pr.stock AS producto_stock,
              pr.precio AS producto_precio
       FROM ml_preguntas p
       JOIN ml_conexiones c ON c.id = p.conexion_id
       LEFT JOIN users u ON u.id = p.respondida_por
       -- Producto del sistema por su código ML (se guarda sin el prefijo: MLV768007052 → 768007052).
       -- Con un producto por variante ("768007052:180012345") y ninguno de la publicación: la suma de todas.
       LEFT JOIN LATERAL (
         SELECT pd.code, pd.name, (CASE WHEN m.ml_code LIKE '%:%' THEN SUM(COALESCE(i.quantity, 0)) OVER () ELSE COALESCE(i.quantity, 0) END)::int AS stock, pp.final_price_usd::float AS precio
         FROM product_ml_codes m
         JOIN products pd ON pd.id = m.product_id
         LEFT JOIN inventory i ON i.product_id = pd.id
         LEFT JOIN product_pricing pp ON pp.product_id = pd.id
         WHERE split_part(m.ml_code, ':', 1) = regexp_replace(p.item_id, '^[A-Z]{3}', '') AND m.is_active AND ${sinEnteraVieja('m')}
         ORDER BY (m.ml_code LIKE '%:%'), pd.is_active DESC LIMIT 1
       ) pr ON TRUE
       WHERE ${filtroEstado}${filtroTexto}
       ORDER BY ${vista === 'pendientes' ? 'p.fecha ASC' : 'COALESCE(p.respuesta_fecha, p.fecha) DESC'}
       LIMIT ${TAM} OFFSET ${(page - 1) * TAM}`, params)
    const { rows: [n] } = await s.db.query(
      `SELECT COUNT(*) FILTER (WHERE estado = 'UNANSWERED')::int AS pendientes,
              COUNT(*) FILTER (WHERE estado <> 'UNANSWERED')::int AS respondidas,
              COUNT(*) FILTER (WHERE estado = 'CLOSED_UNANSWERED')::int AS cerradas_sin_respuesta
       FROM ml_preguntas WHERE TRUE${soloCuenta('conexion_id', cv)}`)
    const { rows: [tot] } = await s.db.query(
      `SELECT COUNT(*)::int AS n FROM ml_preguntas p WHERE ${filtroEstado}${filtroTexto}`, params)
    const { rows: [pl] } = await s.db.query(`SELECT value FROM app_settings WHERE key = 'preguntas_plantillas'`)
    const { rows: cuentas } = await s.db.query(
      `SELECT id, nickname, estado, ultima_sync, ultimo_error FROM ml_conexiones WHERE TRUE${soloCuenta('id', cv)} ORDER BY nickname`)
    // Respuestas sugeridas (sin IA, probadas en el historial de la empresa): solo en pendientes.
    if (vista === 'pendientes') {
      const sug = await sugerenciasPara(s.db, rows).catch(e => { console.error('[sugeridas]', e); return null })
      for (const r of rows) {
        r.sugerida = sug?.sugeridas.get(r.id) ?? null
        r.probable = sug?.probables.get(r.id) ?? null      // botón a resaltar cuando no hay sugerida
      }
    }
    return NextResponse.json({
      preguntas: rows, total: tot.n, page, tam: TAM, contadores: n, cuentas, cuentaVista: cv,
      plantillas: leerPlantillas(pl?.value),
      tasa_bcv: s.session.user.country === 'VE' ? await tasaBCVHoy(s.db) : null,   // variables {precio_bs}/{tasa_bcv} (lib/variablesTexto.ts)
      configuracion: { ml: mlConfigurado(), ia: iaConfigurada() },
      tablasEnvio: conEnvio ? await leerTablasEnvio(s.db) : null,   // ZOOM y TEALCA de Ajustes (19-10)
    })
  } catch (err) {
    return apiError(err)
  }
}
