'use client'
import Link from '@/components/ui/Link'
import { useRef } from 'react'
import { useMenuOjos, OjoCuenta, PieOjos } from '@/components/layout/OjosCuentas'

export interface CuentaML { id: number; nickname: string; estado: string; con_error: boolean }

// Botón del encabezado de Automatizaciones (mismo estilo que los botones secundarios y el menú de la
// cuenta): cuántas cuentas de MercadoLibre hay y, al tocarlo, cuáles + conectar otra. Manejarlas
// (desconectar, reconectar, link para otra PC) está en su pantalla, /cuentas-ml.
// 09-12 (mig. 217, lib/cuentaVista.ts): con 2 o más cuentas activas, cada una tiene su ojo para ocultarla en el sistema.
// Cada usuario elige las suyas y queda guardado en él (celular y PC iguales); se aplica al cerrar el menú.
export default function CuentasConectadas({ cuentas, esAdmin, ocultas = [] }: { cuentas: CuentaML[]; esAdmin: boolean; ocultas?: number[] }) {
  const elegibles = cuentas.filter(c => c.estado === 'activa')
  const conOjos = elegibles.length >= 2
  const caja = useRef<HTMLDivElement>(null)
  const m = useMenuOjos(caja, ocultas, elegibles.map(c => c.id))

  const activas = elegibles.length
  const visibles = activas - ocultas.length
  const filtrando = conOjos && ocultas.length > 0
  const conProblema = cuentas.filter(c => c.estado !== 'activa' || c.con_error).length
  const fila = 'flex items-center gap-2 px-3 py-2 rounded-md text-sm transition-colors'

  return (
    <div ref={caja} className="relative">
      <button type="button" onClick={m.abrirCerrar} aria-haspopup="menu" aria-expanded={m.abierto}
        className={`btn-secondary ${m.abierto && !filtrando ? '!bg-suave !border-linea-fuerte' : ''} ${filtrando ? '!border-info-linea-media !bg-info-fondo !text-info-texto-fuerte' : ''}`}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round"
          strokeLinejoin="round" className={`w-4 h-4 ${filtrando ? 'text-info-texto-suave' : 'text-texto-tenue'}`}>
          {filtrando
            ? <><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>
            : <><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></>}
        </svg>
        {filtrando ? <>Viendo <b className="font-semibold num">{visibles} de {activas}</b></> : 'Cuentas de MercadoLibre'}
        {!filtrando && (
          <span className={`min-w-[1.25rem] h-5 px-1.5 rounded-full text-xs font-semibold flex items-center justify-center num ${
            conProblema ? 'bg-problema-vivo text-sobre-color' : 'bg-relleno text-texto-medio'}`}
            title={conProblema ? `${conProblema} con problema` : undefined}>{activas}</span>
        )}
        {filtrando && conProblema > 0 && <span className="w-2 h-2 rounded-full bg-problema-vivo" title={`${conProblema} con problema`} />}
        <svg viewBox="0 0 24 24" className={`w-4 h-4 text-texto-apagado transition-transform ${m.abierto ? 'rotate-180' : ''}`}
          fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </button>

      {m.abierto && (
        <div role="menu" className="absolute right-0 top-full mt-1.5 w-72 max-w-[calc(100vw-2rem)] bg-tarjeta border border-linea rounded-xl shadow-lg p-1.5 z-30">
          <p className="px-3 pt-1.5 pb-1 text-xs font-medium text-texto-tenue">Conectadas al sistema</p>
          {cuentas.map(c => {
            const mal = c.estado !== 'activa' || c.con_error
            const oculta = conOjos && c.estado === 'activa' && m.ocultas.has(c.id)
            return (
              <div key={c.nickname} className={`${fila} text-texto`}>
                <span className={`truncate font-medium transition-opacity ${oculta ? 'opacity-40' : ''}`}>{c.nickname}</span>
                <span className={`ml-auto text-xs ${mal ? 'text-problema-texto-suave font-medium' : 'text-texto-apagado'} ${oculta && !mal ? 'opacity-60' : ''}`}>
                  {c.estado !== 'activa' ? 'Desconectada' : c.con_error ? 'Con error' : oculta ? 'Oculta' : 'Conectada'}
                </span>
                {conOjos && c.estado === 'activa' && (
                  <OjoCuenta nickname={c.nickname} oculta={oculta} onClick={() => m.alternar(c.id)} disabled={m.aplicando} />
                )}
              </div>
            )
          })}
          {conOjos && (
            <>
              <PieOjos m={m} />
              {!m.pendiente && !m.aplicando && !m.aviso && (
                <p className="px-3 pb-1.5 pt-0.5 text-xs text-texto-apagado">
                  Con el ojo ocultas una cuenta en Preguntas, Mensajes, Stock, Calificaciones, Publicaciones, Pagos ME y las ventas del Inicio. Queda guardado en tu usuario.
                </p>
              )}
            </>
          )}
          {esAdmin && (
            <>
              <div className="my-1 border-t border-linea-suave" />
              <a href="/conectar" role="menuitem" className={`${fila} text-texto-medio hover:bg-suave`}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="w-4 h-4 text-texto-tenue"><path d="M12 5v14M5 12h14" /></svg>
                Conectar otra cuenta
              </a>
              <Link href="/cuentas-ml" role="menuitem" onClick={m.abrirCerrar} className={`${fila} text-texto-medio hover:bg-suave`}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 text-texto-tenue">
                  <circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
                Administrar cuentas
              </Link>
            </>
          )}
        </div>
      )}
    </div>
  )
}
