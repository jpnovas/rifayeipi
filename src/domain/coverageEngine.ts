// ============================================================================
// coverageEngine — Motor de cobertura de quiniela oficial
//
// Reglas implementadas:
//  1. Solo las boletas PAID_FULL entran en la cobertura.
//  2. Apuesta por número = Σ (valor premio / multiplicador efectivo) por premio.
//  3. El Bono Contado suma su apuesta de etapa 1 por boleta elegible.
//  4. Las jugadas se agrupan por número exacto y posición (anti-duplicados).
//  5. Se alerta cuando la exposición de un número supera el tope de banca.
//  6. Flujo Vespertina (2 cifras) -> reinversión Nocturna (4 cifras).
// ============================================================================

import type {
  CashBonusResolution,
  CashBonusStage1Line,
  CashBonusStage1Winner,
  CashBonusStage2Line,
  CoverageLine,
  CoverageSummary,
  ExtraordinaryIncomeEntry,
  FinancialSummary,
  NumberExposure,
  PrizeConfig,
  PrizeTicketBet,
  RaffleConfig,
  Ticket,
  TicketCoverage,
  TicketStatus,
} from './types'
import { round2 } from './format'

const TICKET_STATUSES: TicketStatus[] = [
  'AVAILABLE',
  'RESERVED',
  'IN_PROGRESS',
  'PAID_FULL',
  'DEFAULTED',
  'RETURNED',
]

export function isCoverageEligible(ticket: Ticket): boolean {
  return ticket.status === 'PAID_FULL' || ticket.status === 'WINNER_EXEMPT'
}

/** Cantidad de pagos registrados (regla simple para periodos mensuales). */
export function paidInstallmentsCount(ticket: Ticket): number {
  return Array.isArray(ticket.payments) ? ticket.payments.length : 0
}

/** Elegible para periodo mensual k (1-based) por cantidad de pagos registrados. */
export function isEligibleForMonthlyDraw(ticket: Ticket, monthlyIndex1Based: number): boolean {
  if (ticket.status === 'CANCELLED' || ticket.status === 'DEFAULTED' || ticket.status === 'RETURNED') return false
  if (ticket.status === 'AVAILABLE' || ticket.status === 'RESERVED') return false
  return paidInstallmentsCount(ticket) >= monthlyIndex1Based
}

/**
 * Economía de un premio:
 *   multiplicadorEfectivo = baseMultiplier / lotteryLocations
 *   apuestaPorNumero     = marketValue / multiplicadorEfectivo
 * La apuesta se redondea hacia arriba para no quedar corto en la cobertura.
 */
export function prizeEconomics(prize: PrizeConfig): {
  effectiveMultiplier: number
  betPerNumber: number
} {
  const locations = Math.max(1, Math.floor(prize.lotteryLocations))
  const base = Math.max(0, prize.baseMultiplier)
  const effectiveMultiplier = base > 0 ? base / locations : 0
  const betPerNumber =
    effectiveMultiplier > 0 ? Math.ceil(prize.marketValue / effectiveMultiplier) : 0
  return { effectiveMultiplier: round2(effectiveMultiplier), betPerNumber }
}

export function normalizePrizes(config: RaffleConfig): PrizeConfig[] {
  return config.prizes.map((prize) => ({
    ...prize,
    ...prizeEconomics(prize),
  }))
}

export function perNumberTotal(config: RaffleConfig): number {
  return normalizePrizes(config).reduce((sum, prize) => sum + prize.betPerNumber, 0)
}

export function cashBonusCostForTicket(config: RaffleConfig, ticket: Ticket): number {
  const bonus = config.cashBonusConfig
  if (!bonus?.enabled) return 0
  if (!ticket.isEligibleForCashBonus) return 0
  if (!ticket.cashBonusSelection) return 0
  return bonus.stage1BetPerTicket
}

export function computeTicketCoverage(ticket: Ticket, config: RaffleConfig): TicketCoverage {
  const eligible = isCoverageEligible(ticket)
  const prizes = normalizePrizes(config)
  const prizeBets: PrizeTicketBet[] = prizes.map((prize) => ({
    prizeId: prize.id,
    rankLabel: prize.rankLabel,
    description: prize.description,
    lotteryLocations: prize.lotteryLocations,
    effectiveMultiplier: prize.effectiveMultiplier,
    betPerNumber: prize.betPerNumber,
    subtotal: prize.betPerNumber * ticket.assignedNumbers.length,
  }))
  const perNumber = prizeBets.reduce((sum, prize) => sum + prize.betPerNumber, 0)
  const baseCost = eligible ? perNumber * ticket.assignedNumbers.length : 0
  const cashBonusCost = eligible ? cashBonusCostForTicket(config, ticket) : 0
  return {
    ticketNumber: ticket.ticketNumber,
    eligible,
    assignedNumbers: ticket.assignedNumbers,
    prizeBets,
    perNumberTotal: round2(perNumber),
    baseCost,
    cashBonusCost,
    totalCost: eligible ? baseCost + cashBonusCost : 0,
  }
}

export function computeCoverageSummary(
  config: RaffleConfig,
  tickets: Ticket[],
): CoverageSummary {
  const covered = tickets.filter(isCoverageEligible)
  let baseCost = 0
  let cashBonusCost = 0
  let totalNumbers = 0

  for (const ticket of covered) {
    const coverage = computeTicketCoverage(ticket, config)
    baseCost += coverage.baseCost
    cashBonusCost += coverage.cashBonusCost
    totalNumbers += ticket.assignedNumbers.length
  }

  return {
    coveredTickets: covered.length,
    totalNumbers,
    baseCost,
    cashBonusCost,
    totalCost: baseCost + cashBonusCost,
    paidTicketsCount: covered.length,
    averageCostPerTicket: covered.length > 0 ? round2((baseCost + cashBonusCost) / covered.length) : 0,
  }
}

/**
 * Agrupa las jugadas de cobertura por número + premio. Devuelve una línea por
 * combinación, sumando montos si dos boletas comparten el mismo número.
 */
export function buildCoverageLines(config: RaffleConfig, tickets: Ticket[]): CoverageLine[] {
  const prizes = normalizePrizes(config)
  const order = new Map(prizes.map((prize, index) => [prize.id, index]))
  const lines = new Map<string, CoverageLine>()

  for (const ticket of tickets) {
    if (!isCoverageEligible(ticket)) continue
    for (const number of ticket.assignedNumbers) {
      for (const prize of prizes) {
        if (prize.betPerNumber <= 0) continue
        const key = `${prize.id}::${number}`
        const existing = lines.get(key)
        if (existing) {
          existing.amount += prize.betPerNumber
          if (!existing.ticketNumbers.includes(ticket.ticketNumber)) {
            existing.ticketNumbers.push(ticket.ticketNumber)
          }
        } else {
          lines.set(key, {
            prizeId: prize.id,
            rankLabel: prize.rankLabel,
            prizeDescription: prize.description,
            number,
            amount: prize.betPerNumber,
            ticketNumbers: [ticket.ticketNumber],
          })
        }
      }
    }
  }

  return [...lines.values()].sort((a, b) => {
    const prizeDiff = (order.get(a.prizeId) ?? 0) - (order.get(b.prizeId) ?? 0)
    if (prizeDiff !== 0) return prizeDiff
    return a.number.localeCompare(b.number)
  })
}

/** Exposición consolidada por número, sumando todas las posiciones. */
export function buildNumberExposures(
  config: RaffleConfig,
  lines: CoverageLine[],
): NumberExposure[] {
  const limit = config.maxBetPerNumberAlert
  const map = new Map<string, NumberExposure>()
  for (const line of lines) {
    const existing = map.get(line.number)
    if (existing) {
      existing.totalAmount += line.amount
      existing.locations.push({ rankLabel: line.rankLabel, amount: line.amount })
      for (const ticketNumber of line.ticketNumbers) {
        if (!existing.ticketNumbers.includes(ticketNumber)) existing.ticketNumbers.push(ticketNumber)
      }
    } else {
      map.set(line.number, {
        number: line.number,
        totalAmount: line.amount,
        overLimit: false,
        locations: [{ rankLabel: line.rankLabel, amount: line.amount }],
        ticketNumbers: [...line.ticketNumbers],
      })
    }
  }
  const exposures = [...map.values()]
  exposures.forEach((exposure) => {
    exposure.overLimit = limit > 0 && exposure.totalAmount > limit
  })
  return exposures.sort((a, b) => b.totalAmount - a.totalAmount)
}

export function eligibleCashBonusTickets(config: RaffleConfig, tickets: Ticket[]): Ticket[] {
  if (!config.cashBonusConfig?.enabled) return []
  return tickets.filter(
    (ticket) =>
      isCoverageEligible(ticket) &&
      ticket.isEligibleForCashBonus &&
      ticket.cashBonusSelection !== null,
  )
}

/** Etapa 1: números de 2 cifras del Bono Contado, agrupados y sumados. */
export function buildCashBonusStage1(
  config: RaffleConfig,
  tickets: Ticket[],
): CashBonusStage1Line[] {
  const bonus = config.cashBonusConfig
  if (!bonus?.enabled) return []
  const map = new Map<string, CashBonusStage1Line>()
  for (const ticket of eligibleCashBonusTickets(config, tickets)) {
    const number2 = ticket.cashBonusSelection!.stage1Number2Digits
    const existing = map.get(number2)
    if (existing) {
      existing.amount += bonus.stage1BetPerTicket
      existing.timesChosen += 1
      existing.ticketNumbers.push(ticket.ticketNumber)
      if (ticket.buyer) existing.buyers.push(ticket.buyer.fullName)
    } else {
      map.set(number2, {
        number2,
        amount: bonus.stage1BetPerTicket,
        timesChosen: 1,
        ticketNumbers: [ticket.ticketNumber],
        buyers: ticket.buyer ? [ticket.buyer.fullName] : [],
      })
    }
  }
  return [...map.values()].sort((a, b) => a.number2.localeCompare(b.number2))
}

function normalizeWinningDigits(value: string, digits: number): string {
  return value.replace(/\D/g, '').padStart(digits, '0').slice(-digits)
}

/**
 * Resolución post-Vespertina: detecta aciertos de 2 cifras, calcula el pago
 * (apuesta x multiplicador) y arma la reinversión exacta en la Nocturna.
 */
export function resolveCashBonusStage1(
  config: RaffleConfig,
  tickets: Ticket[],
  winningNumber: string,
): CashBonusResolution {
  const bonus = config.cashBonusConfig
  const empty: CashBonusResolution = {
    winningNumber,
    winning2: '',
    winners: [],
    lines: [],
    stage1TotalStake: 0,
    winningStake: 0,
    totalPayout: 0,
    totalReinvested: 0,
    unmatchedTickets: 0,
  }
  if (!bonus?.enabled) return empty

  const winning2 = normalizeWinningDigits(winningNumber, bonus.stage1Digits)
  const eligible = eligibleCashBonusTickets(config, tickets)
  const stage1TotalStake = eligible.length * bonus.stage1BetPerTicket
  const stage2Map = new Map<string, CashBonusStage2Line>()
  const winners: CashBonusStage1Winner[] = []
  let unmatchedTickets = 0

  for (const ticket of eligible) {
    const selection = ticket.cashBonusSelection!
    if (selection.stage1Number2Digits !== winning2) {
      unmatchedTickets += 1
      continue
    }
    const stake = bonus.stage1BetPerTicket
    const payout = stake * bonus.stage1Multiplier
    const number4 =
      selection.stage2Number4Digits.length === bonus.stage2Digits
        ? selection.stage2Number4Digits
        : null
    winners.push({
      ticketNumber: ticket.ticketNumber,
      buyerName: ticket.buyer?.fullName ?? 'Sin comprador',
      number2: selection.stage1Number2Digits,
      stake,
      payout,
      number4,
      reinvested: number4 ? payout : 0,
    })
    if (!number4) continue
    const existing = stage2Map.get(number4)
    if (existing) {
      existing.amount += payout
      existing.ticketNumbers.push(ticket.ticketNumber)
      if (ticket.buyer) existing.buyers.push(ticket.buyer.fullName)
    } else {
      stage2Map.set(number4, {
        number4,
        amount: payout,
        ticketNumbers: [ticket.ticketNumber],
        buyers: ticket.buyer ? [ticket.buyer.fullName] : [],
        overLimit: false,
      })
    }
  }

  const lines = [...stage2Map.values()].sort((a, b) => a.number4.localeCompare(b.number4))
  lines.forEach((line) => {
    line.overLimit = config.maxBetPerNumberAlert > 0 && line.amount > config.maxBetPerNumberAlert
  })

  return {
    winningNumber,
    winning2,
    winners,
    lines,
    stage1TotalStake,
    winningStake: winners.reduce((sum, winner) => sum + winner.stake, 0),
    totalPayout: winners.reduce((sum, winner) => sum + winner.payout, 0),
    totalReinvested: lines.reduce((sum, line) => sum + line.amount, 0),
    unmatchedTickets,
  }
}

export function summarizeFinancials(
  config: RaffleConfig,
  tickets: Ticket[],
  ledger: ExtraordinaryIncomeEntry[],
): FinancialSummary {
  const counts = Object.fromEntries(
    TICKET_STATUSES.map((status) => [status, 0]),
  ) as Record<TicketStatus, number>
  let ticketCollected = 0
  let potentialRevenue = 0

  for (const ticket of tickets) {
    counts[ticket.status] += 1
    ticketCollected += ticket.totalPaid
    if (ticket.status === 'IN_PROGRESS' || ticket.status === 'PAID_FULL' || ticket.status === 'RESERVED') {
      potentialRevenue += config.ticketPrice
    }
  }

  const moraFromLedger = ledger
    .filter((entry) => entry.reason === 'DEFAULT')
    .reduce((sum, entry) => sum + entry.amount, 0)
  const moraFromOpenTickets = tickets
    .filter((ticket) => ticket.status === 'DEFAULTED')
    .reduce((sum, ticket) => sum + ticket.totalPaid, 0)
  const moraIncome = moraFromLedger + moraFromOpenTickets
  const returnIncome = ledger
    .filter((entry) => entry.reason === 'RETURN')
    .reduce((sum, entry) => sum + entry.amount, 0)
  const extraordinaryIncome = ledger.reduce((sum, entry) => sum + entry.amount, 0)
  const collectedTotal = ticketCollected + extraordinaryIncome
  const coverage = computeCoverageSummary(config, tickets)
  const netMargin = collectedTotal - coverage.totalCost
  const coverageRatio = coverage.totalCost > 0 ? collectedTotal / coverage.totalCost : 1
  const semaphore = coverageRatio >= 1.25 ? 'GREEN' : coverageRatio >= 1 ? 'AMBER' : 'RED'

  const eligible = config.cashBonusConfig?.enabled
    ? tickets.filter(
        (ticket) =>
          isCoverageEligible(ticket) &&
          ticket.isEligibleForCashBonus,
      )
    : []

  return {
    collectedTotal,
    ticketCollected,
    extraordinaryIncome,
    moraIncome,
    returnIncome,
    cashOnHand: collectedTotal,
    coverageCost: coverage.totalCost,
    baseCoverageCost: coverage.baseCost,
    cashBonusCoverageCost: coverage.cashBonusCost,
    netMargin,
    coverageRatio,
    semaphore,
    potentialRevenue: Math.max(potentialRevenue, collectedTotal),
    potentialMargin: Math.max(potentialRevenue, collectedTotal) - coverage.totalCost,
    counts,
    sellerCount: 0,
    eligibleCashBonusCount: eligible.length,
    missingBonusSelectionCount: eligible.filter((ticket) => !ticket.cashBonusSelection).length,
  }
}

export function pendingInstallmentsTotal(config: RaffleConfig, tickets: Ticket[]): number {
  return tickets
    .filter((ticket) => ticket.status === 'IN_PROGRESS' || ticket.status === 'RESERVED')
    .reduce((sum, ticket) => sum + Math.max(0, config.ticketPrice - ticket.totalPaid), 0)
}

/** Cobertura para un periodo programado (monthlyDraw). */
export function computeMonthlyPeriodCoverage(
  config: RaffleConfig,
  tickets: Ticket[],
  period: NonNullable<RaffleConfig['monthlyDraws']>[number],
): CoverageSummary {
  const isFinal = period.kind === 'FINAL'
  const eligible = tickets.filter((t) => {
    if (t.status === 'CANCELLED' || t.status === 'DEFAULTED' || t.status === 'RETURNED') return false
    if (t.status === 'AVAILABLE' || t.status === 'RESERVED') return false
    if (isFinal) return t.status === 'PAID_FULL' || t.status === 'WINNER_EXEMPT' || t.status === 'IN_PROGRESS' ? paidInstallmentsCount(t) >= (config.installmentsCount || 1) : false
    return paidInstallmentsCount(t) >= (period.index || 1)
  })

  if (isFinal && (period.betPerNumber == null || period.betPerNumber <= 0)) {
    // Usar cobertura base por premios (comportamiento actual)
    const covered = tickets.filter(isCoverageEligible)
    let baseCost = 0
    let cashBonusCost = 0
    let totalNumbers = 0
    for (const ticket of covered) {
      const coverage = computeTicketCoverage(ticket, config)
      baseCost += coverage.baseCost
      cashBonusCost += coverage.cashBonusCost
      totalNumbers += ticket.assignedNumbers.length
    }
    return {
      coveredTickets: covered.length,
      totalNumbers,
      baseCost,
      cashBonusCost,
      totalCost: baseCost + cashBonusCost,
      paidTicketsCount: covered.length,
      averageCostPerTicket: covered.length > 0 ? round2((baseCost + cashBonusCost) / covered.length) : 0,
    }
  }

  const betPerNumber = period.betPerNumber ?? 0
  const numbersCovered = period.numbersCoveredPerTicket ?? config.numbersPerTicket ?? 1
  let baseCost = 0
  let totalNumbers = 0
  for (const ticket of eligible) {
    const cost = betPerNumber * numbersCovered
    baseCost += cost
    totalNumbers += numbersCovered
  }
  return {
    coveredTickets: eligible.length,
    totalNumbers,
    baseCost,
    cashBonusCost: 0,
    totalCost: baseCost,
    paidTicketsCount: eligible.length,
    averageCostPerTicket: eligible.length > 0 ? round2(baseCost / eligible.length) : 0,
  }
}
