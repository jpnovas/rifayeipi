import { useAppStore } from '../store/useAppStore'
import { PageHeader } from '../components/PageHeader'
import { AgencyPlayView } from '../components/AgencyPlayView'

export function DrawDayPage() {
  const config = useAppStore((state) => state.config)!
  const tickets = useAppStore((state) => state.tickets)

  return (
    <div>
      <PageHeader
        eyebrow="Centro de Jugada"
        title="Armar jugada agencia"
        description={`${config.title} · Elegí una fecha y obtené la lista exacta de terminaciones y montos a apostar en la agencia, agrupada por turno y condición de participación.`}
      />
      <AgencyPlayView
        config={config}
        tickets={tickets}
        title="Jugada del día por fecha"
        subtitle="Se incluyen solo boletas activas según la condición de cada premio. Las boletas suspendidas, caídas, devueltas o disponibles quedan fuera. Podés copiar la jugada o exportarla a Excel/PDF."
      />
    </div>
  )
}
