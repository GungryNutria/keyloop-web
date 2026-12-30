import { describe, expect, it } from 'vitest'
import { calcularPiezas, cantidadConSigno, cara, enLista, filasDe, mismasPiezas, nombreDe, piezasDe, piezasEscritas, SIN_CONTAR, sumaDe, textoDePiezas, TODAS } from './denominaciones'

describe('billetes y monedas (spec 053)', () => {
  it('D4: once denominaciones, sin moneda de $20', () => {
    expect(TODAS.map(cara)).toEqual(['$1,000', '$500', '$200', '$100', '$50', '$20', '$10', '$5', '$2', '$1', '50¢'])
    expect(TODAS.map(nombreDe).filter((n) => /20 pesos/.test(n))).toEqual(['Billetes de 20 pesos'])
    expect([nombreDe(100_000), nombreDe(100), nombreDe(50)]).toEqual(['Billetes de 1,000 pesos', 'Monedas de 1 peso', 'Monedas de 50 centavos'])
  })
  it('AC-1: 3 de $200 y 50 monedas de $5 son $850.00', () => {
    expect(sumaDe(piezasEscritas({ ...SIN_CONTAR, 20000: '3', 500: '50' }))).toBe(85_000)
  })
  it('una moneda de 50¢ suma centavos enteros', () => {
    expect(sumaDe(piezasEscritas({ ...SIN_CONTAR, 50: '3' }))).toBe(150)
  })
  it('va y viene de la API sin las que son 0', () => {
    const filas = [{ denominacionCentavos: 5_000 as const, cantidad: 2 }, { denominacionCentavos: 50 as const, cantidad: 1 }]
    expect(filasDe(piezasDe(filas))).toEqual(filas)
    expect(sumaDe(piezasDe(null))).toBe(0)
    expect(mismasPiezas(piezasDe(filas), piezasDe([...filas].reverse()))).toBe(true)
    expect(mismasPiezas(piezasDe(filas), piezasDe([]))).toBe(false)
  })
  it('textos', () => {
    expect(enLista([])).toBe('')
    expect(enLista(['$5'])).toBe('$5')
    expect(enLista(['$5', '$2', '50¢'])).toBe('$5, $2 y 50¢')
    expect([1, -2, 0].map(cantidadConSigno)).toEqual(['+1', '−2', '0'])
    expect(textoDePiezas(calcularPiezas((d) => (d === 5_000 ? 1 : d === 1_000 ? -2 : 0)))).toBe('+1 billete de $50 y −2 monedas de $10')
  })
})
