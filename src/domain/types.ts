// ============================================================================
// RifaBlindada Club — Modelo de dominio
// Arquitectura unificada: todos los premios/sorteos viven en `prizes: PrizeItem[]`.
// ============================================================================

export type RaffleStatus = 'DRAFT' | 'ACTIVE' | 'CLOSED' | 'FINISHED'

export type TicketStatus =
  | 'AVAILABLE'
  | 'RESERVED'
  | 'IN_PROGRESS'
  | 'PAID_FULL'
  | 'WINNER_EXEMPT'
  | 'DEFAULTED'
  | 'SUSPENDED'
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
  | 'SUSPENDED'
  | 'REACTIVATED'
  | 'CANCELLED'
  | 'RELEASED'
  | 'NOTE'

// ----------------------------------------------------------------------------
// Premios / sorteos unificados
// ----------------------------------------------------------------------------

export type LotteryTurn = 'VESPERTINA' | 'NOCTURNA'

export type PrizeDigits = 1 | 2 | 3 | 4

export type WinnerRule = 'INDIVIDUAL' | 'A_REPARTIR'

export type ParticipationCondition =
  | 'TODOS'
  | 'CUOTA_AL_DIA'
  | 'PAGO_TOTAL'
  | 'BONO_CONTADO'

export type RecurrenceFrequency = 'DIARIO' | 'SEMANAL' | 'MENSUAL'

/**
 * Único modelo de premio/sorteo. Cada fecha es independiente y editable.
 * `esRecurrente` / `frecuencia` quedan como metadato de cómo se generó.
 */
export interface PrizeItem {
  id: string
  nombre: string
  /** Fecha del sorteo en formato YYYY-MM-DD. */
  fecha: string
  turnoLoteria: LotteryTurn
  /** Valor del premio en pesos argentinos (ARS). */
  montoPremio: number
  /** Últimas N cifras de la boleta que participan (1 a 4). */
  digitos: PrizeDigits
  /** Posición de la quiniela (1 = a la cabeza por defecto). */
  posicion: number
  reglaGanadores: WinnerRule
  condicionParticipacion: ParticipationCondition
  esRecurrente?: boolean
  frecuencia?: RecurrenceFrequency
}

/** Estructura anterior de premios: sólo se usa para migrar datos viejos. */
export interface LegacyPrizeConfig {
  id: string
  rankLabel: string
  description: string
  marketValue: number
  lotteryLocations: number
  baseMultiplier: number
  effectiveMultiplier: number
  betPerNumber: number
}

/** Estructura anterior del Bono Contado: sólo se usa para migrar datos viejos. */
export interface LegacyCashBonusConfig {
  enabled: boolean
  prizeDescription: string
  targetPrizeValue: number
  stage1Digits: number
  stage1BetPerTicket: number
  stage1Multiplier: number
  stage2Digits: number
  stage2Multiplier: number
}

export interface LegacyMonthlyDraw {
  index: number
  label: string
  kind: 'MONTHLY' | 'FINAL'
  drawDate?: string
  prizeDescription?: string
  prizeValue?: number
  betPerNumber?: number
  numbersCoveredPerTicket?: number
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
  /** Fecha límite para acceder a premios con condición BONO_CONTADO (ISO). */
  cashPaymentDeadline: string
  /** Fecha del sorteo final (ISO). */
  drawDate: string
  /** Lista única de premios y sorteos de la rifa. */
  prizes: PrizeItem[]
  /** Apuesta mínima en agencia (ARS). Por defecto 100. */
  apuestaMinimaAgencia: number
  /** Umbral de alerta de banca por número acumulado. */
  maxBetPerNumberAlert: number
  /** Días entre cuotas para el corte por mora. */
  installmentIntervalDays: number
  /** Semilla para generar el inventario de números de forma determinística. */
  numberSeed: number
  createdAt: string
  updatedAt: string
}

/**
 * Entrada posible de `normalizeConfig` / hidratación: acepta la configuración
 * nueva y también documentos viejos con estructuras separadas.
 */
export interface RaffleConfigInput extends Partial<Omit<RaffleConfig, 'prizes'>> {
  prizes?: Array<PrizeItem | LegacyPrizeConfig>
  cashBonusConfig?: LegacyCashBonusConfig
  monthlyDraws?: LegacyMonthlyDraw[]
  punctualPrizeConfig?: {
    enabled: boolean
    description: string
    betPerTicket: number
  }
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
  /** Elegible para premios con condición BONO_CONTADO (pago total en plazo). */
  isEligibleForCashBonus: boolean
  /** Compatibilidad con datos viejos del Bono Contado en dos etapas. */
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

// ----------------------------------------------------------------------------
// Resultados del motor de agencia / presupuesto
// ----------------------------------------------------------------------------

export interface AgencyPrizeLine {
  /** Terminación o número a jugar (últimas `digitos` cifras). */
  terminacion: string
  /**
   * Cantidad de números de boletas que caen en esta terminación. Si una misma
   * boleta tiene dos números con la misma terminación, cuenta 2.
   */
  cantidadNumeros: number
  /** Cantidad de boletas distintas que aportan esta terminación. */
  boletasDistintas: number
  /** Monto a apostar en agencia por esa terminación (ARS). */
  montoAApostar: number
  ticketNumbers: number[]
  /** Números completos que generaron la terminación (informativo). */
  numbers: string[]
  /** true cuando esta terminación se completó al mínimo de agencia. */
  minimoAplicado: boolean
}

export interface AgencyPrizePlan {
  prize: PrizeItem
  multiplicador: number
  /** Apuesta ideal por número/terminación: montoPremio ÷ multiplicador. */
  apuestaUnitariaIdeal: number
  premioMinimoQueCubre: number
  /** false cuando la apuesta ideal por terminación no alcanza el mínimo de agencia. */
  valido: boolean
  /** true cuando al menos una terminación se completó al mínimo de agencia. */
  minimoAplicado: boolean
  /** Cantidad de terminaciones completadas al mínimo de agencia. */
  lineasConMinimoAplicado: number
  /** Costo base usando la apuesta ideal antes de aplicar mínimos por terminación. */
  costoIdeal: number
  lineas: AgencyPrizeLine[]
  costoTotal: number
  boletasElegibles: number
}

export interface AgencyDayPlan {
  fecha: string
  planes: AgencyPrizePlan[]
  costoTotal: number
  totalLineas: number
  boletasElegibles: number
}

export interface CoverageBudgetDate {
  fecha: string
  costoTotal: number
  cantidadPremios: number
  cantidadLineas: number
}

export interface CoverageBudgetSummary {
  costoTotal: number
  porFecha: CoverageBudgetDate[]
  /** Premios con al menos una terminación completada al mínimo de agencia. */
  premiosConMinimoAplicado: number
  totalLineas: number
}

export interface OverdueTicketRow {
  ticket: Ticket
  dueCount: number
  paidCount: number
  overdueCount: number
  overdueAmount: number
  remainingAmount: number
  nextDueDate: string | null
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
