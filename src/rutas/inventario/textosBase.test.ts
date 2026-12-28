import { describe, expect, it } from 'vitest'
import { enOtraPrivada, erroresDeBase, faltanEntreEllos, seGeneran, textoDeResultado, type VistaBase } from './textosBase'

// Spec 049 (docs/diseno/049/spec). Números inventados.
const vista = (x: Partial<VistaBase> = {}): VistaBase => ({ registrados: 250, ultimoRegistrado: '10000400', desdeSugerido: '10000401', huecos: 3, rellenados: 150, siguientes: 2000, primero: '10000401', ultimo: '10002400', yaRegistrados: 0, enOtraPrivada: 0, nuevos: 2150, ...x })

describe('la vista previa', () => {
  it('lo que falta entre ellos', () => {
    expect([vista(), vista({ rellenados: 0 }), vista({ registrados: 0, rellenados: 0 })].map(faltanEntreEllos)).toEqual(['Se rellenan los huecos de hasta 100 números.', 'No hay huecos que rellenar.', 'Sin TAGs no hay huecos que rellenar.'])
  })
  it('lo que se genera cuenta solo los nuevos', () => {
    expect(seGeneran(vista())).toEqual({ n: 2000, texto: 'Del 10000401 al 10002400.' })
    expect(seGeneran(vista({ yaRegistrados: 50, nuevos: 2100 }))).toEqual({ n: 1950, texto: 'Del 10000401 al 10002400. 50 ya estaban y no cambian.' })
    expect(seGeneran(vista({ yaRegistrados: 1, nuevos: 2149 }))).toEqual({ n: 1999, texto: 'Del 10000401 al 10002400. 1 ya estaba y no cambia.' })
    expect(seGeneran(vista({ yaRegistrados: 2000, nuevos: 150 }))).toEqual({ n: 0, texto: 'Esos números ya están en el inventario.' })
    expect(seGeneran(vista({ siguientes: 0, primero: null, ultimo: null, nuevos: 150 }))).toEqual({ n: 0, texto: null })
  })
  it('si ninguno se genera porque son de otra privada, no dice que ya están en esta', () => {
    expect(seGeneran(vista({ siguientes: 5, ultimo: '10000405', enOtraPrivada: 5, nuevos: 150 }))).toEqual({ n: 0, texto: 'Del 10000401 al 10000405.' })
  })
  it('los de otra privada', () => {
    expect([0, 1, 1200].map(enOtraPrivada)).toEqual([null, '1 ya está en otra privada y no se crea.', '1,200 ya están en otra privada y no se crean.'])
  })
})

describe('los campos', () => {
  it.each([
    ['2000', '10000401', false, {}],
    ['', '10000401', false, { cuantos: 'Escribe cuántos son.' }],
    ['10000', '10000401', false, {}],
    ['10001', '10000401', false, { cuantos: 'De 0 a 10,000.' }],
    ['2000', '', false, { desde: 'Escribe el primer número.' }],
    ['2000', '1000040', false, { desde: 'Faltan dígitos: un TAG tiene 8.' }],
    ['2', '99999999', false, { desde: 'Con ese número no caben tantos TAGs.' }],
    ['1', '99999999', false, {}],
    // Con 0 solo se rellenan los huecos: el número no hace falta, salvo que no haya TAGs.
    ['0', '', false, {}],
    ['0', '', true, { desde: 'Escribe el primer número.' }],
  ])('%s desde «%s» (vacío: %s)', (cuantos, desde, vacio, errores) => expect(erroresDeBase(cuantos, desde, vacio)).toEqual(errores))
})

describe('el resultado', () => {
  it.each([
    [150, 2150, '150 que faltaban y 2,000 del 10000401 al 10002400.'],
    [1, 2001, '1 que faltaba y 2,000 del 10000401 al 10002400.'],
    [150, 150, 'Los 150 que faltaban.'],
    [1, 1, 'El que faltaba.'],
    [0, 2000, 'Del 10000401 al 10002400.'],
  ])('%i rellenados de %i', (rellenados, agregados, dice) => expect(textoDeResultado({ rellenados, agregados }, vista())).toBe(dice))
})
