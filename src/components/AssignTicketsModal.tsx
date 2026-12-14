import { useEffect, useMemo, useState } from 'react'
import { Loader2, PackagePlus } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { Button, Field, Input, Modal, Select } from './ui'
import { formatNumber } from '../domain/format'

export function AssignTicketsModal({
  open,
  onClose,
  defaultSellerId,
}: {
  open: boolean
  onClose: () => void
  defaultSellerId?: string | null
}) {
  const config = useAppStore((state) => state.config)!
  const sellers = useAppStore((state) => state.sellers)
  const tickets = useAppStore((state) => state.tickets)
  const assign = useAppStore((state) => state.assignTicketsToSeller)
  const [sellerId, setSellerId] = useState('')
  const [from, setFrom] = useState('1')
  const [to, setTo] = useState('50')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    const initialSeller = sellers.find((seller) => seller.id === defaultSellerId) ?? sellers[0]
    setSellerId(initialSeller?.id ?? '')
    if (initialSeller) {
      setFrom(String(initialSeller.assignedTicketRange.from))
      setTo(String(initialSeller.assignedTicketRange.to))
    } else {
      setFrom('1')
      setTo('50')
    }
    setError(null)
  }, [open, defaultSellerId, sellers])

  const start = Math.max(1, Number(from) || 1)
  const end = Math.max(start, Number(to) || start)
  const available = useMemo(
    () =>
      tickets.filter(
        (ticket) =>
          ticket.ticketNumber >= start &&
          ticket.ticketNumber <= end &&
          ticket.status === 'AVAILABLE' &&
          !ticket.sellerId,
      ).length,
    [tickets, start, end],
  )

  const handle = async () => {
    setBusy(true)
    setError(null)
    try {
      const count = await assign(sellerId, start, end)
      if (count > 0) {
        onClose()
      } else {
        setError('No hay boletas disponibles en ese rango. Probá con otro lote.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo asignar el talonario.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Asignar talonario a vendedor"
      subtitle="Las boletas quedan disponibles, a nombre del vendedor, para su venta."
      size="md"
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500">
            {formatNumber(available)} boletas disponibles en el rango
          </span>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              Cancelar
            </Button>
            <Button onClick={handle} disabled={busy || !sellerId || available === 0}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <PackagePlus className="h-4 w-4" />}
              Asignar
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="Vendedor / subcomisión">
          <Select value={sellerId} onChange={(event) => setSellerId(event.target.value)}>
            <option value="">Seleccionar vendedor…</option>
            {sellers.map((seller) => (
              <option key={seller.id} value={seller.id}>
                {seller.name} ({seller.assignedTicketRange.from}-{seller.assignedTicketRange.to})
              </option>
            ))}
          </Select>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Desde boleta" hint={`Máximo ${config.totalTickets}`}>
            <Input
              type="number"
              min={1}
              max={config.totalTickets}
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </Field>
          <Field label="Hasta boleta" hint={`Máximo ${config.totalTickets}`}>
            <Input
              type="number"
              min={1}
              max={config.totalTickets}
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </Field>
        </div>

        <div className="rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-inset ring-slate-100">
          <p className="text-xs leading-relaxed text-slate-500">
            Se entregan las boletas disponibles sin vendedor del rango{' '}
            <strong className="text-slate-800">
              {start}–{end}
            </strong>
            . Podés reclamarlas luego desde Vendedores o desde la lista de boletas.
          </p>
        </div>

        {sellers.length === 0 && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Primero agregá un vendedor desde la sección Vendedores.
          </p>
        )}
        {error && (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{error}</p>
        )}
      </div>
    </Modal>
  )
}
