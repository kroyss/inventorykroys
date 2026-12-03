'use client'
import { useEffect, useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import type { UserRole, Country } from '@/lib/types'
import { rutaHabilitada } from '@/lib/modulos'
import { puede, rutaPermitida, type Permiso } from '@/lib/permisos'

interface Command {
  label: string
  hint: string
  action: () => void
  permiso?: Permiso
  countries: string[]
}

export default function CommandPalette({ role, permisos, country, modulos }: { role: UserRole; permisos: string[]; country: Country; modulos: string[] }) {
  const router = useRouter()
  const [open, setOpen]   = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)

  // Toggle with Cmd/Ctrl+K
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(o => !o)
      }
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => { if (open) { setQuery(''); setActive(0) } }, [open])

  const go = (href: string) => Object.assign(() => { setOpen(false); router.push(href) }, { href })

  const commands = useMemo<Command[]>(() => [
    { label: 'Ir a Inicio',       hint: 'Dashboard', action: go('/dashboard'),  countries: ['VE','CO'] },
    { label: 'Ir a Ventas',       hint: 'Navegar',   action: go('/ventas'),     countries: ['VE','CO'] },
    { label: 'Ir a Inventario',   hint: 'Navegar',   action: go('/inventario'), countries: ['VE','CO'] },
    { label: 'Ir a Despachos',    hint: 'Navegar',   action: go('/despachos'),  countries: ['VE'] },
    { label: 'Ir a Facturas',     hint: 'Navegar',   action: go('/facturas'),   countries: ['VE'] },
    { label: !puede({ role, permisos }, 'compras_editar') ? 'Ir a Recepciones' : 'Ir a Compras', hint: 'Navegar', action: go('/compras'), countries: ['VE','CO'] },
    { label: 'Ir a Productos',    hint: 'Navegar',   action: go('/productos'),  countries: ['VE','CO'] },
    { label: 'Ir a Reportes',     hint: 'Navegar',   action: go('/reportes'),   countries: ['VE','CO'] },
    { label: 'Ir a Ajustes',      hint: 'Navegar',   action: go('/tasas'),      countries: ['VE', 'CO'] },
    { label: 'Ir a Mi cuenta',    hint: 'Navegar',   action: go('/mi-cuenta'),  countries: ['VE', 'CO'] },
    { label: 'Nueva venta',       hint: 'Acción',    action: go('/ventas?new=1'),    countries: ['VE','CO'] },
    { label: 'Nueva compra',      hint: 'Acción',    action: go('/compras?new=1'),   permiso: 'compras_editar' as Permiso,        countries: ['VE','CO'] },
    { label: 'Nuevo producto',    hint: 'Acción',    action: go('/productos?new=1'), countries: ['VE','CO'] },
  ].filter(c => rutaPermitida((c.action as { href?: string }).href?.split('?')[0] ?? '', { role, permisos, modulos })
      && (!c.permiso || puede({ role, permisos, modulos }, c.permiso)) && c.countries.includes(country)
      && !(c.label === 'Ir a Despachos' && !modulos.includes('despachos'))
      && !(c.label === 'Ir a Facturas' && !modulos.includes('facturas'))
      && rutaHabilitada((c.action as { href?: string }).href?.split('?')[0] ?? '', modulos)), [role, permisos, country, modulos, router])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return commands
    return commands.filter(c => c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q))
  }, [commands, query])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center pt-[15vh] bg-black/30"
      onClick={() => setOpen(false)}>
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg mx-4 overflow-hidden"
        onClick={e => e.stopPropagation()}>
        <input
          autoFocus
          value={query}
          onChange={e => { setQuery(e.target.value); setActive(0) }}
          onKeyDown={e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, filtered.length - 1)) }
            if (e.key === 'ArrowUp')   { e.preventDefault(); setActive(a => Math.max(a - 1, 0)) }
            if (e.key === 'Enter')     { e.preventDefault(); filtered[active]?.action() }
          }}
          placeholder="Buscar acción o página…  (Esc para cerrar)"
          className="w-full px-4 py-3 text-sm border-b border-neutral-100 focus:outline-none"
        />
        <ul className="max-h-80 overflow-y-auto py-1">
          {filtered.map((c, i) => (
            <li key={c.label}>
              <button
                onMouseEnter={() => setActive(i)}
                onClick={c.action}
                className={`w-full flex items-center justify-between px-4 py-2 text-sm text-left ${i === active ? 'bg-neutral-100' : ''}`}>
                <span className="text-neutral-800">{c.label}</span>
                <span className="text-xs text-neutral-400">{c.hint}</span>
              </button>
            </li>
          ))}
          {filtered.length === 0 && (
            <li className="px-4 py-6 text-center text-sm text-neutral-400">Sin resultados</li>
          )}
        </ul>
      </div>
    </div>
  )
}
