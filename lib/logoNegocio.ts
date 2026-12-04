// Logo del negocio (04-12-2026, el dueño: «el logo no se guarda en el Catálogo… podría servir en presupuestos o facturas»).
// UNO por empresa, en app_settings 'logo_negocio' (data URL achicado a 400 px en el navegador). Lo usan el Catálogo PDF y
// los Presupuestos; lo que se suba en uno sale en el otro. Antes cada uno guardaba su copia dentro de su JSON ('catalogo',
// 'presupuesto'): si todavía no hay logo_negocio, se toma de ahí (el del catálogo primero), sin migrar nada.
import { z } from 'zod'

type Db = { query: (q: string, v?: unknown[]) => Promise<{ rows: { key?: string; value: string }[] }> }

export const CLAVE_LOGO = 'logo_negocio'
export const LogoSchema = z.string().max(400_000).regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/, 'El logo debe ser una imagen PNG, JPG o WEBP').nullable()

/** El logo de la empresa (o null). */
export async function leerLogo(db: Db): Promise<string | null> {
  const { rows } = await db.query(`SELECT key, value FROM app_settings WHERE key IN ('logo_negocio', 'catalogo', 'presupuesto')`)
  const de = (k: string) => rows.find(r => r.key === k)?.value
  const propio = de(CLAVE_LOGO)
  if (propio !== undefined) return propio || null          // '' = lo quitó a propósito
  for (const k of ['catalogo', 'presupuesto']) {
    try { const v = de(k); const logo = v ? JSON.parse(v).logo : null; if (logo) return logo } catch { /* JSON viejo ilegible: se ignora */ }
  }
  return null
}

/** Guarda (o quita, con null) el logo de la empresa. */
export async function guardarLogo(db: Db, logo: string | null) {
  await db.query(
    `INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2, NOW())
     ON CONFLICT (empresa_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`, [CLAVE_LOGO, logo ?? ''])
}
