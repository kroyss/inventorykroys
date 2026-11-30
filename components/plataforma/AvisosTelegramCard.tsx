'use client'
import { useEffect, useState } from 'react'
import Link from '@/components/ui/Link'
import { useConfirm } from '@/components/ui/ConfirmProvider'

// Plataforma → Interno: los avisos por Telegram se prueban primero en la organización de la
// plataforma; este interruptor los abre a todas las empresas (Fundadores).
export default function AvisosTelegramCard({ embebido = false, onResumen }: {
  /** 30-11: dentro de Interno (sección plegable), sin tarjeta ni título propios. */
  embebido?: boolean
  /** El estado en una línea para la cabecera de la sección. */
  onResumen?: (texto: string) => void
} = {}) {
  const confirmar = useConfirm()
  const [d, setD] = useState<{ configurado: boolean; abierto: boolean; conectados: { propios: number; clientes: number } } | null>(null)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    fetch('/api/plataforma/avisos-telegram').then(r => r.ok ? r.json() : null).then(setD).catch(() => {})
  }, [])

  useEffect(() => {
    if (!d || !onResumen) return
    onResumen(!d.configurado ? 'Bot sin configurar en este servidor'
      : `${d.abierto ? 'Abierto a todas las empresas' : 'Solo tu organización'} · ${d.conectados.propios} de tu equipo${d.abierto ? ` y ${d.conectados.clientes} de clientes` : ''} conectados`)
  }, [d, onResumen])

  const cambiar = async () => {
    if (!d) return
    const abrir = !d.abierto
    if (abrir && !await confirmar({
      title: 'Abrir avisos por Telegram a todos',
      message: 'Todos los usuarios de todas las empresas verán "Mis avisos" en el menú de su cuenta y podrán conectar su Telegram.',
      confirmText: 'Abrir a todos',
    })) return
    setGuardando(true)
    const r = await fetch('/api/plataforma/avisos-telegram', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ abierto: abrir }) })
    if (r.ok) setD({ ...d, abierto: abrir })
    setGuardando(false)
  }

  if (!d) return null
  return (
    <section className={`flex flex-wrap items-center gap-4 ${embebido ? '' : 'rounded-xl border border-neutral-200 bg-white p-4 shadow-sm'}`}>
      <div className="min-w-0 flex-1">
        {!embebido && <h3 className="font-semibold text-neutral-900">Avisos por Telegram</h3>}
        <p className="text-sm text-neutral-500">
          {!d.configurado ? 'El bot no está configurado en este servidor (falta TELEGRAM_BOT_TOKEN).'
            : d.abierto ? 'Abiertos a todas las empresas.' : 'Solo tu organización (en prueba). Los clientes todavía no los ven.'}
          {d.configurado && <> · Conectados: <b className="text-neutral-800">{d.conectados.propios}</b> de tu equipo
            {d.abierto && <>, <b className="text-neutral-800">{d.conectados.clientes}</b> de clientes</>}.</>}
          {' '}<Link href="/mi-cuenta#mis-avisos" className="text-sky-700 hover:underline underline-offset-2">Mis avisos</Link>
        </p>
      </div>
      {d.configurado && (
        <button onClick={cambiar} disabled={guardando} className={d.abierto ? 'btn-secondary text-sm' : 'btn-primary text-sm'}>
          {guardando ? 'Guardando…' : d.abierto ? 'Volver a solo mi organización' : 'Abrir a todas las empresas'}
        </button>
      )}
    </section>
  )
}
