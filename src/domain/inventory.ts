import type { RaffleConfig, Ticket } from './types'
import { padDigits } from './format'
import { mulberry32, shuffled } from './ids'

export function universeSize(totalDigits: number): number {
  return 10 ** Math.max(0, totalDigits)
}

export function inventoryCapacity(config: Pick<RaffleConfig, 'totalDigits'>): number {
  return universeSize(config.totalDigits)
}

export function requiredNumbers(config: RaffleConfig): number {
  return config.totalTickets * config.numbersPerTicket
}

export function canFitInventory(config: RaffleConfig): boolean {
  return requiredNumbers(config) <= inventoryCapacity(config)
}

/**
 * Genera los números necesarios, barajados de forma determinística.
 * Para universos grandes (> 20.000) se muestrea sin reemplazo en lugar de
 * materializar el universo completo, manteniendo el mismo prefijo estable.
 */
export function generateNumberPool(config: RaffleConfig): string[] {
  const total = inventoryCapacity(config)
  const needed = Math.min(total, Math.max(1, requiredNumbers(config)))
  if (total <= 20_000 || needed >= total * 0.6) {
    const all = Array.from({ length: total }, (_, index) => padDigits(index, config.totalDigits))
    return shuffled(all, config.numberSeed || 1)
  }
  const random = mulberry32(config.numberSeed || 1)
  const seen = new Set<number>()
  const values: number[] = []
  while (values.length < needed) {
    const value = Math.floor(random() * total)
    if (!seen.has(value)) {
      seen.add(value)
      values.push(value)
    }
  }
  return values.map((value) => padDigits(value, config.totalDigits))
}

/** Una boleta está "tocada" cuando ya tiene datos que merecen persistirse. */
export function isTicketPersisted(ticket: Ticket): boolean {
  return (
    ticket.status !== 'AVAILABLE' ||
    ticket.sellerId !== null ||
    ticket.buyer !== null ||
    ticket.payments.length > 0 ||
    ticket.totalPaid > 0 ||
    ticket.historyLog.length > 0 ||
    ticket.cashBonusSelection !== null
  )
}

export function emptyTicket(ticketNumber: number, assignedNumbers: string[]): Ticket {
  return {
    ticketNumber,
    assignedNumbers,
    status: 'AVAILABLE',
    sellerId: null,
    buyer: null,
    paymentPlan: null,
    isEligibleForCashBonus: false,
    cashBonusSelection: null,
    payments: [],
    totalPaid: 0,
    historyLog: [],
  }
}

/**
 * Construye el inventario completo de boletas. Las boletas ya trabajadas
 * (vendidas, asignadas, con historial) conservan sus números; el resto se
 * rellena con el pool determinístico, garantizando unicidad global.
 */
export function buildInventory(config: RaffleConfig, previous: Ticket[] = []): Ticket[] {
  if (!canFitInventory(config)) {
    throw new Error(
      `Capacidad insuficiente: ${requiredNumbers(config)} números para un universo de ${inventoryCapacity(config)}.`,
    )
  }
  const previousByNumber = new Map(previous.map((ticket) => [ticket.ticketNumber, ticket]))
  const reserved = new Map<number, string[]>()
  const used = new Set<string>()

  for (const ticket of previous) {
    if (ticket.ticketNumber > config.totalTickets || !isTicketPersisted(ticket)) continue
    const valid = ticket.assignedNumbers.filter(
      (n) => n.length === config.totalDigits && /^\d+$/.test(n) && !used.has(n),
    )
    if (valid.length === config.numbersPerTicket) {
      reserved.set(ticket.ticketNumber, valid)
      valid.forEach((n) => used.add(n))
    }
  }

  const pool = generateNumberPool(config).filter((n) => !used.has(n))
  let cursor = 0
  const tickets: Ticket[] = []

  for (let ticketNumber = 1; ticketNumber <= config.totalTickets; ticketNumber += 1) {
    const keptNumbers = reserved.get(ticketNumber)
    if (keptNumbers) {
      tickets.push({ ...previousByNumber.get(ticketNumber)!, assignedNumbers: keptNumbers })
      continue
    }
    const assigned: string[] = []
    for (let i = 0; i < config.numbersPerTicket; i += 1) {
      const next = pool[cursor]
      cursor += 1
      if (next === undefined) {
        throw new Error('No hay números suficientes para completar el inventario.')
      }
      assigned.push(next)
    }
    tickets.push(emptyTicket(ticketNumber, assigned))
  }

  return tickets
}

/** Reemplaza los números de una boleta por los primeros números libres del pool. */
export function reassignFreeNumbers(
  config: RaffleConfig,
  tickets: Ticket[],
  ticketNumber: number,
): string[] {
  const used = new Set<string>()
  for (const ticket of tickets) {
    if (ticket.ticketNumber === ticketNumber) continue
    ticket.assignedNumbers.forEach((n) => used.add(n))
  }
  const free = generateNumberPool(config).filter((n) => !used.has(n))
  return free.slice(0, config.numbersPerTicket)
}

export function findDuplicateNumbers(tickets: Ticket[]): Map<string, number[]> {
  const seen = new Map<string, number[]>()
  const duplicates = new Map<string, number[]>()
  for (const ticket of tickets) {
    for (const number of ticket.assignedNumbers) {
      const existing = seen.get(number)
      if (existing) {
        const list = duplicates.get(number) ?? [...existing]
        list.push(ticket.ticketNumber)
        duplicates.set(number, list)
      } else {
        seen.set(number, [ticket.ticketNumber])
      }
    }
  }
  return duplicates
}

export function ticketLabel(ticketNumber: number, config: RaffleConfig): string {
  return padDigits(ticketNumber, Math.max(4, String(config.totalTickets).length))
}
