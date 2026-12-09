import { NextRequest, NextResponse } from 'next/server'
import { apiError } from '@/lib/apiError'
import { LATIDO_MIN, SELECT_PAGOS, TRAIDA_EN_CURSO_MIN, sesionPagosME } from '@/lib/pagosME'
import { esDemo } from '@/lib/demo'
import { tieneModulo } from '@/lib/modulos'
import { puede } from '@/lib/permisos'
import { esDuenoPlataforma } from '@/lib/empresa'
import { asegurarPagosDemo, entregarDemo } from '@/lib/demoDatos'
import { leerCuentaVista, soloCuentaPortal } from '@/lib/cuentaVista'

/**
 * GET /api/pagos-me?estado=pendiente|valido|invalido|todos  → pagos traídos por el vigilante + su estado
 * GET /api/pagos-me?venta=2000…                              → el pago de una venta (Nueva venta)
 * GET /api/pagos-me?estado=…&buscar=texto                     → 09-12: busca en TODO lo guardado (sin el tope de 30 días)
 */
export async function GET(req: NextRequest) {
  const s = await sesionPagosME()
  if ('error' in s) return s.error
  try {
    const venta = req.nextUrl.searchParams.get('venta')
    if (venta) {
      if (!/^\d{6,20}$/.test(venta)) return NextResponse.json(null)
      const { rows: [p] } = await s.db.query(`${SELECT_PAGOS} WHERE p.venta = $1`, [venta])
      if (req.nextUrl.searchParams.get('traida') !== '1') return NextResponse.json(p ?? null)
      // Nueva venta (2026-10-11): además, cómo está la última traída (para "no está · última traída
      // 12:01 · Traer ahora" y para saber cuándo terminó la que se pidió desde el formulario).
      const [{ rows: [pedido] }, { rows: latidos }] = await Promise.all([
        s.db.query(`SELECT pedido_at, resultados, pedido_at > NOW() - make_interval(mins => $1) AS vigente
                    FROM me_pedidos ORDER BY pedido_at DESC LIMIT 1`, [TRAIDA_EN_CURSO_MIN]),
        s.db.query(`SELECT DISTINCT ON (COALESCE(conexion_id::text, cuenta, perfil)) perfil,
                           visto_at > NOW() - make_interval(mins => $1) AS conectado
                    FROM me_latidos WHERE visto_at > NOW() - INTERVAL '3 days'
                    ORDER BY COALESCE(conexion_id::text, cuenta, perfil), visto_at DESC`, [LATIDO_MIN]),
      ])
      const resultados = (pedido?.resultados ?? {}) as Record<string, { ok: boolean; at: string }>
      const perfiles = latidos.filter(l => l.perfil !== 'DESPERTADOR').map(l => l.perfil as string)
      const despertador = latidos.find(l => l.perfil === 'DESPERTADOR')
      const trabajando = !!pedido?.vigente && (perfiles.length
        ? perfiles.some(pf => !resultados[pf]) && (despertador ? !!despertador.conectado : latidos.some(l => l.conectado))
        : Object.keys(resultados).length === 0)
      const fin = Object.values(resultados).map(r => r.at).sort().pop() ?? null
      const noRespondieron = trabajando ? [] : perfiles.filter(pf => pedido && !resultados[pf])
      return NextResponse.json({
        pago: p ?? null,
        traida: pedido ? {
          pedido_at: pedido.pedido_at, trabajando, terminada_at: trabajando ? null : fin,
          con_error: Object.values(resultados).some(r => !r.ok),
          no_respondieron: noRespondieron,
        } : null,
      })
    }
    // Demo (19-10): no hay PC de verdad; la sembrada se ve siempre con señal.
    // Vacía para grabar (26-10): durante la traída, cada cuenta «entrega» sus ventas a los pocos segundos.
    if (await esDemo(s.db)) {
      await asegurarPagosDemo(s.db)
      await s.db.query(`UPDATE me_latidos SET visto_at = NOW()`); await entregarDemo(s.db)
    }
    const estado = req.nextUrl.searchParams.get('estado') ?? 'pendiente'
    const filtro = ['pendiente', 'valido', 'invalido'].includes(estado) ? estado : null
    // ?solo=estado (18-11): solo la PC, las cuentas y la última traída, para la línea de estado de Ventas → Por confirmar
    // (sin la lista de pagos). Es de Pagos ME: pide su permiso.
    const soloEstado = req.nextUrl.searchParams.get('solo') === 'estado'
    if (soloEstado && !puede(s.session.user, 'ver_pagos_me')) return NextResponse.json({ error: 'Sin permiso' }, { status: 403 })
    // 08-12 (mig. 216): «Qué cuentas ver» (ojos, mig. 217) → los pagos y sus contadores solo de esa; el estado de las PC y de las
    // cuentas (abajo) sigue completo: es la instalación del Asistente, no lo de una cuenta (lib/cuentaVista.ts).
    const cv = soloEstado ? null : await leerCuentaVista(s.db, s.session.user)
    const vacio = Promise.resolve({ rows: [] as Record<string, unknown>[] })
    // 09-12 (el dueño: lo de más de 30 días no se veía en ninguna pantalla): con ?buscar= (3+ letras) se busca en todo lo
    // guardado; cada palabra tiene que estar (venta, referencia, cuenta, cliente, apodo, monto o producto), sin acentos.
    const SIN_ACENTO = (x: string) => `translate(lower(${x}), 'áéíóúüñ', 'aeiouun')`
    const palabras = (req.nextUrl.searchParams.get('buscar') ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/[%_\\]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 6)
    const buscando = soloEstado ? false : palabras.join('').length >= 3
    const condicionBusqueda = buscando
      ? `${SIN_ACENTO("concat_ws(' ', p.venta, p.referencia, p.cuenta, mo.comprador_nombre, mo.nick, p.monto_pagado::text, mo.detalle::text)")} LIKE ALL($2::text[])`
      : `p.fecha_orden > NOW() - INTERVAL '30 days'`
    const [{ rows: pagos }, { rows: conteo }, { rows: latidos }, { rows: [pedido] }, { rows: [clave] }, { rows: cuentasML }] = await Promise.all([
      soloEstado ? vacio : s.db.query(
        `${SELECT_PAGOS}
         WHERE ($1::text IS NULL OR p.verificacion = $1) AND ${condicionBusqueda}
           -- Completada en MercadoEnvíos (28-10): ya se despachó, no queda pago por revisar antes de imprimir.
           -- IS NOT DISTINCT FROM (01-12): los pedidos de otra agencia / entrega no tienen estado_me (NULL) y con «=» el
           -- NOT daba NULL: no salían en «Sin verificar» (el contador sí los contaba).
           AND NOT ($1::text IS NOT DISTINCT FROM 'pendiente' AND p.estado_me IS NOT DISTINCT FROM 'completed')${soloCuentaPortal('p.cuenta', cv)}
         ORDER BY p.fecha_orden DESC NULLS LAST, p.id DESC LIMIT 300`, buscando ? [filtro, palabras.map(w => `%${w}%`)] : [filtro]),
      soloEstado ? vacio : s.db.query(`SELECT CASE WHEN verificacion = 'pendiente' AND estado_me = 'completed' THEN 'completada' ELSE verificacion END AS verificacion,
                         COUNT(*)::int AS n FROM me_pagos
                  WHERE fecha_orden > NOW() - INTERVAL '30 days'${soloCuentaPortal('cuenta', cv)} GROUP BY 1`),
      // Perfiles con señal en los últimos 3 días: uno que ya no se usa (extensión quitada, perfil viejo) no
      // queda para siempre como "no respondió".
      // Nombre a mostrar: la cuenta de ML a la que quedó unido (PIKEKE) o, si no, el del portal (migración 096).
      // Un perfil por cuenta: el más reciente (al reconectar una extensión queda un perfil nuevo para la misma cuenta).
      s.db.query(`SELECT * FROM (
                    SELECT DISTINCT ON (COALESCE(l.conexion_id::text, l.cuenta, l.perfil)) l.perfil,
                           COALESCE(x.nickname, l.cuenta) AS cuenta, l.cuenta AS cuenta_portal, l.verificacion,
                           l.visto_at, l.visto_at > NOW() - make_interval(mins => $1) AS conectado
                    FROM me_latidos l LEFT JOIN ml_conexiones x ON x.id = l.conexion_id
                    WHERE l.visto_at > NOW() - INTERVAL '3 days'
                    ORDER BY COALESCE(l.conexion_id::text, l.cuenta, l.perfil), l.visto_at DESC) t
                  ORDER BY cuenta NULLS LAST, perfil`, [LATIDO_MIN]),
      // vigente (para la pantalla) = todavía "trayendo"; pasado TRAIDA_EN_CURSO_MIN se muestra incompleta.
      s.db.query(`SELECT id, pedido_at, resultados, pedido_por IS NULL AS automatico, pedido_at > NOW() - make_interval(mins => $1) AS vigente
                  FROM me_pedidos ORDER BY pedido_at DESC LIMIT 1`, [TRAIDA_EN_CURSO_MIN]),
      s.db.query(`SELECT (SELECT creado_at FROM me_vigilante) AS creado_at, EXISTS (SELECT 1 FROM me_claves) AS con_codigo`),
      // 29-10 (abc con una 2da cuenta): cada cuenta de ML de Venezuela y si ya tiene su Chrome (perfil con el Asistente)
      // trayendo; las desconectadas, solo si se tocaron en los últimos 30 días (las viejas no molestan).
      s.db.query(`SELECT x.nickname, x.estado,
                         EXISTS (SELECT 1 FROM me_latidos l WHERE l.conexion_id = x.id AND l.visto_at > NOW() - INTERVAL '3 days') AS con_navegador
                  FROM ml_conexiones x
                  WHERE x.site_id = 'MLV' AND (x.estado = 'activa' OR x.updated_at > NOW() - INTERVAL '30 days')
                  ORDER BY x.nickname`),
    ])
    return NextResponse.json({
      pagos, cuentaVista: cv, buscando,
      conteo: Object.fromEntries(conteo.map(c => [c.verificacion, c.n])),
      vigilante: { clave: !!clave?.creado_at || !!clave?.con_codigo, latidos, pedido: pedido ?? null },
      cuentasML,
      desdeML: s.desdeML,
      // 19-11: «Generar clave» (clave larga, instalación a mano) solo para el dueño de la plataforma.
      avanzado: esDuenoPlataforma(s.session.user),
      conInventario: tieneModulo(s.session.user, 'inventario'),
    })
  } catch (err) {
    return apiError(err)
  }
}
