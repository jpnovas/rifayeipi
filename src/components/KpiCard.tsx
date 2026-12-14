import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from './ui'

const TONES = {
  slate: 'bg-slate-100 text-slate-600',
  green: 'bg-pitch-50 text-pitch-700',
  amber: 'bg-amber-50 text-amber-700',
  red: 'bg-rose-50 text-rose-700',
  blue: 'bg-sky-50 text-sky-700',
  violet: 'bg-violet-50 text-violet-700',
} as const

export function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'slate',
  footer,
}: {
  label: string
  value: ReactNode
  hint?: ReactNode
  icon: LucideIcon
  tone?: keyof typeof TONES
  footer?: ReactNode
}) {
  return (
    <div className="card p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', TONES[tone])}>
          <Icon className="h-4 w-4" strokeWidth={2.1} />
        </span>
      </div>
      <p className="mt-2 font-display text-xl font-bold leading-tight tracking-tight text-slate-900 sm:text-2xl">
        {value}
      </p>
      {hint && <p className="mt-1 text-[11px] leading-snug text-slate-500">{hint}</p>}
      {footer && <div className="mt-2.5">{footer}</div>}
    </div>
  )
}
