import type {
  LegacyCashBonusConfig,
  LegacyMonthlyDraw,
  LegacyPrizeConfig,
  LotteryTurn,
  ParticipationCondition,
  PrizeDigits,
  PrizeItem,
  RaffleConfig,
  RaffleConfigInput,
  RaffleSnapshot,
  RecurrenceFrequency,
  Seller,
  Ticket,
  WinnerRule,
} from '../domain/types'
import { buildInventory, isTicketPersisted } from '../domain/inventory'
import {
  APUESTA_MINIMA_AGENCIA,
  QUINIELA_MULTIPLIERS,
  normalizePrizeDigits,
  resolveApuestaMinima,
  todayDateOnly,
} from '../domain/quinielaCalculator'
import { nowISO } from '../domain/ids'
import { toDateInput } from '../domain/format'

const TURNS: LotteryTurn[] = ['VESPERTINA', 'NOCTURNA']
const RULES: WinnerRule[] = ['INDIVIDUAL', 'A_REPARTIR']
const CONDITIONS: ParticipationCondition[] = [
  'TODOS',
  'CUOTA_AL_DIA',
  'PAGO_TOTAL',
  'BONO_CONTADO',
]
const FREQUENCIES: RecurrenceFrequency[] = ['DIARIO', 'SEMANAL', 'MENSUAL']

type LegacyRawConfig = RaffleConfigInput & {
  prizes?: Array<PrizeItem | LegacyPrizeConfig>
  monthlyDraws?: LegacyMonthlyDraw[]
  cashBonusConfig?: LegacyCashBonusConfig
  punctualPrizeConfig?: { enabled?: boolean; description?: string; betPerTicket?: number }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function normalizeDateOnly(value: unknown, fallback: string): string {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const date = new Date(`${trimmed}T12:00:00`)
      if (!Number.isNaN(date.getTime())) return trimmed
    }
    const parsed = toDateInput(trimmed)
    if (parsed) return parsed
  }
  return fallback
}

function clampDigits(value: unknown): PrizeDigits {
  const rounded = Math.round(Number(value))
  if (rounded <= 1) return 1
  if (rounded === 2) return 2
  if (rounded === 3) return 3
  return normalizePrizeDigits(rounded)
}

function inferDigitsFromMultiplier(multiplier: unknown): PrizeDigits {
  const value = Number(multiplier)
  if (!Number.isFinite(value) || value <= 0) return 4
  let best: PrizeDigits = 4
  let bestDiff = Number.POSITIVE_INFINITY
  for (const digits of [1, 2, 3, 4] as PrizeDigits[]) {
    const diff = Math.abs(value - QUINIELA_MULTIPLIERS[digits])
    if (diff < bestDiff) {
      bestDiff = diff
      best = digits
    }
  }
  return best
}

function inferDigitsFromPrizeAndBet(prizeValue: unknown, betPerNumber: unknown): PrizeDigits {
  const bet = Number(betPerNumber)
  if (Number.isFinite(bet) && bet > 0) {
    return inferDigitsFromMultiplier(Number(prizeValue) / bet)
  }
  return 4
}

function isNewPrizeShape(value: unknown): value is PrizeItem {
  if (!isRecord(value)) return false
  return (
    'montoPremio' in value ||
    'turnoLoteria' in value ||
    'condicionParticipacion' in value ||
    'reglaGanadores' in value ||
    'digitos' in value
  )
}

function normalizePrizeItem(
  raw: Partial<PrizeItem>,
  index: number,
  fallbackDate: string,
  fallbackIdPrefix = 'prize',
): PrizeItem {
  const turno = TURNS.includes(raw.turnoLoteria as LotteryTurn)
    ? (raw.turnoLoteria as LotteryTurn)
    : 'NOCTURNA'
  const regla = RULES.includes(raw.reglaGanadores as WinnerRule)
    ? (raw.reglaGanadores as WinnerRule)
    : 'INDIVIDUAL'
  const condicion = CONDITIONS.includes(raw.condicionParticipacion as ParticipationCondition)
    ? (raw.condicionParticipacion as ParticipationCondition)
    : 'TODOS'
  const digitos = clampDigits(raw.digitos)
  const posicionRaw = Math.floor(Number(raw.posicion))
  const posicion = Number.isFinite(posicionRaw) && posicionRaw >= 1 ? posicionRaw : 1
  const esRecurrente = Boolean(raw.esRecurrente)
  const frecuencia = FREQUENCIES.includes(raw.frecuencia as RecurrenceFrequency)
    ? (raw.frecuencia as RecurrenceFrequency)
    : 'SEMANAL'
  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : `${fallbackIdPrefix}-${index + 1}-${normalizeDateOnly(raw.fecha, fallbackDate)}`

  const item: PrizeItem = {
    id,
    nombre:
      typeof raw.nombre === 'string' && raw.nombre.trim()
        ? raw.nombre.trim()
        : `Premio ${index + 1}`,
    fecha: normalizeDateOnly(raw.fecha, fallbackDate),
    turnoLoteria: turno,
    montoPremio: Math.max(0, Number(raw.montoPremio) || 0),
    digitos,
    posicion,
    reglaGanadores: regla,
    condicionParticipacion: condicion,
  }
  if (esRecurrente) {
    item.esRecurrente = true
    item.frecuencia = frecuencia
  }
  return item
}

function legacyPrizeToItem(
  prize: LegacyPrizeConfig,
  index: number,
  fallbackDate: string,
): PrizeItem {
  const rank = String(prize.rankLabel ?? '').trim()
  const description = String(prize.description ?? '').trim()
  const nombre = [rank, description].filter(Boolean).join(': ') || `Premio ${index + 1}`
  const montoPremio = Math.max(0, Number(prize.marketValue) || 0)
  const digitos = inferDigitsFromMultiplier(prize.baseMultiplier)
  return {
    id: `legacy-prize-${prize.id || index + 1}`,
    nombre,
    fecha: fallbackDate,
    turnoLoteria: 'NOCTURNA',
    montoPremio,
    digitos,
    posicion: 1,
    reglaGanadores: 'INDIVIDUAL',
    condicionParticipacion: 'PAGO_TOTAL',
  }
}

function monthlyDrawToItem(
  draw: LegacyMonthlyDraw,
  index: number,
  fallbackDate: string,
): PrizeItem {
  const fecha = normalizeDateOnly(draw.drawDate, fallbackDate)
  const label = String(draw.label ?? '').trim() || `Sorteo ${index + 1}`
  const description = String(draw.prizeDescription ?? '').trim()
  const nombre = description || label
  const prizeValue = Math.max(0, Number(draw.prizeValue) || 0)
  const bet = Number(draw.betPerNumber)
  const digitos = inferDigitsFromPrizeAndBet(prizeValue, bet)
  const montoPremio =
    prizeValue > 0
      ? prizeValue
      : Number.isFinite(bet) && bet > 0
        ? bet * QUINIELA_MULTIPLIERS[digitos]
        : 0
  const isFinal = draw.kind === 'FINAL'
  return {
    id: `legacy-monthly-${index + 1}-${fecha}`,
    nombre,
    fecha,
    turnoLoteria: 'NOCTURNA',
    montoPremio,
    digitos,
    posicion: 1,
    reglaGanadores: 'INDIVIDUAL',
    condicionParticipacion: isFinal ? 'PAGO_TOTAL' : 'CUOTA_AL_DIA',
  }
}

function legacyCashBonusToItem(
  bonus: LegacyCashBonusConfig,
  fallbackDate: string,
): PrizeItem | null {
  if (!bonus?.enabled) return null
  const digitos = clampDigits(bonus.stage1Digits)
  const multiplier = QUINIELA_MULTIPLIERS[digitos]
  const target = Number(bonus.targetPrizeValue)
  const bet = Number(bonus.stage1BetPerTicket)
  const montoPremio =
    Number.isFinite(target) && target > 0
      ? target
      : Number.isFinite(bet) && bet > 0
        ? bet * multiplier
        : 0
  if (montoPremio <= 0) return null
  const description = String(bonus.prizeDescription ?? '').trim() || 'Bono Contado'
  return {
    id: 'legacy-cash-bonus',
    nombre: description,
    fecha: fallbackDate,
    turnoLoteria: 'VESPERTINA',
    montoPremio,
    digitos,
    posicion: 1,
    reglaGanadores: 'INDIVIDUAL',
    condicionParticipacion: 'BONO_CONTADO',
  }
}

function defaultFallbackPrize(fecha: string): PrizeItem {
  return {
    id: 'prize-default',
    nombre: 'Gran Premio',
    fecha,
    turnoLoteria: 'NOCTURNA',
    montoPremio: 350_000,
    digitos: 4,
    posicion: 1,
    reglaGanadores: 'INDIVIDUAL',
    condicionParticipacion: 'TODOS',
  }
}

function migratePrizes(raw: LegacyRawConfig, fallbackDate: string): PrizeItem[] {
  const rawPrizes = Array.isArray(raw.prizes) ? raw.prizes : []
  const hasNewPrizes = rawPrizes.some(isNewPrizeShape)

  if (hasNewPrizes) {
    const mixed = rawPrizes.map((prize, index) =>
      isNewPrizeShape(prize)
        ? normalizePrizeItem(prize, index, fallbackDate)
        : legacyPrizeToItem(prize as LegacyPrizeConfig, index, fallbackDate),
    )
    if (mixed.length > 0) return mixed
  }

  const migrated: PrizeItem[] = []
  if (Array.isArray(raw.monthlyDraws) && raw.monthlyDraws.length > 0) {
    raw.monthlyDraws.forEach((draw, index) => {
      if (!isRecord(draw)) return
      migrated.push(monthlyDrawToItem(draw as LegacyMonthlyDraw, index, fallbackDate))
    })
  }
  if (rawPrizes.length > 0) {
    rawPrizes.forEach((prize, index) => {
      if (!isRecord(prize)) return
      migrated.push(legacyPrizeToItem(prize as unknown as LegacyPrizeConfig, index, fallbackDate))
    })
  }
  const cashBonusItem = raw.cashBonusConfig
    ? legacyCashBonusToItem(raw.cashBonusConfig, fallbackDate)
    : null
  if (cashBonusItem) migrated.push(cashBonusItem)

  const punctual = raw.punctualPrizeConfig
  if (punctual?.enabled) {
    const bet = Number(punctual.betPerTicket)
    if (Number.isFinite(bet) && bet > 0) {
      migrated.push({
        id: 'legacy-punctual',
        nombre: String(punctual.description ?? '').trim() || 'Premio puntual',
        fecha: fallbackDate,
        turnoLoteria: 'NOCTURNA',
        montoPremio: bet * QUINIELA_MULTIPLIERS[4],
        digitos: 4,
        posicion: 1,
        reglaGanadores: 'INDIVIDUAL',
        condicionParticipacion: 'PAGO_TOTAL',
      })
    }
  }

  if (migrated.length === 0) migrated.push(defaultFallbackPrize(fallbackDate))
  return migrated
}

function uniquePrizeIds(items: PrizeItem[]): PrizeItem[] {
  const seen = new Set<string>()
  return items.map((item, index) => {
    if (!seen.has(item.id)) {
      seen.add(item.id)
      return item
    }
    const nextId = `${item.id}-${index + 1}`
    seen.add(nextId)
    return { ...item, id: nextId }
  })
}

/** Normaliza la configuración y migra snapshots viejos a `prizes: PrizeItem[]`. */
export function normalizeConfig(input: RaffleConfigInput | RaffleConfig): RaffleConfig {
  const raw = input as LegacyRawConfig & Record<string, unknown>
  const totalDigits = Math.min(6, Math.max(2, Number(raw.totalDigits) || 4))
  const numbersPerTicket = Math.max(1, Number(raw.numbersPerTicket) || 1)
  const totalTickets = Math.min(50_000, Math.max(1, Number(raw.totalTickets) || 1))
  const ticketPrice = Math.max(0, Number(raw.ticketPrice) || 0)
  const installmentsCount = Math.max(1, Number(raw.installmentsCount) || 1)
  const fallbackDrawDate = normalizeDateOnly(raw.drawDate, todayDateOnly())
  const prizes = uniquePrizeIds(migratePrizes(raw, fallbackDrawDate))

  return {
    id: String(raw.id ?? 'raffle'),
    clubName: String(raw.clubName ?? ''),
    title: String(raw.title ?? ''),
    status:
      raw.status === 'DRAFT' || raw.status === 'CLOSED' || raw.status === 'FINISHED'
        ? raw.status
        : 'ACTIVE',
    totalDigits,
    numbersPerTicket,
    totalTickets,
    ticketPrice,
    installmentsCount,
    installmentValue:
      Number(raw.installmentValue) > 0
        ? Number(raw.installmentValue)
        : ticketPrice / installmentsCount,
    cashPaymentDeadline:
      typeof raw.cashPaymentDeadline === 'string' && raw.cashPaymentDeadline
        ? raw.cashPaymentDeadline
        : new Date().toISOString(),
    drawDate:
      typeof raw.drawDate === 'string' && raw.drawDate ? raw.drawDate : new Date().toISOString(),
    prizes,
    apuestaMinimaAgencia: resolveApuestaMinima(
      raw.apuestaMinimaAgencia ?? APUESTA_MINIMA_AGENCIA,
    ),
    maxBetPerNumberAlert: Math.max(0, Number(raw.maxBetPerNumberAlert) || 0),
    installmentIntervalDays: Math.max(1, Number(raw.installmentIntervalDays) || 30),
    numberSeed: Number(raw.numberSeed) > 0 ? Math.floor(Number(raw.numberSeed)) : 1,
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : nowISO(),
    updatedAt: nowISO(),
  }
}

/**
 * Reconstruye una rifa a partir de lo persistido: inventario determinístico
 * + boletas trabajadas que se superponen por número de boleta.
 */
export function hydrateSnapshot(raw: {
  config: RaffleConfig | RaffleConfigInput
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
    buyer: ticket.buyer ?? null,
    isEligibleForCashBonus: Boolean(ticket.isEligibleForCashBonus),
    cashBonusSelection: ticket.cashBonusSelection ?? null,
    sharedBuyer: (ticket as Partial<Ticket>).sharedBuyer ?? null,
    winnerMonthlyExempt: Boolean((ticket as Partial<Ticket>).winnerMonthlyExempt),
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
