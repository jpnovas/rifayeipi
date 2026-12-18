import { useEffect, type ReactNode } from 'react'
import {
  Cloud,
  CloudOff,
  Dices,
  LayoutDashboard,
  Settings2,
  ShieldCheck,
  Ticket,
  Trophy,
  Users,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { RAFFLE_STATUS_LABELS, RAFFLE_STATUS_STYLES } from '../domain/labels'
import { cn } from './ui'
import type { Page } from '../lib/router'

const NAV: { page: Page; label: string; shortLabel: string; icon: typeof LayoutDashboard }[] = [
  { page: 'dashboard', label: 'Panel ejecutivo', shortLabel: 'Panel', icon: LayoutDashboard },
  { page: 'tickets', label: 'Boletas', shortLabel: 'Boletas', icon: Ticket },
  { page: 'sellers', label: 'Vendedores', shortLabel: 'Vendedores', icon: Users },
  { page: 'draw', label: 'Centro de Jugada', shortLabel: 'Agencia', icon: Dices },
  { page: 'config', label: 'Configuración', shortLabel: 'Config', icon: Settings2 },
]

export function Layout({
  page,
  onNavigate,
  children,
}: {
  page: Page
  onNavigate: (page: Page) => void
  children: ReactNode
}) {
  const config = useAppStore((state) => state.config)
  const saving = useAppStore((state) => state.saving)
  const storageMode = useAppStore((state) => state.storageMode)
  const storageWarning = useAppStore((state) => state.storageWarning)
  const lastError = useAppStore((state) => state.lastError)

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [page])

  return (
    <div className="min-h-screen lg:flex">
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 flex-col overflow-hidden bg-gradient-to-b from-pitch-950 via-pitch-900 to-pitch-950 text-white lg:flex">
        <div className="pointer-events-none absolute -right-16 top-24 h-64 w-64 rounded-full bg-pitch-500/10 blur-3xl" />
        <div className="flex items-center gap-3 px-5 pb-5 pt-6">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-pitch-400/15 ring-1 ring-inset ring-pitch-400/30">
            <ShieldCheck className="h-6 w-6 text-pitch-300" strokeWidth={2.2} />
          </span>
          <div>
            <p className="font-display text-lg font-bold leading-none tracking-tight">RifaBlindada</p>
            <p className="mt-1 text-[11px] font-medium uppercase tracking-[0.18em] text-pitch-300/80">
              Club
            </p>
          </div>
        </div>

        <div className="mx-4 mb-5 rounded-2xl bg-white/5 p-3.5 ring-1 ring-inset ring-white/10">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[11px] font-semibold uppercase tracking-wide text-pitch-300">
              Rifa activa
            </span>
            {config && (
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-[10px] font-bold',
                  RAFFLE_STATUS_STYLES[config.status],
                )}
              >
                {RAFFLE_STATUS_LABELS[config.status]}
              </span>
            )}
          </div>
          <p className="mt-1.5 line-clamp-2 text-sm font-semibold leading-snug text-white">
            {config?.title ?? 'Sin rifa configurada'}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-pitch-200/70">{config?.clubName}</p>
        </div>

        <nav className="flex-1 space-y-1 px-3">
          {NAV.map((item) => {
            const active = item.page === page
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => onNavigate(item.page)}
                className={cn(
                  'group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition',
                  active
                    ? 'bg-white text-pitch-900 shadow-sm'
                    : 'text-pitch-100/80 hover:bg-white/10 hover:text-white',
                )}
              >
                <item.icon
                  className={cn('h-[18px] w-[18px]', active ? 'text-pitch-700' : 'text-pitch-300')}
                  strokeWidth={2.1}
                />
                {item.label}
                {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-pitch-500" />}
              </button>
            )
          })}
        </nav>

        <div className="m-3 space-y-3 rounded-2xl bg-black/15 p-3 text-[11px] ring-1 ring-inset ring-white/10">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-semibold text-pitch-100">
              {storageMode === 'firestore' ? (
                <Cloud className="h-3.5 w-3.5 text-pitch-300" />
              ) : (
                <CloudOff className="h-3.5 w-3.5 text-amber-300" />
              )}
              {storageMode === 'firestore' ? 'Firestore' : 'Modo local'}
            </span>
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                saving ? 'animate-pulse bg-amber-300' : 'bg-pitch-400',
              )}
            />
          </div>
          <p className="leading-relaxed text-pitch-200/60">
            {storageMode === 'firestore'
              ? 'Sincronización con caché offline activa.'
              : 'Los datos quedan en este dispositivo. Exportá un respaldo.'}
          </p>
          <div className="flex items-center gap-1.5 border-t border-white/10 pt-2 text-pitch-200/50">
            <Trophy className="h-3.5 w-3.5" />
            <span>Motor de cobertura unificado v2.0</span>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="no-print sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200/80 bg-white/85 px-4 py-3 backdrop-blur lg:hidden">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-pitch-800 text-white">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold leading-none text-slate-900">RifaBlindada</p>
              <p className="mt-0.5 max-w-[190px] truncate text-[10px] text-slate-500">
                {config?.title}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {saving && <span className="text-[10px] font-medium text-amber-600">Guardando…</span>}
            <span
              className={cn(
                'flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold ring-1 ring-inset',
                storageMode === 'firestore'
                  ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                  : 'bg-amber-50 text-amber-700 ring-amber-200',
              )}
            >
              {storageMode === 'firestore' ? (
                <Cloud className="h-3 w-3" />
              ) : (
                <CloudOff className="h-3 w-3" />
              )}
              {storageMode === 'firestore' ? 'Nube' : 'Local'}
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-10 lg:pt-8">
          {storageWarning && (
            <div className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900 ring-1 ring-inset ring-amber-200">
              <strong className="font-semibold">Atención:</strong> {storageWarning}
            </div>
          )}
          {lastError && !storageWarning && (
            <div className="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-xs leading-relaxed text-rose-900 ring-1 ring-inset ring-rose-200">
              <strong className="font-semibold">Último error:</strong> {lastError}
            </div>
          )}
          <div key={page} className="animate-fade-in">
            {children}
          </div>
        </main>
      </div>

      <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-lg items-stretch justify-around px-1">
          {NAV.map((item) => {
            const active = item.page === page
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => onNavigate(item.page)}
                className={cn(
                  'relative flex flex-1 flex-col items-center gap-1 px-1 py-2.5 text-[10px] font-semibold transition',
                  active ? 'text-pitch-800' : 'text-slate-400',
                )}
              >
                {active && <span className="absolute top-0 h-0.5 w-8 rounded-full bg-pitch-600" />}
                <item.icon className="h-5 w-5" strokeWidth={active ? 2.3 : 1.9} />
                {item.shortLabel}
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
