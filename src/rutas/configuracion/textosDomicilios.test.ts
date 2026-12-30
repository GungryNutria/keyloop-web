import { describe, expect, it } from 'vitest'
import type { components } from '../../api/tipos'
import { cambiosDeDomicilios, erroresAparte, motivosDe, muestraDeClaves, noCambiaNada, quienEntra, textoFuera } from './textosDomicilios'

type Resumen = components['schemas']['ResumenImportacionDto']
const error = (hoja: string, fila: number, columna: string) => ({ hoja, fila, columna, motivo: 'Motivo' })
const resumen = (x: object) => ({ errores: [], noNormalizadas: [], tags: [], ...x }) as unknown as Resumen

describe('quién entra y quién queda fuera', () => {
  it('cuenta personas por fila de Titulares, no por error, y sus TAGs aparte', () => {
    const q = quienEntra(resumen({
      tags: Array.from({ length: 9 }, () => ({})),
      porHoja: { Titulares: { nuevas: 3, actualizadas: 2, sinCambios: 1, conError: 2 }, Tags: { nuevas: 9, actualizadas: 0, sinCambios: 0, conError: 3 } },
      errores: [error('Titulares', 4, 'calle'), error('Titulares', 4, 'tipo'), error('Titulares', 5, 'calle'), error('Tags', 7, 'titular'), error('Tags', 8, 'titular'), error('Tags', 9, 'titular'), error('Vehiculos', 4, 'titular')],
    }))
    expect(q).toEqual({ entran: 6, fuera: 2, tagsEntran: 9, tagsFuera: 3 })
    expect(textoFuera(q)).toBe('2 personas y 3 TAGs')
  })
  it('sin `porHoja` no inventa cuántas entran', () => {
    expect(quienEntra(resumen({ errores: [error('Titulares', 4, 'calle')] }))).toEqual({ entran: null, fuera: 1, tagsEntran: 0, tagsFuera: 0 })
  })
  it('singular, solo TAGs y nada fuera', () => {
    expect(textoFuera({ fuera: 1, tagsFuera: 1 })).toBe('1 persona y 1 TAG')
    expect(textoFuera({ fuera: 0, tagsFuera: 2 })).toBe('2 TAGs')
    expect(textoFuera({ fuera: 0, tagsFuera: 0 })).toBe('')
  })
})

describe('errores y motivos', () => {
  const errores = [error('Titulares', 4, 'edificio'), error('Titulares', 4, 'tipo'), error('Titulares', 6, 'calle'), error('Tags', 4, 'titular')]
  const noNormalizadas = [{ fila: 4, direccion: 'Lucero', motivo: 'b' }]
  it('el domicilio que ya sale en su lista no se repite; los demás errores de esa fila sí se ven', () => {
    expect(erroresAparte(resumen({ errores, noNormalizadas, noCoinciden: 1 }))).toEqual([errores[1], errores[2], errores[3]])
  })
  it('con la API anterior no se quita ninguno', () => {
    expect(erroresAparte(resumen({ errores, noNormalizadas }))).toEqual(errores)
  })
  it('los motivos van del más repetido al menos', () => {
    expect(motivosDe([{ fila: 1, direccion: '', motivo: 'a' }, { fila: 2, direccion: '', motivo: 'b' }, { fila: 3, direccion: '', motivo: 'b' }])).toEqual([['b', 2], ['a', 1]])
  })
})

describe('un archivo que no cambia nada', () => {
  const conteos = { nuevas: 0, actualizadas: 0, sinCambios: 930, conError: 0, conAdvertencia: 0, conservados: 0 }
  const igual = { conteos, unidadesNuevas: [], titularesQueCambian: { total: 0, otraPersona: 0, lista: [] } }
  const celdas = { nuevas: 0, actualizadas: 0, aCero: 0, sinCambios: 5 }
  it('todo sin cambios, también con filas con error o con el mismo historial', () => {
    expect(noCambiaNada(resumen(igual))).toBe(true)
    expect(noCambiaNada(resumen({ ...igual, conteos: { ...conteos, conError: 3 } }))).toBe(true)
    expect(noCambiaNada(resumen({ ...igual, conteos: { ...conteos, sinCambios: 0 }, historial: celdas }))).toBe(true)
  })
  it.each([
    ['una fila nueva', { conteos: { ...conteos, nuevas: 1 } }],
    ['una actualizada', { conteos: { ...conteos, actualizadas: 1 } }],
    ['un mes del historial que pasa a cero', { historial: { ...celdas, aCero: 1 } }],
    ['nada válido: es otro caso', { conteos: { ...conteos, sinCambios: 0, conError: 4 } }],
  ])('no lo es con %s', (_, x) => expect(noCambiaNada(resumen({ ...igual, ...x }))).toBe(false))
})

it('por nivel, solo lo que cambia', () => {
  const nada = { coloniasNuevas: 0, callesNuevas: 0, callesActualizadas: 0, edificiosNuevos: 0, edificiosActualizados: 0, domiciliosNuevos: 0 }
  expect(cambiosDeDomicilios(nada)).toEqual([])
  expect(cambiosDeDomicilios({ ...nada, coloniasNuevas: 2, callesActualizadas: 1, domiciliosNuevos: 5177 })).toEqual(['2 colonias nuevas', '1 calle cambia', '5,177 departamentos o casas nuevos'])
})

it('miles de claves se resumen', () => {
  expect(muestraDeClaves(['A', 'B'])).toBe('A, B')
  expect(muestraDeClaves(Array.from({ length: 5177 }, (_, i) => `K${i}`))).toMatch(/^K0, .*, K19 y 5,157 más$/)
})
