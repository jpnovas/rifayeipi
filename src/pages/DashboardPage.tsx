import { useMemo } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Info,
  TicketCheck,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import {
  buildOverdueTickets,
  computeCoverageBudget,
  getUpcomingPrizeDates,
  pendingInstallmentsTotal,
  summarizeFinancials,
} from '../domain/agencyEngine'
import { computeSellerStats } from '../domain/stats'
import {
  daysUntil,
  formatARS,
  formatDate,
  formatDateLong,
  formatNumber,
  formatPercent,
} from '../domain/format'
import { TICKET_STATUS_DOTS, TICKET_STATUS_LABELS } from '../domain/labels'
import { Card, CardHeader, Badge, Button, ProgressBar, cn } from '../components/ui'
import { KpiCard } from '../components/KpiCard'
import { PageHeader } from '../components/PageHeader'
import type { Page } from '../lib/router'
import type { TicketStatus } from '../domain/types'

const STATUS_ORDER: TicketStatus[] = [
  'PAID_FULL',
  'IN_PROGRESS',
  'AVAILABLE',
  'RESERVED',
  'DEFAULTED',
  'SUSPENDED',
  'RETURNED',
  'WINNER_EXEMPT',
]

const SEMAPHORE = {
  GREEN: {
    label: 'Blindada',
    text: 'La recaudación cubre la cobertura total en agencia con un colchón saludable.',
    badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    bar: 'bg-emerald-500',
    textColor: 'text-emerald-700',
  },
  AMBER: {
    label: 'Ajustada',
    text: 'La recaudación cubre la cobertura, pero sin margen de seguridad amplio.',
    badge: 'bg-amber-50 text-amber-800 ring-amber-200',
    bar: 'bg-amber-500',
    textColor: 'text-amber-700',
  },
  RED: {
    label: 'En riesgo',
    text: 'La recaudación todavía no alcanza a cubrir la cobertura total en agencia.',
    badge: 'bg-rose-50 text-rose-700 ring-rose-200',
    bar: 'bg-rose-500',
    textColor: 'text-rose-700',
  },
} as const

function dateOnlyLabel(fecha: string): string {
  return formatDate(`${fecha}T12:00:00`)
}

export function DashboardPage({ onNavigate }: { onNavigate: (page: Page) => void }) {
  const config = useAppStore((state) => state.config)!
  const tickets = useAppStore((state) => state.tickets)
  const sellers = useAppStore((state) => state.sellers)
  const ledger = useAppStore((state) => state.ledger)

  const financial = useMemo(
    () => summarizeFinancials(config, tickets, ledger),
    [config, tickets, ledger],
  )
  const budget = useMemo(() => computeCoverageBudget(config, tickets), [config, tickets])
  const overdueRows = useMemo(() => buildOverdueTickets(config, tickets), [config, tickets])
  const pendingInstallments = useMemo(
    () => pendingInstallmentsTotal(config, tickets),
    [config, tickets],
  )
  const sellerStats = useMemo(
    () => computeSellerStats(config, sellers, tickets),
    [config, sellers, tickets],
  )
  const upcomingDates = useMemo(() => getUpcomingPrizeDates(config), [config])

  const semaphore = SEMAPHORE[financial.semaphore]
  const soldTickets = useMemo(
    () =>
      tickets.filter((ticket) =>
        ['PAID_FULL', 'IN_PROGRESS', 'RESERVED', 'WINNER_EXEMPT', 'DEFAULTED', 'SUSPENDED'].includes(
          ticket.status,
        ),
      ).length,
    [tickets],
  )
  const soldPercent = tickets.length > 0 ? soldTickets / tickets.length : 0
  const cashDays = daysUntil(config.cashPaymentDeadline)
  const drawDays = daysUntil(config.drawDate)
  const nextDate = upcomingDates[0] ?? null
  const nextDateBudget = nextDate
    ? budget.porFecha.find((item) => item.fecha === nextDate)
    : undefined
  const nextDatePrizes =
    nextDate !== null ? config.prizes.filter((prize) => prize.fecha === nextDate) : []
  const coverageShare =
    financial.collectedTotal > 0 ? financial.coverageCost / financial.collectedTotal : null

  return (
    <div>
      <PageHeader
        eyebrow="Panel ejecutivo"
        title={config.title}
        description={`${config.clubName} · Sorteo final ${formatDateLong(
          config.drawDate,
        )} · Todos los importes en pesos argentinos (ARS).`}
        actions={
          <>
            <Button variant="secondary" onClick={() => onNavigate('draw')}>
              <Trophy className="h-4 w-4" />
              Armar jugada agencia
            </Button>
            <Button onClick={() => onNavigate('tickets')}>
              Gestionar boletas
              <ArrowRight className="h-4 w-4" />
            </Button>
          </>
        }
      />

      {/* Presupuesto General */}
      <div className="mb-5">
        <div className="mb-2.5 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">Presupuesto General</h2>
            <p className="text-xs text-slate-500">
              Resumen en vivo de recaudación, costo estimado de cobertura en agencia y ganancia neta
              proyectada.
            </p>
          </div>
          <Badge className={semaphore.badge} dot={semaphore.bar}>
            Semáforo: {semaphore.label}
          </Badge>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          <KpiCard
            label="Total recaudado"
            value={formatARS(financial.collectedTotal)}
            hint={`Boletas ${formatARS(financial.ticketCollected)} · Extraordinarios ${formatARS(
              financial.extraordinaryIncome,
            )} (mora ${formatARS(financial.moraIncome)} · devol. ${formatARS(
              financial.returnIncome,
            )})`}
            icon={Wallet}
            tone="green"
            footer={
              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                {formatNumber(soldTickets)} boletas colocadas de {formatNumber(tickets.length)}
              </div>
            }
          />
          <KpiCard
            label="Costo estimado total de cobertura en agencia"
            value={formatARS(budget.costoTotal)}
            hint={`${formatNumber(budget.totalLineas)} terminaciones en ${formatNumber(
              budget.porFecha.length,
            )} fecha(s) · ${formatNumber(config.prizes.length)} premio(s) unificados`}
            icon={Trophy}
            tone="blue"
            footer={
              budget.premiosConMinimoAplicado > 0 ? (
                <div className="flex items-center gap-2 text-[11px] font-medium text-sky-700">
                  <Info className="h-3.5 w-3.5" />
                  {budget.premiosConMinimoAplicado} premio(s) con mínimo aplicado por terminación
                </div>
              ) : (
                <div className="flex items-center gap-2 text-[11px] text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Cobertura calculada con la apuesta ideal por terminación
                </div>
              )
            }
          />
          <KpiCard
            label="Ganancia neta proyectada"
            value={formatARS(financial.netMargin)}
            hint={`Recaudado / cobertura: ${formatPercent(financial.coverageRatio, 0)} · Margen potencial con todas las boletas vendidas: ${formatARS(
              financial.potentialMargin,
            )}`}
            icon={TicketCheck}
            tone={
              financial.semaphore === 'GREEN'
                ? 'green'
                : financial.semaphore === 'AMBER'
                  ? 'amber'
                  : 'red'
            }
            footer={
              <span className={cn('text-[11px] font-medium', semaphore.textColor)}>
                {semaphore.text}
              </span>
            }
          />
        </div>
      </div>

      {overdueRows.length > 0 && (
        <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-700">
                <AlertTriangle className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-rose-900">
                  {overdueRows.length} boleta(s) con cuotas vencidas impagas
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-rose-800/80">
                  Deuda vencida total:{' '}
                  <strong>
                    {formatARS(overdueRows.reduce((sum, row) => sum + row.overdueAmount, 0))}
                  </strong>
                  . Las boletas suspendidas o dadas de baja quedan excluidas automáticamente de la
                  cobertura de agencia.
                </p>
              </div>
            </div>
            <Button variant="danger" size="sm" onClick={() => onNavigate('tickets')}>
              Ver cuotas vencidas
            </Button>
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="relative overflow-hidden lg:col-span-2">
          <div className={cn('absolute inset-x-0 top-0 h-1.5', semaphore.bar)} />
          <div className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Caja disponible vs. costo de cobertura en agencia
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{semaphore.text}</p>
              </div>
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ring-1 ring-inset',
                  semaphore.badge,
                )}
              >
                <span className={cn('h-1.5 w-1.5 rounded-full', semaphore.bar)} />
                {semaphore.label}
              </span>
            </div>

            <div className="mt-5">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>Recaudado vs. costo de cobertura</span>
                <span>
                  {formatARS(financial.collectedTotal)} / {formatARS(financial.coverageCost)}
                </span>
              </div>
              <ProgressBar
                value={Math.min(financial.collectedTotal, financial.coverageCost)}
                max={financial.coverageCost || 1}
                className="h-2.5"
                barClassName={semaphore.bar}
              />
              <p className="mt-1.5 text-[11px] text-slate-400">
                Recaudado / costo de cobertura: {formatPercent(financial.coverageRatio, 0)}
                {coverageShare !== null
                  ? ` · el costo de cobertura equivale a ${formatPercent(coverageShare, 0)} de lo recaudado.`
                  : ' · todavía no hay recaudación registrada.'}
              </p>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Recaudado
                </p>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {formatARS(financial.collectedTotal)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Cobertura agencia
                </p>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {formatARS(financial.coverageCost)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Ganancia neta
                </p>
                <p
                  className={cn(
                    'mt-1 text-sm font-bold',
                    financial.netMargin >= 0 ? 'text-emerald-700' : 'text-rose-700',
                  )}
                >
                  {formatARS(financial.netMargin)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Saldo por cobrar
                </p>
                <p className="mt-1 text-sm font-bold text-amber-700">
                  {formatARS(pendingInstallments)}
                </p>
              </div>
            </div>

            {financial.semaphore === 'RED' && (
              <div className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs leading-relaxed text-rose-800 ring-1 ring-inset ring-rose-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Faltan {formatARS(Math.abs(financial.netMargin))} para cubrir la jugada completa.
                  Revisá cobranza pendiente o el calendario de cuotas.
                </span>
              </div>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Próximos sorteos y premios"
            subtitle="Calendario unificado de premios"
            icon={CalendarClock}
          />
          <div className="p-5">
            {nextDate ? (
              <div className="rounded-2xl bg-pitch-50 p-3.5 ring-1 ring-inset ring-pitch-100">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-pitch-700/80">
                  Próxima fecha
                </p>
                <p className="mt-0.5 font-display text-base font-bold text-pitch-900">
                  {dateOnlyLabel(nextDate)}
                </p>
                <p className="mt-0.5 text-[11px] text-pitch-800/80">
                  {nextDatePrizes.length} premio(s) · costo estimado{' '}
                  <strong>{formatARS(nextDateBudget?.costoTotal ?? 0)}</strong>
                </p>
              </div>
            ) : (
              <div className="rounded-2xl bg-slate-50 p-3.5 text-xs text-slate-500 ring-1 ring-inset ring-slate-200">
                No hay fechas de sorteo futuras cargadas. Agregalas en Configuración.
              </div>
            )}

            <div className="mt-3 space-y-2">
              {budget.porFecha.slice(0, 5).map((item) => (
                <div
                  key={item.fecha}
                  className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs ring-1 ring-inset ring-slate-100"
                >
                  <div>
                    <p className="font-semibold text-slate-800">{dateOnlyLabel(item.fecha)}</p>
                    <p className="text-[10px] text-slate-400">
                      {item.cantidadPremios} premio(s) · {item.cantidadLineas} terminación(es)
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums text-slate-700">
                    {formatARS(item.costoTotal)}
                  </span>
                </div>
              ))}
              {budget.porFecha.length === 0 && (
                <p className="text-xs text-slate-400">Sin premios cargados.</p>
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-100">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Plazo contado
                </p>
                <p className="mt-1 font-display text-lg font-bold text-slate-900">
                  {cashDays >= 0 ? `${cashDays} días` : 'Vencido'}
                </p>
                <p className="text-[10px] text-slate-400">
                  {formatDateLong(config.cashPaymentDeadline)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-100">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Sorteo final
                </p>
                <p className="mt-1 font-display text-lg font-bold text-slate-900">
                  {drawDays >= 0 ? `${drawDays} días` : 'Realizado'}
                </p>
                <p className="text-[10px] text-slate-400">{formatDateLong(config.drawDate)}</p>
              </div>
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Cierre de campaña"
            subtitle="Avance de venta y estado de boletas"
            icon={TicketCheck}
          />
          <div className="p-5">
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-500">Boletas colocadas</span>
                <span className="font-bold text-slate-900">
                  {formatNumber(soldTickets)} / {formatNumber(tickets.length)}
                </span>
              </div>
              <ProgressBar value={soldTickets} max={Math.max(1, tickets.length)} className="mt-2" />
              <p className="mt-1 text-[11px] text-slate-400">
                {formatPercent(soldPercent, 1)} del total puesto en circulación ·{' '}
                {formatNumber(financial.counts.PAID_FULL)} pagas al 100% ·{' '}
                {formatNumber(financial.counts.IN_PROGRESS)} en cuotas
              </p>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {STATUS_ORDER.map((status) => (
                <div
                  key={status}
                  className="flex items-center gap-2 rounded-xl bg-slate-50 px-2.5 py-1.5 text-[11px] ring-1 ring-inset ring-slate-100"
                >
                  <span className={cn('h-2 w-2 rounded-full', TICKET_STATUS_DOTS[status])} />
                  <span className="text-slate-500">{TICKET_STATUS_LABELS[status]}</span>
                  <strong className="tabular-nums text-slate-800">
                    {formatNumber(financial.counts[status])}
                  </strong>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4 text-[11px] text-slate-500">
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">
                {formatNumber(financial.eligibleCashBonusCount)} elegibles Bono Contado
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600">
                {formatNumber(sellers.length)} vendedores / comisiones
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600">
                {formatNumber(ledger.length)} ingresos extraordinarios
              </span>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Red de vendedores"
            subtitle="Cobranza por vendedor"
            icon={Users}
            actions={
              <Button variant="ghost" size="sm" onClick={() => onNavigate('sellers')}>
                Ver todos
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            }
          />
          <div className="p-5">
            {sellerStats.length === 0 ? (
              <p className="text-xs text-slate-500">
                Todavía no hay vendedores cargados. Podés asignar talonarios desde Boletas o
                Vendedores.
              </p>
            ) : (
              <div className="space-y-2.5">
                {sellerStats
                  .slice()
                  .sort((a, b) => b.collected - a.collected)
                  .slice(0, 5)
                  .map((item) => (
                    <div
                      key={item.seller.id}
                      className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-inset ring-slate-100"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-800">
                          {item.seller.name}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {formatNumber(item.sold)} vendidas · {formatNumber(item.available)}{' '}
                          disponibles
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-bold tabular-nums text-slate-900">
                          {formatARS(item.collected)}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          Comisión {formatARS(item.commissionAmount)}
                        </p>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  )
}
