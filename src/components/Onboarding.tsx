import { useRef, useState } from 'react'
import {
  ArrowRight,
  Cloud,
  CloudOff,
  FileJson,
  Loader2,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { parseSnapshotFile } from '../services/backup'
import { isFirebaseConfigured } from '../services/firebase'
import { Button } from './ui'

export function Onboarding() {
  const loadDemo = useAppStore((state) => state.loadDemo)
  const createBlank = useAppStore((state) => state.createBlank)
  const importSnapshot = useAppStore((state) => state.importSnapshot)
  const saving = useAppStore((state) => state.saving)
  const storageMode = useAppStore((state) => state.storageMode)
  const [busy, setBusy] = useState<'demo' | 'blank' | 'import' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const run = async (kind: 'demo' | 'blank', action: () => Promise<void>) => {
    setBusy(kind)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar la rifa.')
    } finally {
      setBusy(null)
    }
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setBusy('import')
    setError(null)
    try {
      const text = await file.text()
      const snapshot = parseSnapshotFile(text)
      await importSnapshot(snapshot)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'El archivo no pudo importarse.')
    } finally {
      setBusy(null)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-950">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(33,162,104,0.35),transparent_45%),radial-gradient(circle_at_85%_75%,rgba(16,104,68,0.4),transparent_50%)]" />
      <div className="absolute inset-0 opacity-[0.04] [background-image:linear-gradient(to_right,white_1px,transparent_1px),linear-gradient(to_bottom,white_1px,transparent_1px)] [background-size:48px_48px]" />
      <div className="relative mx-auto flex min-h-screen max-w-6xl flex-col items-center justify-center px-5 py-12 lg:flex-row lg:gap-16 lg:py-16">
        <div className="w-full max-w-xl text-white">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-inset ring-white/15">
              <ShieldCheck className="h-7 w-7 text-pitch-300" />
            </span>
            <div>
              <p className="font-display text-2xl font-bold leading-none">RifaBlindada</p>
              <p className="mt-1 text-xs font-semibold uppercase tracking-[0.22em] text-pitch-300">
                Club
              </p>
            </div>
          </div>
          <h1 className="mt-8 font-display text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
            Tu rifa, <span className="text-pitch-300">blindada</span>.<br />
            La cobertura, resuelta.
          </h1>
          <p className="mt-4 max-w-lg text-sm leading-relaxed text-slate-300 sm:text-base">
            Gestión integral de boletas, vendedores y cobranza con cálculo automático de la
            jugada de quiniela necesaria para cubrir todos los premios. Un motor paramétrico,
            sin planillas paralelas.
          </p>
          <ul className="mt-7 space-y-3 text-sm text-slate-200">
            {[
              'Cobertura exacta el día del sorteo, agrupada y sin duplicados.',
              'Ciclo de vida completo: cuotas, caídas, devoluciones y reventa.',
              'Bono Contado en dos etapas: Vespertina y reinversión Nocturna.',
              'Exportación a Excel/PDF y respaldo JSON. Firebase con modo offline.',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <span className="mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-pitch-400/20">
                  <span className="h-1.5 w-1.5 rounded-full bg-pitch-300" />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-10 w-full max-w-md lg:mt-0">
          <div className="rounded-3xl bg-white p-6 shadow-2xl ring-1 ring-white/20">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-xl font-bold text-slate-900">Empezar</h2>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                {storageMode === 'firestore' ? (
                  <Cloud className="h-3 w-3 text-emerald-600" />
                ) : (
                  <CloudOff className="h-3 w-3 text-amber-500" />
                )}
                {storageMode === 'firestore' ? 'Firestore' : 'Local'}
              </span>
            </div>
            <p className="mt-1 text-sm leading-relaxed text-slate-500">
              Elegí cómo querés arrancar. Todo se puede modificar después desde Configuración.
            </p>

            {error && (
              <div className="mt-4 rounded-xl bg-rose-50 px-3.5 py-3 text-xs leading-relaxed text-rose-800 ring-1 ring-inset ring-rose-200">
                {error}
              </div>
            )}

            <div className="mt-5 space-y-3">
              <button
                type="button"
                disabled={saving || busy !== null}
                onClick={() => run('demo', loadDemo)}
                className="group flex w-full items-center gap-3 rounded-2xl bg-pitch-800 p-4 text-left text-white transition hover:bg-pitch-900 disabled:opacity-60"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10">
                  {busy === 'demo' ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Sparkles className="h-5 w-5 text-pitch-200" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">Cargar datos de prueba</span>
                  <span className="mt-0.5 block text-xs text-pitch-200/80">
                    50 boletas en todos los estados + cobertura lista para validar.
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-pitch-200 transition group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                disabled={saving || busy !== null}
                onClick={() => run('blank', createBlank)}
                className="flex w-full items-center gap-3 rounded-2xl bg-white p-4 text-left ring-1 ring-inset ring-slate-200 transition hover:bg-slate-50 disabled:opacity-60"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100">
                  {busy === 'blank' ? (
                    <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
                  ) : (
                    <FileJson className="h-5 w-5 text-slate-500" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-800">
                    Crear una rifa en blanco
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    Configuración precargada, lista para ajustar club y premios.
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
              </button>

              <div className="relative py-1 text-center">
                <span className="relative z-10 bg-white px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  o continuar
                </span>
                <span className="absolute inset-x-0 top-1/2 h-px bg-slate-200" />
              </div>

              <Button
                variant="secondary"
                size="lg"
                className="w-full"
                disabled={saving || busy !== null}
                onClick={() => fileRef.current?.click()}
              >
                {busy === 'import' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                Importar respaldo JSON
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(event) => onFile(event.target.files?.[0])}
              />
            </div>

            <p className="mt-5 text-[11px] leading-relaxed text-slate-400">
              {isFirebaseConfigured
                ? 'Firebase está configurado. Los cambios se sincronizan y quedan disponibles offline.'
                : 'Sin credenciales de Firebase: la app funciona en modo local y podés exportar un respaldo en cualquier momento. Configurá .env para conectar Firestore.'}
            </p>
          </div>
          <p className="mt-4 text-center text-[11px] text-slate-400">
            RifaBlindada Club · Motor de cobertura para quiniela oficial
          </p>
        </div>
      </div>
    </div>
  )
}
