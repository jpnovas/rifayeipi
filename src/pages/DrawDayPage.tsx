import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Clock,
  Copy,
  Dices,
  Download,
  FileSpreadsheet,
  FileText,
  RotateCcw,
  Sparkles,
  TicketCheck,
  Trophy,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import {
  buildCashBonusStage1,
  buildCoverageLines,
  buildNumberExposures,
  computeCoverageSummary,
  computeMonthlyPeriodCoverage,
  computeTicketCoverage,
  resolveCashBonusStage1,
  summarizeFinancials,
} from '../domain/coverageEngine'
import { formatARS, formatDate, formatDateLong, formatNumber } from '../domain/format'
import type { CoverageLine } from '../domain/types'
import { exportCoverageExcel } from '../exporters/excel'
import { exportCoveragePDF } from '../exporters/pdf'
import { useLocalState } from '../lib/useLocalState'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Input,
  SegmentedControl,
  Select,
  cn,
} from '../components/ui'
import { PageHeader } from '../components/PageHeader'
import { KpiCard } from '../components/KpiCard'

export function DrawDayPage() {
  const config = useAppStore((state) => state.config)!
  const tickets = useAppStore((state) => state.tickets)
  const ledger = useAppStore((state) => state.ledger)
  const notify = useAppStore((state) => state.notify)
  const [tab, setTab] = useState<'base' | 'bonus'>('base')
  const [rankFilter, setRankFilter] = useState('ALL')
  const [cleanView, setCleanView] = useState(false)
  const [copied, setCopied] = useState(false)
  const [winning, setWinning] = useLocalState<string>(`winning-${config.id}`, '')
  const monthlyDraws = config.monthlyDraws ?? []
  const [selectedPeriodIdx, setSelectedPeriodIdx] = useState(0)

  const selectedPeriod = monthlyDraws[selectedPeriodIdx] ?? null
  const periodSummary = useMemo(() => {
    if (!selectedPeriod) return null
    return computeMonthlyPeriodCoverage(config, tickets, selectedPeriod)
  }, [config, tickets, selectedPeriod])

  const summary = useMemo(() => {
    if (periodSummary) return periodSummary
    return computeCoverageSummary(config, tickets)
  }, [periodSummary, config, tickets])
  const financial = useMemo(
    () => summarizeFinancials(config, tickets, ledger),
    [config, tickets, ledger],
  )
  const lines = useMemo(() => buildCoverageLines(config, tickets), [config, tickets])
  const exposures = useMemo(() => buildNumberExposures(config, lines), [config, lines])
  const stage1 = useMemo(() => buildCashBonusStage1(config, tickets), [config, tickets])
  const bonus = config.cashBonusConfig
  const cleanWinning = winning.replace(/\D/g, '')
  const canResolve = Boolean(bonus?.enabled) && cleanWinning.length === (bonus?.stage1Digits ?? 0)
  const resolution = useMemo(
    () => (canResolve ? resolveCashBonusStage1(config, tickets, cleanWinning) : null),
    [canResolve, config, tickets, cleanWinning],
  )

  const ranks = useMemo(
    () => config.prizes.map((prize) => ({ id: prize.id, label: prize.rankLabel, description: prize.description })),
    [config.prizes],
  )
  const filteredLines = useMemo(
    () => (rankFilter === 'ALL' ? lines : lines.filter((line) => line.prizeId === rankFilter)),
    [lines, rankFilter],
  )
  const grouped = useMemo(
    () =>
      ranks
        .map((rank) => ({
          ...rank,
          lines: filteredLines.filter((line) => line.prizeId === rank.id),
        }))
        .filter((group) => group.lines.length > 0),
    [ranks, filteredLines],
  )
  const overLimit = exposures.filter((exposure) => exposure.overLimit)
  const totalFiltered = filteredLines.reduce((sum, line) => sum + line.amount, 0)
  const stage1ResolutionOverLimit = resolution?.lines.filter((line) => line.overLimit) ?? []

  const exportExcel = () => {
    exportCoverageExcel(config, summary, lines, exposures, stage1, resolution)
    notify('Planilla de cobertura exportada a Excel.', 'success')
  }
  const exportPDF = () => {
    exportCoveragePDF(config, summary, lines, exposures, stage1, resolution)
    notify('Planilla de cobertura exportada a PDF.', 'success')
  }
  const copyPlan = async () => {
    const groupedText = grouped
      .map(
        (group) =>
          `${group.label} (${group.description})\n${group.lines
            .map((line) => `  ${line.number} → $${line.amount}`)
            .join('\n')}`,
      )
      .join('\n\n')
    try {
      await navigator.clipboard.writeText(groupedText)
      setCopied(true)
      notify('Planilla copiada al portapapeles.', 'success')
      setTimeout(() => setCopied(false), 2_000)
    } catch {
      notify('No se pudo copiar. Usá la exportación a Excel o PDF.', 'error')
    }
  }

  const kpiPerTicket = useMemo(() => {
    const paid = tickets.filter((ticket) => ticket.status === 'PAID_FULL')
    if (paid.length === 0) return 0
    return computeTicketCoverage(paid[0], config).totalCost
  }, [config, tickets])

  return (
    <div>
      <PageHeader
        eyebrow="Central de cobertura"
        title={selectedPeriod ? selectedPeriod.label : 'Día del sorteo'}
        description={
          selectedPeriod
            ? `${config.title} · ${selectedPeriod.kind === 'FINAL' ? 'Sorteo final' : 'Sorteo mensual'} ${selectedPeriod.drawDate ? formatDateLong(selectedPeriod.drawDate) : '(sin fecha)'} · ${summary.coveredTickets} boletas elegibles`
            : `${config.title} · Sorteo ${formatDateLong(config.drawDate)} · ${summary.coveredTickets} boletas pagas`
        }
        actions={
          <>
            {monthlyDraws.length > 0 && (
              <select
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                value={selectedPeriodIdx}
                onChange={(e) => setSelectedPeriodIdx(Number(e.target.value))}
              >
                {monthlyDraws.map((d, i) => (
                  <option key={i} value={i}>
                    {d.label}{d.drawDate ? ` (${formatDate(d.drawDate)})` : ''}
                  </option>
                ))}
              </select>
            )}
            <Button variant="secondary" onClick={copyPlan} disabled={lines.length === 0}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Copiado' : 'Copiar planilla'}
            </Button>
            <Button variant="secondary" onClick={exportPDF} disabled={lines.length === 0}>
              <FileText className="h-4 w-4" />
              PDF agencia
            </Button>
            <Button onClick={exportExcel} disabled={lines.length === 0}>
              <FileSpreadsheet className="h-4 w-4" />
              Exportar Excel
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          label="Boletas que juegan"
          value={formatNumber(summary.coveredTickets)}
          hint={`${formatNumber(summary.totalNumbers)} números únicos`}
          icon={TicketCheck}
          tone="green"
        />
        <KpiCard
          label="Cobertura base"
          value={formatARS(summary.baseCost)}
          hint={`${formatARS(kpiPerTicket)} por boleta`}
          icon={Trophy}
          tone="slate"
        />
        <KpiCard
          label="Bono Contado"
          value={formatARS(summary.cashBonusCost)}
          hint={bonus?.enabled ? `${financial.eligibleCashBonusCount} boletas elegibles` : 'Deshabilitado'}
          icon={Sparkles}
          tone="violet"
        />
        <KpiCard
          label="Total a jugar"
          value={formatARS(summary.totalCost)}
          hint={`Caja: ${formatARS(financial.collectedTotal)}`}
          icon={Dices}
          tone={financial.semaphore === 'RED' ? 'red' : 'green'}
        />
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          value={tab}
          onChange={(value) => setTab(value)}
          options={[
            { value: 'base', label: 'Cobertura base', count: summary.totalNumbers },
            {
              value: 'bonus',
              label: 'Bono Contado · 2 etapas',
              count: stage1.length,
            },
          ]}
        />
        <p className="text-[11px] text-slate-500">
          Sorteo: {formatDate(selectedPeriod?.drawDate ?? config.drawDate)} · Tope de banca {formatARS(config.maxBetPerNumberAlert)}
        </p>
      </div>

      <div className="mt-4">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
              <Clock className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-amber-900">
                Recordatorio obligatorio (Quiniela Nacional)
              </p>
              <div className="mt-1 space-y-1 text-[12px] leading-relaxed text-amber-900/90">
                <p>
                  <strong>Vespertina (18:00, lunes a s?bados):</strong> jug? la cobertura base
                  {bonus?.enabled ? ' y la Etapa 1 del Bono Contado' : ''} antes de las <strong>18:00</strong>.
                </p>
                <p>
                  <strong>Nocturna (21:00, lunes a s?bados):</strong> si hubo aciertos en la Vespertina, jug? la
                  reinversi?n (Etapa 2) antes de las <strong>21:00</strong>.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {selectedPeriod?.kind === 'MONTHLY' && (
        <div className="mt-4">
          <Alert tone="warning" title="Sorteo mensual (vista simplificada)">
            La cobertura de este periodo usa el costo configurado en “Sorteos programados” (apuesta por número/boleta). La planilla detallada por premios de abajo corresponde principalmente al esquema del sorteo final.
          </Alert>
        </div>
      )}

      {overLimit.length > 0 && (
        <div className="mt-4">
          <Alert tone="warning" title={`${overLimit.length} número(s) superan el tope de banca`}>
            La apuesta acumulada supera {formatARS(config.maxBetPerNumberAlert)}. La agencia puede
            rechazar la jugada: sugerimos dividirla en dos tickets o agencias distintas.{' '}
            <span className="font-semibold">
              {overLimit.map((exposure) => `${exposure.number} (${formatARS(exposure.totalAmount)})`).join(', ')}
            </span>
          </Alert>
        </div>
      )}

      {tab === 'base' ? (
        <Card className="mt-4 overflow-hidden">
          <CardHeader
            title="Planilla de jugadas agrupadas"
            subtitle="Una línea por número y posición. Los duplicados se suman automáticamente."
            icon={Dices}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={rankFilter}
                  onChange={(event) => setRankFilter(event.target.value)}
                  className="h-8 w-auto min-w-[170px] py-1 text-xs"
                >
                  <option value="ALL">Todas las posiciones</option>
                  {ranks.map((rank) => (
                    <option key={rank.id} value={rank.id}>
                      {rank.label}
                    </option>
                  ))}
                </Select>
                <Button
                  variant={cleanView ? 'dark' : 'secondary'}
                  size="sm"
                  onClick={() => setCleanView((value) => !value)}
                >
                  Modo agencia
                </Button>
              </div>
            }
          />

          {lines.length === 0 ? (
            <EmptyState
              icon={TicketCheck}
              title="Todavía no hay boletas pagas"
              description="Solo las boletas cobradas al 100% entran en la cobertura. Registrá pagos para ver la jugada."
            />
          ) : cleanView ? (
            <div className="p-4">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
                {filteredLines.map((line) => (
                  <CleanLineCard key={`${line.prizeId}-${line.number}`} line={line} />
                ))}
              </div>
              <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-900 px-4 py-3 text-white">
                <span className="text-xs text-slate-300">Subtotal seleccionado</span>
                <span className="font-display text-lg font-bold">{formatARS(totalFiltered)}</span>
              </div>
            </div>
          ) : (
            <div className="scroll-thin max-h-[620px] overflow-auto">
              <table className="w-full min-w-[640px] border-collapse">
                <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur">
                  <tr>
                    <th className="table-th">Número</th>
                    <th className="table-th">Apostar</th>
                    <th className="table-th">Boletas que lo eligen</th>
                    {rankFilter === 'ALL' && <th className="table-th">Posición</th>}
                  </tr>
                </thead>
                {grouped.map((group) => {
                  const subtotal = group.lines.reduce((sum, line) => sum + line.amount, 0)
                  return (
                    <tbody key={group.id} className="divide-y divide-slate-100">
                      <tr className="bg-pitch-50/70">
                        <td className="px-4 py-2 text-xs font-semibold text-pitch-900" colSpan={rankFilter === 'ALL' ? 4 : 3}>
                          {group.label} · <span className="font-normal text-pitch-800/70">{group.description}</span>
                        </td>
                      </tr>
                      {group.lines.map((line) => {
                        const exposure = exposures.find((item) => item.number === line.number)
                        return (
                          <tr
                            key={`${line.prizeId}-${line.number}`}
                            className={cn('hover:bg-slate-50/70', exposure?.overLimit && 'bg-amber-50/40')}
                          >
                            <td className="table-td">
                              <span className="font-mono text-base font-bold tracking-wider text-slate-900">
                                {line.number}
                              </span>
                              {exposure?.overLimit && (
                                <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">
                                  TOPE
                                </span>
                              )}
                            </td>
                            <td className="table-td font-semibold tabular-nums text-slate-900">
                              {formatARS(line.amount)}
                            </td>
                            <td className="table-td">
                              <span className="text-xs text-slate-500">
                                {line.ticketNumbers.length}× · {line.ticketNumbers.join(' / ')}
                              </span>
                            </td>
                            {rankFilter === 'ALL' && (
                              <td className="table-td text-xs text-slate-500">{line.rankLabel}</td>
                            )}
                          </tr>
                        )
                      })}
                      <tr className="bg-slate-50/60">
                        <td className="px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400" colSpan={rankFilter === 'ALL' ? 3 : 2}>
                          Subtotal {group.label}
                        </td>
                        <td className="px-4 py-2 text-sm font-bold tabular-nums text-slate-800" colSpan={rankFilter === 'ALL' ? 1 : 1}>
                          {formatARS(subtotal)}
                        </td>
                      </tr>
                    </tbody>
                  )
                })}
                <tfoot>
                  <tr className="sticky bottom-0 bg-slate-900 text-white">
                    <td className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-300" colSpan={3}>
                      Total a apostar en agencia
                    </td>
                    <td className="px-4 py-3 text-right font-display text-base font-bold">
                      {formatARS(totalFiltered)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3">
            <p className="text-[11px] text-slate-500">
              {filteredLines.length} líneas de jugada · {summary.totalNumbers} números en total
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={exportPDF}>
                <Download className="h-3.5 w-3.5" />
                PDF
              </Button>
              <Button variant="secondary" size="sm" onClick={exportExcel}>
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Excel
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <div className="mt-4 space-y-4">
          <Card className="overflow-hidden">
            <div className="bg-gradient-to-r from-pitch-950 to-pitch-800 px-5 py-4 text-white">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10">
                    <Sparkles className="h-5 w-5 text-pitch-200" />
                  </span>
                  <div>
                    <p className="font-display text-base font-semibold">
                      Bono Contado · Etapa 1 — Vespertina
                    </p>
                    <p className="text-[11px] text-pitch-200/70">
                      {bonus?.stage1Digits} cifras · {formatARS(bonus?.stage1BetPerTicket ?? 0)} por boleta · paga{' '}
                      {bonus?.stage1Multiplier}×
                    </p>
                  </div>
                </div>
                <Badge className="bg-white/10 text-white ring-white/20">
                  {stage1.length} números · {formatARS(stage1.reduce((sum, line) => sum + line.amount, 0))}
                </Badge>
              </div>
            </div>

            {!bonus?.enabled ? (
              <div className="p-5">
                <Alert tone="warning" title="Bono Contado deshabilitado">
                  Activalo en Configuración para jugar las dos etapas del premio estímulo.
                </Alert>
              </div>
            ) : stage1.length === 0 ? (
              <EmptyState
                icon={Sparkles}
                title="Sin boletas elegibles al Bono Contado"
                description="Se habilita al cobrar boletas de contado dentro del plazo y cargar sus dos números."
              />
            ) : (
              <>
                <div className="grid gap-4 p-4 lg:grid-cols-[1.6fr_1fr]">
                  <div className="scroll-thin max-h-[380px] overflow-auto rounded-xl ring-1 ring-inset ring-slate-200">
                    <table className="w-full border-collapse">
                      <thead className="sticky top-0 bg-slate-50/95 backdrop-blur">
                        <tr>
                          <th className="table-th">Número</th>
                          <th className="table-th text-right">Apuesta</th>
                          <th className="table-th text-center">Veces</th>
                          <th className="table-th">Compradores</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {stage1.map((line) => (
                          <tr
                            key={line.number2}
                            className={cn(
                              resolution?.winning2 === line.number2 && 'bg-emerald-50',
                            )}
                          >
                            <td className="table-td">
                              <span className="font-mono text-base font-bold tracking-widest text-slate-900">
                                {line.number2}
                              </span>
                              {resolution?.winning2 === line.number2 && (
                                <span className="ml-2 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-700">
                                  Ganador
                                </span>
                              )}
                            </td>
                            <td className="table-td text-right font-semibold tabular-nums">
                              {formatARS(line.amount)}
                            </td>
                            <td className="table-td text-center text-xs text-slate-500">{line.timesChosen}</td>
                            <td className="table-td">
                              <span className="line-clamp-1 max-w-[200px] text-[11px] text-slate-500" title={line.buyers.join(', ')}>
                                {line.buyers.join(', ') || '—'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-inset ring-slate-100">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Resultado Vespertina
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                      Ingresá el número ganador a la cabeza. El sistema detecta aciertos por las
                      últimas {bonus.stage1Digits} cifras y arma la reinversión exacta.
                    </p>
                    <div className="mt-3">
                      <label className="label">Número ganador a la cabeza</label>
                      <Input
                        inputMode="numeric"
                        maxLength={bonus.stage1Digits}
                        value={winning}
                        onChange={(event) =>
                          setWinning(event.target.value.replace(/\D/g, '').slice(0, bonus.stage1Digits))
                        }
                        placeholder={'0'.repeat(Math.max(1, bonus.stage1Digits - 1)) + '7'}
                        className="font-mono text-xl tracking-[0.4em]"
                      />
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500">
                        {canResolve ? (
                          <span className="font-semibold text-emerald-700">
                            Aciertos por terminación {cleanWinning}
                          </span>
                        ) : (
                          `Faltan ${Math.max(0, bonus.stage1Digits - cleanWinning.length)} cifras`
                        )}
                      </span>
                      {winning && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setWinning('')}
                          title="Borrar resultado"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                    {resolution && (
                      <div className="mt-3 space-y-1.5 border-t border-slate-200 pt-3 text-[11px]">
                        <div className="flex justify-between">
                          <span className="text-slate-500">Ganadores</span>
                          <strong className="text-slate-800">{resolution.winners.length}</strong>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Pago quiniela</span>
                          <strong className="text-emerald-700">{formatARS(resolution.totalPayout)}</strong>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Reinversión Nocturna</span>
                          <strong className="text-slate-800">{formatARS(resolution.totalReinvested)}</strong>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-3 text-[11px] text-slate-500">
                  Apuesta total etapa 1:{' '}
                  <strong className="text-slate-700">
                    {formatARS(stage1.reduce((sum, line) => sum + line.amount, 0))}
                  </strong>{' '}
                  · Si no hay aciertos, no se reinvierte en la Nocturna.
                </div>
              </>
            )}
          </Card>

          {resolution && (
            <Card className="overflow-hidden">
              <CardHeader
                title="Etapa 2 — Nocturna (reinversión exacta)"
                subtitle="El premio obtenido en la Vespertina se juega a la cabeza con los números de 4 cifras."
                icon={ArrowRight}
                actions={
                  <>
                    <Badge className="bg-emerald-50 text-emerald-700 ring-emerald-200">
                      Ganó {resolution.winning2}
                    </Badge>
                    <Button variant="secondary" size="sm" onClick={exportExcel}>
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      Excel
                    </Button>
                    <Button variant="secondary" size="sm" onClick={exportPDF}>
                      <FileText className="h-3.5 w-3.5" />
                      PDF
                    </Button>
                  </>
                }
              />

              <div className="grid gap-4 p-4 lg:grid-cols-2">
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                    Órdenes de jugada para la agencia
                  </p>
                  {resolution.lines.length === 0 ? (
                    <div className="rounded-xl bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-800 ring-1 ring-inset ring-amber-200">
                      No hubo aciertos con número de Nocturna cargado. Revisá que las boletas
                      ganadoras tengan sus {bonus?.stage2Digits} cifras.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {resolution.lines.map((line) => (
                        <div
                          key={line.number4}
                          className={cn(
                            'flex items-center justify-between gap-3 rounded-xl px-4 py-3 ring-1 ring-inset',
                            line.overLimit
                              ? 'bg-amber-50 ring-amber-200'
                              : 'bg-emerald-50/60 ring-emerald-200',
                          )}
                        >
                          <div>
                            <p className="font-mono text-xl font-bold tracking-[0.2em] text-slate-900">
                              {line.number4}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {line.ticketNumbers.length} boleta(s) · {line.buyers.join(', ')}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                              A la cabeza
                            </p>
                            <p className="text-sm font-bold tabular-nums text-slate-900">
                              {formatARS(line.amount)}
                            </p>
                            {line.overLimit && (
                              <p className="text-[9px] font-semibold text-amber-700">
                                Supera tope: dividir
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                      <div className="flex items-center justify-between rounded-xl bg-slate-900 px-4 py-3 text-white">
                        <span className="text-xs text-slate-300">Total reinversión</span>
                        <span className="font-display text-lg font-bold">
                          {formatARS(resolution.totalReinvested)}
                        </span>
                      </div>
                      {stage1ResolutionOverLimit.length > 0 && (
                        <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                          Atención: {stage1ResolutionOverLimit.length} número(s) superan el tope de
                          banca. Dividí esas jugadas en dos tickets.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <Trophy className="h-3.5 w-3.5 text-amber-500" />
                    Compradores que acertaron
                  </p>
                  {resolution.winners.length === 0 ? (
                    <div className="rounded-xl bg-slate-50 px-4 py-6 text-center text-xs text-slate-500 ring-1 ring-inset ring-slate-100">
                      Nadie acertó las últimas {bonus?.stage1Digits} cifras. El club no reinvierte.
                    </div>
                  ) : (
                    <div className="scroll-thin max-h-[320px] overflow-auto rounded-xl ring-1 ring-inset ring-slate-200">
                      <table className="w-full border-collapse">
                        <thead className="sticky top-0 bg-slate-50/95 backdrop-blur">
                          <tr>
                            <th className="table-th">Boleta</th>
                            <th className="table-th">Comprador</th>
                            <th className="table-th text-right">Pago</th>
                            <th className="table-th text-right">N° Nocturna</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {resolution.winners.map((winner) => (
                            <tr key={winner.ticketNumber}>
                              <td className="table-td font-mono text-xs font-semibold">
                                {String(winner.ticketNumber).padStart(4, '0')}
                              </td>
                              <td className="table-td max-w-[130px] truncate text-xs" title={winner.buyerName}>
                                {winner.buyerName}
                              </td>
                              <td className="table-td text-right text-xs font-semibold tabular-nums text-emerald-700">
                                {formatARS(winner.payout)}
                              </td>
                              <td className="table-td text-right font-mono text-xs font-bold">
                                {winner.number4 ?? '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-[10px] leading-relaxed text-slate-500">
                    Cálculo: {formatARS(bonus?.stage1BetPerTicket ?? 0)} × {bonus?.stage1Multiplier} ={' '}
                    {formatARS((bonus?.stage1BetPerTicket ?? 0) * (bonus?.stage1Multiplier ?? 0))} por
                    boleta acertada. Ese importe se reinvierte íntegro en la Nocturna, a la cabeza.
                  </p>
                </div>
              </div>
            </Card>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900 px-5 py-4 text-white">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10">
                <AlertTriangle className="h-4 w-4 text-amber-300" />
              </span>
              <div>
                <p className="text-sm font-semibold">Protocolo del día</p>
                <p className="text-[11px] text-slate-300">
                  1) Jugá la etapa 1 antes de la Vespertina · 2) Cargá el resultado · 3) Jugá la
                  reinversión antes de la Nocturna.
                </p>
              </div>
            </div>
            <Button variant="secondary" size="sm" className="bg-white/10 text-white ring-white/20 hover:bg-white/20" onClick={exportExcel}>
              <Download className="h-3.5 w-3.5" />
              Descargar planilla completa
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function CleanLineCard({ line }: { line: CoverageLine }) {
  return (
    <div
      className={cn(
        'rounded-xl px-3 py-2.5 ring-1 ring-inset',
        line.ticketNumbers.length > 1
          ? 'bg-pitch-50 ring-pitch-200'
          : 'bg-white ring-slate-200',
      )}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="font-mono text-xl font-bold tracking-[0.12em] text-slate-900">{line.number}</span>
        <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
          {line.rankLabel.replace(' Premio', '')}
        </span>
      </div>
      <div className="mt-1 flex items-end justify-between gap-1">
        <span className="text-[10px] text-slate-400">{line.ticketNumbers.length}×</span>
        <span className="text-sm font-bold tabular-nums text-slate-900">{formatARS(line.amount)}</span>
      </div>
    </div>
  )
}
