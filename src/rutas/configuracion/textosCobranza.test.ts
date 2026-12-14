import { describe, expect, it } from 'vitest'
import { cambiosDeCobranza, diaValido, textoAviso, textoPeriodo } from './textosCobranza'

describe('textos de Cobranza (spec 007, AC-9, D-7)', () => {
  it('D=1: mes de calendario, al corriente hasta el día 1', () => {
    expect(textoPeriodo(1, '2026-12')).toBe('Cada periodo es un mes de calendario; quien pagó un mes sigue al corriente hasta el día 1 del mes siguiente.')
  })

  it('D=15: del 15 al 15, ejemplo con el periodo en curso y atraso desde el 16', () => {
    expect(textoPeriodo(15, '2026-12')).toBe(
      'Cada periodo va del 15 al 15 del mes siguiente y lleva el nombre del mes en que empieza. Por ejemplo, dic 2026 va del 15 dic 2026 al 15 ene 2027; desde el 16 ya hay atraso.',
    )
    expect(textoPeriodo(2, '2026-11')).toContain('nov 2026 va del 2 nov 2026 al 2 dic 2026; desde el 3 ya hay atraso.')
  })

  it('aviso: vence el día D, sin "este mes"', () => {
    expect(textoAviso(7, 15)).toBe('Con 7 días de aviso, un TAG que vence el día 15 o en los próximos 7 días queda en AVISAR.')
    expect(textoAviso(5, 1)).not.toContain('este mes')
  })

  it('día válido: entero de 1 a 28', () => {
    expect(['1', '28', ' 15 ', '0', '29', '1.5', '', '-3', 'a'].map(diaValido)).toEqual([1, 28, 15, null, null, null, null, null, null])
  })

  it('cambios en el orden de los campos: día, gracia, aviso', () => {
    const guardado = { diaInicioPeriodo: 1, mesesGracia: 1, diasAviso: 7 }
    expect(cambiosDeCobranza(guardado, guardado)).toEqual([])
    expect(cambiosDeCobranza(guardado, { diaInicioPeriodo: 15, mesesGracia: 2, diasAviso: 5 }).map((c) => [c.etiqueta, c.antes, c.despues])).toEqual([
      ['Día de inicio del periodo', 1, 15],
      ['Meses de gracia', 1, 2],
      ['Días de aviso', 7, 5],
    ])
  })
})
