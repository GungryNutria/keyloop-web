import { describe, expect, it } from 'vitest'
import { capturarPlacas, capturarTelefono, type Capturar } from './captura'

/** Teclea carácter por carácter, como en el campo. */
const teclear = (capturar: Capturar, texto: string, desde = '') => [...texto].reduce((v, c) => capturar(v, v + c).valor, desde)

describe('capturarTelefono (spec 040, A5)', () => {
  it.each([
    ['8110000001'], ['81 1000 0001'], ['81-1000-0001'], ['(81) 1000 0001'], ['+52 81 1000 0001'], ['+528110000001'], ['528110000001'],
    ['+52 1 81 1000 0001'], ['5218110000001'], [' 81.1000.0001\n'], ['Tel. 81 1000 0001'], ['(+52) 81 1000 0001'],
    ['044 81 1000 0001'], ['0458110000001'], ['01 81 1000 0001'], ['+52 044 81 1000 0001'],
  ])('pegar %j deja los 10 correctos', (pegado) => {
    expect(capturarTelefono('', pegado)).toEqual({ valor: '8110000001', noCabe: false })
  })

  it('un número de 10 que empieza con 52 no pierde nada', () => {
    expect(capturarTelefono('', '5281100000')).toEqual({ valor: '5281100000', noCabe: false })
  })

  it.each([['81 1000 0001 ext 5'], ['+1 811 000 0001'], ['81100000018110000002'], ['+52 81 1000 0001 2 3'], ['044 81 1000 00012'], ['02 81 1000 0001']])('pegar %j no corta: deja lo que había y avisa', (pegado) => {
    expect(capturarTelefono('', pegado)).toEqual({ valor: '', noCabe: true })
    expect(capturarTelefono('5555550102', pegado)).toEqual({ valor: '5555550102', noCabe: true })
  })

  it('pegado con lada pero incompleto no se da por bueno', () => {
    expect(capturarTelefono('', '+52 81 1000 00')).toEqual({ valor: '81100000', noCabe: false })
  })

  it('al teclear: las letras no entran, la tecla 11 se ignora sin aviso y «+52» se quita al completarse', () => {
    expect(teclear(capturarTelefono, 'a8b1c10000001')).toBe('8110000001')
    expect(capturarTelefono('8110000001', '81100000012')).toEqual({ valor: '8110000001', noCabe: false })
    expect(capturarTelefono('8110000001', '81910000001')).toEqual({ valor: '8110000001', noCabe: false })
    expect(teclear(capturarTelefono, '+5')).toBe('+5')
    expect(teclear(capturarTelefono, '+52')).toBe('')
    expect(teclear(capturarTelefono, '+52 8110000001')).toBe('8110000001')
  })

  it.each([['52 81 1234 5678'], ['528112345678'], ['521 81 1234 5678'], ['5218112345678'], ['+52 1 81 1234 5678'], ['+5218112345678'], ['+52 81 1234 5678'],
    ['044 81 1234 5678'], ['0448112345678'], ['045 81 1234 5678'], ['0458112345678'], ['01 81 1234 5678'], ['018112345678']])(
    'tecleado con lada, dígito por dígito: %j llega a los 10 correctos', (texto) => { expect(teclear(capturarTelefono, texto)).toBe('8112345678') })

  it('la tecla 11 quita la lada y sigue; sin lada delante, se ignora', () => {
    expect(capturarTelefono('5281123456', '52811234567')).toEqual({ valor: '811234567', noCabe: false })
    expect(capturarTelefono('5218112345', '52181123456')).toEqual({ valor: '81123456', noCabe: false })
    expect(capturarTelefono('0448112345', '04481123456')).toEqual({ valor: '81123456', noCabe: false })
    expect(capturarTelefono('0181123456', '01811234567')).toEqual({ valor: '811234567', noCabe: false })
    expect(capturarTelefono('2811234567', '52811234567')).toEqual({ valor: '2811234567', noCabe: false })
    // Pegado, no tecleado: no se adivina.
    expect(capturarTelefono('', '52811234567')).toEqual({ valor: '', noCabe: true })
  })
})

describe('capturarPlacas (spec 040, A1)', () => {
  it('8 letras o números; guiones y espacios no cuentan y se conservan', () => {
    expect(teclear(capturarPlacas, 'ABC-12-3456')).toBe('ABC-12-345')
    expect(teclear(capturarPlacas, 'abc 123 a')).toBe('abc 123 a')
    expect(capturarPlacas('', 'ABC-123-AB')).toEqual({ valor: 'ABC-123-AB', noCabe: false })
  })
  it('lo pegado que no cabe deja el campo como estaba y avisa', () => {
    expect(capturarPlacas('ABC', 'ABC-123-4567')).toEqual({ valor: 'ABC', noCabe: true })
  })
  it('unas placas largas de antes se pueden ir borrando', () => {
    expect(capturarPlacas('ABCDE123456', 'ABCDE12345')).toEqual({ valor: 'ABCDE12345', noCabe: false })
    expect(capturarPlacas('ABCDE123456', 'ABCDE1234567').valor).toBe('ABCDE123456')
  })
})
