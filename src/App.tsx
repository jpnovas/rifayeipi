import { useEffect, useRef, useState } from 'react'
import { Loader2, ShieldCheck } from 'lucide-react'
import { useAppStore } from './store/useAppStore'
import { Layout } from './components/Layout'
import { ToastStack } from './components/ToastStack'
import { Onboarding } from './components/Onboarding'
import { DashboardPage } from './pages/DashboardPage'
import { TicketsPage } from './pages/TicketsPage'
import { SellersPage } from './pages/SellersPage'
import { DrawDayPage } from './pages/DrawDayPage'
import { ConfigPage } from './pages/ConfigPage'
import { readPageFromHash, writePageToHash, type Page } from './lib/router'

export default function App() {
  const hydrate = useAppStore((state) => state.hydrate)
  const hydrated = useAppStore((state) => state.hydrated)
  const loading = useAppStore((state) => state.loading)
  const config = useAppStore((state) => state.config)
  const started = useRef(false)
  const [page, setPage] = useState<Page>(readPageFromHash)

  useEffect(() => {
    if (started.current) return
    started.current = true
    void hydrate()
  }, [hydrate])

  useEffect(() => {
    const onHashChange = () => setPage(readPageFromHash())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const navigate = (next: Page) => {
    setPage(next)
    writePageToHash(next)
  }

  if (loading || !hydrated) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-pitch-950 text-white">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-inset ring-white/20">
          <ShieldCheck className="h-8 w-8 text-pitch-300" />
        </span>
        <div className="text-center">
          <p className="font-display text-xl font-bold">RifaBlindada Club</p>
          <p className="mt-1 flex items-center justify-center gap-1.5 text-xs text-pitch-200/70">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Cargando rifa, boletas y configuración…
          </p>
        </div>
      </div>
    )
  }

  if (!config) {
    return (
      <>
        <Onboarding />
        <ToastStack />
      </>
    )
  }

  return (
    <>
      <Layout page={page} onNavigate={navigate}>
        {page === 'dashboard' && <DashboardPage onNavigate={navigate} />}
        {page === 'tickets' && <TicketsPage />}
        {page === 'sellers' && <SellersPage />}
        {page === 'draw' && <DrawDayPage />}
        {page === 'config' && <ConfigPage />}
      </Layout>
      <ToastStack />
    </>
  )
}
