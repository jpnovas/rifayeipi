import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Download,
  PackagePlus,
  Phone,
  RotateCcw,
  Search,
  Ticket as TicketIcon,
  TicketX,
  X,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import type { OverdueTicketRow, PaymentPlan, TicketStatus } from '../domain/types'
import { formatARS, formatDate, formatNumber } from '../domain/format'
import { ticketLabel } from '../domain/inventory'
import { isTicketOverdue, referenceDateForDateOnly } from '../domain/validation'
import { buildOverdueTickets, getNextPrizeDate } from '../domain/agencyEngine'
import { todayDateOnly } from '../domain/quinielaCalculator'
import { TICKET_STATUS_LABELS } from '../domain/labels'
import { exportCollectionExcel, exportTicketsExcel } from '../exporters/excel'
import { Badge, Button, Card, EmptyState, Input, SegmentedControl, Select, cn } from '../components/ui'
import { PageHeader } from '../components/PageHeader'
import { TicketStatusBadge } from '../components/TicketStatusBadge'
import { TicketModal } from '../components/TicketModal'
import { AssignTicketsModal } from '../components/AssignTicketsModal'
import { ConfirmDialog } from '../components/ConfirmDialog'

const PAGE_SIZE = 24

type StatusFilter = 'ALL' | TicketStatus
type PlanFilter = 'ALL' | 'CASH' | 'INSTALLMENTS' | 'NONE'
type MainView = 'tickets' | 'overdue'
type OverdueFilter = 'today' | 'next'

function dateOnlyLabel(fecha: string): string {
  return formatDate(`${fecha}T12:00:00`)
}

export function TicketsPage() {
  const config = useAppStore((state) => state.config)!
  const tickets = useAppStore((state) => state.tickets)
  const sellers = useAppStore((state) => state.sellers)
  const ledger = useAppStore((state) => state.ledger)
  const notify = useAppStore((state) => state.notify)
  const runOverdueCutoff = useAppStore((state) => state.runOverdueCutoff)
  const releaseAllDefaulted = useAppStore((state) => state.releaseAllDefaulted)
  const releaseReturnedTickets = useAppStore((state) => state.releaseReturnedTickets)
  const suspendTicket = useAppStore((state) => state.suspendTicket)
  const cancelTicket = useAppStore((state) => state.cancelTicket)

  const [view, setView] = useState<MainView>('tickets')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<StatusFilter>('ALL')
  const [sellerFilter, setSellerFilter] = useState('ALL')
  const [planFilter, setPlanFilter] = useState<PlanFilter>('ALL')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<number | null>(null)
  const [assignOpen, setAssignOpen] = useState(false)
  const [bulk, setBulk] = useState<'cutoff' | 'release' | 'returned' | null>(null)
  const [overdueFilter, setOverdueFilter] = useState<OverdueFilter>('today')
  const [cancelTarget, setCancelTarget] = useState<OverdueTicketRow | null>(null)
  const [actionBusy, setActionBusy] = useState<number | null>(null)

  const sellerById = useMemo(
    () => new Map(sellers.map((seller) => [seller.id, seller])),
    [sellers],
  )
  const counts = useMemo(() => {
    const result: Record<string, number> = { ALL: tickets.length }
    for (const ticket of tickets) {
      result[ticket.status] = (result[ticket.status] ?? 0) + 1
    }
    return result
  }, [tickets])
  const overdue = useMemo(
    () => tickets.filter((ticket) => isTicketOverdue(config, ticket)),
    [config, tickets],
  )
  const defaultedCount = counts.DEFAULTED ?? 0
  const returnedCount = counts.RETURNED ?? 0
  const suspendedCount = counts.SUSPENDED ?? 0
  const assignedAvailable = useMemo(
    () => tickets.filter((ticket) => ticket.status === 'AVAILABLE' && ticket.sellerId).length,
    [tickets],
  )

  const today = todayDateOnly()
  const nextDrawDate = useMemo(() => getNextPrizeDate(config, today, true), [config, today])
  const overdueReferenceDate = useMemo(() => {
    if (overdueFilter === 'next' && nextDrawDate) {
      return referenceDateForDateOnly(nextDrawDate)
    }
    return new Date()
  }, [overdueFilter, nextDrawDate])
  const overdueRows = useMemo(
    () => buildOverdueTickets(config, tickets, overdueReferenceDate),
    [config, tickets, overdueReferenceDate],
  )
  const overdueTotal = useMemo(
    () => overdueRows.reduce((sum, row) => sum + row.overdueAmount, 0),
    [overdueRows],
  )

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return tickets.filter((ticket) => {
      if (status !== 'ALL' && ticket.status !== status) return false
      if (sellerFilter !== 'ALL') {
        if (sellerFilter === 'NONE' && ticket.sellerId) return false
        if (sellerFilter !== 'NONE' && ticket.sellerId !== sellerFilter) return false
      }
      if (planFilter !== 'ALL') {
        if (planFilter === 'NONE' && ticket.paymentPlan !== null) return false
        if (planFilter !== 'NONE' && ticket.paymentPlan !== (planFilter as PaymentPlan)) return false
      }
      if (needle) {
        const sellerName = ticket.sellerId ? sellerById.get(ticket.sellerId)?.name ?? '' : ''
        const haystack = [
          ticketLabel(ticket.ticketNumber, config),
          String(ticket.ticketNumber),
          ticket.assignedNumbers.join(' '),
          ticket.buyer?.fullName ?? '',
          ticket.buyer?.phone ?? '',
          sellerName,
        ]
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(needle)) return false
      }
      return true
    })
  }, [tickets, status, sellerFilter, planFilter, search, sellerById, config])

  useEffect(() => {
    setPage(1)
  }, [search, status, sellerFilter, planFilter])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount)
  const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const statusOptions = (
    [
      'ALL',
      'PAID_FULL',
      'IN_PROGRESS',
      'AVAILABLE',
      'RESERVED',
      'DEFAULTED',
      'SUSPENDED',
      'RETURNED',
      'WINNER_EXEMPT',
    ] as StatusFilter[]
  ).map((value) => ({
    value,
    label: value === 'ALL' ? 'Todas' : TICKET_STATUS_LABELS[value],
    count: counts[value] ?? 0,
  }))

  const clearFilters = () => {
    setSearch('')
    setStatus('ALL')
    setSellerFilter('ALL')
    setPlanFilter('ALL')
  }

  const handleSuspend = async (row: OverdueTicketRow) => {
    setActionBusy(row.ticket.ticketNumber)
    try {
      await suspendTicket(row.ticket.ticketNumber)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudo suspender la boleta.', 'error')
    } finally {
      setActionBusy(null)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Gestión de números"
        title="Boletas y cobranza"
        description={
          view === 'overdue'
            ? `${formatNumber(overdueRows.length)} boleta(s) con cuotas vencidas · deuda vencida ${formatARS(
                overdueTotal,
              )}.`
            : `${formatNumber(filtered.length)} boletas en la vista · ${formatNumber(
                assignedAvailable,
              )} disponibles en poder de vendedores.`
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => setAssignOpen(true)}>
              <PackagePlus className="h-4 w-4" />
              Asignar talonario
            </Button>
            <Button
              variant="secondary"
              onClick={() => exportTicketsExcel(config, tickets)}
              title="Exportar listado completo de boletas"
            >
              <Download className="h-4 w-4" />
              Excel boletas
            </Button>
            <Button onClick={() => exportCollectionExcel(config, sellers, tickets, ledger)}>
              <Download className="h-4 w-4" />
              Cobranza
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl
          value={view}
          onChange={(value) => setView(value)}
          options={[
            { value: 'tickets', label: 'Todas las boletas', count: tickets.length },
            { value: 'overdue', label: 'Cuotas vencidas', count: overdue.length },
          ]}
        />
        {suspendedCount > 0 && (
          <Badge className="bg-orange-50 text-orange-700 ring-orange-200">
            {formatNumber(suspendedCount)} suspendida(s) · excluidas de agencia
          </Badge>
        )}
      </div>

      {view === 'tickets' && (
        <>
          {(overdue.length > 0 || defaultedCount > 0 || returnedCount > 0) && (
            <Card className="mb-4 border-l-4 border-l-amber-400">
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                  <span className="font-semibold text-slate-800">Acciones masivas:</span>
                  {overdue.length > 0 && (
                    <span className="rounded-full bg-rose-50 px-2 py-0.5 font-medium text-rose-700">
                      {overdue.length} con cuotas vencidas
                    </span>
                  )}
                  {defaultedCount > 0 && (
                    <span className="rounded-full bg-rose-50 px-2 py-0.5 font-medium text-rose-700">
                      {defaultedCount} caídas por liberar
                    </span>
                  )}
                  {returnedCount > 0 && (
                    <span className="rounded-full bg-orange-50 px-2 py-0.5 font-medium text-orange-700">
                      {returnedCount} devueltas
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {overdue.length > 0 && (
                    <Button variant="danger" size="sm" onClick={() => setBulk('cutoff')}>
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Suspender morosas
                    </Button>
                  )}
                  {defaultedCount > 0 && (
                    <Button variant="amber" size="sm" onClick={() => setBulk('release')}>
                      <RotateCcw className="h-3.5 w-3.5" />
                      Liberar caídas
                    </Button>
                  )}
                  {returnedCount > 0 && (
                    <Button variant="secondary" size="sm" onClick={() => setBulk('returned')}>
                      <RotateCcw className="h-3.5 w-3.5" />
                      Liberar devueltas
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          )}

          <Card className="overflow-hidden">
            <div className="border-b border-slate-100 p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="relative w-full lg:max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Buscar boleta, número, comprador, teléfono o vendedor…"
                    className="pl-9 pr-9"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100"
                      aria-label="Limpiar búsqueda"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={sellerFilter}
                    onChange={(event) => setSellerFilter(event.target.value)}
                    className="w-auto min-w-[160px]"
                  >
                    <option value="ALL">Todos los vendedores</option>
                    <option value="NONE">Sin vendedor</option>
                    {sellers.map((seller) => (
                      <option key={seller.id} value={seller.id}>
                        {seller.name}
                      </option>
                    ))}
                  </Select>
                  <Select
                    value={planFilter}
                    onChange={(event) => setPlanFilter(event.target.value as PlanFilter)}
                    className="w-auto min-w-[130px]"
                  >
                    <option value="ALL">Todo plan</option>
                    <option value="CASH">Contado</option>
                    <option value="INSTALLMENTS">Cuotas</option>
                    <option value="NONE">Sin plan</option>
                  </Select>
                  {(search || status !== 'ALL' || sellerFilter !== 'ALL' || planFilter !== 'ALL') && (
                    <Button variant="ghost" size="sm" onClick={clearFilters}>
                      Limpiar
                    </Button>
                  )}
                </div>
              </div>

              <div className="scroll-thin mt-3 overflow-x-auto pb-1">
                <SegmentedControl
                  value={status}
                  onChange={(value) => setStatus(value)}
                  options={statusOptions}
                  className="flex-nowrap"
                />
              </div>
            </div>

            {visible.length === 0 ? (
              <EmptyState
                icon={TicketIcon}
                title="No hay boletas con esos filtros"
                description="Probá con otro estado, vendedor o término de búsqueda."
                action={
                  <Button variant="secondary" size="sm" onClick={clearFilters}>
                    Limpiar filtros
                  </Button>
                }
              />
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[900px] border-collapse">
                    <thead className="bg-slate-50/80">
                      <tr>
                        <th className="table-th">Boleta</th>
                        <th className="table-th">Números</th>
                        <th className="table-th">Comprador</th>
                        <th className="table-th">Vendedor</th>
                        <th className="table-th">Cobranza</th>
                        <th className="table-th">Estado</th>
                        <th className="table-th text-right">Acción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visible.map((ticket) => {
                        const seller = ticket.sellerId ? sellerById.get(ticket.sellerId) : null
                        const overdueTicket = isTicketOverdue(config, ticket)
                        const remaining = Math.max(0, config.ticketPrice - ticket.totalPaid)
                        return (
                          <tr
                            key={ticket.ticketNumber}
                            onClick={() => setSelected(ticket.ticketNumber)}
                            className="cursor-pointer transition hover:bg-pitch-50/40"
                          >
                            <td className="table-td">
                              <p className="font-mono text-sm font-semibold text-slate-900">
                                {ticketLabel(ticket.ticketNumber, config)}
                              </p>
                              <p className="text-[10px] uppercase tracking-wide text-slate-400">
                                {ticket.paymentPlan === 'CASH'
                                  ? 'Contado'
                                  : ticket.paymentPlan === 'INSTALLMENTS'
                                    ? 'Cuotas'
                                    : 'Sin venta'}
                              </p>
                            </td>
                            <td className="table-td">
                              <div className="flex flex-wrap gap-1">
                                {ticket.assignedNumbers.map((number) => (
                                  <span
                                    key={number}
                                    className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700"
                                  >
                                    {number}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="table-td">
                              {ticket.buyer ? (
                                <>
                                  <p className="max-w-[190px] truncate text-sm font-medium text-slate-800">
                                    {ticket.buyer.fullName}
                                  </p>
                                  <p className="text-[11px] text-slate-400">{ticket.buyer.phone}</p>
                                </>
                              ) : (
                                <span className="text-xs text-slate-300">—</span>
                              )}
                            </td>
                            <td className="table-td">
                              {seller ? (
                                <span className="text-xs font-medium text-slate-600">
                                  {seller.name}
                                </span>
                              ) : ticket.sellerId ? (
                                <span className="text-xs text-slate-400">Vendedor eliminado</span>
                              ) : (
                                <span className="text-xs text-slate-300">Secretaría</span>
                              )}
                            </td>
                            <td className="table-td">
                              {ticket.buyer ? (
                                <>
                                  <p className="text-xs font-semibold tabular-nums text-slate-800">
                                    {formatARS(ticket.totalPaid)}
                                  </p>
                                  <p
                                    className={cn(
                                      'text-[11px] tabular-nums',
                                      remaining > 0
                                        ? overdueTicket
                                          ? 'font-semibold text-rose-600'
                                          : 'text-amber-600'
                                        : 'text-emerald-600',
                                    )}
                                  >
                                    {remaining > 0
                                      ? `Saldo ${formatARS(remaining)}`
                                      : 'Sin saldo'}
                                  </p>
                                </>
                              ) : (
                                <span className="text-xs text-slate-300">—</span>
                              )}
                            </td>
                            <td className="table-td">
                              <div className="flex flex-col items-start gap-1">
                                <TicketStatusBadge status={ticket.status} />
                                {overdueTicket && (
                                  <span className="text-[10px] font-semibold text-rose-600">
                                    Cuota vencida
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="table-td text-right">
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={(event) => {
                                  event.stopPropagation()
                                  setSelected(ticket.ticketNumber)
                                }}
                              >
                                Gestionar
                              </Button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="divide-y divide-slate-100 md:hidden">
                  {visible.map((ticket) => {
                    const seller = ticket.sellerId ? sellerById.get(ticket.sellerId) : null
                    const remaining = Math.max(0, config.ticketPrice - ticket.totalPaid)
                    const overdueTicket = isTicketOverdue(config, ticket)
                    return (
                      <button
                        key={ticket.ticketNumber}
                        type="button"
                        onClick={() => setSelected(ticket.ticketNumber)}
                        className="block w-full px-4 py-3 text-left transition active:bg-slate-50"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-bold text-slate-900">
                              {ticketLabel(ticket.ticketNumber, config)}
                            </span>
                            <div className="flex gap-1">
                              {ticket.assignedNumbers.map((number) => (
                                <span
                                  key={number}
                                  className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600"
                                >
                                  {number}
                                </span>
                              ))}
                            </div>
                          </div>
                          <TicketStatusBadge status={ticket.status} />
                        </div>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-slate-700">
                              {ticket.buyer?.fullName ?? 'Sin comprador'}
                            </p>
                            <p className="truncate text-[10px] text-slate-400">
                              {seller?.name ?? 'Secretaría'}
                              {ticket.buyer ? ` · ${formatARS(ticket.totalPaid)}` : ''}
                            </p>
                          </div>
                          {remaining > 0 && ticket.buyer && (
                            <span
                              className={cn(
                                'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold',
                                overdueTicket
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-amber-50 text-amber-700',
                              )}
                            >
                              Saldo {formatARS(remaining)}
                            </span>
                          )}
                        </div>
                      </button>
                    )
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3">
                  <p className="text-xs text-slate-500">
                    Mostrando{' '}
                    <strong className="text-slate-800">
                      {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)}
                    </strong>{' '}
                    de <strong className="text-slate-800">{formatNumber(filtered.length)}</strong>
                  </p>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="secondary"
                      size="icon-sm"
                      disabled={safePage <= 1}
                      onClick={() => setPage((value) => Math.max(1, value - 1))}
                      aria-label="Página anterior"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Badge className="bg-slate-100 text-slate-600 ring-slate-200">
                      {safePage} / {pageCount}
                    </Badge>
                    <Button
                      variant="secondary"
                      size="icon-sm"
                      disabled={safePage >= pageCount}
                      onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
                      aria-label="Página siguiente"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </>
            )}
          </Card>
        </>
      )}

      {view === 'overdue' && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">Cuotas vencidas impagas</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Compará la mora a la fecha de hoy o proyectala a la próxima fecha de sorteo. Las
                boletas suspendidas o dadas de baja no aparecen.
              </p>
            </div>
            <SegmentedControl
              value={overdueFilter}
              onChange={(value) => setOverdueFilter(value)}
              options={[
                { value: 'today', label: 'Hoy', count: buildOverdueTickets(config, tickets).length },
                {
                  value: 'next',
                  label: nextDrawDate ? `Próximo sorteo · ${dateOnlyLabel(nextDrawDate)}` : 'Próximo sorteo',
                  count: nextDrawDate
                    ? buildOverdueTickets(
                        config,
                        tickets,
                        referenceDateForDateOnly(nextDrawDate),
                      ).length
                    : undefined,
                },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/60 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <CalendarClock className="h-4 w-4 text-slate-400" />
              Referencia:{' '}
              <strong className="text-slate-800">
                {overdueFilter === 'next' && nextDrawDate
                  ? `próximo sorteo (${dateOnlyLabel(nextDrawDate)})`
                  : `hoy (${dateOnlyLabel(today)})`}
              </strong>
              <span className="rounded-full bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">
                {formatNumber(overdueRows.length)} boleta(s) · {formatARS(overdueTotal)} adeudado
              </span>
            </div>
            {overdueFilter === 'next' && !nextDrawDate && (
              <span className="text-[11px] font-medium text-amber-700">
                No hay una fecha de sorteo futura configurada.
              </span>
            )}
          </div>

          {overdueRows.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="No hay cuotas vencidas para esta fecha"
              description={
                overdueFilter === 'next' && !nextDrawDate
                  ? 'Agregá un premio/sorteo futuro en Configuración para proyectar la mora.'
                  : 'Todas las boletas activas están al día o ya fueron suspendidas/dadas de baja.'
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] border-collapse">
                <thead className="bg-slate-50/80">
                  <tr>
                    <th className="table-th">N° boleta / números</th>
                    <th className="table-th">Comprador</th>
                    <th className="table-th">Teléfono</th>
                    <th className="table-th">Cuotas adeudadas</th>
                    <th className="table-th text-right">Monto total adeudado</th>
                    <th className="table-th text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {overdueRows.map((row) => {
                    const ticket = row.ticket
                    const seller = ticket.sellerId ? sellerById.get(ticket.sellerId) : null
                    return (
                      <tr key={ticket.ticketNumber} className="align-top hover:bg-rose-50/30">
                        <td className="table-td">
                          <button
                            type="button"
                            onClick={() => setSelected(ticket.ticketNumber)}
                            className="font-mono text-sm font-semibold text-slate-900 underline decoration-slate-300 underline-offset-2 hover:text-pitch-800"
                          >
                            {ticketLabel(ticket.ticketNumber, config)}
                          </button>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {ticket.assignedNumbers.map((number) => (
                              <span
                                key={number}
                                className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700"
                              >
                                {number}
                              </span>
                            ))}
                          </div>
                          <p className="mt-1 text-[10px] text-slate-400">
                            {seller?.name ?? 'Secretaría'} · {TICKET_STATUS_LABELS[ticket.status]}
                          </p>
                        </td>
                        <td className="table-td">
                          <p className="max-w-[190px] truncate text-sm font-semibold text-slate-800">
                            {ticket.buyer?.fullName ?? 'Sin comprador'}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Pagó {formatARS(ticket.totalPaid)} de {formatARS(config.ticketPrice)}
                          </p>
                        </td>
                        <td className="table-td">
                          {ticket.buyer?.phone ? (
                            <a
                              href={`tel:${ticket.buyer.phone.replace(/\s+/g, '')}`}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-pitch-800 hover:underline"
                            >
                              <Phone className="h-3.5 w-3.5" />
                              {ticket.buyer.phone}
                            </a>
                          ) : (
                            <span className="text-xs text-slate-300">—</span>
                          )}
                        </td>
                        <td className="table-td">
                          <p className="text-sm font-bold text-rose-700">
                            {row.overdueCount} cuota{row.overdueCount === 1 ? '' : 's'} vencida
                            {row.overdueCount === 1 ? '' : 's'}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {row.paidCount} de {config.installmentsCount} cuotas pagas · vencían{' '}
                            {row.dueCount}
                          </p>
                          {row.nextDueDate && (
                            <p className="text-[10px] text-slate-400">
                              Próximo vencimiento: {formatDate(row.nextDueDate)}
                            </p>
                          )}
                        </td>
                        <td className="table-td text-right">
                          <p className="text-sm font-bold tabular-nums text-rose-700">
                            {formatARS(row.overdueAmount)}
                          </p>
                          <p className="text-[11px] tabular-nums text-slate-400">
                            Saldo total {formatARS(row.remainingAmount)}
                          </p>
                        </td>
                        <td className="table-td text-right">
                          <div className="flex justify-end gap-1.5">
                            <Button
                              variant="amber"
                              size="sm"
                              disabled={actionBusy === ticket.ticketNumber}
                              onClick={() => void handleSuspend(row)}
                            >
                              <AlertTriangle className="h-3.5 w-3.5" />
                              Suspender
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              disabled={actionBusy === ticket.ticketNumber}
                              onClick={() => setCancelTarget(row)}
                            >
                              <TicketX className="h-3.5 w-3.5" />
                              Dar de baja
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {selected !== null && (
        <TicketModal key={selected} ticketNumber={selected} onClose={() => setSelected(null)} />
      )}
      <AssignTicketsModal open={assignOpen} onClose={() => setAssignOpen(false)} />

      <ConfirmDialog
        open={bulk === 'cutoff'}
        onClose={() => setBulk(null)}
        title="Suspender boletas morosas"
        description={`Se marcarán como suspendidas ${overdue.length} boletas con cuotas vencidas. Quedan excluidas de la cobertura de agencia y pueden reactivarse o darse de baja más adelante.`}
        confirmLabel="Suspender morosas"
        tone="amber"
        onConfirm={async () => {
          const result = await runOverdueCutoff()
          notify(
            result.count > 0
              ? `Se suspendieron ${result.count} boletas por ${formatARS(result.amount)} en cuotas vencidas.`
              : 'No se encontraron boletas para suspender.',
            result.count > 0 ? 'success' : 'info',
          )
        }}
      />

      <ConfirmDialog
        open={bulk === 'release'}
        onClose={() => setBulk(null)}
        title="Liberar todas las boletas caídas"
        description={`Se liberan ${defaultedCount} boletas: el dinero ya cobrado se consolida como Ingresos Extraordinarios por Mora y sus números vuelven a estar disponibles para reventa.`}
        confirmLabel="Liberar caídas"
        tone="amber"
        onConfirm={async () => {
          const result = await releaseAllDefaulted()
          notify(
            `${result.count} boletas liberadas. ${formatARS(result.amount)} consolidados como ingreso por mora.`,
            'success',
          )
        }}
      />

      <ConfirmDialog
        open={bulk === 'returned'}
        onClose={() => setBulk(null)}
        title="Liberar devoluciones"
        description={`Se ponen a la venta ${returnedCount} boletas devueltas por vendedores. Sus números ya están libres de conflicto.`}
        confirmLabel="Liberar devueltas"
        tone="amber"
        onConfirm={async () => {
          const count = await releaseReturnedTickets()
          notify(`${count} boletas devueltas liberadas para reventa.`, 'success')
        }}
      />

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Dar de baja la boleta"
        description={
          cancelTarget
            ? `Se dará de baja la boleta ${ticketLabel(
                cancelTarget.ticket.ticketNumber,
                config,
              )} de ${cancelTarget.ticket.buyer?.fullName ?? 'sin comprador'}. Se liberan sus números para reventa y lo cobrado (${
                cancelTarget.ticket.totalPaid > 0
                  ? formatARS(cancelTarget.ticket.totalPaid)
                  : formatARS(0)
              }) se consolida como ingreso extraordinario por mora. Queda excluida de todos los cálculos de agencia.`
            : ''
        }
        confirmLabel="Dar de baja"
        tone="danger"
        onConfirm={async () => {
          if (!cancelTarget) return
          setActionBusy(cancelTarget.ticket.ticketNumber)
          try {
            await cancelTicket(cancelTarget.ticket.ticketNumber)
          } finally {
            setActionBusy(null)
          }
        }}
      />
    </div>
  )
}
