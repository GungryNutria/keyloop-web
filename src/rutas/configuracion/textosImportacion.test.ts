import { describe, expect, it } from 'vitest'
import { totalesInnovAccess } from './textosImportacion'

// Review del architect (R1, spec 019): los totales de InnovAccess sin "Por pagar" ni "Por vencer" y sin etiquetas repetidas.
describe('totalesInnovAccess', () => {
  it('agrupa OK y AVISAR en Al corriente una sola vez; SUSPENDER es Moroso', () => {
    expect(totalesInnovAccess({ OK: 10, AVISAR: 2, SUSPENDER: 4, SIN_PAGO: 1 })).toBe('Al corriente 12, Moroso 4, Sin pagos 1')
  })
  it('la columna MOROSO va aparte, porque también cuenta SUSPENDER', () => {
    const t = totalesInnovAccess({ OK: 5, MOROSO: 3, SUSPENDER: 1 })
    expect(t).toBe('Al corriente 5, Moroso 1, 3 con atraso dentro de la gracia o morosos que el Excel marca MOROSO')
    expect(t).not.toMatch(/Por pagar|Por vencer/)
    expect(t.match(/Al corriente/g)).toHaveLength(1)
  })
  it('sin TAGs o con ceros', () => {
    expect(totalesInnovAccess(undefined)).toBe('sin TAGs')
    expect(totalesInnovAccess({ OK: 0 })).toBe('sin TAGs')
  })
})
