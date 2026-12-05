import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import UserMenu from './UserMenu'
import { puede, veInventarioBasico } from '@/lib/permisos'
import CountrySwitcher from './CountrySwitcher'
import NavLinks from './NavLinks'
import AprendizajeNav from './AprendizajeNav'
import NovedadesNav from './NovedadesNav'
import AyudaNav from './AyudaNav'
import ActualizarCentral from './ActualizarCentral'
import { gruposDe } from '@/lib/actualizarGrupos'
import EspacioSwitcher from './EspacioSwitcher'
import { MODULOS_AUTOMATIZACIONES } from '@/lib/espacios'
import { dbGlobal } from '@/lib/db'
import { empresasDeUsuario, esDuenoPlataforma, ORGANIZACION_PLATAFORMA } from '@/lib/empresa'
import { esDemoEmpresa } from '@/lib/demo'

export default async function Navbar() {
  const session = await getServerSession(authOptions)
  const role    = session?.user.role    ?? 'user'
  const country = session?.user.country ?? 'VE'
  const empresas = session?.user.id ? await empresasDeUsuario(session.user.id) : []
  // Espacios: Automatizaciones si la empresa tiene alguno de sus módulos; Radar si la
  // cuenta tiene ese producto (users.productos).
  const modulos = session?.user.modulos ?? []
  const conAutomatizaciones = MODULOS_AUTOMATIZACIONES.some(m => modulos.includes(m))
  const { rows: [cuenta] } = session?.user.id
    ? await dbGlobal().query(`SELECT productos FROM users WHERE id = $1`, [session.user.id])
    : { rows: [] as { productos: string[] }[] }
  const conRadar = !!cuenta?.productos?.includes('radar')
  // Empresa de demostración: el menú de la cuenta lleva a /demo (restaurar cada sección).
  const demo = session?.user.empresaId ? await esDemoEmpresa(session.user.empresaId, session.user.country) : false
  // 28-11 (el dueño: cobrar): Mi plan va primero en el menú de la cuenta y avisa cuando al plan o a la prueba le quedan
  // 5 días o menos. Mis avisos ya no va en el menú: está dentro de Mi cuenta.
  const miPlan = role === 'admin' && !!session?.user.organizacionId && session.user.organizacionId !== ORGANIZACION_PLATAFORMA
  const { rows: [plan] } = miPlan
    ? await dbGlobal().query(
        `SELECT CASE WHEN o.interna THEN NULL
                     WHEN o.estado = 'activo' THEN o.plan_hasta - (NOW() AT TIME ZONE 'America/Caracas')::date
                     WHEN o.estado = 'prueba' AND o.prueba_dias IS NULL THEN o.prueba_hasta - (NOW() AT TIME ZONE 'America/Caracas')::date
                END AS quedan
         FROM organizaciones o WHERE o.id = $1`, [session!.user.organizacionId]).catch(() => ({ rows: [] as { quedan: number | null }[] }))
    : { rows: [] as { quedan: number | null }[] }
  const planQuedan = plan?.quedan == null ? null : Number(plan.quedan)

  return (
    <nav className="bg-white border-b border-neutral-200 sticky top-0 z-10 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 h-14 flex items-center gap-2 xl:gap-4">

        <EspacioSwitcher automatizaciones={conAutomatizaciones} inventario={modulos.includes('inventario') || (!!session?.user && veInventarioBasico(session.user))} modulos={modulos} radar={conRadar} />

        <NavLinks role={role} permisos={session?.user.permisos ?? []} country={country} modulos={session?.user.modulos ?? []} />

        <div className="flex items-center gap-2 xl:gap-3 shrink-0 ml-auto">
          {/* 18-11: central de actualización (también en el teléfono): reemplaza los botones de traer de cada pantalla. */}
          <ActualizarCentral grupos={gruposDe(session?.user)} />
          <AprendizajeNav />
          <AyudaNav />
          <NovedadesNav />
          {session?.user.empresaId && !session.user.soporte && (
            <CountrySwitcher actual={session.user.empresaId}
              empresas={empresas.map(e => ({ id: e.id, nombre: e.nombre, country: e.country }))} />
          )}
          {session?.user && (
            <UserMenu nombre={session.user.name ?? 'Cuenta'} rol={role} empresa={session.user.empresaNombre ?? null}
              ajustes={role === 'admin' && modulos.includes('inventario')} usuarios={role === 'admin'}
              plataforma={esDuenoPlataforma(session.user)} demo={demo}
              miPlan={miPlan} planQuedan={planQuedan}
              miIA={modulos.includes('mi_ia') && modulos.includes('preguntas') && puede(session.user, 'automatizaciones_config')} radar={conRadar} />
          )}
        </div>

      </div>
    </nav>
  )
}
