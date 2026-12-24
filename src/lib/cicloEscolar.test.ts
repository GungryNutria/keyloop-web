import { describe, expect, it } from 'vitest'
import { vigenciaDelCiclo } from './cicloEscolar'

describe('vigenciaDelCiclo', () => {
  const ciclo = { inicio: '2026-08-31', fin: '2027-07-09' }
  it('propone el fin del ciclo en curso, también el día que empieza', () => {
    for (const hoy of ['2026-08-31', '2026-12-05', '2027-07-08']) expect(vigenciaDelCiclo(ciclo, hoy)).toBe('2027-07-09')
  })
  it('vacío sin ciclo, sin empezar, el último día (la API pide una fecha posterior a hoy) y terminado', () => {
    expect([vigenciaDelCiclo(null, '2026-12-05'), vigenciaDelCiclo(undefined, '2026-12-05')]).toEqual(['', ''])
    for (const hoy of ['2026-08-30', '2027-07-09', '2027-07-10']) expect(vigenciaDelCiclo(ciclo, hoy)).toBe('')
  })
})
