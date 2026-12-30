import { NextResponse } from 'next/server'
import { z } from 'zod'
import { sesionChats } from '@/lib/preguntasSesion'
import { puede } from '@/lib/permisos'
import { apiError } from '@/lib/apiError'
import { ErrorMeta } from '@/lib/metaMensajes'
import { crearPlantilla, listarPlantillas, type PlantillaWA } from '@/lib/whatsapp'

export type PlantillasRespuesta = { plantillas: PlantillaWA[] }

// Plantillas de WhatsApp (14-12, lib/whatsapp.ts): Meta exige una plantilla aprobada para escribirle a alguien que no
// escribió en las últimas 24 h. GET → las de las cuentas conectadas · POST → crear una (Meta la revisa).
export async function GET() {
  const s = await sesionChats()
  if ('error' in s) return s.error
  try {
    return NextResponse.json({ plantillas: await listarPlantillas(s.db) } satisfies PlantillasRespuesta)
  } catch (err) {
    if (err instanceof ErrorMeta) {
      console.error('[whatsapp] plantillas', err.codigo, err.message)
      return NextResponse.json({ error: `WhatsApp no devolvió las plantillas: ${err.message}` }, { status: 502 })
    }
    return apiError(err)
  }
}

const Nueva = z.object({
  nombre: z.string().trim().regex(/^[a-z0-9_]{1,100}$/, 'El nombre solo puede llevar minúsculas, números y guion bajo (ej. aviso_envio)'),
  categoria: z.enum(['UTILITY', 'MARKETING']),
  idioma: z.enum(['es', 'es_ES', 'es_MX', 'es_AR', 'en_US']),
  texto: z.string().trim().min(1).max(1024),
  ejemplos: z.array(z.string().trim().min(1).max(200)).max(10),
  phone_number_id: z.string().regex(/^\d{5,30}$/).optional(),   // en qué cuenta de WhatsApp (si hay varias)
}).strict()

export async function POST(req: Request) {
  const s = await sesionChats()
  if ('error' in s) return s.error
  if (!puede(s.session.user, 'automatizaciones_config')) {
    return NextResponse.json({ error: 'Crear plantillas pide el permiso «Configurar automatizaciones» (Usuarios → Permisos)' }, { status: 403 })
  }
  const p = Nueva.safeParse(await req.json().catch(() => null))
  if (!p.success) return NextResponse.json({ error: p.error.issues[0]?.message ?? p.error.message }, { status: 400 })
  try {
    const r = await crearPlantilla(s.db, p.data)
    return NextResponse.json({ ok: true, estado: r.status })
  } catch (err) {
    if (err instanceof ErrorMeta) {
      console.error('[whatsapp] crear plantilla', err.codigo, err.message)
      return NextResponse.json({ error: `Meta no aceptó la plantilla: ${err.message}` }, { status: 502 })
    }
    return apiError(err)
  }
}
