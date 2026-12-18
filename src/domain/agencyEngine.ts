// ============================================================================
// agencyEngine — Motor unificado de cobertura, agencia, mora y presupuesto
// ============================================================================

import type {
  AgencyDayPlan,
  AgencyPrizeLine,
  AgencyPrizePlan,
  CoverageBudgetSummary,
  ExtraordinaryIncomeEntry,
  FinancialSummary,
  OverdueTicketRow,
  ParticipationCondition,
  PrizeItem,
  RaffleConfig,
  Ticket,
  TicketStatus,
} from './types'
import { round2 } from './format'
import {
  calcApuestaIdeal,
  calcPremioMinimoQueCubre,
  getQuinielaMultiplier,
  parseDateOnly,
  todayDateOnly,
  validatePrizeAmount,
} from './quinielaCalculator'
import {
  getInstallmentStatus,
  isTicketFullyPaid,
  referenceDateForDateOnly,
} from './validation'

const ALL_TICKET_STATUSES: TicketStatus[] = [
  'AVAILABLE',
  'RESERVED',
  'IN_PROGRESS',
  'PAID_FULL',
  'WINNER_EXEMPT',
  'DEFAULTED',
  'SUSPENDED',
  'RETURNED',
]

const TURN_ORDER: Record<PrizeItem['turnoLoteria'], number> = {
  VESPERTINA: 0,
  NOCTURNA: 1,
}

const EXCLUDED_STATUSES: TicketStatus[] = [
  'AVAILABLE',
  'RETURNED',
  'DEFAULTED',
  'SUSPENDED',
]

export function isTicketActiveForPrizes(ticket: Ticket): boolean {
  if (!ticket.buyer) return false
  return !EXCLUDED_STATUSES.includes(ticket.status)
}

export function sortPrizesForAgency(prizes: PrizeItem[]): PrizeItem[] {
  return [...prizes].sort((a, b) => {
    const dateCompare = a.fecha.localeCompare(b.fecha)
    if (dateCompare !== 0) return dateCompare
    const turnCompare = TURN_ORDER[a.turnoLoteria] - TURN_ORDER[b.turnoLoteria]
    if (turnCompare !== 0) return turnCompare
    const positionCompare = a.posicion - b.posicion
    if (positionCompare !== 0) return positionCompare
    return a.nombre.localeCompare(b.nombre)
  })
}

export function getPrizeDates(config: RaffleConfig): string[] {
  return [...new Set(config.prizes.map((prize) => prize.fecha))].sort()
}

export function getPrizesForDate(config: RaffleConfig, fecha: string): PrizeItem[] {
  return sortPrizesForAgency(config.prizes.filter((prize) => prize.fecha === fecha))
}

export function getNextPrizeDate(
  config: RaffleConfig,
  fromDate: string = todayDateOnly(),
  strictlyAfter = false,
): string | null {
  const dates = getPrizeDates(config)
  return (
    dates.find((date) => (strictlyAfter ? date > fromDate : date >= fromDate)) ?? null
  )
}

export function getUpcomingPrizeDates(
  config: RaffleConfig,
  fromDate: string = todayDateOnly(),
): string[] {
  return getPrizeDates(config).filter((date) => date >= fromDate)
}

/** Recorta un número a sus últimas N cifras, conservando ceros a la izquierda. */
export function truncateToLastDigits(number: string, digitos: number): string {
  const clean = String(number ?? '').replace(/\D/g, '')
  const count = Math.max(1, Math.min(4, Math.floor(Number(digitos) || 4)))
  if (!clean) return ''.padStart(count, '0')
  if (clean.length >= count) return clean.slice(-count)
  return clean.padStart(count, '0')
}

export function isTicketEligibleForCondition(
  config: RaffleConfig,
  ticket: Ticket,
  condition: ParticipationCondition,
  referenceDate: Date = new Date(),
): boolean {
  if (!isTicketActiveForPrizes(ticket)) return false
  if (condition === 'TODOS') return true
  if (condition === 'PAGO_TOTAL') return isTicketFullyPaid(config, ticket)
  if (condition === 'BONO_CONTADO') {
    return ticket.isEligibleForCashBonus && isTicketFullyPaid(config, ticket)
  }
  // CUOTA_AL_DIA: activa y sin cuotas vencidas a la fecha de referencia.
  if (ticket.status === 'PAID_FULL' || ticket.status === 'WINNER_EXEMPT') return true
  return getInstallmentStatus(config, ticket, referenceDate).overdueCount === 0
}

/**
 * Calcula el monto de una terminación según la regla del premio.
 * - A_REPARTIR: una sola apuesta por terminación; monto = máx(mínimo, ideal).
 * - INDIVIDUAL: cada número de boleta necesita cobertura; monto =
 *   máx(mínimo, ideal × cantidad de números de esa terminación).
 */
export function calcLineAmounts(
  apuestaUnitariaIdeal: number,
  cantidadNumeros: number,
  reglaGanadores: PrizeItem['reglaGanadores'],
  apuestaMinima: number,
): { baseIdeal: number; montoAApostar: number; minimoAplicado: boolean } {
  const idealCents = Math.round(apuestaUnitariaIdeal * 100)
  const minimumCents = Math.round(apuestaMinima * 100)
  const baseCents =
    reglaGanadores === 'A_REPARTIR' ? idealCents : idealCents * Math.max(0, cantidadNumeros)
  const montoCents = Math.max(minimumCents, baseCents)
  return {
    baseIdeal: round2(baseCents / 100),
    montoAApostar: round2(montoCents / 100),
    minimoAplicado: montoCents > baseCents,
  }
}

export function buildPrizePlan(
  config: RaffleConfig,
  tickets: Ticket[],
  prize: PrizeItem,
): AgencyPrizePlan {
  const validation = validatePrizeAmount(
    prize.montoPremio,
    prize.digitos,
    config.apuestaMinimaAgencia,
  )
  const multiplicador = getQuinielaMultiplier(prize.digitos)
  const apuestaUnitariaIdeal =
    validation.apuestaIdeal || calcApuestaIdeal(prize.montoPremio, prize.digitos)
  const premioMinimoQueCubre =
    validation.premioMinimoQueCubre ||
    calcPremioMinimoQueCubre(config.apuestaMinimaAgencia, prize.digitos)
  const referenceDate = referenceDateForDateOnly(prize.fecha)
  const grouped = new Map<
    string,
    { ticketNumbers: Set<number>; numbers: Set<string>; cantidadNumeros: number }
  >()
  const eligibleTickets = new Set<number>()

  for (const ticket of tickets) {
    if (!isTicketEligibleForCondition(config, ticket, prize.condicionParticipacion, referenceDate)) {
      continue
    }
    eligibleTickets.add(ticket.ticketNumber)
    for (const number of ticket.assignedNumbers) {
      const terminacion = truncateToLastDigits(number, prize.digitos)
      let entry = grouped.get(terminacion)
      if (!entry) {
        entry = { ticketNumbers: new Set<number>(), numbers: new Set<string>(), cantidadNumeros: 0 }
        grouped.set(terminacion, entry)
      }
      entry.cantidadNumeros += 1
      entry.ticketNumbers.add(ticket.ticketNumber)
      entry.numbers.add(String(number))
    }
  }

  const entries = [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b, 'es', { numeric: true }))
  const lineas: AgencyPrizeLine[] = entries.map(([terminacion, entry]) => {
    const amounts = calcLineAmounts(
      apuestaUnitariaIdeal,
      entry.cantidadNumeros,
      prize.reglaGanadores,
      validation.apuestaMinima,
    )
    return {
      terminacion,
      cantidadNumeros: entry.cantidadNumeros,
      boletasDistintas: entry.ticketNumbers.size,
      montoAApostar: amounts.montoAApostar,
      ticketNumbers: [...entry.ticketNumbers].sort((a, b) => a - b),
      numbers: [...entry.numbers].sort(),
      minimoAplicado: amounts.minimoAplicado,
    }
  })

  const costoIdeal = round2(
    lineas.reduce((sum, line) => {
      const idealCents = Math.round(apuestaUnitariaIdeal * 100)
      const baseCents =
        prize.reglaGanadores === 'A_REPARTIR' ? idealCents : idealCents * line.cantidadNumeros
      return sum + baseCents / 100
    }, 0),
  )
  const lineasConMinimoAplicado = lineas.filter((line) => line.minimoAplicado).length
  const costoTotal = round2(lineas.reduce((sum, line) => sum + line.montoAApostar, 0))

  return {
    prize,
    multiplicador,
    apuestaUnitariaIdeal,
    premioMinimoQueCubre,
    valido: validation.valido,
    minimoAplicado: lineasConMinimoAplicado > 0,
    lineasConMinimoAplicado,
    costoIdeal,
    lineas,
    costoTotal,
    boletasElegibles: eligibleTickets.size,
  }
}

export function buildAgencyDayPlan(
  config: RaffleConfig,
  tickets: Ticket[],
  fecha: string,
): AgencyDayPlan {
  const prizes = getPrizesForDate(config, fecha)
  const planes = prizes.map((prize) => buildPrizePlan(config, tickets, prize))
  const eligibleNumbers = new Set<number>()
  for (const plan of planes) {
    for (const line of plan.lineas) {
      for (const ticketNumber of line.ticketNumbers) eligibleNumbers.add(ticketNumber)
    }
  }
  return {
    fecha,
    planes,
    costoTotal: round2(planes.reduce((sum, plan) => sum + plan.costoTotal, 0)),
    totalLineas: planes.reduce((sum, plan) => sum + plan.lineas.length, 0),
    boletasElegibles: eligibleNumbers.size,
  }
}

/** Presupuesto de cobertura de todos los premios activos de la rifa. */
export function computeCoverageBudget(
  config: RaffleConfig,
  tickets: Ticket[],
): CoverageBudgetSummary {
  const dates = getPrizeDates(config)
  const porFecha = dates.map((fecha) => {
    const dayPlan = buildAgencyDayPlan(config, tickets, fecha)
    const conMinimo = dayPlan.planes.filter((plan) => plan.minimoAplicado).length
    return {
      fecha,
      costoTotal: dayPlan.costoTotal,
      cantidadPremios: dayPlan.planes.length,
      cantidadLineas: dayPlan.totalLineas,
      conMinimo,
    }
  })
  return {
    costoTotal: round2(porFecha.reduce((sum, item) => sum + item.costoTotal, 0)),
    porFecha: porFecha.map(({ fecha, costoTotal, cantidadPremios, cantidadLineas }) => ({
      fecha,
      costoTotal,
      cantidadPremios,
      cantidadLineas,
    })),
    premiosConMinimoAplicado: porFecha.reduce((sum, item) => sum + item.conMinimo, 0),
    totalLineas: porFecha.reduce((sum, item) => sum + item.cantidadLineas, 0),
  }
}

/** Boletas activas con cuotas vencidas e impagas a una fecha de referencia. */
export function buildOverdueTickets(
  config: RaffleConfig,
  tickets: Ticket[],
  referenceDate: Date = new Date(),
): OverdueTicketRow[] {
  const rows: OverdueTicketRow[] = []
  for (const ticket of tickets) {
    if (!isTicketActiveForPrizes(ticket)) continue
    if (ticket.status !== 'IN_PROGRESS' && ticket.status !== 'RESERVED') continue
    const status = getInstallmentStatus(config, ticket, referenceDate)
    if (status.overdueCount <= 0) continue
    rows.push({
      ticket,
      dueCount: status.dueCount,
      paidCount: status.paidCount,
      overdueCount: status.overdueCount,
      overdueAmount: round2(status.overdueAmount),
      remainingAmount: round2(status.remainingAmount),
      nextDueDate: status.nextDueDate,
    })
  }
  return rows.sort(
    (a, b) =>
      b.overdueAmount - a.overdueAmount || a.ticket.ticketNumber - b.ticket.ticketNumber,
  )
}

export function pendingInstallmentsTotal(config: RaffleConfig, tickets: Ticket[]): number {
  return round2(
    tickets
      .filter((ticket) => ticket.status === 'IN_PROGRESS' || ticket.status === 'RESERVED')
      .reduce((sum, ticket) => sum + Math.max(0, config.ticketPrice - ticket.totalPaid), 0),
  )
}

export function summarizeFinancials(
  config: RaffleConfig,
  tickets: Ticket[],
  ledger: ExtraordinaryIncomeEntry[],
): FinancialSummary {
  const counts = Object.fromEntries(
    ALL_TICKET_STATUSES.map((status) => [status, 0]),
  ) as Record<TicketStatus, number>
  let ticketCollected = 0
  let potentialRevenue = 0

  for (const ticket of tickets) {
    if (counts[ticket.status] !== undefined) counts[ticket.status] += 1
    ticketCollected += ticket.totalPaid
    if (['IN_PROGRESS', 'PAID_FULL', 'RESERVED', 'WINNER_EXEMPT'].includes(ticket.status)) {
      potentialRevenue += config.ticketPrice
    }
  }

  const moraIncome = ledger
    .filter((entry) => entry.reason === 'DEFAULT')
    .reduce((sum, entry) => sum + entry.amount, 0)
  const returnIncome = ledger
    .filter((entry) => entry.reason === 'RETURN')
    .reduce((sum, entry) => sum + entry.amount, 0)
  const extraordinaryIncome = ledger.reduce((sum, entry) => sum + entry.amount, 0)
  const collectedTotal = ticketCollected + extraordinaryIncome
  const budget = computeCoverageBudget(config, tickets)
  const coverageCost = budget.costoTotal
  const netMargin = round2(collectedTotal - coverageCost)
  const coverageRatio = coverageCost > 0 ? collectedTotal / coverageCost : 1
  const semaphore: FinancialSummary['semaphore'] =
    coverageRatio >= 1.25 ? 'GREEN' : coverageRatio >= 1 ? 'AMBER' : 'RED'
  const eligible = tickets.filter(
    (ticket) => isTicketActiveForPrizes(ticket) && ticket.isEligibleForCashBonus,
  )
  const possibleRevenue = Math.max(potentialRevenue, collectedTotal)

  return {
    collectedTotal: round2(collectedTotal),
    ticketCollected: round2(ticketCollected),
    extraordinaryIncome: round2(extraordinaryIncome),
    moraIncome: round2(moraIncome),
    returnIncome: round2(returnIncome),
    cashOnHand: round2(collectedTotal),
    coverageCost,
    baseCoverageCost: coverageCost,
    cashBonusCoverageCost: 0,
    netMargin,
    coverageRatio,
    semaphore,
    potentialRevenue: round2(possibleRevenue),
    potentialMargin: round2(possibleRevenue - coverageCost),
    counts,
    sellerCount: 0,
    eligibleCashBonusCount: eligible.length,
    missingBonusSelectionCount: 0,
  }
}

/** Fecha de referencia "fin del día" para evaluar cuotas a una fecha YYYY-MM-DD. */
export function endOfDateOnly(fecha: string): Date {
  const parsed = parseDateOnly(fecha)
  return new Date(
    parsed.getUTCFullYear(),
    parsed.getUTCMonth(),
    parsed.getUTCDate(),
    23,
    59,
    59,
    999,
  )
}
