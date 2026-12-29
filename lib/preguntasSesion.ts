import { esDemo } from '@/lib/demo'
import { NextResponse } from 'next/server'
import { getSessionDb } from '@/lib/session'
import { tieneModulo } from '@/lib/modulos'
import type { Session } from 'next-auth'
import { dbDeSesion } from '@/lib/session'
import { puede, type Permiso } from '@/lib/permisos'
import { puedeVacaciones } from '@/lib/colaPermisos'

/** Sesión + conexión de la empresa para las rutas de Preguntas (módulo `preguntas`). `permiso`: lo que
 *  además hace falta (lib/permisos.ts; antes era "solo admin"). */
export async function sesionPreguntas(permiso?: Permiso) {
  const { session, db } = await getSessionDb()
  if (!session || !db) return { error: NextResponse.json({ error: 'No autorizado' }, { status: 401 }) } as const
  if (!tieneModulo(session.user, 'preguntas')) {
    return { error: NextResponse.json({ error: 'Tu empresa no tiene el módulo Preguntas' }, { status: 403 }) } as const
  }
  if (permiso && !puede(session.user, permiso)) {
    return { error: NextResponse.json({ error: 'No tienes permiso para hacer esto (lo da un administrador en Usuarios)' }, { status: 403 }) } as const
  }
  return { session, db } as const
}

/** Publicaciones (editor, mig. 151): sesión de Preguntas (conexiones de ML) + su módulo y el permiso. */
export async function sesionPublicaciones() {
  const s = await sesionPreguntas('editar_publicaciones')
  if ('error' in s) return s
  if (!tieneModulo(s.session.user, 'publicaciones')) {
    return { error: NextResponse.json({ error: 'Tu empresa no tiene el módulo Publicaciones' }, { status: 403 }) } as const
  }
  return s
}

/** Modo vacaciones (22-12, mig 235): ver puedeVacaciones (lib/colaPermisos.ts). */
export async function sesionVacaciones() {
  const s = await sesionPreguntas('editar_publicaciones')
  if ('error' in s) return s
  if (!puedeVacaciones(s.session.user)) {
    return { error: NextResponse.json({ error: 'Tu empresa no tiene el módulo Publicaciones' }, { status: 403 }) } as const
  }
  return s
}

/** Marketplace de Facebook (10-12, mig. 221): lo de Publicaciones + su módulo `marketplace_fb`. */
export async function sesionMarketplace() {
  const s = await sesionPublicaciones()
  if ('error' in s) return s
  if (!tieneModulo(s.session.user, 'marketplace_fb') || await esDemo(s.db)) {   // Demo: nunca (ver sesionChats)
    return { error: NextResponse.json({ error: 'Tu empresa no tiene el módulo Marketplace' }, { status: 403 }) } as const
  }
  return s
}

/** Chats (14-12, módulo `chats`): la bandeja de Instagram y Messenger (vía oficial de Meta). No pide Preguntas ni
 *  Publicaciones. `conMarketplace`: la empresa también tiene Marketplace → sus chats aparecen en la misma bandeja. */
export async function sesionChats() {
  const s = await sesionChatsSinBase()
  if (s.error) return { error: s.error } as const
  // 22-12 (el dueño): candado. La Demo es la que ve el revisor de Meta: nunca Marketplace, aunque alguien le prenda el módulo.
  return { session: s.session, db: s.db, conMarketplace: tieneModulo(s.session.user, 'marketplace_fb') && !(await esDemo(s.db)) } as const
}

/** Los mismos permisos sin usar la base (`db` se conecta recién con la primera consulta): para lo que baja archivos. */
export async function sesionChatsSinBase() {
  const { session, db } = await getSessionDb()
  if (!session || !db) return { error: NextResponse.json({ error: 'No autorizado' }, { status: 401 }) } as const
  if (!tieneModulo(session.user, 'chats')) {
    return { error: NextResponse.json({ error: 'Tu empresa no tiene el módulo Chats' }, { status: 403 }) } as const
  }
  if (!puede(session.user, 'ver_chats')) {
    return { error: NextResponse.json({ error: 'No tienes permiso para ver los Chats (lo da un administrador en Usuarios)' }, { status: 403 }) } as const
  }
  return { session, db } as const
}

/** Conectar páginas de Facebook / Instagram: desde Chats o desde Marketplace → Mensajes, con el permiso «Conectar cuentas». */
export async function sesionConectarMeta() {
  const c = await sesionChats()
  const s = 'error' in c ? await sesionMarketplace() : c
  if ('error' in s) return s
  if (!puede(s.session.user, 'ml_cuentas')) {
    return { error: NextResponse.json({ error: 'Para conectar Instagram y Facebook hace falta el permiso «Conectar cuentas» (Usuarios → Permisos)' }, { status: 403 }) } as const
  }
  return { session: s.session, db: s.db } as const
}

/** Stock (alertas de stock): sesión de Preguntas (conexiones de ML) + su módulo `alertas_stock`. */
export async function sesionStock(permiso?: Permiso) {
  const s = await sesionPreguntas(permiso)
  if ('error' in s) return s
  if (!tieneModulo(s.session.user, 'alertas_stock')) {
    return { error: NextResponse.json({ error: 'Tu empresa no tiene el módulo Stock' }, { status: 403 }) } as const
  }
  return s
}

/** La empresa de la sesión todavía no conectó ninguna cuenta de MercadoLibre (las pantallas de
 *  Automatizaciones muestran entonces components/automatizaciones/SinCuentaML). */
export async function sinCuentasML(session: Session) {
  const { rowCount } = await dbDeSesion(session).query(`SELECT 1 FROM ml_conexiones WHERE estado = 'activa' LIMIT 1`)
  return rowCount === 0
}
