import { describe, expect, it } from 'vitest'
import { aceptaMetodo, avisoDePromos, metodoParaCalcular, type PromoDeCaja } from './promosDelMetodo'

const SIN_TARJETA: PromoDeCaja = { vigente: true, metodos: ['efectivo', 'transferencia'] }
const TODOS: PromoDeCaja = { vigente: true, metodos: ['efectivo', 'tarjeta', 'transferencia'] }
const APAGADA: PromoDeCaja = { vigente: false, metodos: ['efectivo'] }
const API_ANTERIOR: PromoDeCaja = { vigente: true, metodos: null }

describe('promos por método de pago', () => {
  it('una API anterior (sin métodos) acepta todos los de caja, como antes', () => {
    expect(aceptaMetodo(API_ANTERIOR, 'tarjeta')).toBe(true)
    expect(aceptaMetodo(SIN_TARJETA, 'tarjeta')).toBe(false)
    expect(aceptaMetodo(SIN_TARJETA, 'transferencia')).toBe(true)
  })

  it('sin método elegido calcula con uno que aceptan las promos vigentes', () => {
    expect(metodoParaCalcular('efectivo', ['efectivo', 'tarjeta'], [SIN_TARJETA, TODOS])).toBe('efectivo')
    expect(metodoParaCalcular('tarjeta', ['tarjeta', 'transferencia'], [SIN_TARJETA, TODOS])).toBe('transferencia')
    // Una promo apagada no cuenta; si ninguno sirve, el de omisión.
    expect(metodoParaCalcular('tarjeta', ['tarjeta', 'transferencia'], [APAGADA])).toBe('tarjeta')
    expect(metodoParaCalcular('tarjeta', ['tarjeta'], [SIN_TARJETA])).toBe('tarjeta')
  })

  it('el aviso dice qué promo del ticket no aplica con el método elegido', () => {
    const promos = (mes: PromoDeCaja, porta: PromoDeCaja, anual = true, nuevo = true) => [
      { nombre: 'el mes de regalo', promo: mes, enElTicket: anual },
      { nombre: 'el porta TAG gratis', promo: porta, enElTicket: nuevo },
    ]
    expect(avisoDePromos('tarjeta', promos(SIN_TARJETA, TODOS))).toBe('El mes de regalo no aplica con tarjeta.')
    expect(avisoDePromos('tarjeta', promos(SIN_TARJETA, SIN_TARJETA))).toBe('El mes de regalo y el porta TAG gratis no aplican con tarjeta.')
    expect(avisoDePromos('efectivo', promos(SIN_TARJETA, TODOS))).toBeNull()
    // Sin método, sin la promo en el ticket o con la promo apagada no hay nada que explicar.
    expect(avisoDePromos(null, promos(SIN_TARJETA, TODOS))).toBeNull()
    expect(avisoDePromos('tarjeta', promos(SIN_TARJETA, TODOS, false))).toBeNull()
    expect(avisoDePromos('tarjeta', promos(APAGADA, API_ANTERIOR))).toBeNull()
  })
})
