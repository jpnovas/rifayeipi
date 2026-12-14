import type { CashBonusSelection, RaffleConfig, Ticket } from './types'
import { daysBetween } from './format'
import { canFitInventory, inventoryCapacity, requiredNumbers } from './inventory'

export type IssueSeverity = 'error' | 'warning'

export interface ConfigIssue {
  field: string
  message: string
  severity: IssueSeverity
}

export function isCashBonusComplete(config: RaffleConfig): boolean {
  return Boolean(config.cashBonusConfig?.enabled)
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

  if (config.prizes.length === 0) {
    error('prizes', 'La rifa necesita al menos un premio.')
  }
  config.prizes.forEach((prize, index) => {
    const field = `prizes.${index}`
    if (!prize.rankLabel.trim()) error(field, `Premio #${index + 1}: falta la etiqueta de puesto.`)
    if (!prize.description.trim()) error(field, `Premio #${index + 1}: falta la descripción.`)
    if (prize.marketValue <= 0) error(field, `Premio #${index + 1}: el valor de mercado debe ser positivo.`)
    if (prize.lotteryLocations < 1) error(field, `Premio #${index + 1}: debe cubrir al menos 1 ubicación.`)
    if (prize.baseMultiplier <= 0) error(field, `Premio #${index + 1}: el multiplicador base debe ser positivo.`)
  })

  const bonus = config.cashBonusConfig
  if (bonus?.enabled) {
    if (bonus.targetPrizeValue <= 0) error('cashBonus', 'El valor del premio estímulo debe ser positivo.')
    if (bonus.stage1Digits < 1 || bonus.stage1Digits > config.totalDigits) {
      error('cashBonus', `La etapa 1 debe jugar entre 1 y ${config.totalDigits} cifras.`)
    }
    if (bonus.stage2Digits < 1 || bonus.stage2Digits > config.totalDigits) {
      error('cashBonus', `La etapa 2 debe jugar entre 1 y ${config.totalDigits} cifras.`)
    }
    if (bonus.stage1BetPerTicket <= 0) error('cashBonus', 'La apuesta de la etapa 1 debe ser positiva.')
    if (bonus.stage1Multiplier <= 0) error('cashBonus', 'El multiplicador de la etapa 1 debe ser positivo.')
    if (bonus.stage2Multiplier <= 0) error('cashBonus', 'El multiplicador de la etapa 2 debe ser positivo.')
  }

  return issues
}

export function configHasErrors(config: RaffleConfig): boolean {
  return validateConfig(config).some((issue) => issue.severity === 'error')
}

/** Valida los números elegidos para el Bono Contado. */
export function validateCashBonusSelection(
  config: RaffleConfig,
  selection: CashBonusSelection | null,
): string | null {
  if (!config.cashBonusConfig?.enabled) return 'El Bono Contado está deshabilitado.'
  if (!selection) return 'Faltan los números del Bono Contado.'
  const stage1 = selection.stage1Number2Digits
  const stage2 = selection.stage2Number4Digits
  if (!new RegExp(`^\\d{${config.cashBonusConfig.stage1Digits}}$`).test(stage1)) {
    return `La etapa 1 debe tener exactamente ${config.cashBonusConfig.stage1Digits} cifras.`
  }
  if (!new RegExp(`^\\d{${config.cashBonusConfig.stage2Digits}}$`).test(stage2)) {
    return `La etapa 2 debe tener exactamente ${config.cashBonusConfig.stage2Digits} cifras.`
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
  const isComplete = ticket.totalPaid >= config.ticketPrice - 0.01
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
  if (ticket.status !== 'IN_PROGRESS') return false
  return getInstallmentStatus(config, ticket, now).isOverdue
}
