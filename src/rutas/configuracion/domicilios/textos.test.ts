import { describe, expect, it } from 'vitest'
import { comoSeLlama, cualSobra, dentroQueda, lados, loDeAdentro, losDos, queHacer, quienOcupa, quienVive, yaSeMovio, type Repetido, type Vista } from './textos'

const lado = (x: Partial<Repetido['origen']> = {}): Repetido['origen'] => ({ unidadId: 'a', interior: '103', domicilio: 'Torre 4, Farol', residentes: 0, ocupada: false, ...x }) as Repetido['origen']
const repetido = (origen = {}, destino = {}, mas = {}) => ({ origen: lado(origen), destino: lado({ domicilio: 'Torre 12, Cometa', ...destino }), clave: 'COMETA-12-103', mismoDomicilio: true, ...mas }) as Repetido
const vive = { residentes: 1, ocupada: true }

describe('textos de Domicilios', () => {
  it('dice lo que tiene adentro y quién lo ocupa', () => {
    expect(loDeAdentro({ calles: 2, edificios: 3, domicilios: 29 }, 'departamento')).toBe('2 calles, 3 edificios y 29 departamentos vacíos')
    expect(loDeAdentro({ calles: 0, edificios: 0, domicilios: 1 }, 'casa')).toBe('1 casa vacía')
    expect(loDeAdentro({ calles: 0, edificios: 0, domicilios: 0 }, 'casa')).toBe('')
    expect(quienOcupa({ residentes: 2, tags: 5, altasEnEspera: 1 })).toBe('2 residentes')
    expect(quienOcupa({ residentes: 0, tags: 1, altasEnEspera: 2 })).toBe('1 TAG sin cancelar y 2 altas o pre-registro en espera')
  })

  it('nombra cada lado de un repetido sin confundirlos', () => {
    expect(comoSeLlama(lado())).toBe('Departamento 103')
    expect(comoSeLlama(lado({ interior: 'casa 12', domicilio: 'Farol' }))).toBe('Casa 12')
    expect(comoSeLlama(lado({ interior: '12', domicilio: 'Farol' }))).toBe('Casa 12')
    expect(lados(repetido())).toEqual({ origen: 'el de Torre 4', destino: 'el de Torre 12' })
    expect(lados(repetido({}, { domicilio: 'Torre 4, Cometa' }))).toEqual({ origen: 'el de Torre 4, Farol', destino: 'el de Torre 4, Cometa' })
    expect(lados(repetido({}, { domicilio: 'Torre 4, Farol' }))).toEqual({ origen: 'el que se mueve', destino: 'el que ya está' })
  })

  it('solo ofrece dar de baja el vacío, y nunca si no son el mismo', () => {
    expect(cualSobra(repetido(vive))).toBe('destino')
    expect(cualSobra(repetido({}, vive))).toBe('origen')
    expect(cualSobra(repetido())).toBe('origen')
    expect(cualSobra(repetido(vive, vive))).toBeNull()
    expect(cualSobra(repetido({}, {}, { mismoDomicilio: false }))).toBeNull()
    // Sin residentes pero con un TAG: no está vacío.
    expect(cualSobra(repetido({ ocupada: true }, vive))).toBeNull()
    expect(quienVive(lado({ ocupada: true }))).toContain('sin residentes')
    expect(queHacer(repetido({ ocupada: true }, vive))).toContain('Cancélalo')
    expect(queHacer(repetido(vive, vive))).toContain('Viven en los dos')
    expect(queHacer(repetido(vive))).toBe('Da de baja el vacío. El residente se queda con su 103.')
  })

  it('cuenta lo que se movió', () => {
    expect(yaSeMovio(203, 'Farol', null)).toBe('Se movieron 203 domicilios. Farol se dio de baja.')
    expect(yaSeMovio(1, null, 'Molino')).toBe('Se movió 1 domicilio a Molino.')
    const v = (origen: string, destino: string) => ({ movimientos: [{ origen: { nivel: origen }, destino: { nivel: destino } }] }) as Vista
    expect(losDos(v('edificio', 'edificio'))).toBe('los dos edificios')
    expect(losDos(v('calle', 'colonia'))).toBe('los dos lados')
    expect(dentroQueda([{ nombre: 'Torre 1', queda: true }, { nombre: 'Torre 2', queda: true }] as Vista['dentroDistinto'])).toEqual(['«Dentro del fraccionamiento»: Torre 1 y Torre 2 quedan como en el destino: Sí.'])
  })
})
