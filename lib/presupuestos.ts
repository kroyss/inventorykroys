import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getSessionDb } from '@/lib/session'
import { tieneModulo, inventarioFase1 } from '@/lib/modulos'
import { puede } from '@/lib/permisos'

// Presupuestos (08-11-2026, mig 153, módulo `presupuestos`): cotización imprimible para un cliente. Los datos del
// negocio (logo, nombre, RIF, dirección, condiciones) se guardan en app_settings 'presupuesto'.

export const CLAVE_AJUSTES = 'presupuesto'

export const ItemPresupuesto = z.object({
  product_id: z.number().int().nullable(),
  descripcion: z.string().trim().min(1, 'Falta la descripción de un producto').max(200),
  cantidad: z.number().positive('La cantidad tiene que ser mayor que cero').max(1e6),
  precio: z.number().min(0).max(1e10),
})
export type ItemPresupuesto = z.infer<typeof ItemPresupuesto>

export const DatosPresupuesto = z.object({
  cliente: z.string().trim().min(1, 'Falta el cliente').max(120),
  cliente_doc: z.string().trim().max(40).nullable().optional(),
  cliente_contacto: z.string().trim().max(120).nullable().optional(),
  items: z.array(ItemPresupuesto).min(1, 'Agrega al menos un producto').max(200),
  descuento: z.number().min(0).max(100),
  moneda: z.enum(['USD', 'COP', 'VES']),
  validez_dias: z.number().int().min(1).max(365),
  notas: z.string().max(1000).nullable().optional(),
})

export interface AjustesPresupuesto { logo: string | null; nombre: string; datos: string; condiciones: string }
export const AjustesSchema = z.object({
  logo: z.string().max(400_000).regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/).nullable(),
  nombre: z.string().max(80),
  datos: z.string().max(400),          // RIF, dirección, teléfono (varias líneas)
  condiciones: z.string().max(1000),   // formas de pago, envíos, garantía
})

export function totalDe(items: ItemPresupuesto[], descuento: number) {
  const bruto = items.reduce((s, i) => s + i.cantidad * i.precio, 0)
  return Math.round(bruto * (1 - descuento / 100) * 100) / 100
}

export async function sesionPresupuestos() {
  const { session, db } = await getSessionDb()
  if (!session || !db) return { error: NextResponse.json({ error: 'No autorizado' }, { status: 401 }) } as const
  // 03-12: en el Inventario Básico no hay Ventas: lo abre quien tiene «Inventario Básico: Promociones, Catálogo PDF y Presupuestos».
  if (!tieneModulo(session.user, 'presupuestos') || !puede(session.user, inventarioFase1(session.user) ? 'ver_productos' : 'ver_ventas'))
    return { error: NextResponse.json({ error: 'Prohibido' }, { status: 403 }) } as const
  return { session, db } as const
}

import { leerLogo } from '@/lib/logoNegocio'

/** Datos del negocio para la hoja (los del Catálogo PDF si todavía no se guardaron los propios). */
export async function ajustesPresupuesto(db: { query: (q: string, v?: unknown[]) => Promise<{ rows: { value: string }[] }> }, nombre: string) {
  const [{ rows: [aj] }, { rows: [cat] }] = await Promise.all([
    db.query(`SELECT value FROM app_settings WHERE key = $1`, [CLAVE_AJUSTES]),
    db.query(`SELECT value FROM app_settings WHERE key = 'catalogo'`),
  ])
  let ajustes: AjustesPresupuesto = { logo: null, nombre, datos: '', condiciones: '' }
  try {
    if (aj) ajustes = { ...ajustes, ...JSON.parse(aj.value) }
    else if (cat) { const c = JSON.parse(cat.value); ajustes = { ...ajustes, logo: c.logo ?? null, nombre: c.nombre || ajustes.nombre } }
  } catch (e) { console.error('[presupuestos] ajustes ilegibles, quedan los de fábrica', e) }
  // 04-12: el logo es el del negocio (compartido con el Catálogo PDF).
  return { ...ajustes, logo: await leerLogo(db) }
}
