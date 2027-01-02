import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import Navbar from '@/components/layout/Navbar'
import BottomNav from '@/components/layout/BottomNav'
import CommandPalette from '@/components/layout/CommandPalette'
import { ES_STAGING } from '@/lib/entorno'
import { AvisosProvider } from '@/components/layout/Avisos'
import { AvisosCuentaProvider } from '@/components/layout/AvisosCuenta'
import FranjaAviso from '@/components/layout/FranjaAviso'
import TarjetaAvisos from '@/components/layout/TarjetaAvisos'
import AvisoCorteFundador from '@/components/layout/AvisoCorteFundador'
import { avisosDeCuenta } from '@/lib/avisosCuenta'
import { puede } from '@/lib/permisos'
import BienvenidaVideo from '@/components/aprendizaje/BienvenidaVideo'
import AvisoDisco from '@/components/layout/AvisoDisco'
import VerComoBarra from '@/components/layout/VerComoBarra'
import ActividadReal from '@/components/layout/ActividadReal'
import BurbujaAyuda from '@/components/layout/BurbujaAyuda'
import AvisoColaML from '@/components/layout/AvisoColaML'
import AvisoLlegada from '@/components/layout/AvisoLlegada'
import RegistroUso from '@/components/layout/RegistroUso'
import RegistroClics from '@/components/layout/RegistroClics'
import RegistroErrores from '@/components/layout/RegistroErrores'
import CuentaVistaAviso from '@/components/layout/CuentaVistaAviso'
import { Suspense } from 'react'
import { esDuenoPlataforma } from '@/lib/empresa'

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions)
  // Sesión descartada (usuario desactivado / contraseña cambiada, ver lib/auth.ts):
  // la cookie todavía pasa el middleware, así que se corta aquí.
  if (!session?.user) {
    // Volver a la misma sección después de entrar (la ruta la pone proxy.ts en x-ruta).
    const ruta = (await headers()).get('x-ruta')
    redirect(ruta && ruta.startsWith('/') && !ruta.startsWith('//') && ruta !== '/' ? `/login?callbackUrl=${encodeURIComponent(ruta)}` : '/login')
  }
  const role    = session?.user.role    ?? 'user'
  const country = session?.user.country ?? 'VE'
  const modulos = session?.user.modulos ?? []

  // 22-12: los avisos de la cuenta se arman una vez (sin esperar aquí, para no atrasar la pantalla) y los usan la franja, la
  // tarjeta del Inicio y la campana.
  const avisos = avisosDeCuenta({ userId: parseInt(session.user.id, 10), organizacionId: session.user.organizacionId, esAdmin: role === 'admin',
    empresaId: session.user.empresaId, country, puedeReconectar: puede(session.user, 'ml_cuentas') })

  return (
    <AvisosProvider>
    <AvisosCuentaProvider inicial={avisos}>
    <div className="min-h-screen bg-suave">
      {ES_STAGING && (
        <div className="bg-atencion-solido-apagado text-atencion-texto-intenso text-center text-xs font-semibold py-1">
          COPIA DE PRUEBAS (staging) · los cambios aquí no afectan el sistema real · Reportador desactivado
        </div>
      )}
      {session.user.verComo && <VerComoBarra nombre={session.user.verComo.nombre} />}
      {session.user.soporte && <VerComoBarra nombre={session.user.soporte.nombre} empresa={session.user.soporte.empresaNombre} />}
      <Navbar />
      {esDuenoPlataforma(session.user) && <AvisoDisco />}
      <AvisoCorteFundador organizacionId={session.user.organizacionId} esAdmin={role === 'admin'} />
      {/* 22-12: una sola línea y solo si es urgente; lo por vencer va en la tarjeta del Inicio y todo, en la campana. */}
      <FranjaAviso />
      {/* 08-12 (mig. 216): «Viendo A y B (oculta: C) · Cambiar · Ver todas» mientras el usuario oculta alguna cuenta de ML. */}
      {modulos.includes('preguntas') && <CuentaVistaAviso />}
      <main className="max-w-7xl mx-auto px-4 py-6">
        <TarjetaAvisos />
        {children}
      </main>
      <footer className="max-w-7xl mx-auto px-4 pt-2 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-6 text-center text-xs text-texto-apagado">
        © {new Date().getFullYear()} El Comerciante Digital · Todos los derechos reservados
      </footer>
      {/* El primer video de Aprendizaje se abre solo hasta completarlo (no a la organización de la plataforma: lo decide la API). */}
      <BienvenidaVideo />
      <BottomNav role={role} permisos={session.user.permisos} country={country} modulos={modulos} />
      <ActividadReal />
      {/* 06-12: Quién usa qué (Plataforma): anota cada pantalla en segundo plano. Suspense: lee ?tab= de la URL. */}
      <Suspense><RegistroUso /></Suspense>
      <RegistroClics />
      <RegistroErrores />
      {/* Lo que se está mandando a MercadoLibre en segundo plano (lib/colaML.ts). */}
      <AvisoColaML />
      {/* 24-11: «Entró mercancía» después de recibir: lo pausado o en 0 en ML que ya tiene inventario. */}
      <AvisoLlegada />
      {/* Ayuda con IA + Soporte (lib/ayuda.ts, lib/soporte.ts). Suspense: lee ?soporte= de la URL. */}
      <Suspense><BurbujaAyuda /></Suspense>
      <CommandPalette role={role} permisos={session.user.permisos} country={country} modulos={modulos} />
    </div>
    </AvisosCuentaProvider>
    </AvisosProvider>
  )
}
