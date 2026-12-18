import type { CashBonusSelection, RaffleConfig, Ticket } from './types'
import { daysBetween, formatARS } from './format'
import { canFitInventory, inventoryCapacity, requiredNumbers } from './inventory'
import {
  APUESTA_MINIMA_AGENCIA,
  formatDateOnly,
  isPrizeDigits,
  isValidDateOnly,
  parseDateOnly,
  resolveApuestaMinima,
  validatePrizeAmount,
} from './quinielaCalculator'

export type IssueSeverity = 'error' | 'warning'

export interface ConfigIssue {
  field: string
  message: string
  severity: IssueSeverity
}

export function validateConfig(config: RaffleConfig): ConfigIssue[] {
  const issues: ConfigIssue[] = []
  const error = (field: string, message: string) =>
    issues.push({ field, message, severity: 'error' })
  const warning = (field: string, message: string) =>
    issues.push({ field, message, severity: 'warning' })

  if (!config.title.trim()) error('title', 'El título de la rifa es obligatorio.')
  if (!config.clubName.trim()) warning('clubName', 'Conviene indicar el club organizador.')

  if (![2, 3, 4, 5, 6].includes(config.totalDigits)) {
    error('totalDigits', 'La cantidad de cifras debe estar entre 2 y 6.')
  }
  if (config.numbersPerTicket < 1) {
    error('numbersPerTicket', 'Cada boleta debe tener al menos un número.')
  }
  if (config.totalTickets < 1) {
    error('totalTickets', 'La rifa debe tener al menos una boleta.')
  }
  if (!canFitInventory(config)) {
    const maxTickets = Math.floor(inventoryCapacity(config) / Math.max(1, config.numbersPerTicket))
    error(
      'totalTickets',
      `El universo de ${inventoryCapacity(config)} números no alcanza para ${requiredNumbers(config)}. Máximo: ${maxTickets} boletas.`,
    )
  }
  if (config.ticketPrice <= 0) error('ticketPrice', 'El precio de la boleta debe ser mayor a cero.')
  if (config.installmentsCount < 1) {
    error('installmentsCount', 'Debe haber al menos una cuota.')
  } else {
    const expected = config.ticketPrice / config.installmentsCount
    if (config.installmentValue > 0 && Math.abs(config.installmentValue - expected) > 1) {
      warning(
        'installmentValue',
        `El valor de cuota (${config.installmentValue}) no coincide con precio / cuotas (${expected.toFixed(2)}).`,
      )
    }
  }

  const apuestaMinima = resolveApuestaMinima(config.apuestaMinimaAgencia)
  if (!Number.isFinite(config.apuestaMinimaAgencia) || config.apuestaMinimaAgencia <= 0) {
    error(
      'apuestaMinimaAgencia',
      `La apuesta mínima de agencia debe ser mayor a cero (por defecto ${APUESTA_MINIMA_AGENCIA}).`,
    )
  }

  if (config.installmentIntervalDays < 1) {
    error('installmentIntervalDays', 'El intervalo entre cuotas debe ser de al menos 1 día.')
  }
  if (config.maxBetPerNumberAlert < 0) {
    error('maxBetPerNumberAlert', 'El tope de banca no puede ser negativo.')
  }
  if (!config.numberSeed) {
    warning('numberSeed', 'Sin semilla no se puede reconstruir el inventario de números.')
  }

  const cashDeadline = new Date(config.cashPaymentDeadline)
  const drawDate = new Date(config.drawDate)
  if (Number.isNaN(cashDeadline.getTime())) error('cashPaymentDeadline', 'Fecha límite de contado inválida.')
  if (Number.isNaN(drawDate.getTime())) error('drawDate', 'Fecha de sorteo inválida.')
  if (!Number.isNaN(cashDeadline.getTime()) && !Number.isNaN(drawDate.getTime())) {
    if (cashDeadline > drawDate) {
      warning('cashPaymentDeadline', 'La fecha límite de contado es posterior al sorteo.')
    }
    if (drawDate.getTime() < Date.now()) {
      warning('drawDate', 'La fecha del sorteo ya pasó. Revisá el estado de la rifa.')
    }
  }

  if (!Array.isArray(config.prizes) || config.prizes.length === 0) {
    error('prizes', 'La rifa necesita al menos un premio o sorteo.')
  }
  const maxDigits = Math.min(4, config.totalDigits)
  ;(config.prizes ?? []).forEach((prize, index) => {
    const field = `prizes.${index}`
    const label = `Premio #${index + 1}${prize.nombre ? ` (${prize.nombre})` : ''}`
    if (!prize.nombre?.trim()) error(field, `${label}: falta el nombre del premio.`)
    if (!isValidDateOnly(prize.fecha)) error(field, `${label}: la fecha debe tener formato YYYY-MM-DD.`)
    if (!isPrizeDigits(prize.digitos)) error(field, `${label}: los dígitos deben estar entre 1 y 4.`)
    if (prize.digitos > maxDigits) {
      error(
        field,
        `${label}: juega a ${prize.digitos} cifras, pero la rifa usa ${config.totalDigits} cifras por número.`,
      )
    }
    if (!prize.turnoLoteria || !['VESPERTINA', 'NOCTURNA'].includes(prize.turnoLoteria)) {
      error(field, `${label}: turno de lotería inválido.`)
    }
    if (!Number.isInteger(prize.posicion) || prize.posicion < 1) {
      error(field, `${label}: la posición debe ser un entero mayor o igual a 1.`)
    }
    if (!Number.isFinite(prize.montoPremio) || prize.montoPremio <= 0) {
      error(field, `${label}: el monto del premio debe ser mayor a cero.`)
    } else if (isPrizeDigits(prize.digitos)) {
      const validation = validatePrizeAmount(prize.montoPremio, prize.digitos, apuestaMinima)
      if (!validation.valido) {
        warning(
          field,
          `${label}: ${validation.mensaje} ${validation.detalle} Se puede guardar igual: el mínimo de ${formatARS(apuestaMinima)} se aplica por cada terminación (en Individual se multiplica por cada número de boleta; en A repartir se considera una sola apuesta por terminación).`,
        )
      }
    }
  })

  return issues
}

export function configHasErrors(config: RaffleConfig): boolean {
  return validateConfig(config).some((issue) => issue.severity === 'error')
}

/**
 * Compatibilidad con datos viejos: valida una selección de Bono Contado de dos
 * etapas. La arquitectura nueva ya no usa esta selección especial.
 */
export function validateCashBonusSelection(
  config: RaffleConfig,
  selection: CashBonusSelection | null,
): string | null {
  if (!selection) return 'Faltan los números del Bono Contado.'
  if (config.totalDigits < 1) return 'Configuración de cifras inválida.'
  if (!new RegExp(`^\\d{2}$`).test(selection.stage1Number2Digits)) {
    return 'La etapa 1 debe tener exactamente 2 cifras.'
  }
  if (!new RegExp(`^\\d{${config.totalDigits}}$`).test(selection.stage2Number4Digits)) {
    return `La etapa 2 debe tener exactamente ${config.totalDigits} cifras.`
  }
  return null
}

export interface InstallmentStatus {
  intervalDays: number
  dueCount: number
  paidCount: number
  overdueCount: number
  overdueAmount: number
  remainingAmount: number
  isOverdue: boolean
  isComplete: boolean
  nextDueDate: string | null
}

/** Calcula el estado de cuotas de una boleta a una fecha dada. */
export function getInstallmentStatus(
  config: RaffleConfig,
  ticket: Ticket,
  now: Date = new Date(),
): InstallmentStatus {
  const paidCount = ticket.payments.length
  const remainingAmount = Math.max(0, config.ticketPrice - ticket.totalPaid)
  const isComplete =
    ticket.totalPaid >= config.ticketPrice - 0.01 ||
    ticket.status === 'PAID_FULL' ||
    ticket.status === 'WINNER_EXEMPT'
  const intervalDays = Math.max(1, config.installmentIntervalDays)

  if (ticket.paymentPlan !== 'INSTALLMENTS' || isComplete) {
    return {
      intervalDays,
      dueCount: paidCount,
      paidCount,
      overdueCount: 0,
      overdueAmount: 0,
      remainingAmount,
      isOverdue: false,
      isComplete,
      nextDueDate: null,
    }
  }

  const soldAt = ticket.soldAt
  const elapsed = soldAt ? Math.max(0, daysBetween(soldAt, now)) : 0
  const dueCount = Math.min(config.installmentsCount, Math.floor(elapsed / intervalDays))
  const overdueCount = Math.max(0, dueCount - paidCount)
  const overdueAmount = Math.min(
    remainingAmount,
    Math.max(0, overdueCount * config.installmentValue),
  )
  let nextDueDate: string | null = null
  if (soldAt) {
    const next = new Date(soldAt)
    next.setDate(next.getDate() + (paidCount + 1) * intervalDays)
    nextDueDate = next.toISOString()
  }

  return {
    intervalDays,
    dueCount,
    paidCount,
    overdueCount,
    overdueAmount,
    remainingAmount,
    isOverdue: overdueCount > 0,
    isComplete,
    nextDueDate,
  }
}

export function isTicketOverdue(
  config: RaffleConfig,
  ticket: Ticket,
  now: Date = new Date(),
): boolean {
  if (ticket.status !== 'IN_PROGRESS' && ticket.status !== 'RESERVED') return false
  return getInstallmentStatus(config, ticket, now).isOverdue
}

export function isTicketFullyPaid(config: RaffleConfig, ticket: Ticket): boolean {
  return (
    ticket.totalPaid >= config.ticketPrice - 0.01 ||
    ticket.status === 'PAID_FULL' ||
    ticket.status === 'WINNER_EXEMPT'
  )
}

export function referenceDateForDateOnly(fecha: string): Date {
  if (!isValidDateOnly(fecha)) return new Date()
  const date = parseDateOnly(fecha)
  return new Date(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
    23,
    59,
    59,
    999,
  )
}

export function isValidDateOnlyString(value: unknown): value is string {
  return isValidDateOnly(value)
}

export function dateOnlyLabel(fecha: string): string {
  return isValidDateOnly(fecha) ? formatDateOnly(parseDateOnly(fecha)) : fecha
}
