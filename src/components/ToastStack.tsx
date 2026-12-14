import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { cn } from './ui'

export function ToastStack() {
  const toasts = useAppStore((state) => state.toasts)
  const dismiss = useAppStore((state) => state.dismissToast)
  if (toasts.length === 0) return null
  return (
    <div className="no-print pointer-events-none fixed inset-x-4 bottom-24 z-[60] flex flex-col items-center gap-2 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:items-end">
      {toasts.map((toast) => {
        const Icon =
          toast.type === 'success' ? CheckCircle2 : toast.type === 'error' ? AlertCircle : Info
        return (
          <div
            key={toast.id}
            className={cn(
              'pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-xl px-4 py-3 text-sm shadow-lift ring-1 ring-inset animate-slide-up',
              toast.type === 'success' && 'bg-white text-emerald-900 ring-emerald-200',
              toast.type === 'error' && 'bg-white text-rose-900 ring-rose-200',
              toast.type === 'info' && 'bg-white text-slate-800 ring-slate-200',
            )}
          >
            <Icon
              className={cn(
                'mt-0.5 h-[18px] w-[18px] shrink-0',
                toast.type === 'success' && 'text-emerald-600',
                toast.type === 'error' && 'text-rose-600',
                toast.type === 'info' && 'text-sky-600',
              )}
              style={{ width: 18, height: 18 }}
            />
            <p className="flex-1 leading-snug">{toast.message}</p>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Cerrar aviso"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
