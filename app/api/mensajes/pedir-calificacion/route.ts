import { NextRequest, NextResponse, after } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { sesionPreguntas } from '@/lib/preguntasSesion'
import { forbidden } from '@/lib/session'
import { puede } from '@/lib/permisos'
import { conEmpresa } from '@/lib/db'
import type { Country } from '@/lib/types'
import { leerCuentaVista, soloCuenta } from '@/lib/cuentaVista'
import { armarTexto, DESDE_DIAS, HASTA_DIAS, SQL_PEDIBLES, TEXTO_INICIAL, textoPedido } from '@/lib/pedirCalificacion'
import { correrLote, detenerLote, leerLote, LOTE_MAX, pedirUna, tomarLote } from '@/lib/pedirCalificacionLote'

// Mensajes → "Pedir calificación" (lib/pedirCalificacion.ts). Manual: nada se envía solo.
//   GET  (?contar=1: solo cuántas)      → las ventas donde conviene pedirla, con el texto ya armado
//   POST { orden, texto }               → lo envía por la mensajería de ML y la marca pedida
//   POST { orden, no_pedir: true }      → la saca de la lista sin mandar nada
//   POST { lote: [{orden, texto, nombre}] } → «Enviar las N» (21-12): las envía en segundo plano (lib/pedirCalificacionLote.ts)
//   POST { detener: true }              → frena la tanda en curso
//   GET  ?lote=1                        → el avance de la tanda
//   PUT  { texto }                      → cambia el texto de la empresa (Configurar automatizaciones)

async function acceso() {
  const s = await sesionPreguntas()
  if ('error' in s) return s
  if (!puede(s.session.user, 'ver_mensajes')) return { error: forbidden() }
  return s
}

export async function GET(req: NextRequest) {
  const s = await acceso()
  if ('error' in s) return s.error
  try {
    // 08-12 (mig. 216): «Qué cuentas ver» (ojos, mig. 217) → solo las de esa (lib/cuentaVista.ts).
    const cv = await leerCuentaVista(s.db, s.session.user)
    if (req.nextUrl.searchParams.get('lote')) return NextResponse.json({ lote: await leerLote(s.db) })
    if (req.nextUrl.searchParams.get('contar')) {
      const { rows: [r] } = await s.db.query(`SELECT COUNT(*)::int AS n FROM (${SQL_PEDIBLES}) t WHERE ($1::text[] IS NULL OR t.cuenta = ANY($1::text[]))`, [cv?.nicknames ?? null])
      return NextResponse.json({ n: r.n })
    }
    const pais = s.session.user.country
    const plantilla = await textoPedido(s.db)
    const { rows } = await s.db.query(`SELECT * FROM (${SQL_PEDIBLES}) t WHERE ($1::text[] IS NULL OR t.cuenta = ANY($1::text[])) ORDER BY t.fecha ASC`, [cv?.nicknames ?? null])
    // Las ya pedidas en los últimos días (para ver qué se mandó y si ya calificaron).
    const { rows: pedidas } = await s.db.query(
      `SELECT o.id::text AS orden, COALESCE(o.pack_id, o.id)::text AS pack, x.nickname AS cuenta, o.productos,
              COALESCE(NULLIF(o.comprador_nombre, ''), o.comprador) AS nombre, o.cal_pedida_at AS pedida_at, u.username AS pedida_por,
              o.cal_comprador IS NOT NULL AS ya_califico, o.cal_recibida AS rating
       FROM ml_ordenes o JOIN ml_conexiones x ON x.id = o.conexion_id LEFT JOIN users u ON u.id = o.cal_pedida_por
       WHERE o.cal_pedida_at > NOW() - INTERVAL '14 days'${soloCuenta('o.conexion_id', cv)} ORDER BY o.cal_pedida_at DESC LIMIT 100`)
    return NextResponse.json({
      lista: rows.map(r => ({ ...r, texto: armarTexto(plantilla, r, pais) })),
      pedidas, plantilla, inicial: TEXTO_INICIAL, desde: DESDE_DIAS, hasta: HASTA_DIAS,
      puedeEditar: puede(s.session.user, 'automatizaciones_config'),
      lote: await leerLote(s.db),
    })
  } catch (err) {
    return apiError(err)
  }
}

const Enviar = z.object({ orden: z.string().regex(/^\d{5,20}$/), texto: z.string().trim().min(10).max(350) })
const NoPedir = z.object({ orden: z.string().regex(/^\d{5,20}$/), no_pedir: z.boolean() })
const Lote = z.object({
  lote: z.array(z.object({ orden: z.string().regex(/^\d{5,20}$/), texto: z.string().trim().min(10).max(350), nombre: z.string().max(120) }))
    .min(1).max(LOTE_MAX),
  // 21-12 (el dueño): también «Revisa antes» en tanda, si el cliente lo elige (las del comprador que escribió).
  conMensajes: z.boolean().optional(),
})

export async function POST(req: NextRequest) {
  const s = await acceso()
  if ('error' in s) return s.error
  const body = await req.json().catch(() => null)
  try {
    const np = NoPedir.safeParse(body)
    if (np.success) {
      await s.db.query(`UPDATE ml_ordenes SET cal_no_pedir = $2 WHERE id = $1`, [np.data.orden, np.data.no_pedir])
      return NextResponse.json({ ok: true })
    }
    if (body && typeof body === 'object' && 'detener' in body) {
      return NextResponse.json({ ok: true, detenida: await detenerLote(s.db) })
    }
    const userId = Number(s.session.user.id)
    const l = Lote.safeParse(body)
    if (l.success) {
      // «Enviar las N»: una tanda a la vez por empresa; si otra persona ya la lanzó, se ve ese avance.
      const p = await tomarLote(s.db, l.data.lote.length, userId)
      if (!p) return NextResponse.json({ ok: true, enCurso: true, lote: await leerLote(s.db) })
      const cv = await leerCuentaVista(s.db, s.session.user)
      const { empresaId, country } = s.session.user
      after(() => conEmpresa(empresaId, country as Country, db => correrLote(db, empresaId, p, l.data.lote, cv?.nicknames ?? null, !l.data.conMensajes))
        .catch(e => console.error('[pedir calificación] no arrancó la tanda', empresaId, e)))
      return NextResponse.json({ ok: true, lote: p })
    }
    const r = Enviar.safeParse(body)
    if (!r.success) return NextResponse.json({ error: r.error.issues[0]?.message ?? 'Datos inválidos' }, { status: 400 })
    const res = await pedirUna(s.db, r.data.orden, r.data.texto, userId)
    if ('omitida' in res) return NextResponse.json({ error: res.omitida }, { status: 409 })
    if ('error' in res) {
      console.warn('[pedir calificación]', r.data.orden, res.error)
      return NextResponse.json({ error: res.error }, { status: res.status })
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    return apiError(err)
  }
}

export async function PUT(req: NextRequest) {
  const s = await acceso()
  if ('error' in s) return s.error
  if (!puede(s.session.user, 'automatizaciones_config')) return forbidden()
  const r = z.object({ texto: z.string().trim().max(300) }).safeParse(await req.json().catch(() => null))
  if (!r.success) return NextResponse.json({ error: 'Texto inválido' }, { status: 400 })
  const texto = r.data.texto
  if (texto && !texto.includes('{link}')) return NextResponse.json({ error: 'El texto tiene que llevar {link} (el link para calificar)' }, { status: 400 })
  try {
    await s.db.query(
      `INSERT INTO app_settings (key, value) VALUES ('pedir_calificacion_texto', $1)
       ON CONFLICT (empresa_id, key) DO UPDATE SET value = EXCLUDED.value`, [texto])
    return NextResponse.json({ ok: true, plantilla: texto || TEXTO_INICIAL })
  } catch (err) {
    return apiError(err)
  }
}
