import { describe, expect, it } from 'vitest'
import {
  buildAgencyDayPlan,
  buildOverdueTickets,
  buildPrizePlan,
  computeCoverageBudget,
  distributeLineAmounts,
  getNextPrizeDate,
  getPrizeDates,
  getUpcomingPrizeDates,
  isTicketEligibleForCondition,
  summarizeFinancials,
  truncateToLastDigits,
} from './agencyEngine'
import { referenceDateForDateOnly } from './validation'
import type {
  ExtraordinaryIncomeEntry,
  ParticipationCondition,
  PrizeItem,
  RaffleConfig,
  Ticket,
} from './types'

function makeConfig(overrides: Partial<RaffleConfig> = {}): RaffleConfig {
  return {
    id: 'raffle-test',
    clubName: 'Club de Prueba',
    title: 'Rifa de Prueba',
    status: 'ACTIVE',
    totalDigits: 4,
    numbersPerTicket: 2,
    totalTickets: 100,
    ticketPrice: 12000,
    installmentsCount: 4,
    installmentValue: 3000,
    cashPaymentDeadline: '2026-06-30T12:00:00.000Z',
    drawDate: '2026-07-15T12:00:00.000Z',
    prizes: [],
    apuestaMinimaAgencia: 100,
    maxBetPerNumberAlert: 10000,
    installmentIntervalDays: 30,
    numberSeed: 42,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

function makePrize(overrides: Partial<PrizeItem> = {}): PrizeItem {
  return {
    id: 'prize-test',
    nombre: 'Premio Test',
    fecha: '2026-06-15',
    turnoLoteria: 'VESPERTINA',
    montoPremio: 14000,
    digitos: 2,
    posicion: 1,
    reglaGanadores: 'A_REPARTIR',
    condicionParticipacion: 'TODOS',
    ...overrides,
  }
}

function makeTicket(
  ticketNumber: number,
  assignedNumbers: string[],
  overrides: Partial<Ticket> = {},
): Ticket {
  return {
    ticketNumber,
    assignedNumbers,
    status: 'PAID_FULL',
    sellerId: null,
    buyer: { fullName: `Comprador ${ticketNumber}`, phone: '3884 400000' },
    paymentPlan: 'CASH',
    isEligibleForCashBonus: false,
    cashBonusSelection: null,
    payments: [],
    totalPaid: 12000,
    historyLog: [],
    ...overrides,
  }
}

const localISO = (year: number, monthIndex: number, day: number, hour = 10) =>
  new Date(year, monthIndex, day, hour, 0, 0).toISOString()

describe('agencyEngine · truncado y agrupación', () => {
  it('recorta números a las últimas N cifras conservando ceros a la izquierda', () => {
    expect(truncateToLastDigits('123456', 4)).toBe('3456')
    expect(truncateToLastDigits('001238', 2)).toBe('38')
    expect(truncateToLastDigits('1238', 3)).toBe('238')
    expect(truncateToLastDigits('1238', 1)).toBe('8')
    expect(truncateToLastDigits('7', 2)).toBe('07')
    expect(truncateToLastDigits('', 3)).toBe('000')
    expect(truncateToLastDigits('1238', 4)).toBe('1238')
  })

  it('agrupa terminaciones por boleta distinta: A_REPARTIR apuesta una vez, INDIVIDUAL multiplica por boletas', () => {
    const config = makeConfig({
      prizes: [makePrize()],
    })
    const tickets: Ticket[] = [
      // Dos números de la misma boleta terminan en 38: cuenta una sola boleta.
      makeTicket(1, ['0038', '1238'], { totalPaid: 12000, status: 'PAID_FULL' }),
      makeTicket(2, ['5538', '0099'], { totalPaid: 12000, status: 'PAID_FULL' }),
      makeTicket(3, ['0001', '7712'], {
        status: 'IN_PROGRESS',
        paymentPlan: 'INSTALLMENTS',
        totalPaid: 3000,
        soldAt: localISO(2026, 5, 10),
        payments: [
          {
            id: 'pay-3',
            installmentNumber: 1,
            amount: 3000,
            date: localISO(2026, 5, 10),
            method: 'CASH',
          },
        ],
      }),
      // Excluidas de todos los cálculos de agencia.
      makeTicket(4, ['7738', '4444'], {
        status: 'SUSPENDED',
        paymentPlan: 'INSTALLMENTS',
        totalPaid: 3000,
      }),
      makeTicket(5, ['8877', '7777'], { status: 'RETURNED', totalPaid: 0 }),
      makeTicket(6, ['6677', '6666'], { status: 'DEFAULTED', totalPaid: 3000 }),
      makeTicket(7, ['5555', '5556'], { status: 'AVAILABLE', buyer: null, totalPaid: 0 }),
    ]

    const repartir = buildPrizePlan(config, tickets, makePrize())
    expect(repartir.valido).toBe(true)
    expect(repartir.apuestaUnitaria).toBe(200)
    expect(repartir.boletasElegibles).toBe(3)
    expect(repartir.lineas.map((line) => line.terminacion)).toEqual(['01', '12', '38', '99'])
    const line38 = repartir.lineas.find((line) => line.terminacion === '38')!
    expect(line38.cantidadBoletas).toBe(2)
    expect(line38.ticketNumbers).toEqual([1, 2])
    expect(line38.numbers).toEqual(['0038', '1238', '5538'])
    expect(line38.montoAApostar).toBe(200)
    expect(repartir.lineas.map((line) => line.montoAApostar)).toEqual([200, 200, 200, 200])
    expect(repartir.costoTotal).toBe(800)

    const individual = buildPrizePlan(
      config,
      tickets,
      makePrize({ reglaGanadores: 'INDIVIDUAL' }),
    )
    expect(individual.lineas.find((line) => line.terminacion === '38')?.montoAApostar).toBe(400)
    expect(individual.lineas.find((line) => line.terminacion === '99')?.montoAApostar).toBe(200)
    expect(individual.costoTotal).toBe(1000)
  })

  it('aplica el mínimo de agencia al total del premio: 10 números de $20 suman $200; 1 número se completa a $100', () => {
    const config = makeConfig()
    const smallPrize = makePrize({
      montoPremio: 1400,
      digitos: 2,
      reglaGanadores: 'A_REPARTIR',
    })
    const tickets = Array.from({ length: 10 }, (_, index) =>
      makeTicket(index + 1, [String(index + 1).padStart(4, '0')]),
    )

    const tenNumbers = buildPrizePlan(config, tickets, smallPrize)
    expect(tenNumbers.apuestaUnitariaIdeal).toBe(20)
    expect(tenNumbers.valido).toBe(false)
    expect(tenNumbers.minimoAplicado).toBe(false)
    expect(tenNumbers.costoIdeal).toBe(200)
    expect(tenNumbers.costoTotal).toBe(200)
    expect(tenNumbers.lineas).toHaveLength(10)
    expect(tenNumbers.lineas.every((line) => line.montoAApostar === 20)).toBe(true)

    const oneNumber = buildPrizePlan(config, [tickets[0]], smallPrize)
    expect(oneNumber.apuestaUnitariaIdeal).toBe(20)
    expect(oneNumber.minimoAplicado).toBe(true)
    expect(oneNumber.costoIdeal).toBe(20)
    expect(oneNumber.costoTotal).toBe(100)
    expect(oneNumber.lineas.map((line) => line.montoAApostar)).toEqual([100])

    const threeNumbers = buildPrizePlan(config, tickets.slice(0, 3), smallPrize)
    expect(threeNumbers.minimoAplicado).toBe(true)
    expect(threeNumbers.costoTotal).toBe(100)
    expect(
      threeNumbers.lineas.map((line) => line.montoAApostar).sort((a, b) => a - b),
    ).toEqual([33.33, 33.33, 33.34])
    expect(threeNumbers.lineas.every((line) => line.montoAApostar >= 20)).toBe(true)

    expect(distributeLineAmounts(20, [1, 2], 100)).toEqual([33.33, 66.67])
  })

  it('calcula el plan por fecha, turnos ordenados y presupuesto total', () => {
    const config = makeConfig({
      prizes: [
        makePrize({
          id: 'p1',
          nombre: 'Helado',
          fecha: '2026-06-01',
          turnoLoteria: 'VESPERTINA',
          montoPremio: 14000,
          digitos: 2,
          reglaGanadores: 'A_REPARTIR',
          condicionParticipacion: 'TODOS',
        }),
        makePrize({
          id: 'p2',
          nombre: 'Cena',
          fecha: '2026-06-01',
          turnoLoteria: 'NOCTURNA',
          montoPremio: 70000,
          digitos: 2,
          reglaGanadores: 'A_REPARTIR',
          condicionParticipacion: 'CUOTA_AL_DIA',
        }),
        makePrize({
          id: 'p3',
          nombre: 'Gran Final',
          fecha: '2026-07-01',
          turnoLoteria: 'NOCTURNA',
          montoPremio: 350000,
          digitos: 4,
          reglaGanadores: 'INDIVIDUAL',
          condicionParticipacion: 'PAGO_TOTAL',
        }),
        makePrize({
          id: 'p-invalid',
          nombre: 'Premio inválido',
          fecha: '2026-07-01',
          turnoLoteria: 'VESPERTINA',
          montoPremio: 14000,
          digitos: 4,
          reglaGanadores: 'INDIVIDUAL',
          condicionParticipacion: 'TODOS',
        }),
      ],
    })
    const tickets: Ticket[] = [
      makeTicket(1, ['1238', '4567'], { status: 'PAID_FULL', totalPaid: 12000 }),
      makeTicket(2, ['7788', '9900'], {
        status: 'IN_PROGRESS',
        paymentPlan: 'INSTALLMENTS',
        totalPaid: 3000,
        soldAt: localISO(2026, 4, 20),
        payments: [
          {
            id: 'pay-2',
            installmentNumber: 1,
            amount: 3000,
            date: localISO(2026, 4, 20),
            method: 'CASH',
          },
        ],
      }),
      makeTicket(3, ['0038', '1111'], { status: 'SUSPENDED', totalPaid: 3000 }),
      makeTicket(4, ['2222', '3333'], { status: 'AVAILABLE', buyer: null, totalPaid: 0 }),
    ]

    const dayJune = buildAgencyDayPlan(config, tickets, '2026-06-01')
    expect(dayJune.planes.map((plan) => plan.prize.id)).toEqual(['p1', 'p2'])
    expect(dayJune.planes[0].lineas.map((line) => line.terminacion)).toEqual(['00', '38', '67', '88'])
    expect(dayJune.planes[0].costoTotal).toBe(800)
    expect(dayJune.planes[1].costoTotal).toBe(4000)
    expect(dayJune.planes[1].lineas).toHaveLength(4)
    expect(dayJune.costoTotal).toBe(4800)
    expect(dayJune.totalLineas).toBe(8)
    expect(dayJune.boletasElegibles).toBe(2)

    const dayJuly = buildAgencyDayPlan(config, tickets, '2026-07-01')
    expect(dayJuly.planes.map((plan) => plan.prize.id)).toEqual(['p-invalid', 'p3'])
    const invalidPlan = dayJuly.planes.find((plan) => plan.prize.id === 'p-invalid')!
    expect(invalidPlan.valido).toBe(false)
    expect(invalidPlan.minimoAplicado).toBe(true)
    expect(invalidPlan.apuestaUnitariaIdeal).toBe(4)
    expect(invalidPlan.apuestaUnitaria).toBe(25)
    expect(invalidPlan.costoIdeal).toBe(16)
    expect(invalidPlan.lineas.map((line) => line.terminacion)).toEqual(['1238', '4567', '7788', '9900'])
    expect(invalidPlan.lineas.map((line) => line.montoAApostar)).toEqual([25, 25, 25, 25])
    expect(invalidPlan.costoTotal).toBe(100)
    const finalPlan = dayJuly.planes.find((plan) => plan.prize.id === 'p3')!
    expect(finalPlan.valido).toBe(true)
    expect(finalPlan.minimoAplicado).toBe(false)
    expect(finalPlan.lineas.map((line) => line.terminacion)).toEqual(['1238', '4567'])
    expect(finalPlan.costoTotal).toBe(200)
    expect(dayJuly.costoTotal).toBe(300)

    const budget = computeCoverageBudget(config, tickets)
    expect(budget.porFecha.map((item) => item.fecha)).toEqual(['2026-06-01', '2026-07-01'])
    expect(budget.porFecha.map((item) => item.costoTotal)).toEqual([4800, 300])
    expect(budget.porFecha.map((item) => item.cantidadLineas)).toEqual([8, 6])
    expect(budget.costoTotal).toBe(5100)
    expect(budget.totalLineas).toBe(14)
    expect(budget.premiosConMinimoAplicado).toBe(1)

    expect(getPrizeDates(config)).toEqual(['2026-06-01', '2026-07-01'])
    expect(getNextPrizeDate(config, '2026-06-01')).toBe('2026-06-01')
    expect(getNextPrizeDate(config, '2026-06-01', true)).toBe('2026-07-01')
    expect(getNextPrizeDate(config, '2026-06-02')).toBe('2026-07-01')
    expect(getNextPrizeDate(config, '2026-07-02')).toBeNull()
    expect(getUpcomingPrizeDates(config, '2026-06-01')).toEqual(['2026-06-01', '2026-07-01'])
  })
})

describe('agencyEngine · condiciones de participación', () => {
  const config = makeConfig()
  const refDate = referenceDateForDateOnly('2026-06-15')

  const inProgressCurrent = makeTicket(1, ['1238', '4567'], {
    status: 'IN_PROGRESS',
    paymentPlan: 'INSTALLMENTS',
    totalPaid: 3000,
    soldAt: localISO(2026, 3, 1),
    payments: [
      {
        id: 'p1',
        installmentNumber: 1,
        amount: 3000,
        date: localISO(2026, 3, 1),
        method: 'CASH',
      },
    ],
  })
  const inProgressUpToDate = makeTicket(2, ['2238', '5678'], {
    status: 'IN_PROGRESS',
    paymentPlan: 'INSTALLMENTS',
    totalPaid: 6000,
    soldAt: localISO(2026, 3, 1),
    payments: [
      {
        id: 'p2a',
        installmentNumber: 1,
        amount: 3000,
        date: localISO(2026, 3, 1),
        method: 'CASH',
      },
      {
        id: 'p2b',
        installmentNumber: 2,
        amount: 3000,
        date: localISO(2026, 4, 15),
        method: 'CASH',
      },
    ],
  })
  const paidFull = makeTicket(3, ['3238', '6666'], {
    status: 'PAID_FULL',
    paymentPlan: 'CASH',
    totalPaid: 12000,
    isEligibleForCashBonus: false,
  })
  const winnerExempt = makeTicket(4, ['4238', '7777'], {
    status: 'WINNER_EXEMPT',
    paymentPlan: 'INSTALLMENTS',
    totalPaid: 3000,
    soldAt: localISO(2026, 3, 1),
    payments: [
      {
        id: 'p4',
        installmentNumber: 1,
        amount: 3000,
        date: localISO(2026, 3, 1),
        method: 'CASH',
      },
    ],
  })
  const cashBonusEligible = makeTicket(5, ['5238', '8888'], {
    status: 'PAID_FULL',
    paymentPlan: 'CASH',
    totalPaid: 12000,
    isEligibleForCashBonus: true,
  })
  const cashBonusNotEligible = makeTicket(6, ['6238', '9999'], {
    status: 'PAID_FULL',
    paymentPlan: 'CASH',
    totalPaid: 12000,
    isEligibleForCashBonus: false,
  })
  const excludedStatuses: Ticket[] = [
    makeTicket(7, ['7001', '7002'], { status: 'AVAILABLE', totalPaid: 0 }),
    makeTicket(8, ['8001', '8002'], { status: 'RETURNED', totalPaid: 0 }),
    makeTicket(9, ['9001', '9002'], { status: 'DEFAULTED', totalPaid: 3000 }),
    makeTicket(10, ['1010', '1011'], { status: 'SUSPENDED', totalPaid: 3000 }),
  ]
  const noBuyer = makeTicket(11, ['1111', '1112'], {
    status: 'PAID_FULL',
    buyer: null,
    totalPaid: 12000,
  })

  const eligible = (
    ticket: Ticket,
    condition: ParticipationCondition,
    date: Date = refDate,
  ) => isTicketEligibleForCondition(config, ticket, condition, date)

  it('TODOS incluye cualquier boleta activa con comprador y excluye suspendidas/bajas/disponibles', () => {
    for (const ticket of [
      inProgressCurrent,
      inProgressUpToDate,
      paidFull,
      winnerExempt,
      cashBonusEligible,
      cashBonusNotEligible,
    ]) {
      expect(eligible(ticket, 'TODOS')).toBe(true)
    }
    for (const ticket of [...excludedStatuses, noBuyer]) {
      expect(eligible(ticket, 'TODOS')).toBe(false)
    }
  })

  it('CUOTA_AL_DIA evalúa cuotas vencidas a la fecha del premio (fin del día)', () => {
    expect(eligible(inProgressCurrent, 'CUOTA_AL_DIA')).toBe(false)
    expect(eligible(inProgressUpToDate, 'CUOTA_AL_DIA')).toBe(true)
    expect(eligible(paidFull, 'CUOTA_AL_DIA')).toBe(true)
    expect(eligible(winnerExempt, 'CUOTA_AL_DIA')).toBe(true)
    expect(eligible(cashBonusEligible, 'CUOTA_AL_DIA')).toBe(true)
    // Con una fecha de referencia anterior al vencimiento, la boleta está al día.
    expect(eligible(inProgressCurrent, 'CUOTA_AL_DIA', referenceDateForDateOnly('2026-05-20'))).toBe(
      true,
    )
  })

  it('PAGO_TOTAL exige boleta paga o exenta; BONO_CONTADO exige pago contado en plazo', () => {
    expect(eligible(inProgressCurrent, 'PAGO_TOTAL')).toBe(false)
    expect(eligible(inProgressUpToDate, 'PAGO_TOTAL')).toBe(false)
    expect(eligible(paidFull, 'PAGO_TOTAL')).toBe(true)
    expect(eligible(winnerExempt, 'PAGO_TOTAL')).toBe(true)
    expect(eligible(cashBonusEligible, 'PAGO_TOTAL')).toBe(true)
    expect(eligible(cashBonusNotEligible, 'PAGO_TOTAL')).toBe(true)

    expect(eligible(cashBonusEligible, 'BONO_CONTADO')).toBe(true)
    expect(eligible(cashBonusNotEligible, 'BONO_CONTADO')).toBe(false)
    expect(eligible(paidFull, 'BONO_CONTADO')).toBe(false)
    expect(eligible(winnerExempt, 'BONO_CONTADO')).toBe(false)
    expect(eligible(inProgressUpToDate, 'BONO_CONTADO')).toBe(false)
  })
})

describe('agencyEngine · cuotas vencidas', () => {
  it('proyecta cuotas adeudadas a hoy o a la próxima fecha de sorteo y excluye boletas no activas', () => {
    const config = makeConfig({
      prizes: [
        makePrize({ id: 'next', fecha: '2026-07-15' }),
      ],
    })
    const payment = (number: number, amount = 3000) => ({
      id: `pay-${number}`,
      installmentNumber: number,
      amount,
      date: localISO(2026, 3, 1),
      method: 'CASH' as const,
    })
    const tickets: Ticket[] = [
      makeTicket(1, ['1238', '4567'], {
        status: 'IN_PROGRESS',
        paymentPlan: 'INSTALLMENTS',
        totalPaid: 3000,
        soldAt: localISO(2026, 3, 1),
        payments: [payment(1)],
      }),
      makeTicket(2, ['2238', '5678'], {
        status: 'IN_PROGRESS',
        paymentPlan: 'INSTALLMENTS',
        totalPaid: 6000,
        soldAt: localISO(2026, 2, 1),
        payments: [payment(1), payment(2)],
      }),
      makeTicket(3, ['3238', '6789'], {
        status: 'RESERVED',
        paymentPlan: 'INSTALLMENTS',
        totalPaid: 0,
        soldAt: localISO(2026, 3, 1),
        payments: [],
      }),
      makeTicket(4, ['4238', '7777'], {
        status: 'SUSPENDED',
        paymentPlan: 'INSTALLMENTS',
        totalPaid: 3000,
        soldAt: localISO(2026, 3, 1),
        payments: [payment(1)],
      }),
      makeTicket(5, ['5238', '8888'], {
        status: 'DEFAULTED',
        paymentPlan: 'INSTALLMENTS',
        totalPaid: 3000,
        soldAt: localISO(2026, 3, 1),
        payments: [payment(1)],
      }),
      makeTicket(6, ['6238', '9999'], {
        status: 'PAID_FULL',
        paymentPlan: 'CASH',
        totalPaid: 12000,
        soldAt: localISO(2026, 3, 1),
        payments: [],
      }),
      makeTicket(7, ['7238', '1212'], {
        status: 'RETURNED',
        soldAt: localISO(2026, 3, 1),
        totalPaid: 0,
      }),
      makeTicket(8, ['8238', '1313'], {
        status: 'AVAILABLE',
        buyer: null,
        totalPaid: 0,
      }),
    ]

    const todayRows = buildOverdueTickets(config, tickets, referenceDateForDateOnly('2026-06-01'))
    expect(todayRows.map((row) => row.ticket.ticketNumber)).toEqual([3, 1, 2])
    expect(todayRows[0]).toMatchObject({
      dueCount: 2,
      paidCount: 0,
      overdueCount: 2,
      overdueAmount: 6000,
      remainingAmount: 12000,
    })
    expect(todayRows[1]).toMatchObject({
      dueCount: 2,
      paidCount: 1,
      overdueCount: 1,
      overdueAmount: 3000,
      remainingAmount: 9000,
      nextDueDate: expect.any(String),
    })
    expect(todayRows[2]).toMatchObject({
      dueCount: 3,
      paidCount: 2,
      overdueCount: 1,
      overdueAmount: 3000,
      remainingAmount: 6000,
    })

    const nextDrawRows = buildOverdueTickets(
      config,
      tickets,
      referenceDateForDateOnly('2026-07-15'),
    )
    expect(nextDrawRows.map((row) => row.ticket.ticketNumber)).toEqual([3, 1, 2])
    expect(nextDrawRows[0]).toMatchObject({
      dueCount: 3,
      paidCount: 0,
      overdueCount: 3,
      overdueAmount: 9000,
      remainingAmount: 12000,
    })
    expect(nextDrawRows[1]).toMatchObject({
      dueCount: 3,
      paidCount: 1,
      overdueCount: 2,
      overdueAmount: 6000,
      remainingAmount: 9000,
    })
    expect(nextDrawRows[2]).toMatchObject({
      dueCount: 4,
      paidCount: 2,
      overdueCount: 2,
      overdueAmount: 6000,
      remainingAmount: 6000,
    })
  })
})

describe('agencyEngine · presupuesto general y finanzas', () => {
  it('calcula recaudación total, cobertura y ganancia neta proyectada', () => {
    const config = makeConfig({
      prizes: [makePrize({ id: 'helado', fecha: '2026-06-15' })],
    })
    const tickets: Ticket[] = [
      makeTicket(1, ['1238', '4567'], {
        status: 'PAID_FULL',
        totalPaid: 12000,
        paymentPlan: 'CASH',
        isEligibleForCashBonus: true,
      }),
      makeTicket(2, ['1238', '9999'], {
        status: 'IN_PROGRESS',
        paymentPlan: 'INSTALLMENTS',
        totalPaid: 3000,
        soldAt: localISO(2026, 5, 1),
        payments: [
          {
            id: 'p2',
            installmentNumber: 1,
            amount: 3000,
            date: localISO(2026, 5, 1),
            method: 'CASH',
          },
        ],
      }),
      makeTicket(3, ['0038', '1111'], {
        status: 'SUSPENDED',
        paymentPlan: 'INSTALLMENTS',
        totalPaid: 3000,
      }),
      makeTicket(4, ['2222', '3333'], {
        status: 'AVAILABLE',
        buyer: null,
        totalPaid: 0,
      }),
      makeTicket(5, ['2222', '3333'], {
        status: 'WINNER_EXEMPT',
        paymentPlan: 'INSTALLMENTS',
        totalPaid: 3000,
        payments: [
          {
            id: 'p5',
            installmentNumber: 1,
            amount: 3000,
            date: localISO(2026, 5, 1),
            method: 'CASH',
          },
        ],
      }),
    ]
    const ledger: ExtraordinaryIncomeEntry[] = [
      {
        id: 'l1',
        ticketNumber: 99,
        buyerName: 'Mora',
        amount: 1000,
        date: localISO(2026, 5, 10),
        reason: 'DEFAULT',
      },
      {
        id: 'l2',
        ticketNumber: 98,
        buyerName: 'Devolución',
        amount: 500,
        date: localISO(2026, 5, 11),
        reason: 'RETURN',
      },
      {
        id: 'l3',
        ticketNumber: 97,
        buyerName: 'Ajuste',
        amount: 250,
        date: localISO(2026, 5, 12),
        reason: 'ADJUSTMENT',
      },
    ]

    const summary = summarizeFinancials(config, tickets, ledger)
    expect(summary.ticketCollected).toBe(21000)
    expect(summary.extraordinaryIncome).toBe(1750)
    expect(summary.moraIncome).toBe(1000)
    expect(summary.returnIncome).toBe(500)
    expect(summary.collectedTotal).toBe(22750)
    expect(summary.coverageCost).toBe(1000)
    expect(summary.netMargin).toBe(21750)
    expect(summary.coverageRatio).toBeCloseTo(22.75, 5)
    expect(summary.semaphore).toBe('GREEN')
    expect(summary.potentialRevenue).toBe(36000)
    expect(summary.potentialMargin).toBe(35000)
    expect(summary.eligibleCashBonusCount).toBe(1)
    expect(summary.missingBonusSelectionCount).toBe(0)
    expect(summary.counts).toMatchObject({
      PAID_FULL: 1,
      IN_PROGRESS: 1,
      SUSPENDED: 1,
      AVAILABLE: 1,
      WINNER_EXEMPT: 1,
      DEFAULTED: 0,
      RETURNED: 0,
      RESERVED: 0,
    })
  })

  it('clasifica el semáforo en rojo, ámbar y verde según recaudación vs. cobertura', () => {
    const config = makeConfig({
      ticketPrice: 300,
      installmentsCount: 1,
      installmentValue: 300,
      prizes: [
        makePrize({
          id: 'moto',
          montoPremio: 1050000,
          digitos: 4,
          reglaGanadores: 'A_REPARTIR',
          condicionParticipacion: 'TODOS',
          fecha: '2026-06-15',
        }),
      ],
    })
    const baseTicket = makeTicket(1, ['1234', '5678'], {
      status: 'IN_PROGRESS',
      paymentPlan: 'INSTALLMENTS',
      totalPaid: 0,
      soldAt: localISO(2026, 4, 1),
      payments: [],
    })
    const red = summarizeFinancials(config, [baseTicket], [])
    expect(red.coverageCost).toBe(600)
    expect(red.collectedTotal).toBe(0)
    expect(red.semaphore).toBe('RED')

    const amberTicket = makeTicket(1, ['1234', '5678'], {
      status: 'PAID_FULL',
      paymentPlan: 'CASH',
      totalPaid: 600,
      isEligibleForCashBonus: false,
    })
    const amber = summarizeFinancials(config, [amberTicket], [])
    expect(amber.coverageCost).toBe(600)
    expect(amber.collectedTotal).toBe(600)
    expect(amber.coverageRatio).toBe(1)
    expect(amber.semaphore).toBe('AMBER')

    const greenTicket = makeTicket(1, ['1234', '5678'], {
      status: 'PAID_FULL',
      paymentPlan: 'CASH',
      totalPaid: 750,
      isEligibleForCashBonus: false,
    })
    const green = summarizeFinancials(config, [greenTicket], [])
    expect(green.coverageRatio).toBeCloseTo(1.25, 5)
    expect(green.semaphore).toBe('GREEN')
  })
})
