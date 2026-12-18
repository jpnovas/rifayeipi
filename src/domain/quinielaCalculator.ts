// ============================================================================
// quinielaCalculator — Reglas oficiales de Quiniela Nacional (Ciudad), ARS
// ============================================================================

import type {
  LotteryTurn,
  ParticipationCondition,
  PrizeDigits,
  PrizeItem,
  RecurrenceFrequency,
  WinnerRule,
} from './types'
import { formatARS, round2 } from './format'

/** Multiplicadores oficiales a la cabeza según cantidad de cifras. */
export const QUINIELA_MULTIPLIERS: Record<PrizeDigits, number> = {
  1: 7,
  2: 70,
  3: 600,
  4: 3500,
}

/** Apuesta mínima de agencia por terminación (ARS). */
export const APUESTA_MINIMA_AGENCIA = 100

export const PRIZE_DIGITS_OPTIONS: PrizeDigits[] = [1, 2, 3, 4]

export function isPrizeDigits(value: unknown): value is PrizeDigits {
  return value === 1 || value === 2 || value === 3 || value === 4
}

export function normalizePrizeDigits(value: unknown): PrizeDigits {
  const n = Number(value)
  if (isPrizeDigits(n)) return n
  return 4
}

export function getQuinielaMultiplier(digitos: number): number {
  const normalized = normalizePrizeDigits(digitos)
  return QUINIELA_MULTIPLIERS[normalized]
}

export function resolveApuestaMinima(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : APUESTA_MINIMA_AGENCIA
}

/** Apuesta ideal por número/terminación = montoPremio / multiplicador. */
export function calcApuestaIdeal(montoPremio: number, digitos: number): number {
  const monto = Number.isFinite(montoPremio) ? Math.max(0, montoPremio) : 0
  return round2(monto / getQuinielaMultiplier(digitos))
}

/** Premio mínimo que cubre una apuesta mínima con esos dígitos. */
export function calcPremioMinimoQueCubre(
  apuestaMinima: number,
  digitos: number,
): number {
  const minima = resolveApuestaMinima(apuestaMinima)
  return round2(minima * getQuinielaMultiplier(digitos))
}

/**
 * Devuelve la mayor cantidad de cifras (1..4) cuya apuesta ideal alcanza la
 * apuesta mínima para ese monto. Si ni 1 cifra alcanza, devuelve null.
 */
export function sugerirDigitosOptimos(
  montoPremio: number,
  apuestaMinima: number = APUESTA_MINIMA_AGENCIA,
): PrizeDigits | null {
  const monto = Number.isFinite(montoPremio) ? Math.max(0, montoPremio) : 0
  const minima = resolveApuestaMinima(apuestaMinima)
  for (const digitos of [4, 3, 2, 1] as PrizeDigits[]) {
    if (monto >= minima * QUINIELA_MULTIPLIERS[digitos] - 1e-9) return digitos
  }
  return null
}

export interface PrizeAmountValidation {
  digitos: PrizeDigits
  multiplicador: number
  apuestaMinima: number
  apuestaIdeal: number
  premioMinimoQueCubre: number
  valido: boolean
  /** Dígitos sugeridos cuando la apuesta ideal no alcanza el mínimo. */
  sugerenciaDigitos: PrizeDigits | null
  /** Apuesta ideal que tendría la sugerencia. */
  sugerenciaApuesta: number | null
  mensaje: string
  detalle: string
}

/**
 * Validación en vivo de un premio contra las reglas de la agencia.
 * Regla: válido si montoPremio >= apuestaMinima * multiplicador.
 */
export function validatePrizeAmount(
  montoPremio: number,
  digitos: number,
  apuestaMinima: number = APUESTA_MINIMA_AGENCIA,
): PrizeAmountValidation {
  const normalizedDigits = normalizePrizeDigits(digitos)
  const multiplicador = QUINIELA_MULTIPLIERS[normalizedDigits]
  const minima = resolveApuestaMinima(apuestaMinima)
  const monto = Number.isFinite(montoPremio) ? Math.max(0, montoPremio) : 0
  const premioMinimoQueCubre = round2(minima * multiplicador)
  const apuestaIdeal = calcApuestaIdeal(monto, normalizedDigits)
  const valido = monto > 0 && monto >= premioMinimoQueCubre - 1e-9
  const sugerenciaDigitos = valido ? null : sugerirDigitosOptimos(monto, minima)
  const sugerenciaApuesta =
    sugerenciaDigitos !== null ? calcApuestaIdeal(monto, sugerenciaDigitos) : null

  let mensaje = ''
  let detalle = ''

  if (monto <= 0) {
    mensaje = 'Ingresá un monto de premio mayor a cero.'
    detalle = `La apuesta mínima en agencia es ${formatARS(minima)} (cubre desde ${formatARS(
      minima * QUINIELA_MULTIPLIERS[1],
    )}).`
  } else if (valido) {
    mensaje = `Óptimo: apostá ${formatARS(apuestaIdeal, true)} por ${
      normalizedDigits === 1 ? 'número' : 'terminación'
    } de ${normalizedDigits} cifra${normalizedDigits === 1 ? '' : 's'}.`
    detalle = `${formatARS(monto)} ÷ ${multiplicador} = ${formatARS(
      apuestaIdeal,
      true,
    )}. Cubre el premio completo con apuesta mínima ${formatARS(minima)}.`
  } else if (sugerenciaDigitos !== null && sugerenciaApuesta !== null) {
    mensaje = `La apuesta ideal es ${formatARS(
      apuestaIdeal,
      true,
    )} por terminación y queda por debajo del mínimo de agencia (${formatARS(
      minima,
    )} por terminación). Se puede jugar igual: en Individual se multiplica por cada número de boleta y se completa al mínimo si no llega; en A repartir se apuesta el mínimo por terminación.`
    detalle = `Sugerencia opcional: bajar a ${sugerenciaDigitos} cifra${
      sugerenciaDigitos === 1 ? '' : 's'
    } (apuesta ideal ${formatARS(sugerenciaApuesta, true)} por ${
      sugerenciaDigitos === 1 ? 'número' : 'terminación'
    }).`
  } else {
    mensaje = `La apuesta ideal es ${formatARS(
      apuestaIdeal,
      true,
    )} por terminación y queda por debajo del mínimo de agencia (${formatARS(
      minima,
    )} por terminación). Se puede jugar igual: cada terminación se completa automáticamente al mínimo.`
    detalle = `Con 1 cifra (×7) y una apuesta de ${formatARS(
      minima,
    )} el premio cubierto es ${formatARS(minima * QUINIELA_MULTIPLIERS[1])}.`
  }

  return {
    digitos: normalizedDigits,
    multiplicador,
    apuestaMinima: minima,
    apuestaIdeal,
    premioMinimoQueCubre,
    valido,
    sugerenciaDigitos,
    sugerenciaApuesta,
    mensaje,
    detalle,
  }
}

// ----------------------------------------------------------------------------
// Recurrencia y fechas YYYY-MM-DD
// ----------------------------------------------------------------------------

export function parseDateOnly(fecha: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha)
  if (!match) return new Date(Date.UTC(1970, 0, 1))
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
}

export function isValidDateOnly(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return false
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

export function formatDateOnly(date: Date): string {
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function todayDateOnly(now: Date = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDaysToDate(fecha: string, days: number): string {
  const date = parseDateOnly(fecha)
  date.setUTCDate(date.getUTCDate() + days)
  return formatDateOnly(date)
}

export function addMonthsToDate(fecha: string, months: number): string {
  const date = parseDateOnly(fecha)
  const day = date.getUTCDate()
  const targetMonth = date.getUTCMonth() + months
  const targetYear = date.getUTCFullYear() + Math.floor(targetMonth / 12)
  const normalizedMonth = ((targetMonth % 12) + 12) % 12
  const lastDay = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate()
  return formatDateOnly(new Date(Date.UTC(targetYear, normalizedMonth, Math.min(day, lastDay))))
}

export function nextRecurrenceDate(
  fecha: string,
  frecuencia: RecurrenceFrequency,
): string {
  if (frecuencia === 'DIARIO') return addDaysToDate(fecha, 1)
  if (frecuencia === 'SEMANAL') return addDaysToDate(fecha, 7)
  return addMonthsToDate(fecha, 1)
}

/**
 * Genera copias independientes de un PrizeItem recurrente con fechas
 * correlativas. La primera conserva la fecha original y su id.
 */
export function expandirPremioRecurrente(
  base: PrizeItem,
  cantidad: number,
  makeId: (index: number, fecha: string) => string = (index, fecha) =>
    index === 0 ? base.id : `${base.id}_${fecha}`,
): PrizeItem[] {
  const count = Math.max(1, Math.min(200, Math.floor(Number(cantidad) || 1)))
  if (!base.esRecurrente) return [{ ...base }]
  const frecuencia: RecurrenceFrequency = base.frecuencia ?? 'SEMANAL'
  const result: PrizeItem[] = []
  let fecha = base.fecha
  for (let index = 0; index < count; index += 1) {
    if (index > 0) fecha = nextRecurrenceDate(fecha, frecuencia)
    result.push({
      ...base,
      id: index === 0 ? base.id : makeId(index, fecha),
      fecha,
      esRecurrente: true,
      frecuencia,
    })
  }
  return result
}

// ----------------------------------------------------------------------------
// Etiquetas de dominio
// ----------------------------------------------------------------------------

export const TURNO_LABELS: Record<LotteryTurn, string> = {
  VESPERTINA: 'Vespertina',
  NOCTURNA: 'Nocturna',
}

export const REGLA_GANADORES_LABELS: Record<WinnerRule, string> = {
  INDIVIDUAL: 'Individual (paga el premio completo a cada boleta)',
  A_REPARTIR: 'A repartir (el premio se divide entre las boletas acertadas)',
}

export const CONDICION_PARTICIPACION_LABELS: Record<ParticipationCondition, string> = {
  TODOS: 'Todos los activos',
  CUOTA_AL_DIA: 'Solo cuota al día',
  PAGO_TOTAL: 'Solo pago total',
  BONO_CONTADO: 'Solo Bono Contado (pago contado en plazo)',
}

export const CONDICION_PARTICIPACION_SHORT: Record<ParticipationCondition, string> = {
  TODOS: 'Todos',
  CUOTA_AL_DIA: 'Cuota al día',
  PAGO_TOTAL: 'Pago total',
  BONO_CONTADO: 'Bono contado',
}

export const FRECUENCIA_LABELS: Record<RecurrenceFrequency, string> = {
  DIARIO: 'Diario',
  SEMANAL: 'Semanal',
  MENSUAL: 'Mensual',
}
