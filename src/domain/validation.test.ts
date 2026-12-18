import { describe, expect, it } from 'vitest'
import { makeConfig } from './demoData'
import { validateConfig } from './validation'
import type { PrizeItem } from './types'

describe('validation · configuración unificada', () => {
  it('acepta la configuración demo sin errores', () => {
    const issues = validateConfig(makeConfig())
    expect(issues.filter((issue) => issue.severity === 'error')).toEqual([])
  })

  it('exige al menos un premio y nombres válidos', () => {
    const config = makeConfig({ prizes: [] })
    const issues = validateConfig(config)
    expect(issues.some((issue) => issue.field === 'prizes' && issue.severity === 'error')).toBe(true)
  })

  it('rechaza un premio con apuesta ideal debajo del mínimo e informa sugerencia', () => {
    const prize: PrizeItem = {
      id: 'p-invalid',
      nombre: 'Helado',
      fecha: '2026-06-15',
      turnoLoteria: 'VESPERTINA',
      montoPremio: 14000,
      digitos: 4,
      posicion: 1,
      reglaGanadores: 'A_REPARTIR',
      condicionParticipacion: 'TODOS',
    }
    const issues = validateConfig(makeConfig({ prizes: [prize] }))
    const prizeError = issues.find(
      (issue) => issue.field === 'prizes.0' && issue.severity === 'error',
    )
    expect(prizeError).toBeDefined()
    expect(prizeError?.message).toContain('4,00')
    expect(prizeError?.message).toContain('2 cifras')
  })

  it('valida cifras máximas contra el inventario, fecha y posición', () => {
    const prize: PrizeItem = {
      id: 'p-bad',
      nombre: ' ',
      fecha: '2026-13-40',
      turnoLoteria: 'NOCTURNA',
      montoPremio: 350000,
      digitos: 4,
      posicion: 0,
      reglaGanadores: 'INDIVIDUAL',
      condicionParticipacion: 'PAGO_TOTAL',
    }
    const issues = validateConfig(makeConfig({ totalDigits: 3, prizes: [prize] }))
    const messages = issues.filter((issue) => issue.field === 'prizes.0').map((i) => i.message)
    expect(messages.some((message) => message.includes('nombre'))).toBe(true)
    expect(messages.some((message) => message.includes('YYYY-MM-DD'))).toBe(true)
    expect(messages.some((message) => message.includes('juega a 4 cifras'))).toBe(true)
    expect(messages.some((message) => message.includes('posición'))).toBe(true)
  })

  it('valida apuesta mínima y capacidad del inventario', () => {
    const issues = validateConfig(
      makeConfig({
        apuestaMinimaAgencia: 0,
        totalDigits: 2,
        numbersPerTicket: 10,
        totalTickets: 100,
      }),
    )
    expect(
      issues.some((issue) => issue.field === 'apuestaMinimaAgencia' && issue.severity === 'error'),
    ).toBe(true)
    expect(
      issues.some((issue) => issue.field === 'totalTickets' && issue.severity === 'error'),
    ).toBe(true)
  })
})
