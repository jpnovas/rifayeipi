import { useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Info,
  Ticket,
  Trophy,
} from 'lucide-react'
import type { RaffleConfig, Ticket as TicketType } from '../domain/types'
import {
  buildAgencyDayPlan,
  getPrizeDates,
} from '../domain/agencyEngine'
import {
  CONDICION_PARTICIPACION_SHORT,
  REGLA_GANADORES_LABELS,
  TURNO_LABELS,
  todayDateOnly,
} from '../domain/quinielaCalculator'
import { formatARS, formatDate, formatNumber } from '../domain/format'
import { exportAgencyDayExcel } from '../exporters/excel'
import { exportAgencyDayPDF } from '../exporters/pdf'
import { Alert, Badge, Button, Card, EmptyState, Select, cn } from './ui'

function dateLabel(fecha: string): string {
  return formatDate(`${fecha}T12:00:00`)
}

export function buildCopyableAgencyPlan(
  config: RaffleConfig,
  plan: ReturnType<typeof buildAgencyDayPlan>,
): string {
  const lines: string[] = []
  lines.push(`${config.clubName} — ${config.title}`)
  lines.push(`Jugada agencia · ${dateLabel(plan.fecha)}`)
  lines.push('')
  if (plan.planes.length === 0) {
    lines.push('No hay premios programados para esta fecha.')
    return lines.join('\n')
  }
  for (const prizePlan of plan.planes) {
    lines.push(
      `[${TURNO_LABELS[prizePlan.prize.turnoLoteria]}] ${prizePlan.prize.nombre} — ${formatARS(
        prizePlan.prize.montoPremio,
      )} · ${prizePlan.prize.digitos} cifra(s) (${
        prizePlan.prize.reglaGanadores === 'A_REPARTIR' ? 'a repartir' : 'individual'
      }) · ${CONDICION_PARTICIPACION_SHORT[prizePlan.prize.condicionParticipacion]}`,
    )
    const ruleLabel =
      prizePlan.prize.reglaGanadores === 'A_REPARTIR'
        ? 'una sola apuesta por terminación'
        : 'por cada número de boleta'
    lines.push(
      `Apuesta ideal: ${formatARS(
        prizePlan.apuestaUnitariaIdeal,
        true,
      )} (${ruleLabel}) · Costo: ${formatARS(prizePlan.costoTotal, true)}`,
    )
    if (prizePlan.minimoAplicado) {
      lines.push(
        `Mínimo de agencia aplicado en ${prizePlan.lineasConMinimoAplicado} de ${
          prizePlan.lineas.length
        } terminación(es): base ideal ${formatARS(
          prizePlan.costoIdeal,
          true,
        )} → total ${formatARS(prizePlan.costoTotal, true)} (mínimo ${formatARS(
          config.apuestaMinimaAgencia,
        )} por terminación).`,
      )
    } else if (!prizePlan.valido && prizePlan.lineas.length > 0) {
      lines.push(
        `La apuesta ideal se multiplica por la cantidad de números de cada terminación; el total de ${formatARS(
          prizePlan.costoTotal,
          true,
        )} alcanza el mínimo de ${formatARS(
          config.apuestaMinimaAgencia,
        )} por terminación sin completar terminaciones.`,
      )
    }
    if (prizePlan.lineas.length === 0) {
      lines.push('Sin boletas elegibles.')
    } else {
      prizePlan.lineas.forEach((line) => {
        lines.push(
          `${line.terminacion} | ${line.cantidadNumeros} número(s) | ${formatARS(
            line.montoAApostar,
            true,
          )}`,
        )
      })
    }
    lines.push('')
  }
  lines.push(`TOTAL A APOSTAR EN AGENCIA: ${formatARS(plan.costoTotal, true)}`)
  return lines.join('\n')
}

export function AgencyPlayView({
  config,
  tickets,
  title = 'Centro de Jugada (Agencia)',
  subtitle = 'Elegí una fecha para ver el plan exacto de cobertura por turno, con números recortados y montos a apostar.',
  headerActions,
}: {
  config: RaffleConfig
  tickets: TicketType[]
  title?: string
  subtitle?: string
  headerActions?: React.ReactNode
}) {
  const dates = useMemo(() => getPrizeDates(config), [config])
  const today = todayDateOnly()
  const defaultDate = useMemo(
    () => dates.find((date) => date >= today) ?? dates[0] ?? today,
    [dates, today],
  )
  const [fecha, setFecha] = useState(defaultDate)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    // Si la fecha elegida ya no tiene premios y existen otras fechas, pasamos
    // a la próxima fecha conocida.
    if (dates.length > 0 && !dates.includes(fecha)) {
      setFecha(defaultDate)
    }
  }, [dates, defaultDate, fecha])

  useEffect(() => {
    setCopied(false)
  }, [fecha, config, tickets])

  const plan = useMemo(
    () => buildAgencyDayPlan(config, tickets, fecha),
    [config, tickets, fecha],
  )
  const copyText = useMemo(() => buildCopyableAgencyPlan(config, plan), [config, plan])

  const copyPlan = async () => {
    try {
      await navigator.clipboard.writeText(copyText)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      const textarea = document.createElement('textarea')
      textarea.value = copyText
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      textarea.remove()
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    }
  }

  const adjustedPrizes = plan.planes.filter((item) => item.minimoAplicado).length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">{title}</h2>
          <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-slate-500">{subtitle}</p>
        </div>
        {headerActions}
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="label">Fecha de la jugada</span>
              <div className="flex items-center gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-pitch-50 text-pitch-700">
                  <CalendarDays className="h-5 w-5" />
                </span>
                <Select
                  value={dates.includes(fecha) ? fecha : ''}
                  onChange={(event) => {
                    if (event.target.value) setFecha(event.target.value)
                  }}
                  className="w-[190px]"
                  disabled={dates.length === 0}
                  aria-label="Fecha de la jugada"
                >
                  {dates.length === 0 && <option value="">Sin fechas de premios</option>}
                  {dates.map((date) => (
                    <option key={date} value={date}>
                      {dateLabel(date)} · {date}
                    </option>
                  ))}
                </Select>
              </div>
            </label>
            <div className="scroll-thin flex max-w-full gap-1.5 overflow-x-auto pb-1">
              {dates.map((date) => (
                <button
                  key={date}
                  type="button"
                  onClick={() => setFecha(date)}
                  className={cn(
                    'shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition',
                    fecha === date
                      ? 'bg-pitch-700 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
                  )}
                >
                  {dateLabel(date)}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={copyPlan}
              disabled={plan.planes.length === 0}
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copiado' : 'Copiar jugada'}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => exportAgencyDayExcel(config, plan)}
              disabled={plan.planes.length === 0}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Excel
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => exportAgencyDayPDF(config, plan)}
              disabled={plan.planes.length === 0}
            >
              <FileText className="h-3.5 w-3.5" />
              PDF
            </Button>
          </div>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-4">
          <div className="rounded-xl bg-pitch-50 px-3 py-2.5 ring-1 ring-inset ring-pitch-100">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-pitch-700/70">
              Fecha
            </p>
            <p className="mt-0.5 text-sm font-bold text-pitch-900">{dateLabel(fecha)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-inset ring-slate-200">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Premios del día
            </p>
            <p className="mt-0.5 text-sm font-bold text-slate-900">{plan.planes.length}</p>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-inset ring-slate-200">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Terminaciones / boletas
            </p>
            <p className="mt-0.5 text-sm font-bold text-slate-900">
              {formatNumber(plan.totalLineas)} · {formatNumber(plan.boletasElegibles)}
            </p>
          </div>
          <div className="rounded-xl bg-slate-900 px-3 py-2.5 text-white">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-white/60">
              Costo total del día
            </p>
            <p className="mt-0.5 text-sm font-bold tabular-nums">{formatARS(plan.costoTotal, true)}</p>
          </div>
        </div>

        {adjustedPrizes > 0 && (
          <div className="mt-3">
            <Alert
              tone="info"
              title={`${adjustedPrizes} premio(s) con mínimo aplicado por terminación`}
            >
              El mínimo de {formatARS(config.apuestaMinimaAgencia)} se controla por cada
              terminación. En A repartir se considera una sola apuesta por terminación; en
              Individual se multiplica por cada número de boleta.
            </Alert>
          </div>
        )}
      </Card>

      {plan.planes.length === 0 ? (
        <Card>
          <EmptyState
            icon={CalendarDays}
            title="No hay premios o sorteos para esta fecha"
            description="Elegí otra fecha o agregá un premio en la Grilla de Premios y Sorteos."
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {plan.planes.map((prizePlan) => {
            return (
              <Card key={prizePlan.prize.id} className="overflow-hidden">
                <div
                  className={cn(
                    'flex flex-wrap items-start justify-between gap-3 border-b px-4 py-3',
                    prizePlan.lineas.length === 0
                      ? 'border-slate-100 bg-white'
                      : prizePlan.minimoAplicado
                        ? 'border-sky-100 bg-sky-50/60'
                        : 'border-slate-100 bg-gradient-to-r from-pitch-50/70 to-white',
                  )}
                >

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        className={
                          prizePlan.prize.turnoLoteria === 'VESPERTINA'
                            ? 'bg-amber-100 text-amber-800 ring-amber-200'
                            : 'bg-indigo-100 text-indigo-800 ring-indigo-200'
                        }
                      >
                        {TURNO_LABELS[prizePlan.prize.turnoLoteria]}
                      </Badge>
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        Posición {prizePlan.prize.posicion}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {dateLabel(prizePlan.prize.fecha)}
                      </span>
                    </div>
                    <h3 className="mt-1 font-display text-base font-semibold text-slate-900">
                      {prizePlan.prize.nombre}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatARS(prizePlan.prize.montoPremio)} · {prizePlan.prize.digitos} cifra
                      {prizePlan.prize.digitos === 1 ? '' : 's'} (×{prizePlan.multiplicador}) ·{' '}
                      {REGLA_GANADORES_LABELS[prizePlan.prize.reglaGanadores].split(' (')[0]} ·{' '}
                      {CONDICION_PARTICIPACION_SHORT[prizePlan.prize.condicionParticipacion]}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Apuesta ideal · Costo
                    </p>
                    <p className="font-display text-base font-bold tabular-nums text-slate-900">
                      {formatARS(prizePlan.apuestaUnitariaIdeal, true)}
                      <span className="ml-1.5 text-xs font-medium text-slate-400">
                        → {formatARS(prizePlan.costoTotal, true)}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {formatNumber(prizePlan.boletasElegibles)} boleta(s) elegible(s)
                    </p>
                  </div>
                </div>

                <div className="px-4 py-3">
                  {prizePlan.lineas.length === 0 ? (
                    <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-4 text-xs text-slate-500">
                      <Ticket className="h-4 w-4 text-slate-400" />
                      No hay boletas activas que cumplan la condición{' '}
                      <strong>{CONDICION_PARTICIPACION_SHORT[prizePlan.prize.condicionParticipacion]}</strong>.
                    </div>
                  ) : (
                    <>
                      {prizePlan.minimoAplicado ? (
                        <div className="mb-3 flex items-start gap-2 rounded-xl bg-sky-50 px-3 py-2 text-[11px] leading-relaxed text-sky-900 ring-1 ring-inset ring-sky-200">
                          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>
                            <strong>Mínimo de agencia aplicado:</strong>{' '}
                            {prizePlan.prize.reglaGanadores === 'A_REPARTIR' ? (
                              <>
                                en A repartir se considera una sola apuesta por terminación. La
                                apuesta ideal es{' '}
                                {formatARS(prizePlan.apuestaUnitariaIdeal, true)}; las{' '}
                                {prizePlan.lineasConMinimoAplicado} terminación(es) que no llegaban
                                a {formatARS(config.apuestaMinimaAgencia)} se completaron al
                                mínimo. Costo total {formatARS(prizePlan.costoTotal, true)}.
                              </>
                            ) : (
                              <>
                                en Individual la apuesta ideal{' '}
                                {formatARS(prizePlan.apuestaUnitariaIdeal, true)} se multiplica por
                                la cantidad de números de cada terminación. Se completaron al
                                mínimo {prizePlan.lineasConMinimoAplicado} de{' '}
                                {prizePlan.lineas.length} terminación(es); costo total{' '}
                                {formatARS(prizePlan.costoTotal, true)}.
                              </>
                            )}
                          </span>
                        </div>
                      ) : !prizePlan.valido ? (
                        <div className="mb-3 flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-[11px] leading-relaxed text-emerald-800 ring-1 ring-inset ring-emerald-200">
                          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>
                            <strong>Cobertura con apuesta ideal:</strong> en Individual la apuesta
                            ideal {formatARS(prizePlan.apuestaUnitariaIdeal, true)} se multiplica
                            por la cantidad de números de cada terminación; el total{' '}
                            {formatARS(prizePlan.costoTotal, true)} alcanza el mínimo de agencia
                            de {formatARS(config.apuestaMinimaAgencia)} sin completar
                            terminaciones.
                          </span>
                        </div>
                      ) : (
                        <div className="mb-3 flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-[11px] leading-relaxed text-emerald-800 ring-1 ring-inset ring-emerald-200">
                          <Trophy className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>
                            <strong>Validación OK:</strong>{' '}
                            {prizePlan.prize.reglaGanadores === 'A_REPARTIR'
                              ? `apuesta ideal ${formatARS(
                                  prizePlan.apuestaUnitariaIdeal,
                                  true,
                                )} por terminación (una sola apuesta por terminación)`
                              : `apuesta ideal ${formatARS(
                                  prizePlan.apuestaUnitariaIdeal,
                                  true,
                                )} × cantidad de números de cada terminación`}{' '}
                            · costo total {formatARS(prizePlan.costoTotal, true)}.
                          </span>
                        </div>
                      )}

                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[520px] border-collapse">
                        <thead>
                          <tr className="border-b border-slate-100">
                            <th className="table-th">Número / Terminación</th>
                            <th className="table-th text-center">Cantidad de números</th>
                            <th className="table-th text-right">Monto a apostar ($)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                          {prizePlan.lineas.map((line) => (
                            <tr
                              key={line.terminacion}
                              className="hover:bg-pitch-50/40"
                              title={`Boletas ${line.ticketNumbers.join(', ')} · Números ${line.numbers.join(', ')}`}
                            >
                              <td className="table-td">
                                <span className="inline-flex rounded-md bg-slate-100 px-2 py-1 font-mono text-sm font-bold tracking-wider text-slate-900">
                                  {line.terminacion}
                                </span>
                                <span className="ml-2 font-mono text-[10px] text-slate-400">
                                  #{line.ticketNumbers.join(', #')}
                                </span>
                              </td>
                              <td className="table-td text-center font-semibold tabular-nums text-slate-700">
                                {line.cantidadNumeros}
                              </td>
                              <td className="table-td text-right font-semibold tabular-nums text-slate-900">
                                {formatARS(line.montoAApostar, true)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="border-t border-slate-200 bg-slate-50">
                            <td className="table-td text-xs font-semibold uppercase tracking-wide text-slate-500">
                              Total del premio
                            </td>
                            <td className="table-td text-center text-xs font-semibold tabular-nums text-slate-600">
                              {formatNumber(prizePlan.lineas.length)} terminación(es) ·{' '}
                              {formatNumber(prizePlan.boletasElegibles)} boleta(s)
                            </td>
                            <td className="table-td text-right font-bold tabular-nums text-slate-900">
                              {formatARS(prizePlan.costoTotal, true)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                    </>
                  )}
                </div>
              </Card>
            )
          })}

          <Card className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 px-5 py-4 text-white">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-white/50">
                Total a apostar en agencia · {dateLabel(plan.fecha)}
              </p>
              <p className="mt-0.5 text-xs text-white/60">
                {plan.planes.length} premio(s) · {formatNumber(plan.totalLineas)} terminación(es)
              </p>
            </div>
            <p className="font-display text-xl font-bold tabular-nums">
              {formatARS(plan.costoTotal, true)}
            </p>
          </Card>
        </div>
      )}

      <div className="flex items-center justify-end gap-2 text-[11px] text-slate-400">
        <Download className="h-3.5 w-3.5" />
        Podés exportar la planilla del día en Excel o PDF para llevarla a la agencia.
      </div>
    </div>
  )
}
