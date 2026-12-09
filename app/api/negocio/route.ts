import { NextRequest, NextResponse } from 'next/server'
import { apiError } from '@/lib/apiError'
import { getSessionDb, unauthorized, forbidden } from '@/lib/session'
import { tieneModulo } from '@/lib/modulos'
import { puede } from '@/lib/permisos'
import { COUNTRY_TZ, currentDate } from '@/lib/tz'
import { moverFecha } from '@/lib/rangoInicio'
import { agotadasNegocio, enviosNegocio, mesesEnvios, ventasML } from '@/lib/negocioML'
import { BASES, TOPS, topsML, tendenciasML, type BaseTendencia } from '@/lib/tendenciasML'
import { leerCuentaVista, cuentasPedidas } from '@/lib/cuentaVista'

// Reportes de la FASE 1 del inventario (02-12, lib/negocioML.ts, components/reportes/ReportesFase1.tsx). Solo lectura.
// GET /api/negocio?agotadas=1 → agotadas en ML que se vendían (últimos 30 días).
// GET /api/negocio?ventas=1&desde=&hasta=&pagina=&cuenta= → 03-12: todas las ventas de ML (resumen, por cuenta y lista de a 50).
// GET /api/negocio?tops=1&desde=&hasta=&cuenta=&n=10|20|50|100 → 03-12: top por unidades y por monto (lib/tendenciasML.ts).
// GET /api/negocio?tendencias=1&mes=YYYY-MM&base=prom3|mes|anio&cuenta=&n= → 03-12: qué sube, baja, es nuevo o dejó de venderse.
// GET /api/negocio?envios=YYYY-MM → cobros de envíos de ese mes (consulta la facturación de ML, salvo el mes en curso). Solo VE.
// GET /api/negocio?envios_meses=1 → 04-12: meses con guías en Despachos (selector de año y mes). Solo VE.
// Módulo negocio_ml + cuentas de ML + permiso «Reportes» (en Inventario Básico lo marca el admin en Usuarios; muestra montos).
export async function GET(req: NextRequest) {
  const { session, db } = await getSessionDb()
  if (!session || !db) return unauthorized()
  const u = session.user
  // 03-12: también con el Inventario Completo (Reportes → «Agotadas que se vendían» y «Cobros de envíos ME»).
  if (!(tieneModulo(u, 'negocio_ml') || tieneModulo(u, 'inventario')) || !tieneModulo(u, 'preguntas') || !puede(u, 'ver_reportes')) return forbidden()
  const q = req.nextUrl.searchParams
  const tz = COUNTRY_TZ[u.country as 'VE' | 'CO'] ?? COUNTRY_TZ.VE
  try {
    // 08-12 (mig. 216/217): con cuentas ocultas, cada reporte ve solo las visibles (lib/cuentaVista.ts).
    const cv = await leerCuentaVista(db, u)
    const cuentaQ = cuentasPedidas(q.get('cuenta') || null, cv)
    const envios = q.get('envios')
    if (envios !== null) {
      // Por defecto el último mes cerrado (ML factura los envíos del mes en los primeros días del siguiente).
      if (u.country !== 'VE') return NextResponse.json({ error: 'Los cobros de envíos son de MercadoEnvíos Venezuela' }, { status: 400 })
      const actual = currentDate(tz).slice(0, 7)
      const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(envios) ? envios : moverFecha(actual + '-01', -1).slice(0, 7)
      if (mes > actual) return NextResponse.json({ error: 'Ese mes todavía no empezó' }, { status: 400 })
      // 04-12: quien puede configurar los costos ML también puede editar la tabla de MercadoEnvíos (antes, en Finanzas).
      const res = await enviosNegocio(db, mes, mes === actual)
      if (cv) res.cuentas = res.cuentas.filter(c => cv.nicknames.includes(c.cuenta))
      return NextResponse.json({ ...res, cuentaVista: cv, editarTabla: puede(u, 'costos_ml_config') })
    }
    if (q.get('envios_meses') !== null) {
      // 04-12: los meses con guías en Despachos, para el selector de año y mes de «Cobros de envíos ME».
      if (u.country !== 'VE') return NextResponse.json({ error: 'Los cobros de envíos son de MercadoEnvíos Venezuela' }, { status: 400 })
      return NextResponse.json({ meses: await mesesEnvios(db), actual: currentDate(tz).slice(0, 7) })
    }
    const nTop = TOPS.includes(Number(q.get('n')) as typeof TOPS[number]) ? Number(q.get('n')) : 10
    if (q.get('tops') !== null) {
      const F = /^\d{4}-\d{2}-\d{2}$/
      const hoy = currentDate(tz)
      let desde = q.get('desde') ?? '', hasta = q.get('hasta') ?? ''
      if (!F.test(desde) || !F.test(hasta) || desde > hasta) { desde = hoy.slice(0, 8) + '01'; hasta = hoy }
      if (Date.parse(hasta) - Date.parse(desde) > 366 * 864e5) return NextResponse.json({ error: 'Elige un rango de hasta un año' }, { status: 400 })
      return NextResponse.json({ ...(await topsML(db, desde, hasta, cuentaQ, nTop)), cuentaVista: cv })
    }
    if (q.get('tendencias') !== null) {
      const hoy = currentDate(tz)
      const mesQ = q.get('mes') ?? ''
      // Por defecto el último mes completo; nunca un mes futuro.
      const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(mesQ) && mesQ <= hoy.slice(0, 7) ? mesQ : moverFecha(hoy.slice(0, 8) + '01', -1).slice(0, 7)
      const base: BaseTendencia = Object.hasOwn(BASES, q.get('base') ?? '') ? q.get('base') as BaseTendencia : 'prom3'
      return NextResponse.json({ ...(await tendenciasML(db, mes, base, cuentaQ, nTop, hoy)), cuentaVista: cv })
    }
    if (q.get('ventas') !== null) {
      const F = /^\d{4}-\d{2}-\d{2}$/
      const hoy = currentDate(tz)
      let desde = q.get('desde') ?? '', hasta = q.get('hasta') ?? ''
      if (!F.test(desde) || !F.test(hasta) || desde > hasta) { desde = hoy.slice(0, 8) + '01'; hasta = hoy }
      // Tope de un año por consulta (la lista va paginada, el resumen recorre el rango entero).
      if (Date.parse(hasta) - Date.parse(desde) > 366 * 864e5) return NextResponse.json({ error: 'Elige un rango de hasta un año' }, { status: 400 })
      const pagina = Math.max(1, Math.min(10000, Number(q.get('pagina')) || 1))
      const res = await ventasML(db, desde, hasta, pagina, cuentaQ)
      if (cv) res.cuentas = res.cuentas.filter(c => cv.nicknames.includes(c.cuenta))
      return NextResponse.json({ ...res, cuentaVista: cv })
    }
    if (q.get('agotadas') !== null) return NextResponse.json({ agotadas: await agotadasNegocio(db, cv?.ids ?? null), cuentaVista: cv })
    return NextResponse.json({ error: 'Falta ?agotadas=1 o ?envios=' }, { status: 400 })
  } catch (err) {
    return apiError(err)
  }
}
