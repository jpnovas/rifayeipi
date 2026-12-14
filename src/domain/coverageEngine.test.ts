import { describe, expect, it } from 'vitest'
import {
  buildCashBonusStage1,
  buildCoverageLines,
  buildNumberExposures,
  computeCoverageSummary,
  computeTicketCoverage,
  perNumberTotal,
  resolveCashBonusStage1,
  summarizeFinancials,
} from './coverageEngine'
import { createDemoSnapshot, makeConfig } from './demoData'
import { findDuplicateNumbers, isTicketPersisted } from './inventory'
import type { Payment, RaffleConfig, Ticket, TicketStatus } from './types'

const HEAD_PRIZE = {
  id: 'head',
  rankLabel: '1° Premio',
  description: 'Cuatriciclo',
  marketValue: 5_600_000,
  lotteryLocations: 1,
  baseMultiplier: 3500,
  effectiveMultiplier: 1600,
  betPerNumber: 1600,
}

function testConfig(overrides: Partial<RaffleConfig> = {}): RaffleConfig {
  return makeConfig({
    totalTickets: 20,
    numbersPerTicket: 2,
    ticketPrice: 25_000,
    prizes: [HEAD_PRIZE],
    maxBetPerNumberAlert: 3_000,
    ...overrides,
  })
}

function payment(amount: number, installment = 1): Payment {
  return {
    id: `p${installment}`,
    installmentNumber: installment,
    amount,
    date: new Date().toISOString(),
    method: 'CASH',
  }
}

function makeTicket(
  ticketNumber: number,
  assignedNumbers: string[],
  status: TicketStatus,
  extras: Partial<Ticket> = {},
): Ticket {
  const payments = extras.payments ?? []
  const totalPaid = extras.totalPaid ?? payments.reduce((sum, item) => sum + item.amount, 0)
  return {
    ticketNumber,
    assignedNumbers,
    status,
    sellerId: extras.sellerId ?? null,
    buyer: extras.buyer ?? { fullName: `Comprador ${ticketNumber}`, phone: '3884 000000' },
    paymentPlan: extras.paymentPlan ?? 'INSTALLMENTS',
    isEligibleForCashBonus: extras.isEligibleForCashBonus ?? false,
    cashBonusSelection: extras.cashBonusSelection ?? null,
    payments,
    totalPaid,
    historyLog: extras.historyLog ?? [],
    soldAt: extras.soldAt,
  }
}

describe('economía de premios', () => {
  it('calcula multiplicador efectivo y apuesta por número', () => {
    const config = makeConfig({
      prizes: [
        HEAD_PRIZE,
        {
          id: 'mid',
          rankLabel: '2° al 6°',
          description: 'Electrodomésticos',
          marketValue: 1_800_000,
          lotteryLocations: 5,
          baseMultiplier: 3500,
          effectiveMultiplier: 0,
          betPerNumber: 0,
        },
      ],
    })
    const [, mid] = computeTicketCoverage(
      makeTicket(1, ['1234', '5678'], 'PAID_FULL'),
      config,
    ).prizeBets
    expect(mid.betPerNumber).toBe(2572)
    expect(mid.effectiveMultiplier).toBe(700)
    expect(perNumberTotal(config)).toBe(1600 + 2572)
  })
})

describe('cobertura por boleta', () => {
  it('solo incluye boletas PAID_FULL en el costo de cobertura', () => {
    const config = testConfig()
    const tickets = [
      makeTicket(1, ['1111', '2222'], 'PAID_FULL', { payments: [payment(25_000)] }),
      makeTicket(2, ['3333', '4444'], 'IN_PROGRESS', { payments: [payment(10_000)] }),
      makeTicket(3, ['5555', '6666'], 'DEFAULTED', { payments: [payment(5_000)] }),
      makeTicket(4, ['7777', '8888'], 'RETURNED'),
    ]
    const summary = computeCoverageSummary(config, tickets)
    expect(summary.coveredTickets).toBe(1)
    expect(summary.baseCost).toBe(1600 * 2)
    expect(summary.totalCost).toBe(3200)
    expect(computeTicketCoverage(tickets[1], config).totalCost).toBe(0)
  })

  it('suma el Bono Contado solo si la boleta es elegible y tiene números', () => {
    const config = testConfig()
    const eligible = makeTicket(1, ['1111', '2222'], 'PAID_FULL', {
      payments: [payment(25_000)],
      isEligibleForCashBonus: true,
      cashBonusSelection: { stage1Number2Digits: '28', stage2Number4Digits: '1428' },
      paymentPlan: 'CASH',
    })
    const eligibleWithoutNumbers = makeTicket(2, ['3333', '4444'], 'PAID_FULL', {
      payments: [payment(25_000)],
      isEligibleForCashBonus: true,
    })
    expect(computeTicketCoverage(eligible, config).cashBonusCost).toBe(85)
    expect(computeTicketCoverage(eligibleWithoutNumbers, config).cashBonusCost).toBe(0)
  })
})

describe('agrupador anti-duplicados', () => {
  it('agrupa por número exacto y suma montos', () => {
    const config = testConfig()
    const tickets = [
      makeTicket(1, ['1428', '0001'], 'PAID_FULL', { payments: [payment(25_000)] }),
      makeTicket(2, ['1428', '0002'], 'PAID_FULL', { payments: [payment(25_000)] }),
      makeTicket(3, ['9999', '0003'], 'IN_PROGRESS'),
    ]
    const lines = buildCoverageLines(config, tickets)
    const line = lines.find((item) => item.number === '1428')
    expect(lines).toHaveLength(3)
    expect(line?.amount).toBe(3200)
    expect(line?.ticketNumbers).toEqual([1, 2])
  })

  it('marca la exposición que supera el tope de banca', () => {
    const config = testConfig({ maxBetPerNumberAlert: 3_000 })
    const tickets = [
      makeTicket(1, ['1428', '0001'], 'PAID_FULL', { payments: [payment(25_000)] }),
      makeTicket(2, ['1428', '0002'], 'PAID_FULL', { payments: [payment(25_000)] }),
    ]
    const exposures = buildNumberExposures(config, buildCoverageLines(config, tickets))
    const exposure = exposures.find((item) => item.number === '1428')
    expect(exposure?.totalAmount).toBe(3200)
    expect(exposure?.overLimit).toBe(true)
  })
})

describe('Bono Contado en dos etapas', () => {
  const config = testConfig()
  const bonusTicket = (number: number, two: string, four: string) =>
    makeTicket(number, [`${1000 + number}`, `${2000 + number}`], 'PAID_FULL', {
      payments: [payment(25_000)],
      paymentPlan: 'CASH',
      isEligibleForCashBonus: true,
      cashBonusSelection: { stage1Number2Digits: two, stage2Number4Digits: four },
    })

  it('agrupa la etapa 1 y suma las apuestas', () => {
    const tickets = [
      bonusTicket(1, '28', '1428'),
      bonusTicket(2, '28', '6428'),
      bonusTicket(3, '45', '2545'),
      makeTicket(4, ['9001', '9002'], 'PAID_FULL'),
    ]
    const stage1 = buildCashBonusStage1(config, tickets)
    expect(stage1).toHaveLength(2)
    expect(stage1.find((line) => line.number2 === '28')?.amount).toBe(170)
    expect(stage1.find((line) => line.number2 === '28')?.timesChosen).toBe(2)
    expect(stage1.find((line) => line.number2 === '45')?.amount).toBe(85)
  })

  it('detecta aciertos por terminación y reinvierte el pago exacto en la Nocturna', () => {
    const tickets = [
      bonusTicket(1, '28', '1428'),
      bonusTicket(2, '28', '1428'),
      bonusTicket(3, '45', '8745'),
      bonusTicket(4, '07', '3307'),
    ]
    const result = resolveCashBonusStage1(config, tickets, '1428')
    expect(result.winning2).toBe('28')
    expect(result.winners).toHaveLength(2)
    expect(result.totalPayout).toBe(2 * 85 * 70)
    expect(result.unmatchedTickets).toBe(2)
    expect(result.stage1TotalStake).toBe(4 * 85)
    const line = result.lines.find((item) => item.number4 === '1428')
    expect(line?.amount).toBe(11_900)
    expect(line?.overLimit).toBe(true)
    expect(result.totalReinvested).toBe(11_900)
  })

  it('no genera orden de Nocturna si el ganador no cargó 4 cifras', () => {
    const ticket = makeTicket(1, ['1111', '2222'], 'PAID_FULL', {
      payments: [payment(25_000)],
      isEligibleForCashBonus: true,
      cashBonusSelection: { stage1Number2Digits: '28', stage2Number4Digits: '' },
    })
    const result = resolveCashBonusStage1(config, [ticket], '28')
    expect(result.winners).toHaveLength(1)
    expect(result.lines).toHaveLength(0)
    expect(result.totalReinvested).toBe(0)
  })
})

describe('resumen financiero y mora', () => {
  it('separa recaudación normal de ingresos extraordinarios sin doble conteo', () => {
    const config = testConfig()
    const tickets = [
      makeTicket(1, ['1111', '2222'], 'PAID_FULL', { payments: [payment(25_000)] }),
      makeTicket(2, ['3333', '4444'], 'DEFAULTED', { payments: [payment(5_000)] }),
      makeTicket(3, ['5555', '6666'], 'DEFAULTED', { payments: [payment(6_250)] }),
    ]
    const ledger = [
      {
        id: 'm1',
        ticketNumber: 90,
        buyerName: 'Caído',
        amount: 12_500,
        date: new Date().toISOString(),
        reason: 'DEFAULT' as const,
      },
    ]
    const summary = summarizeFinancials(config, tickets, ledger)
    expect(summary.ticketCollected).toBe(36_250)
    expect(summary.extraordinaryIncome).toBe(12_500)
    expect(summary.collectedTotal).toBe(48_750)
    expect(summary.moraIncome).toBe(12_500 + 5_000 + 6_250)
    expect(summary.coverageCost).toBe(3_200)
    expect(summary.semaphore).not.toBe('RED')
  })
})

describe('datos demo e inventario', () => {
  it('genera 1000 boletas con 2000 números únicos', () => {
    const demo = createDemoSnapshot()
    expect(demo.tickets).toHaveLength(1000)
    const numbers = new Set(demo.tickets.flatMap((ticket) => ticket.assignedNumbers))
    expect(numbers.size).toBe(2000)
    expect(findDuplicateNumbers(demo.tickets).size).toBe(0)
    expect(demo.tickets.filter(isTicketPersisted)).toHaveLength(50)
  })

  it('respeta la distribución de estados del demo', () => {
    const demo = createDemoSnapshot()
    const count = (status: TicketStatus) =>
      demo.tickets.filter((ticket) => ticket.status === status).length
    expect(count('PAID_FULL')).toBe(20)
    expect(count('IN_PROGRESS')).toBe(14)
    expect(count('DEFAULTED')).toBe(4)
    expect(count('RETURNED')).toBe(4)
    expect(count('RESERVED')).toBe(2)
    expect(demo.sellers).toHaveLength(4)
  })

  it('el demo produce cobertura y bono contado jugables', () => {
    const demo = createDemoSnapshot()
    const summary = computeCoverageSummary(demo.config, demo.tickets)
    expect(summary.coveredTickets).toBe(20)
    expect(summary.totalNumbers).toBe(40)
    expect(summary.baseCost).toBeGreaterThan(0)
    expect(summary.cashBonusCost).toBe(9 * 85)
    const stage1 = buildCashBonusStage1(demo.config, demo.tickets)
    expect(stage1.length).toBeGreaterThan(0)
    expect(stage1.reduce((sum, line) => sum + line.amount, 0)).toBe(9 * 85)
  })
})
