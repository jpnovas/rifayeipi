import { describe, expect, it } from 'vitest'
import { hydrateSnapshot, normalizeConfig, toPersistedSnapshot } from './snapshot'
import type { RaffleConfigInput, Ticket } from '../domain/types'

const legacyRaw = {
  id: 'legacy-raffle',
  clubName: 'Club Viejo',
  title: 'Rifa Vieja',
  status: 'ACTIVE',
  totalDigits: 4,
  numbersPerTicket: 2,
  totalTickets: 100,
  ticketPrice: 12000,
  installmentsCount: 4,
  installmentValue: 3000,
  cashPaymentDeadline: '2026-06-30T12:00:00',
  drawDate: '2026-07-15T12:00:00',
  installmentIntervalDays: 30,
  numberSeed: 7,
  monthlyDraws: [
    {
      index: 1,
      label: 'Sorteo 1',
      kind: 'MONTHLY',
      drawDate: '2026-06-01',
      prizeDescription: 'Cena para dos',
      prizeValue: 70000,
      betPerNumber: 1000,
    },
    {
      index: 2,
      label: 'Gran Final',
      kind: 'FINAL',
      drawDate: '2026-07-15',
      prizeDescription: 'Moto 0 km',
      prizeValue: 1050000,
      betPerNumber: 300,
    },
  ],
  prizes: [
    {
      id: 'oldp',
      rankLabel: '1° Premio',
      description: 'Helado 2kg',
      marketValue: 14000,
      lotteryLocations: 1,
      baseMultiplier: 70,
      effectiveMultiplier: 70,
      betPerNumber: 200,
    },
  ],
  cashBonusConfig: {
    enabled: true,
    prizeDescription: 'Bono Contado',
    targetPrizeValue: 350000,
    stage1Digits: 4,
    stage1BetPerTicket: 100,
    stage1Multiplier: 3500,
    stage2Digits: 4,
    stage2Multiplier: 3500,
  },
  punctualPrizeConfig: {
    enabled: true,
    description: 'Premio Puntual',
    betPerTicket: 100,
  },
} as unknown as RaffleConfigInput

describe('snapshot · migración de configuración legacy', () => {
  it('migra monthlyDraws, premios legacy, Bono Contado y premio puntual a PrizeItem[]', () => {
    const normalized = normalizeConfig(legacyRaw)

    expect(normalized.apuestaMinimaAgencia).toBe(100)
    expect(normalized.prizes).toHaveLength(5)

    const byId = new Map(normalized.prizes.map((prize) => [prize.id, prize]))
    expect([...byId.keys()]).toEqual([
      'legacy-monthly-1-2026-06-01',
      'legacy-monthly-2-2026-07-15',
      'legacy-prize-oldp',
      'legacy-cash-bonus',
      'legacy-punctual',
    ])

    expect(byId.get('legacy-monthly-1-2026-06-01')).toMatchObject({
      nombre: 'Cena para dos',
      fecha: '2026-06-01',
      turnoLoteria: 'NOCTURNA',
      montoPremio: 70000,
      digitos: 2,
      posicion: 1,
      reglaGanadores: 'INDIVIDUAL',
      condicionParticipacion: 'CUOTA_AL_DIA',
    })
    expect(byId.get('legacy-monthly-2-2026-07-15')).toMatchObject({
      nombre: 'Moto 0 km',
      fecha: '2026-07-15',
      montoPremio: 1050000,
      digitos: 4,
      condicionParticipacion: 'PAGO_TOTAL',
    })
    expect(byId.get('legacy-prize-oldp')).toMatchObject({
      nombre: '1° Premio: Helado 2kg',
      fecha: '2026-07-15',
      montoPremio: 14000,
      digitos: 2,
      condicionParticipacion: 'PAGO_TOTAL',
    })
    expect(byId.get('legacy-cash-bonus')).toMatchObject({
      nombre: 'Bono Contado',
      fecha: '2026-07-15',
      turnoLoteria: 'VESPERTINA',
      montoPremio: 350000,
      digitos: 4,
      condicionParticipacion: 'BONO_CONTADO',
    })
    expect(byId.get('legacy-punctual')).toMatchObject({
      nombre: 'Premio Puntual',
      fecha: '2026-07-15',
      montoPremio: 350000,
      digitos: 4,
      condicionParticipacion: 'PAGO_TOTAL',
    })

    expect(normalized).not.toHaveProperty('monthlyDraws')
    expect(normalized).not.toHaveProperty('cashBonusConfig')
    expect(normalized).not.toHaveProperty('punctualPrizeConfig')
  })

  it('respeta premios nuevos, unicidad de IDs y apuesta mínima personalizada', () => {
    const prizeA = {
      id: 'same-id',
      nombre: 'Premio A',
      fecha: '2026-08-01',
      turnoLoteria: 'VESPERTINA' as const,
      montoPremio: 14000,
      digitos: 2 as const,
      posicion: 2,
      reglaGanadores: 'A_REPARTIR' as const,
      condicionParticipacion: 'TODOS' as const,
      esRecurrente: true,
      frecuencia: 'DIARIO' as const,
    }
    const prizeB = { ...prizeA, nombre: 'Premio B' }
    const normalized = normalizeConfig({
      ...legacyRaw,
      apuestaMinimaAgencia: 250,
      prizes: [prizeA, prizeB],
    } as unknown as RaffleConfigInput)

    expect(normalized.apuestaMinimaAgencia).toBe(250)
    expect(normalized.prizes).toHaveLength(2)
    expect(normalized.prizes.map((prize) => prize.id)).toEqual(['same-id', 'same-id-2'])
    expect(normalized.prizes[0]).toMatchObject({
      nombre: 'Premio A',
      posicion: 2,
      esRecurrente: true,
      frecuencia: 'DIARIO',
    })
    expect(normalized.prizes[1].nombre).toBe('Premio B')
  })

  it('hidrata inventario determinístico + boletas persistidas y exporta solo boletas tocadas', () => {
    const persistedTicket: Ticket = {
      ticketNumber: 2,
      assignedNumbers: ['1111', '2222'],
      status: 'PAID_FULL',
      sellerId: null,
      buyer: { fullName: 'Ana Pérez', phone: '3884 400000' },
      paymentPlan: 'CASH',
      isEligibleForCashBonus: true,
      cashBonusSelection: null,
      payments: [
        {
          id: 'pay-1',
          installmentNumber: 1,
          amount: 12000,
          date: '2026-05-01T12:00:00',
          method: 'CASH',
        },
      ],
      totalPaid: 12000,
      historyLog: [
        {
          id: 'hist-1',
          date: '2026-05-01T12:00:00',
          type: 'SOLD',
          message: 'Vendida',
        },
      ],
      soldAt: '2026-05-01T12:00:00',
    }

    const snapshot = hydrateSnapshot({
      config: {
        ...legacyRaw,
        totalTickets: 3,
      } as unknown as RaffleConfigInput,
      sellers: [
        {
          id: 'seller-1',
          name: 'Vendedor 1',
          phone: '3884 400001',
          commissionPercentage: 10,
          assignedTicketRange: { from: 1, to: 3 },
        },
      ],
      tickets: [persistedTicket],
      ledger: [
        {
          id: 'ledger-1',
          ticketNumber: 99,
          buyerName: 'Mora',
          amount: 1000,
          date: '2026-05-02T12:00:00',
          reason: 'DEFAULT',
        },
      ],
    })

    expect(snapshot.config.prizes).toHaveLength(5)
    expect(snapshot.tickets).toHaveLength(3)
    const hydratedTicket2 = snapshot.tickets.find((ticket) => ticket.ticketNumber === 2)!
    expect(hydratedTicket2.assignedNumbers).toEqual(['1111', '2222'])
    expect(hydratedTicket2.status).toBe('PAID_FULL')
    expect(hydratedTicket2.buyer?.fullName).toBe('Ana Pérez')
    expect(hydratedTicket2.isEligibleForCashBonus).toBe(true)
    expect(hydratedTicket2.totalPaid).toBe(12000)

    for (const number of snapshot.tickets.map((ticket) => ticket.ticketNumber)) {
      if (number === 2) continue
      const ticket = snapshot.tickets.find((item) => item.ticketNumber === number)!
      expect(ticket.status).toBe('AVAILABLE')
      expect(ticket.assignedNumbers).toHaveLength(2)
      expect(ticket.assignedNumbers.every((value) => /^\d{4}$/.test(value))).toBe(true)
    }
    const allNumbers = snapshot.tickets.flatMap((ticket) => ticket.assignedNumbers)
    expect(new Set(allNumbers).size).toBe(allNumbers.length)
    expect(snapshot.sellers[0].assignedTicketRange).toEqual({ from: 1, to: 3 })
    expect(snapshot.ledger[0].amount).toBe(1000)

    const persisted = toPersistedSnapshot(snapshot)
    expect(persisted.tickets.map((ticket) => ticket.ticketNumber)).toEqual([2])
  })
})
