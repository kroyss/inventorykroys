import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { autenticarVigilante } from '@/lib/pagosME'
import { sincronizarPesos } from '@/lib/pesosML'

const Body = z.object({
  cuenta: z.string().trim().min(1).max(80),
  completo: z.boolean(),                       // true = vinieron TODAS las activas de la cuenta (1.4.2: más las pausadas)
  items: z.array(z.object({
    publicacion: z.string().regex(/^MLV\d{6,15}$/),
    titulo: z.string().max(300).nullish(),
    peso: z.number().min(0).max(100000).nullish(),
    estado: z.string().max(30).nullish(),
    agencias: z.array(z.string().max(40)).max(10).default([]),
  })).max(5000),
})

/**
 * POST /api/pagos-me/vigilante/productos → publicaciones del portal de MercadoEnvíos con su PESO (el que
 * manda para el envío gratis), para Promociones (migración 094). Las manda la extensión en la primera
 * traída del día o al pedir "Actualizar pesos". Con `completo`, lo que ya no vino de esa cuenta queda 'no_activa'.
 * 1.4.2 (04-12): la extensión manda también las pausadas (estado 'paused', con su peso). Las anteriores solo activas.
 */
export async function POST(req: NextRequest) {
  const a = await autenticarVigilante(req)
  if ('error' in a) return a.error
  // 02-12: también «Tu negocio» (negocio_ml): el peso calcula los cobros de envíos sin inventario.
  if (!a.modulos.includes('promociones') && !a.modulos.includes('inventario') && !a.modulos.includes('negocio_ml')) return NextResponse.json({ ok: true, ignorado: true })
  try {
    const b = Body.parse(await req.json())
    // 29-12: si el portal manda la misma publicación dos veces en un envío, Postgres rechazaba el envío ENTERO
    // («cannot affect row a second time») y no se actualizaba ningún peso. Queda la última y se avisa en el log.
    const filas = [...new Map(b.items.map(f => [f.publicacion, f])).values()]
    if (filas.length < b.items.length) console.warn('[pesos ME] publicaciones repetidas en el envío, se guarda una vez:', b.items.length - filas.length)
    if (filas.length) {
      await a.db.query(
        `INSERT INTO me_productos (publicacion, cuenta, titulo, peso_kg, estado, agencias, actualizado_at)
         SELECT x.publicacion, $1, x.titulo, x.peso, x.estado, x.agencias, NOW()
         FROM jsonb_to_recordset($2::jsonb) AS x(publicacion text, titulo text, peso numeric, estado text, agencias text[])
         ON CONFLICT (empresa_id, publicacion) DO UPDATE SET
           cuenta = EXCLUDED.cuenta, titulo = EXCLUDED.titulo, peso_kg = EXCLUDED.peso_kg,
           estado = EXCLUDED.estado, agencias = EXCLUDED.agencias, actualizado_at = NOW()`,
        [b.cuenta, JSON.stringify(filas.map(f => ({ ...f, titulo: f.titulo ?? null, peso: f.peso ?? null, estado: f.estado ?? null })))])
    }
    if (b.completo) {
      // 04-12 (el dueño: «los pesos no se pierden por solo pausar»): el portal lista solo las ACTIVAS, pero una pausada
      // conserva su peso en MercadoEnvíos. Antes se borraba y sus guías de meses pasados quedaban «sin peso» en Cobros
      // de envíos. Ahora queda con su último peso, marcada 'no_activa' (sin tocar actualizado_at: es la fecha de la última
      // lectura real). Si vuelve a la lista, el INSERT de arriba la pone al día con el peso y el estado que traiga.
      const { rowCount } = await a.db.query(
        `UPDATE me_productos SET estado = 'no_activa'
         WHERE cuenta = $1 AND NOT (publicacion = ANY($2::text[])) AND estado IS DISTINCT FROM 'no_activa'`,
        [b.cuenta, filas.map(f => f.publicacion)])
      if (rowCount) console.log('[pesos ME] no vinieron en la lista (pausadas o terminadas), quedan con su último peso:', rowCount)
    }
    // 13-11 (mig. 174): el peso del portal pasa a los productos vinculados (un solo peso en todo el sistema).
    const productos = a.modulos.includes('inventario') ? await sincronizarPesos(a.db).catch(e => { console.error('[pesos ML]', e); return 0 }) : 0
    return NextResponse.json({ ok: true, guardadas: filas.length, productos })
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.issues[0]?.message }, { status: 400 })
    return apiError(err)
  }
}
