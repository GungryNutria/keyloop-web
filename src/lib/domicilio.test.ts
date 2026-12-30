import { describe, expect, it } from 'vitest'
import { buscar, enPalabras, identidad, yaEsta } from './domicilio'

const de = (...nombres: string[]) => nombres.map((nombre) => ({ nombre }))
const TORRES = de(...Array.from({ length: 30 }, (_, i) => `Torre ${i + 1}`))
const nombres = (x: { nombre: string }[]) => x.map((o) => o.nombre)

describe('buscar', () => {
  it('sin texto, todas en orden natural', () => expect(nombres(buscar('edificio', de('Torre 10', 'Torre 2', 'Torre 1'), ''))).toEqual(['Torre 1', 'Torre 2', 'Torre 10']))
  it('con una letra solo busca al inicio: «1» no trae el 21', () => expect(nombres(buscar('edificio', TORRES, '1')).slice(0, 3)).toEqual(['Torre 1', 'Torre 10', 'Torre 11']))
  it('«1» no incluye 21 ni 31', () => expect(nombres(buscar('edificio', TORRES, '1'))).not.toContain('Torre 21'))
  it('con dos, también en medio, y al final', () => expect(nombres(buscar('calle', de('El Lucero', 'Lucero', 'Lucerito'), 'luce'))).toEqual(['Lucerito', 'Lucero', 'El Lucero']))
  it.each(['torre 4', 'TORRE 4', 'edificio 4', '4', 'Tórre 4'])('«%s» trae primero la Torre 4', (t) => expect(nombres(buscar('edificio', TORRES, t))[0]).toBe('Torre 4'))
  it.each(['t', 'torre'])('a medio escribir «%s» no se queda sin nada', (t) => expect(buscar('edificio', TORRES, t)).toHaveLength(30))
  it('el departamento sin prefijo ni ceros', () => expect(nombres(buscar('interior', de('204', '1204', '001'), 'depto 204'))).toEqual(['204', '1204']))
  it('lo que no está, no aparece', () => expect(buscar('edificio', TORRES, 'Torre 31')).toEqual([]))
})

describe('yaEsta', () => {
  it.each([['edificio', 'Torre 3', 'Edificio 3'], ['calle', 'Calle Dos', 'dos'], ['calle', 'Cometa', ' COMETA '], ['interior', '204', 'Depto 0204'], ['colonia', 'Prado Azul', 'Colonia Prado Azul']] as const)('%s: «%s» es «%s»', (nivel, existe, escrito) => {
    expect(yaEsta(nivel, de(existe), escrito).igual?.nombre).toBe(existe)
  })
  it.each([['Cometa', 'Cometas'], ['Lucero', 'Lucera'], ['Prol. Gavia', 'Prolongación Gavia'], ['Gavia', 'Gavia Norte']])('«%s» se parece a «%s»', (existe, escrito) => {
    expect(yaEsta('calle', de(existe), escrito)).toEqual({ igual: null, parecidos: [{ nombre: existe }] })
  })
  it.each([['edificio', 'Torre 3', 'Torre 4'], ['edificio', 'Torre A', 'Torre B'], ['interior', '204', '205'], ['interior', '4A', '4B'], ['calle', 'Lucero', 'Veleta']] as const)('%s: «%s» no se parece a «%s»', (nivel, existe, escrito) => {
    expect(yaEsta(nivel, de(existe), escrito)).toEqual({ igual: null, parecidos: [] })
  })
  it('a lo más tres, el más cercano primero', () => expect(nombres(yaEsta('calle', de('Cometa Sur', 'Cometa Norte', 'Cometa Azul', 'Cometa'), 'Cometas').parecidos)[0]).toBe('Cometa'))
  it('vacío no existe', () => expect(yaEsta('calle', de('Calle'), '  ')).toEqual({ igual: null, parecidos: [] }))
})

it('la identidad de interior y edificio es la de la API', () => {
  expect([identidad('interior', 'Casa 012'), identidad('interior', '#7'), identidad('edificio', 'Edif. B')]).toEqual(['12', '7', 'b'])
})

describe('enPalabras', () => {
  it.each([
    [{ colonia: 'Prado Azul', calle: 'Lucero', edificio: 'Torre 4', interior: '204' }, 'Torre 4, depto 204', 'Calle Lucero, Prado Azul'],
    [{ calle: 'Calle Dos', edificio: null, interior: '12' }, 'Casa 12', 'Calle Dos'],
    [{ colonia: null, calle: 'Prol. Gavia', edificio: 'B', interior: 'Depto 3' }, 'Edificio B, depto 3', 'Prol. Gavia'],
    [{ calle: 'Dos', edificio: null, interior: 'casa 12' }, 'Casa 12', 'Calle Dos'],
  ])('%o', (d, casa, donde) => expect(enPalabras(d)).toEqual({ casa, donde }))
})
