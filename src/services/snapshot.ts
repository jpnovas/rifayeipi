import type { RaffleConfig, RaffleSnapshot, Seller, Ticket } from '../domain/types'
import { buildInventory, isTicketPersisted } from '../domain/inventory'
import { prizeEconomics } from '../domain/coverageEngine'
import { addDaysISO, nowISO } from '../domain/ids'

/** Normaliza la configuración y recalcula todos los derivados comerciales. */
export function normalizeConfig(input: RaffleConfig): RaffleConfig {
  const totalDigits = Math.min(6, Math.max(2, Number(input.totalDigits) || 4))
  const numbersPerTicket = Math.max(1, Number(input.numbersPerTicket) || 1)
  const totalTickets = Math.min(50_000, Math.max(1, Number(input.totalTickets) || 1))
  const ticketPrice = Math.max(0, Number(input.ticketPrice) || 0)
  const installmentsCount = Math.max(1, Number(input.installmentsCount) || 1)

  // Defaults de sorteos mensuales si no existen (Fase A/B)
  let monthlyDraws = input.monthlyDraws as any
  if (!monthlyDraws || monthlyDraws.length === 0) {
    monthlyDraws = [
      {
        index: 1,
        label: 'Sorteo Mensual 1',
        drawDate: addDaysISO(30),
        kind: 'MONTHLY',
        prizeDescription: 'Premio mensual (cabeza)',
        prizeValue: 350000,
        betPerNumber: 100,
        numbersCoveredPerTicket: 2,
      },
      {
        index: 2,
        label: 'Sorteo Mensual 2',
        drawDate: addDaysISO(60),
        kind: 'MONTHLY',
        prizeDescription: 'Premio mensual (cabeza)',
        prizeValue: 350000,
        betPerNumber: 100,
        numbersCoveredPerTicket: 2,
      },
      {
        index: 3,
        label: 'Sorteo Mensual 3',
        drawDate: addDaysISO(90),
        kind: 'MONTHLY',
        prizeDescription: 'Premio mensual (cabeza)',
        prizeValue: 350000,
        betPerNumber: 100,
        numbersCoveredPerTicket: 2,
      },
      {
        index: 4,
        label: 'Gran Final',
        drawDate: input.drawDate || addDaysISO(120),
        kind: 'FINAL',
        prizeDescription: 'Gran Final',
        prizeValue: 5250000,
        betPerNumber: undefined,
        numbersCoveredPerTicket: 2,
      },
    ]
  } else {
    monthlyDraws = monthlyDraws.map((d: any, i: number) => ({
      index: Number(d.index) || i + 1,
      label: d.label || `Sorteo ${i + 1}`,
      kind: (d.kind === 'FINAL' ? 'FINAL' : 'MONTHLY'),
      drawDate: d.drawDate,
      prizeDescription: d.prizeDescription,
      prizeValue: Number(d.prizeValue) || 0,
      betPerNumber: d.betPerNumber != null ? Number(d.betPerNumber) : undefined,
      numbersCoveredPerTicket: d.numbersCoveredPerTicket != null ? Number(d.numbersCoveredPerTicket) : undefined,
    }))
    // Si ninguno es FINAL, marcar el último como FINAL
    if (!monthlyDraws.some((d: any) => d.kind === 'FINAL') && monthlyDraws.length > 0) {
      monthlyDraws[monthlyDraws.length - 1].kind = 'FINAL'
    }
  }

  return {
    ...input,
    totalDigits,
    numbersPerTicket,
    totalTickets,
    ticketPrice,
    installmentsCount,
    installmentValue:
      Number(input.installmentValue) > 0
        ? Number(input.installmentValue)
        : ticketPrice / installmentsCount,
    installmentIntervalDays: Math.max(1, Number(input.installmentIntervalDays) || 30),
    maxBetPerNumberAlert: Math.max(0, Number(input.maxBetPerNumberAlert) || 0),
    numberSeed: Number(input.numberSeed) > 0 ? Math.floor(Number(input.numberSeed)) : 1,
    prizes: (input.prizes ?? []).map((prize) => ({
      ...prize,
      marketValue: Math.max(0, Number(prize.marketValue) || 0),
      lotteryLocations: Math.max(1, Number(prize.lotteryLocations) || 1),
      baseMultiplier: Math.max(0, Number(prize.baseMultiplier) || 0),
      ...prizeEconomics({
        ...prize,
        marketValue: Math.max(0, Number(prize.marketValue) || 0),
        lotteryLocations: Math.max(1, Number(prize.lotteryLocations) || 1),
        baseMultiplier: Math.max(0, Number(prize.baseMultiplier) || 0),
      }),
    })),
    monthlyDraws: monthlyDraws as any,
    createdAt: input.createdAt || nowISO(),
    updatedAt: nowISO(),
  }
}

/**
 * Reconstruye una rifa a partir de lo persistido: inventario determinístico
 * + boletas trabajadas que se superponen por número de boleta.
 */
export function hydrateSnapshot(raw: {
  config: RaffleConfig
  sellers?: Seller[]
  tickets?: Ticket[]
  ledger?: RaffleSnapshot['ledger']
}): RaffleSnapshot {
  const config = normalizeConfig(raw.config)
  const persisted = (raw.tickets ?? []).map((ticket) => ({
    ...ticket,
    assignedNumbers: (ticket.assignedNumbers ?? []).map(String),
    payments: (ticket.payments ?? []).map((payment) => ({
      ...payment,
      amount: Number(payment.amount) || 0,
    })),
    totalPaid: Number(ticket.totalPaid) || 0,
    historyLog: ticket.historyLog ?? [],
    sharedBuyer: (ticket as any).sharedBuyer ?? null,
    winnerMonthlyExempt: Boolean((ticket as any).winnerMonthlyExempt),
  }))
  const tickets = buildInventory(config, persisted)
  return {
    version: 1,
    config,
    sellers: (raw.sellers ?? []).map((seller) => ({
      ...seller,
      commissionPercentage: Number(seller.commissionPercentage) || 0,
      assignedTicketRange: {
        from: Number(seller.assignedTicketRange?.from) || 1,
        to: Number(seller.assignedTicketRange?.to) || 1,
      },
    })),
    tickets,
    ledger: (raw.ledger ?? []).map((entry) => ({
      ...entry,
      amount: Number(entry.amount) || 0,
    })),
  }
}

/** Versión compacta para respaldo: solo boletas con datos propios. */
export function toPersistedSnapshot(snapshot: RaffleSnapshot) {
  return {
    version: 1 as const,
    config: snapshot.config,
    sellers: snapshot.sellers,
    ledger: snapshot.ledger,
    tickets: snapshot.tickets.filter(isTicketPersisted),
  }
}
