import { describe, expect, it } from 'vitest'
import {
  APUESTA_MINIMA_AGENCIA,
  QUINIELA_MULTIPLIERS,
  addDaysToDate,
  addMonthsToDate,
  calcApuestaIdeal,
  calcPremioMinimoQueCubre,
  expandirPremioRecurrente,
  isValidDateOnly,
  nextRecurrenceDate,
  resolveApuestaMinima,
  sugerirDigitosOptimos,
  validatePrizeAmount,
} from './quinielaCalculator'
import type { PrizeItem } from './types'

const basePrize: PrizeItem = {
  id: 'prize-1',
  nombre: 'Premio de prueba',
  fecha: '2026-01-01',
  turnoLoteria: 'VESPERTINA',
  montoPremio: 14000,
  digitos: 2,
  posicion: 1,
  reglaGanadores: 'A_REPARTIR',
  condicionParticipacion: 'TODOS',
}

describe('quinielaCalculator · reglas oficiales', () => {
  it('usa los multiplicadores oficiales de Quiniela Nacional', () => {
    expect(QUINIELA_MULTIPLIERS).toEqual({ 1: 7, 2: 70, 3: 600, 4: 3500 })
    expect(APUESTA_MINIMA_AGENCIA).toBe(100)
  })

  it('$14.000 a 4 cifras → apuesta ideal $4 con alerta y sugerencia de 2 cifras', () => {
    const result = validatePrizeAmount(14000, 4)
    expect(result.apuestaIdeal).toBe(4)
    expect(result.premioMinimoQueCubre).toBe(350000)
    expect(result.valido).toBe(false)
    expect(result.sugerenciaDigitos).toBe(2)
    expect(result.sugerenciaApuesta).toBe(200)
    expect(result.mensaje).toContain('mínimo total de agencia')
    expect(result.detalle).toContain('2 cifras')
  })

  it('$14.000 a 3 cifras → apuesta ideal $23,33 con alerta y sugerencia de 2 cifras', () => {
    const result = validatePrizeAmount(14000, 3)
    expect(result.apuestaIdeal).toBe(23.33)
    expect(result.premioMinimoQueCubre).toBe(60000)
    expect(result.valido).toBe(false)
    expect(result.sugerenciaDigitos).toBe(2)
    expect(result.sugerenciaApuesta).toBe(200)
  })

  it('$14.000 a 2 cifras → apuesta ideal $200, óptimo', () => {
    const result = validatePrizeAmount(14000, 2)
    expect(result.apuestaIdeal).toBe(200)
    expect(result.premioMinimoQueCubre).toBe(7000)
    expect(result.valido).toBe(true)
    expect(result.sugerenciaDigitos).toBeNull()
    expect(result.sugerenciaApuesta).toBeNull()
    expect(result.mensaje).toContain('Óptimo')
  })

  it('$350.000 a 4 cifras → apuesta ideal $100, óptimo', () => {
    const result = validatePrizeAmount(350000, 4)
    expect(result.apuestaIdeal).toBe(100)
    expect(result.premioMinimoQueCubre).toBe(350000)
    expect(result.valido).toBe(true)
    expect(result.sugerenciaDigitos).toBeNull()
  })

  it('calcula apuesta ideal y premio mínimo cubierto con apuesta mínima personalizada', () => {
    expect(calcApuestaIdeal(70000, 2)).toBe(1000)
    expect(calcPremioMinimoQueCubre(250, 3)).toBe(150000)
    const result = validatePrizeAmount(14000, 2, 250)
    expect(result.apuestaMinima).toBe(250)
    expect(result.apuestaIdeal).toBe(200)
    expect(result.valido).toBe(false)
    expect(result.sugerenciaDigitos).toBe(1)
    expect(result.sugerenciaApuesta).toBe(2000)
  })

  it('resuelve la apuesta mínima y sugiere dígitos o null cuando no alcanza ni 1 cifra', () => {
    expect(resolveApuestaMinima(undefined)).toBe(100)
    expect(resolveApuestaMinima(0)).toBe(100)
    expect(resolveApuestaMinima(250)).toBe(250)
    expect(sugerirDigitosOptimos(14000)).toBe(2)
    expect(sugerirDigitosOptimos(350000)).toBe(4)
    expect(sugerirDigitosOptimos(7000)).toBe(2)
    expect(sugerirDigitosOptimos(5000)).toBe(1)
    expect(sugerirDigitosOptimos(2000, 250)).toBe(1)
    expect(sugerirDigitosOptimos(1400, 250)).toBeNull()
    expect(sugerirDigitosOptimos(50)).toBeNull()
    expect(validatePrizeAmount(0, 4).valido).toBe(false)
    expect(validatePrizeAmount(500, 4).sugerenciaDigitos).toBeNull()
  })
})

describe('quinielaCalculator · fechas y recurrencia', () => {
  it('valida fechas YYYY-MM-DD y suma días/meses respetando fin de mes', () => {
    expect(isValidDateOnly('2026-02-28')).toBe(true)
    expect(isValidDateOnly('2024-02-29')).toBe(true)
    expect(isValidDateOnly('2026-02-29')).toBe(false)
    expect(isValidDateOnly('15/06/2026')).toBe(false)
    expect(addDaysToDate('2024-02-28', 1)).toBe('2024-02-29')
    expect(addMonthsToDate('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonthsToDate('2024-01-31', 1)).toBe('2024-02-29')
    expect(nextRecurrenceDate('2026-06-15', 'DIARIO')).toBe('2026-06-16')
    expect(nextRecurrenceDate('2026-06-15', 'SEMANAL')).toBe('2026-06-22')
    expect(nextRecurrenceDate('2026-06-15', 'MENSUAL')).toBe('2026-07-15')
  })

  it('expande un premio recurrente en entradas independientes con fechas consecutivas', () => {
    const items = expandirPremioRecurrente(
      { ...basePrize, esRecurrente: true, frecuencia: 'SEMANAL' },
      4,
    )
    expect(items.map((item) => item.fecha)).toEqual([
      '2026-01-01',
      '2026-01-08',
      '2026-01-15',
      '2026-01-22',
    ])
    expect(new Set(items.map((item) => item.id)).size).toBe(4)
    expect(items[0].id).toBe('prize-1')
    expect(items.every((item) => item.esRecurrente && item.frecuencia === 'SEMANAL')).toBe(true)
    expect(items[1]).not.toBe(items[0])
    items[1].nombre = 'Editado solo esta fecha'
    expect(items[0].nombre).toBe('Premio de prueba')
    expect(basePrize.fecha).toBe('2026-01-01')
  })

  it('genera recurrencia diaria, mensual y soporta IDs personalizados', () => {
    const daily = expandirPremioRecurrente(
      { ...basePrize, esRecurrente: true, frecuencia: 'DIARIO' },
      3,
    )
    expect(daily.map((item) => item.fecha)).toEqual(['2026-01-01', '2026-01-02', '2026-01-03'])

    const monthly = expandirPremioRecurrente(
      { ...basePrize, esRecurrente: true, frecuencia: 'MENSUAL' },
      3,
      (index, fecha) => `custom-${index}-${fecha}`,
    )
    expect(monthly.map((item) => item.fecha)).toEqual([
      '2026-01-01',
      '2026-02-01',
      '2026-03-01',
    ])
    expect(monthly[1].id).toBe('custom-1-2026-02-01')
    expect(expandirPremioRecurrente(basePrize, 5)).toHaveLength(1)
  })
})
