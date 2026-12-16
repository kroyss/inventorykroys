import { NextRequest, NextResponse } from 'next/server'
import { dbGlobal, conEmpresa } from '@/lib/db'
import { esDemoEmpresa } from '@/lib/demo'
import { refrescarTodas } from '@/lib/rastreoZoom'
import type { Country } from '@/lib/types'

/**
 * GET /api/cron/zoom?key=CRON_SECRET [VE] — pone al día Estado ZOOM en TODAS las empresas VE con Despachos: consulta en
 * ZOOM las guías que todavía pueden cambiar (las mismas que consulta la pantalla al abrirla). No lo llama ningún cron:
 * es para correrlo a mano (16-12: ponerse al día con lo acumulado cuando se quitó el rastreo por hora), desde el VPS:
 *   curl -sS "http://127.0.0.1:8504/api/cron/zoom?key=EL_SECRETO"
 */
function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const key = new URL(req.url).searchParams.get('key')
  return key === secret || req.headers.get('authorization') === `Bearer ${secret}`
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  const { rows: empresas } = await dbGlobal().query(
    `SELECT id, country FROM empresas WHERE is_active AND country = 'VE' AND 'despachos' = ANY(modulos) ORDER BY id`)
  const resultado: { empresa: number; consultadas: number; errores: number; quedan: number; error?: string }[] = []
  for (const em of empresas) {
    try {
      if (await esDemoEmpresa(em.id, em.country as Country)) continue   // guías de mentira
      const r = await conEmpresa(em.id, em.country as Country, async db => {
        let consultadas = 0, errores = 0, quedan = 0
        for (let vuelta = 0; vuelta < 200; vuelta++) {
          const t = await refrescarTodas(db, 100)
          consultadas += t.consultadas; errores += t.errores; quedan = t.quedan
          if (!t.quedan || !t.consultadas || t.errores === t.consultadas) break
        }
        return { consultadas, errores, quedan }
      })
      if (r.consultadas) resultado.push({ empresa: em.id, ...r })
      console.log('[estado zoom] al día', em.id, r)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      console.error('[estado zoom] al día', em.id, msg)
      resultado.push({ empresa: em.id, consultadas: 0, errores: 0, quedan: -1, error: msg })
    }
  }
  return NextResponse.json({ ok: true, resultado })
}
