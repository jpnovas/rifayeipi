import { useMemo } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Dices,
  HandCoins,
  ShieldCheck,
  Sparkles,
  Ticket,
  TicketCheck,
  TrendingUp,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import {
  buildCoverageLines,
  buildNumberExposures,
  computeCoverageSummary,
  computeMonthlyPeriodCoverage,
  normalizePrizes,
  pendingInstallmentsTotal,
  summarizeFinancials,
} from '../domain/coverageEngine'
import { computeSellerStats } from '../domain/stats'
import { isTicketOverdue } from '../domain/validation'
import { daysUntil, formatARS, formatCompactARS, formatDateLong, formatPercent } from '../domain/format'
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
  'RETURNED',
]

const SEMAPHORE = {
  GREEN: {
    label: 'Blindada',
    text: 'La caja cubre la cobertura con un colchón saludable.',
    badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    bar: 'bg-emerald-500',
    textColor: 'text-emerald-700',
  },
  AMBER: {
    label: 'Ajustada',
    text: 'La caja cubre la cobertura, pero sin margen de seguridad.',
    badge: 'bg-amber-50 text-amber-800 ring-amber-200',
    bar: 'bg-amber-500',
    textColor: 'text-amber-700',
  },
  RED: {
    label: 'En riesgo',
    text: 'La recaudación todavía no alcanza a cubrir la jugada.',
    badge: 'bg-rose-50 text-rose-700 ring-rose-200',
    bar: 'bg-rose-500',
    textColor: 'text-rose-700',
  },
} as const

export function DashboardPage({ onNavigate }: { onNavigate: (page: Page) => void }) {
  const config = useAppStore((state) => state.config)!
  const tickets = useAppStore((state) => state.tickets)
  const sellers = useAppStore((state) => state.sellers)
  const ledger = useAppStore((state) => state.ledger)

  const financial = useMemo(
    () => summarizeFinancials(config, tickets, ledger),
    [config, tickets, ledger],
  )
  const coverage = useMemo(() => computeCoverageSummary(config, tickets), [config, tickets])
  const lines = useMemo(() => buildCoverageLines(config, tickets), [config, tickets])
  const exposures = useMemo(() => buildNumberExposures(config, lines), [config, lines])
  const sellerStats = useMemo(
    () => computeSellerStats(config, sellers, tickets).sort((a, b) => b.collected - a.collected),
    [config, sellers, tickets],
  )
  const overdueCount = useMemo(
    () => tickets.filter((ticket) => isTicketOverdue(config, ticket)).length,
    [config, tickets],
  )
  const pending = useMemo(() => pendingInstallmentsTotal(config, tickets), [config, tickets])
  const assignedAvailable = useMemo(
    () => tickets.filter((ticket) => ticket.status === 'AVAILABLE' && ticket.sellerId).length,
    [tickets],
  )
  const overLimit = exposures.filter((exposure) => exposure.overLimit).length
  const prizes = normalizePrizes(config)
  const semaphore = SEMAPHORE[financial.semaphore]
  const totalTickets = config.totalTickets
  const soldTickets =
    financial.counts.PAID_FULL + financial.counts.IN_PROGRESS + financial.counts.RESERVED
  const coveragePercent =
    financial.collectedTotal > 0
      ? Math.min(100, (financial.coverageCost / financial.collectedTotal) * 100)
      : 0
  const cashDays = daysUntil(config.cashPaymentDeadline)
  const drawDays = daysUntil(config.drawDate)
  const monthlyDraws = config.monthlyDraws ?? []
  const nextDraw = useMemo(() => {
    const withDates = monthlyDraws.filter((d) => d.drawDate)
    const upcoming = withDates
      .map((d) => ({ d, days: daysUntil(d.drawDate!) }))
      .filter((x) => x.days >= 0)
      .sort((a, b) => a.days - b.days)[0]
    if (upcoming) return upcoming
    // si no hay futuros, tomar el último
    const last = withDates[withDates.length - 1]
    return last ? { d: last, days: daysUntil(last.drawDate!) } : null
  }, [monthlyDraws])
  const nextDrawCoverage = useMemo(() => {
    if (!nextDraw) return null
    try {
      return computeMonthlyPeriodCoverage(config, tickets, nextDraw.d)
    } catch {
      return null
    }
  }, [config, tickets, nextDraw])
  const alerts =
    (overdueCount > 0 ? 1 : 0) +
    (financial.missingBonusSelectionCount > 0 ? 1 : 0) +
    (overLimit > 0 ? 1 : 0) +
    (financial.semaphore === 'RED' ? 1 : 0)

  return (
    <div>
      <PageHeader
        eyebrow={config.clubName}
        title="Panel ejecutivo"
        description={`${config.title} · Sorteo ${formatDateLong(config.drawDate)}`}
        actions={
          <>
            <Badge className="bg-pitch-50 text-pitch-700 ring-pitch-200" dot="bg-pitch-500">
              {config.status === 'ACTIVE' ? 'Rifa activa' : config.status}
            </Badge>
            <Button variant="secondary" size="md" onClick={() => onNavigate('draw')}>
              <Dices className="h-4 w-4" />
              Día del sorteo
            </Button>
            <Button size="md" onClick={() => onNavigate('tickets')}>
              Gestionar boletas
              <ArrowRight className="h-4 w-4" />
            </Button>
          </>
        }
      />

      <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
            <Clock3 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-amber-900">
              Recordatorio obligatorio (Quiniela Nacional)
            </p>
            <div className="mt-1 space-y-1 text-[12px] leading-relaxed text-amber-900/90">
              <p>
                <strong>Vespertina (18:00, lunes a sábados):</strong> jugá la cobertura base
                {config.cashBonusConfig?.enabled ? ' y la Etapa 1 del Bono Contado' : ''} antes de las <strong>18:00</strong>.
              </p>
              <p>
                <strong>Nocturna (21:00, lunes a sábados):</strong> si hubo aciertos en la Vespertina, jugá la
                reinversión (Etapa 2) antes de las <strong>21:00</strong>.
              </p>
            </div>
          </div>
        </div>
      </div>

      {nextDraw && (
        <div className="mb-4 rounded-2xl border border-pitch-200 bg-pitch-50 px-4 py-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-pitch-100 text-pitch-700">
                <CalendarClock className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-pitch-900">Próximo sorteo</p>
                <p className="mt-1 text-[12px] leading-relaxed text-pitch-900/90">
                  <strong>{nextDraw.d.label}</strong>
                  {nextDraw.d.drawDate ? ` · ${formatDateLong(nextDraw.d.drawDate)}` : ''}
                  {nextDraw.days >= 0 ? ` · en ${nextDraw.days} día(s)` : ' · fecha pasada'}
                </p>
                {nextDraw.d.prizeDescription && (
                  <p className="mt-0.5 text-[11px] text-pitch-800/80">{nextDraw.d.prizeDescription}{nextDraw.d.prizeValue ? ` · ${formatARS(nextDraw.d.prizeValue)}` : ''}</p>
                )}
              </div>
            </div>
            {nextDrawCoverage && (
              <div className="text-right">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-pitch-700/80">Costo estimado (periodo)</p>
                <p className="font-display text-lg font-bold text-pitch-900">{formatARS(nextDrawCoverage.totalCost)}</p>
                <p className="text-[11px] text-pitch-800/80">{nextDrawCoverage.coveredTickets} elegibles</p>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="relative overflow-hidden lg:col-span-2">
          <div className={cn('absolute inset-x-0 top-0 h-1.5', semaphore.bar)} />
          <div className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Semáforo financiero
                </p>
                <div className="mt-2 flex flex-wrap items-end gap-2.5">
                  <p className={cn('font-display text-3xl font-bold tracking-tight sm:text-4xl', semaphore.textColor)}>
                    {formatARS(financial.netMargin)}
                  </p>
                  <span className="pb-1 text-xs font-medium text-slate-400">margen neto blindado</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{semaphore.text}</p>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ring-1 ring-inset',
                    semaphore.badge,
                  )}
                >
                  <span className={cn('h-1.5 w-1.5 rounded-full', semaphore.bar)} />
                  {semaphore.label}
                </span>
                <span className="text-[11px] text-slate-400">
                  Cobertura / caja: {formatPercent(financial.coverageRatio, 0)}
                </span>
              </div>
            </div>

            <div className="mt-5">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>Caja disponible vs. costo de cobertura</span>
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
            </div>

            <div className="mt-5 grid grid-cols-3 gap-3 border-t border-slate-100 pt-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Recaudado</p>
                <p className="mt-1 text-sm font-bold text-slate-900">{formatARS(financial.collectedTotal)}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Cobertura</p>
                <p className="mt-1 text-sm font-bold text-slate-900">{formatARS(financial.coverageCost)}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Cobertura / caja</p>
                <p className="mt-1 text-sm font-bold text-slate-900">{formatPercent(coveragePercent / 100, 0)}</p>
              </div>
            </div>

            {financial.semaphore === 'RED' && (
              <div className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs leading-relaxed text-rose-800 ring-1 ring-inset ring-rose-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Faltan {formatARS(Math.abs(financial.netMargin))} para cubrir la jugada. Revisá
                  cobranza pendiente o el calendario de cuotas.
                </span>
              </div>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Cierre de campaña"
            subtitle="Fechas y avance de venta"
            icon={CalendarClock}
          />
          <div className="space-y-4 p-5">
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-500">Boletas colocadas</span>
                <span className="font-bold text-slate-900">
                  {soldTickets.toLocaleString('es-AR')} / {totalTickets.toLocaleString('es-AR')}
                </span>
              </div>
              <ProgressBar value={soldTickets} max={totalTickets} className="mt-2" />
              <p className="mt-1 text-[11px] text-slate-400">
                {formatPercent(soldTickets / Math.max(1, totalTickets), 1)} del total puesto en circulación.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-100">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Bono Contado</p>
                <p className="mt-1 font-display text-lg font-bold text-slate-900">
                  {cashDays >= 0 ? `${cashDays} días` : 'Vencido'}
                </p>
                <p className="text-[10px] text-slate-400">{formatDateLong(config.cashPaymentDeadline)}</p>
              </div>
              <div className="rounded-xl bg-pitch-50 p-3 ring-1 ring-inset ring-pitch-100">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-pitch-700">Sorteo</p>
                <p className="mt-1 font-display text-lg font-bold text-pitch-900">
                  {drawDays >= 0 ? `${drawDays} días` : 'Realizado'}
                </p>
                <p className="text-[10px] text-pitch-700/70">{formatDateLong(config.drawDate)}</p>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-3 ring-1 ring-inset ring-slate-100">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
                <Users className="h-4 w-4 text-slate-400" />
                {sellers.length} vendedores activos
              </div>
              <button
                type="button"
                onClick={() => onNavigate('sellers')}
                className="text-[11px] font-semibold text-pitch-700 hover:underline"
              >
                Ver rendiciones
              </button>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-3 ring-1 ring-inset ring-slate-100">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
                <HandCoins className="h-4 w-4 text-slate-400" />
                {assignedAvailable} boletas en poder de vendedores
              </div>
              <button
                type="button"
                onClick={() => onNavigate('tickets')}
                className="text-[11px] font-semibold text-pitch-700 hover:underline"
              >
                Reclamar
              </button>
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <KpiCard
          label="Recaudado en caja"
          value={formatARS(financial.collectedTotal)}
          hint={`Incluye ${formatARS(financial.extraordinaryIncome)} extraordinarios`}
          icon={Wallet}
          tone="green"
        />
        <KpiCard
          label="Boletas pagas"
          value={financial.counts.PAID_FULL.toLocaleString('es-AR')}
          hint={`${formatARS(coverage.totalCost)} de cobertura`}
          icon={TicketCheck}
          tone="green"
        />
        <KpiCard
          label="En cuotas"
          value={financial.counts.IN_PROGRESS.toLocaleString('es-AR')}
          hint={`${formatARS(pending)} pendientes de cobro`}
          icon={Clock3}
          tone="amber"
        />
        <KpiCard
          label="Disponibles"
          value={(financial.counts.AVAILABLE + financial.counts.RETURNED).toLocaleString('es-AR')}
          hint={`${overdueCount} con cuotas vencidas`}
          icon={Ticket}
          tone="blue"
        />
        <KpiCard
          label="Ingresos por mora"
          value={formatARS(financial.moraIncome)}
          hint="Dinero cobrado sin riesgo de cobertura"
          icon={TrendingUp}
          tone="violet"
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Distribución de boletas"
            subtitle={`${totalTickets.toLocaleString('es-AR')} boletas en el universo · ${config.numbersPerTicket} números por boleta`}
            icon={Ticket}
          />
          <div className="space-y-3.5 p-5">
            {STATUS_ORDER.map((status) => {
              const count = financial.counts[status]
              const percent = totalTickets > 0 ? (count / totalTickets) * 100 : 0
              return (
                <div key={status}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium text-slate-600">
                      <span className={cn('h-2 w-2 rounded-full', TICKET_STATUS_DOTS[status])} />
                      {TICKET_STATUS_LABELS[status]}
                    </span>
                    <span className="tabular-nums text-slate-500">
                      <strong className="font-semibold text-slate-900">{count.toLocaleString('es-AR')}</strong>{' '}
                      · {formatPercent(percent / 100, 1)}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={cn('h-full rounded-full', TICKET_STATUS_DOTS[status])}
                      style={{ width: `${Math.max(count > 0 ? 1.5 : 0, percent)}%` }}
                    />
                  </div>
                </div>
              )
            })}
            <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] text-slate-500">
              <span>{assignedAvailable} disponibles con vendedor</span>
              <span>{financial.counts.RETURNED} devueltas por revisar</span>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Alertas operativas"
            subtitle={alerts === 0 ? 'Sin pendientes críticos' : `${alerts} punto(s) a revisar`}
            icon={AlertTriangle}
            actions={
              <Badge
                className={
                  alerts === 0
                    ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                    : 'bg-amber-50 text-amber-800 ring-amber-200'
                }
              >
                {alerts === 0 ? 'Todo en orden' : 'Atención'}
              </Badge>
            }
          />
          <div className="space-y-2.5 p-4">
            {alerts === 0 && (
              <div className="flex items-start gap-2.5 rounded-xl bg-emerald-50 px-3.5 py-3 text-xs leading-relaxed text-emerald-800 ring-1 ring-inset ring-emerald-200">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                Cobertura financiada, números únicos y bono al día.
              </div>
            )}
            {overdueCount > 0 && (
              <AlertRow
                icon={Clock3}
                title={`${overdueCount} boletas con cuotas vencidas`}
                text="Ejecutá el corte por mora para liberar números."
                action={() => onNavigate('tickets')}
              />
            )}
            {financial.missingBonusSelectionCount > 0 && (
              <AlertRow
                icon={Sparkles}
                title={`${financial.missingBonusSelectionCount} pagos contado sin números`}
                text="Cargá el Bono Contado antes de exportar la Vespertina."
                action={() => onNavigate('tickets')}
              />
            )}
            {overLimit > 0 && (
              <AlertRow
                icon={AlertTriangle}
                title={`${overLimit} números superan el tope de banca`}
                text={`Umbral configurado: ${formatARS(config.maxBetPerNumberAlert)}.`}
                action={() => onNavigate('draw')}
              />
            )}
            {financial.semaphore === 'RED' && (
              <AlertRow
                icon={Wallet}
                title="Cobertura sin fondos suficientes"
                text="Priorizá cobranza de cuotas y pagos contado."
                action={() => onNavigate('sellers')}
              />
            )}
            <AlertRow
              icon={Users}
              title={`${financial.eligibleCashBonusCount} boletas elegibles al Bono Auto`}
              text="Se juegan en dos etapas el día del sorteo."
              action={() => onNavigate('draw')}
            />
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Tabla de premios y cobertura"
            subtitle="Apuesta necesaria por número según el motor"
            icon={Trophy}
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse">
              <thead className="bg-slate-50/80">
                <tr>
                  <th className="table-th">Puesto</th>
                  <th className="table-th">Premio</th>
                  <th className="table-th text-right">Valor</th>
                  <th className="table-th text-center">Ubic.</th>
                  <th className="table-th text-right">Apuesta / número</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {prizes.map((prize) => (
                  <tr key={prize.id}>
                    <td className="table-td font-semibold text-slate-900">{prize.rankLabel}</td>
                    <td className="table-td text-slate-500">{prize.description}</td>
                    <td className="table-td text-right tabular-nums">{formatCompactARS(prize.marketValue)}</td>
                    <td className="table-td text-center">{prize.lotteryLocations}</td>
                    <td className="table-td text-right font-semibold tabular-nums">{formatARS(prize.betPerNumber)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-slate-200 bg-slate-50/60">
                <tr>
                  <td className="px-4 py-3 text-xs font-semibold text-slate-500" colSpan={4}>
                    Costo por número (todas las posiciones)
                  </td>
                  <td className="px-4 py-3 text-right text-sm font-bold tabular-nums text-pitch-800">
                    {formatARS(prizes.reduce((sum, prize) => sum + prize.betPerNumber, 0))}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3">
            <span className="text-[11px] text-slate-500">
              {config.numbersPerTicket} números por boleta →{' '}
              <strong className="text-slate-700">{formatARS(coverage.averageCostPerTicket)}</strong> por boleta
            </span>
            <button
              type="button"
              onClick={() => onNavigate('config')}
              className="text-[11px] font-semibold text-pitch-700 hover:underline"
            >
              Ajustar premios
            </button>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Rendición por vendedor"
            subtitle="Cobrado, pendiente y comisión estimada"
            icon={Users}
            actions={
              <Button variant="ghost" size="sm" onClick={() => onNavigate('sellers')}>
                Ver todos
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            }
          />
          <div className="p-4">
            {sellerStats.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <Users className="h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-600">Todavía no hay vendedores</p>
                <Button variant="secondary" size="sm" className="mt-3" onClick={() => onNavigate('sellers')}>
                  Agregar vendedor
                </Button>
              </div>
            ) : (
              <div className="space-y-1">
                {sellerStats.slice(0, 5).map((item, index) => (
                  <div
                    key={item.seller.id}
                    className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-slate-50"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-pitch-50 text-xs font-bold text-pitch-800 ring-1 ring-inset ring-pitch-100">
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-800">{item.seller.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.sold} vendidas · {item.available} disponibles
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold tabular-nums text-slate-900">{formatARS(item.collected)}</p>
                      <p className="text-[10px] text-slate-400">
                        Comisión {formatARS(item.commissionAmount)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="border-t border-slate-100 px-5 py-3">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="flex items-center gap-1.5">
                <HandCoins className="h-3.5 w-3.5" />
                Pendiente total de cobro
              </span>
              <strong className="text-slate-800">{formatARS(pending)}</strong>
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-pitch-950 px-5 py-4 text-white">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10">
            <Sparkles className="h-[18px] w-[18px] text-pitch-200" style={{ width: 18, height: 18 }} />
          </span>
          <div>
            <p className="text-sm font-semibold">La planilla de cobertura está lista para exportar</p>
            <p className="text-[11px] text-pitch-200/70">
              {coverage.coveredTickets} boletas pagas · {coverage.totalNumbers} números · jugadas agrupadas
            </p>
          </div>
        </div>
        <Button
          variant="secondary"
          size="md"
          className="bg-white/10 text-white ring-white/20 hover:bg-white/20"
          onClick={() => onNavigate('draw')}
        >
          Abrir central de cobertura
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}

function AlertRow({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: typeof AlertTriangle
  title: string
  text: string
  action: () => void
}) {
  return (
    <button
      type="button"
      onClick={action}
      className="flex w-full items-start gap-2.5 rounded-xl bg-slate-50 px-3.5 py-3 text-left ring-1 ring-inset ring-slate-100 transition hover:bg-slate-100"
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold text-slate-800">{title}</span>
        <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-500">{text}</span>
      </span>
      <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
    </button>
  )
}
