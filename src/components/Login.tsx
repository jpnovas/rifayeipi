import { useState } from 'react'
import { signInWithEmailAndPassword } from 'firebase/auth'
import { Loader2, Lock, Mail, ShieldCheck } from 'lucide-react'
import { getFirebaseAuth, isFirebaseConfigured } from '../services/firebase'

export function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    const auth = getFirebaseAuth()
    if (!auth) {
      setError('Firebase no está configurado. Configurá las variables VITE_FIREBASE_* para habilitar el acceso.')
      return
    }
    setLoading(true)
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password)
    } catch (err: any) {
      const code = err?.code as string | undefined
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setError('Correo o contraseña incorrectos.')
      } else if (code === 'auth/too-many-requests') {
        setError('Demasiados intentos. Esperá un momento y volvé a intentar.')
      } else if (code === 'auth/invalid-email') {
        setError('El correo no es válido.')
      } else {
        setError('No se pudo iniciar sesión. Verificá tu conexión e intentá de nuevo.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-pitch-950 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-pitch-900 text-white">
            <ShieldCheck className="h-6 w-6" />
          </span>
          <div>
            <p className="font-display text-xl font-bold text-slate-900">RifaBlindada Club</p>
            <p className="text-xs text-slate-500">Acceso seguro al sistema</p>
          </div>
        </div>

        {!isFirebaseConfigured && (
          <div className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-[12px] leading-relaxed text-amber-800 ring-1 ring-inset ring-amber-200">
            Firebase no está configurado. Para ingresar, se necesitan las variables <code>VITE_FIREBASE_*</code> y un usuario creado en Firebase Auth.
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">Correo electrónico</span>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none ring-0 focus:border-pitch-500"
                placeholder="tu@correo.com"
              />
            </div>
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">Contraseña</span>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none ring-0 focus:border-pitch-500"
                placeholder="••••••••"
              />
            </div>
          </label>

          {error && (
            <div className="rounded-xl bg-rose-50 px-3 py-2 text-[12px] leading-relaxed text-rose-700 ring-1 ring-inset ring-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-pitch-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-pitch-700 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
            {loading ? 'Ingresando…' : 'Ingresar'}
          </button>
        </form>

        <p className="mt-4 text-[11px] leading-relaxed text-slate-400">
          Acceso solo para usuarios autorizados del club. Si no tenés credenciales, pedilas al administrador.
        </p>
      </div>
    </div>
  )
}
