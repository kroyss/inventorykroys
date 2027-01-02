'use client'
import { useCallback, useEffect, useState } from 'react'
import { useConfirm } from '@/components/ui/ConfirmProvider'

// Plataforma → ficha del cliente → «Prueba de Inventario» (21-11-2026, mig. 193). El dueño prende la OFERTA a quien
// quiera (el piloto: SHOPIT_VE); el cliente ve el aviso arriba y la activa él mismo (15 días, una vez). Aquí se ve en
// qué va: ofrecida, corriendo (días que quedan), terminada o ya con Completo.
interface Estado { oferta: boolean; desde: string | null; hasta: string | null; quedan: number | null; conInventario: boolean; plan: string | null; interna: boolean; basico: boolean }
const ddmm = (f: string) => f.split('-').reverse().join('/')

export default function InventarioCliente({ organizacionId, onCambio, onError }: { organizacionId: number; onCambio: (msg: string) => void; onError: (e: string) => void }) {
  const confirm = useConfirm()
  const [e, setE] = useState<Estado | null | 'no'>(null)
  const [guardando, setGuardando] = useState(false)
  const cargar = useCallback(() => {
    fetch(`/api/plataforma/organizaciones/${organizacionId}/inventario`).then(r => r.ok ? r.json() : 'no').then(setE).catch(() => setE('no'))
  }, [organizacionId])
  useEffect(() => { cargar() }, [cargar])
  if (e === 'no') return <p className="text-xs text-texto-apagado">No aplica a esta cuenta.</p>
  if (!e) return <p className="text-xs text-texto-apagado">Cargando…</p>

  const enviar = async (body: { oferta: boolean } | { basico: boolean }, ok: string) => {
    setGuardando(true)
    const r = await fetch(`/api/plataforma/organizaciones/${organizacionId}/inventario`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }).catch(() => null)
    setGuardando(false)
    if (!r?.ok) { onError((await r?.json().catch(() => null))?.error ?? 'No se pudo guardar'); return }
    onCambio(ok)
    cargar()
  }
  const alternar = () => enviar({ oferta: !e.oferta }, !e.oferta ? 'Oferta de Inventario prendida: el admin la verá arriba' : 'Oferta de Inventario apagada')
  const alternarBasico = async () => {
    if (e.basico && !await confirm({ title: '¿Apagar el Inventario Básico?', message: 'Deja de ver el espacio Inventario (si no tiene el Completo). Sus datos quedan.', confirmText: 'Apagar' })) return
    enviar({ basico: !e.basico }, !e.basico ? 'Inventario Básico prendido' : 'Inventario Básico apagado')
  }
  // 03-12: en qué está hoy. El Completo manda; el Básico queda en espera mientras lo tenga y vuelve solo si lo pierde.
  const ahora = e.conInventario ? 'Inventario Completo' : e.basico ? 'Inventario Básico' : 'Solo Automatizaciones'

  const situacion = e.plan === 'completo' ? 'Ya tiene plan Completo (Inventario incluido).'
    : e.hasta && (e.quedan ?? -1) >= 0 ? `Prueba activa: del ${ddmm(e.desde!)} al ${ddmm(e.hasta)} (quedan ${e.quedan} días).`
    : e.hasta ? `La prueba terminó el ${ddmm(e.hasta)}${e.conInventario ? '' : ' (Inventario apagado; datos guardados)'}.`
    : e.conInventario ? 'Ya tiene Inventario (dado a mano): no necesita la oferta.'
    : e.oferta ? 'Ofrecida: todavía no la activó.' : 'Sin ofrecer.'

  return (
    <div className="rounded-xl border border-linea bg-tarjeta px-3 py-2.5 space-y-3">
      <p className="text-sm text-texto-medio">Ahora ve: <b className={`rounded-full px-2 py-0.5 text-xs font-semibold ${e.conInventario ? 'bg-bien-fondo text-bien-texto-medio ring-1 ring-bien-linea' : e.basico ? 'bg-info-fondo text-info-texto-medio ring-1 ring-info-linea' : 'bg-relleno text-texto-medio'}`}>{ahora}</b></p>
      <label className="flex items-center justify-between gap-3 text-sm">
        <span>
          <span className="font-medium text-texto">Inventario Básico</span>
          <span className="block text-xs text-texto-tenue">
            {e.conInventario
              ? (e.basico ? 'En espera: tiene el Completo. Si lo pierde (termina la prueba o baja de plan), vuelve solo al Básico.' : 'Tiene el Completo. Prenderlo lo deja en espera, por si algún día pierde el Completo.')
              : 'Se llena solo desde MercadoLibre: Inicio, Reportes, Publicaciones, Promociones, Catálogo PDF y Presupuestos.'}
          </span>
        </span>
        <button type="button" role="switch" aria-checked={e.basico} disabled={guardando} onClick={alternarBasico}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${e.basico ? 'bg-info-vivo' : 'bg-relleno-intenso'}`}>
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-perilla shadow transition-all ${e.basico ? 'left-[22px]' : 'left-0.5'}`} />
        </button>
      </label>
      <label className="flex items-center justify-between gap-3 border-t border-linea-suave pt-3 text-sm">
        <span>
          <span className="font-medium text-texto">Ofrecer Inventario Completo</span>
          <span className="block text-xs text-texto-tenue">Aviso arriba con «Probar gratis» (15 días) y el plan Completo en su Mi plan. Al activarlo pasa al Completo sin tocar nada más.</span>
        </span>
        <button type="button" role="switch" aria-checked={e.oferta} disabled={guardando} onClick={alternar}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${e.oferta ? 'bg-bien-vivo' : 'bg-relleno-intenso'}`}>
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-perilla shadow transition-all ${e.oferta ? 'left-[22px]' : 'left-0.5'}`} />
        </button>
      </label>
      <p className="text-xs text-texto-suave">{situacion}</p>
      {e.interna && <p className="text-xs text-atencion-texto">Cuenta interna: no vence, el Inventario no se apaga solo.</p>}
    </div>
  )
}
