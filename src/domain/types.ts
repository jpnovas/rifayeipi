// ============================================================================
// RifaBlindada Club — Modelo de dominio
// Todo parámetro comercial vive en RaffleConfig: no hay valores de negocio
// hardcodeados en la UI ni en el motor de cálculo.
// ============================================================================

export type RaffleStatus = 'DRAFT' | 'ACTIVE' | 'CLOSED' | 'FINISHED'

export type TicketStatus =
  | 'AVAILABLE'
  | 'RESERVED'
  | 'IN_PROGRESS'
  | 'PAID_FULL'
  | 'WINNER_EXEMPT'
  | 'DEFAULTED'
  | 'RETURNED'

export type PaymentPlan = 'CASH' | 'INSTALLMENTS'

export type PaymentMethod = 'CASH' | 'TRANSFER' | 'CARD' | 'MERCADO_PAGO' | 'OTHER'

export type ExtraordinaryReason = 'DEFAULT' | 'RETURN' | 'ADJUSTMENT' | 'FALLEN_TICKETS'

export type HistoryEventType =
  | 'CREATED'
  | 'ASSIGNED'
  | 'SOLD'
  | 'PAYMENT'
  | 'PAID_FULL'
  | 'CASH_BONUS'
  | 'RETURNED'
  | 'DEFAULTED'
  | 'RELEASED'
  | 'NOTE'

/** Premio de la rifa. `effectiveMultiplier` y `betPerNumber` son derivados. */
export interface PrizeConfig {
  id: string
  rankLabel: string
  description: string
  marketValue: number
  /** Cantidad de posiciones de la quiniela que cubre este premio (cabeza, 1° al 6°, etc.). */
  lotteryLocations: number
  /** Multiplicador base de la quiniela para la cantidad de cifras de la rifa. */
  baseMultiplier: number
  /** Derivado: baseMultiplier / lotteryLocations. */
  effectiveMultiplier: number
  /** Derivado: marketValue / effectiveMultiplier. */
  betPerNumber: number
}

/** Bono estímulo para pagos de contado (flujo Vespertina -> Nocturna). */
export interface CashBonusConfig {
  enabled: boolean
  prizeDescription: string
  targetPrizeValue: number
  /** Etapa 1: cifras a jugar en la Vespertina (típicamente 2). */
  stage1Digits: number
  /** Apuesta por boleta de la etapa 1. */
  stage1BetPerTicket: number
  /** Multiplicador de pago de la etapa 1. */
  stage1Multiplier: number
  /** Etapa 2: cifras a jugar en la Nocturna (típicamente 4). */
  stage2Digits: number
  stage2Multiplier: number
}

export interface RaffleConfig {
  id: string
  clubName: string
  title: string
  status: RaffleStatus
  totalDigits: number
  numbersPerTicket: number
  totalTickets: number
  ticketPrice: number
  installmentsCount: number
  installmentValue: number
  /** Fecha límite para acceder al Bono Contado (ISO). */
  cashPaymentDeadline: string
  /** Fecha del sorteo final (ISO). */
  drawDate: string
  prizes: PrizeConfig[]
  cashBonusConfig?: CashBonusConfig
  /** Umbral de alerta de banca por número acumulado. */
  maxBetPerNumberAlert: number
  /** Días entre cuotas para el corte por mora. Extensión parametrica del modelo. */
  installmentIntervalDays: number
  /** Semilla para generar el inventario de números de forma determinística. */
  numberSeed: number
  /** Esquema mensual/programado opcional (Mes 1..N + Final). Permite calcular cobertura por periodo. */
  monthlyDraws?: Array<{
    index: number
    label: string
    kind: 'MONTHLY' | 'FINAL'
    drawDate?: string
    prizeDescription?: string
    prizeValue?: number
    /** Apuesta por número para este periodo (si aplica). */
    betPerNumber?: number
    /** Cantidad de números/boleta que cubren este sorteo (por defecto numbersPerTicket). */
    numbersCoveredPerTicket?: number
  }>
  /** Premio cumplidor puntual (opcional) */
  punctualPrizeConfig?: {
    enabled: boolean
    description: string
    betPerTicket: number
  }
  createdAt: string
  updatedAt: string
}

export interface Buyer {
  fullName: string
  phone: string
  /** WhatsApp/teléfono principal (mismo que phone, se mantiene para compatibilidad) */
  dni?: string
  address?: string
  /** Email del titular (recomendado para envío de cartón digital) */
  email?: string
}

/** Titular secundario para compra compartida (opcional) */
export interface SharedBuyer {
  fullName: string
  dni?: string
  phone?: string
  email?: string
}

export interface Payment {
  id: string
  installmentNumber: number
  amount: number
  date: string
  method: PaymentMethod
  notes?: string
}

export interface HistoryEvent {
  id: string
  date: string
  type: HistoryEventType
  message: string
}

export interface CashBonusSelection {
  stage1Number2Digits: string
  stage2Number4Digits: string
}

export interface Ticket {
  ticketNumber: number
  assignedNumbers: string[]
  status: TicketStatus
  sellerId: string | null
  buyer: Buyer | null
  /** Titular secundario (compra compartida). Opcional. */
  sharedBuyer?: SharedBuyer | null
  paymentPlan: PaymentPlan | null
  isEligibleForCashBonus: boolean
  cashBonusSelection: CashBonusSelection | null
  payments: Payment[]
  totalPaid: number
  historyLog: HistoryEvent[]
  /** Fecha de venta/reserva (ISO). Necesaria para calcular cuotas vencidas. */
  soldAt?: string
  /** Marcada como ganadora de sorteo mensual: bonificada, sigue participando gratis. */
  winnerMonthlyExempt?: boolean
}

export interface Seller {
  id: string
  name: string
  phone: string
  commissionPercentage: number
  assignedTicketRange: { from: number; to: number }
}

export interface ExtraordinaryIncomeEntry {
  id: string
  ticketNumber: number
  buyerName: string
  amount: number
  date: string
  reason: ExtraordinaryReason
  note?: string
}

export interface RaffleSnapshot {
  version: 1
  config: RaffleConfig
  sellers: Seller[]
  tickets: Ticket[]
  ledger: ExtraordinaryIncomeEntry[]
}

// ============================================================================
// Resultados del motor de cobertura
// ============================================================================

export interface PrizeTicketBet {
  prizeId: string
  rankLabel: string
  description: string
  lotteryLocations: number
  effectiveMultiplier: number
  betPerNumber: number
  subtotal: number
}

export interface TicketCoverage {
  ticketNumber: number
  eligible: boolean
  assignedNumbers: string[]
  prizeBets: PrizeTicketBet[]
  perNumberTotal: number
  baseCost: number
  cashBonusCost: number
  totalCost: number
}

/** Línea lista para jugar en agencia: un número exacto, una posición y un monto. */
export interface CoverageLine {
  prizeId: string
  rankLabel: string
  prizeDescription: string
  number: string
  amount: number
  ticketNumbers: number[]
}

/** Exposición acumulada por número (suma de todas las posiciones). */
export interface NumberExposure {
  number: string
  totalAmount: number
  overLimit: boolean
  locations: { rankLabel: string; amount: number }[]
  ticketNumbers: number[]
}

export interface CoverageSummary {
  coveredTickets: number
  totalNumbers: number
  baseCost: number
  cashBonusCost: number
  totalCost: number
  paidTicketsCount: number
  averageCostPerTicket: number
}

export interface CashBonusStage1Line {
  number2: string
  amount: number
  timesChosen: number
  ticketNumbers: number[]
  buyers: string[]
}

export interface CashBonusStage1Winner {
  ticketNumber: number
  buyerName: string
  number2: string
  stake: number
  payout: number
  number4: string | null
  reinvested: number
}

export interface CashBonusStage2Line {
  number4: string
  amount: number
  ticketNumbers: number[]
  buyers: string[]
  overLimit: boolean
}

export interface CashBonusResolution {
  winningNumber: string
  winning2: string
  winners: CashBonusStage1Winner[]
  lines: CashBonusStage2Line[]
  /** Apuesta total jugada en la etapa 1 (todas las boletas elegibles). */
  stage1TotalStake: number
  /** Apuesta de las boletas ganadoras de la etapa 1. */
  winningStake: number
  totalPayout: number
  totalReinvested: number
  unmatchedTickets: number
}

export interface FinancialSummary {
  collectedTotal: number
  ticketCollected: number
  extraordinaryIncome: number
  moraIncome: number
  returnIncome: number
  cashOnHand: number
  coverageCost: number
  baseCoverageCost: number
  cashBonusCoverageCost: number
  netMargin: number
  coverageRatio: number
  semaphore: 'GREEN' | 'AMBER' | 'RED'
  potentialRevenue: number
  potentialMargin: number
  counts: Record<TicketStatus, number>
  sellerCount: number
  eligibleCashBonusCount: number
  missingBonusSelectionCount: number
}
