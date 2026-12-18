import { describe, expect, it } from 'vitest'
import {
  cambiosDeCobranza, diaValido, diasParaPagarValido, maximoDiasParaPagar, textoAviso, textoDiasParaPagar, textoGracia, textoPeriodo,
} from './textosCobranza'

describe('textos de Cobranza (spec 007, AC-9, D-7; spec 017 W-1)', () => {
  it('D=1: mes de calendario, sin "al corriente hasta el día 1" (UX-W1-4.1)', () => {
    expect(textoPeriodo(1, '2026-12')).toBe('Cada periodo es un mes de calendario.')
  })

  it('D=15: del 15 al 15 con el periodo en curso, sin "desde el 16 ya hay atraso" (UX-W1-4.1)', () => {
    expect(textoPeriodo(15, '2026-12')).toBe(
      'Cada periodo va del 15 al 15 del mes siguiente y lleva el nombre del mes en que empieza. Por ejemplo, dic 2026 va del 15 dic 2026 al 15 ene 2027.',
    )
    expect(textoPeriodo(2, '2026-11')).toMatch(/nov 2026 va del 2 nov 2026 al 2 dic 2026\.$/)
    expect(textoPeriodo(15, '2026-12')).not.toContain('atraso')
  })

  it('aviso: sin cambio (D-1: N no toca AVISAR)', () => {
    expect(textoAviso(7, 15)).toBe('Con 7 días de aviso, un TAG que vence el día 15 o en los próximos 7 días se marca como próximo a vencer; en pantalla sigue «Al corriente».')
    expect(textoAviso(5, 1)).not.toContain('este mes')
  })

  describe('días para pagar (UX-W1-4.2)', () => {
    it('g=0, N>0: sale de la carga el D+N+1 y la ventana D+1..D+N sigue en la carga', () => {
      expect(textoDiasParaPagar(10, 15, 0)).toBe('Con 10 días para pagar, quien no pagó el periodo que empezó el 15 sale de la carga el 26. Del 16 al 25 debe el periodo, pero sigue en la carga.')
      expect(textoDiasParaPagar(3, 1, 0)).toBe('Con 3 días para pagar, quien no pagó el periodo que empezó el 1 sale de la carga el 5. Del 2 al 4 debe el periodo, pero sigue en la carga.')
    })
    it('g=0, N=1: singular y un solo día de ventana', () => {
      expect(textoDiasParaPagar(1, 15, 0)).toBe('Con 1 día para pagar, quien no pagó el periodo que empezó el 15 sale de la carga el 17. El 16 debe el periodo, pero sigue en la carga.')
    })
    it('g=0, N=0: sale el D+1, como hoy', () => {
      expect(textoDiasParaPagar(0, 15, 0)).toBe('Sin días para pagar, quien no pagó el periodo que empezó el 15 sale de la carga el 16.')
    })
    it('g≥1: solo el día del corte', () => {
      expect(textoDiasParaPagar(10, 15, 1)).toBe('Con 10 días para pagar, el corte es el día 26 de cada periodo.')
      expect(textoDiasParaPagar(0, 15, 2)).toBe('Sin días para pagar, el corte es el día 16 de cada periodo.')
    })
  })

  describe('meses de gracia (UX-W1-4.3, reemplaza el texto MOROSO/SUSPENDER)', () => {
    it('g=0', () => {
      expect(textoGracia(0, 15, 10)).toBe('Sin meses de gracia: en el corte del 26 sale quien deba el periodo en curso.')
      expect(textoGracia(0, 15, 0)).toBe('Sin meses de gracia: en el corte del 16 sale quien deba el periodo en curso.')
    })
    it('g≥1, singular y plural', () => {
      expect(textoGracia(1, 15, 10)).toBe('Con 1 mes de gracia, en el corte del 26 sale quien deba más de 1 periodo, contando el que empezó el 15. Quien deba hasta 1 sigue en la carga.')
      expect(textoGracia(2, 1, 0)).toBe('Con 2 meses de gracia, en el corte del 2 sale quien deba más de 2 periodos, contando el que empezó el 1. Quien deba hasta 2 sigue en la carga.')
    })
    it('ningún texto nombra MOROSO ni SUSPENDER (decisión del Chief)', () => {
      const textos = [0, 1, 2].flatMap((g) => [0, 1, 10].flatMap((n) => [textoDiasParaPagar(n, 15, g), textoGracia(g, 15, n)]))
      for (const t of [...textos, textoPeriodo(1, '2026-12'), textoPeriodo(15, '2026-12')]) expect(t).not.toMatch(/MOROSO|SUSPENDER/i)
    })
  })

  it('día válido: entero de 1 a 28', () => {
    expect(['1', '28', ' 15 ', '0', '29', '1.5', '', '-3', 'a'].map(diaValido)).toEqual([1, 28, 15, null, null, null, null, null, null])
  })

  describe('días para pagar válidos (UX-W1-2, D-2: D + N ≤ 28)', () => {
    it('entero ≥ 0', () => {
      expect(['0', '10', ' 3 '].map((t) => diasParaPagarValido(t, 15))).toEqual([{ valor: 0 }, { valor: 10 }, { valor: 3 }])
      for (const t of ['', '-1', '1.5', 'a']) expect(diasParaPagarValido(t, 15)).toEqual({ error: 'Escribe un entero, 0 o más.' })
    })
    it('borde D + N = 28 vale; 29 no, con el máximo en el mensaje', () => {
      expect(diasParaPagarValido('13', 15)).toEqual({ valor: 13 })
      expect(diasParaPagarValido('14', 15)).toEqual({ error: 'Con el día de inicio 15, son máximo 13 días para pagar.' })
      expect(diasParaPagarValido('10', 20)).toEqual({ error: 'Con el día de inicio 20, son máximo 8 días para pagar.' })
      expect(diasParaPagarValido('0', 28)).toEqual({ valor: 0 })
      expect(diasParaPagarValido('1', 28)).toEqual({ error: 'Con el día de inicio 28, son máximo 0 días para pagar.' })
    })
    it('con el día inválido solo se pide el entero', () => {
      expect(diasParaPagarValido('40', null)).toEqual({ valor: 40 })
    })
    it('máximo del campo: 28 − D', () => {
      expect([1, 15, 28].map(maximoDiasParaPagar)).toEqual([27, 13, 0])
    })
  })

  it('cambios en el orden de los campos: día, días para pagar, gracia, aviso', () => {
    const guardado = { diaInicioPeriodo: 1, diasParaPagar: 0, mesesGracia: 1, diasAviso: 7 }
    expect(cambiosDeCobranza(guardado, guardado)).toEqual([])
    expect(cambiosDeCobranza(guardado, { diaInicioPeriodo: 15, diasParaPagar: 10, mesesGracia: 2, diasAviso: 5 }).map((c) => [c.etiqueta, c.antes, c.despues])).toEqual([
      ['Día de inicio del periodo', 1, 15],
      ['Días para pagar', 0, 10],
      ['Meses de gracia', 1, 2],
      ['Días de aviso', 7, 5],
    ])
    expect(cambiosDeCobranza(guardado, { ...guardado, diasParaPagar: 10 }).map((c) => c.clave)).toEqual(['diasParaPagar'])
  })
})
