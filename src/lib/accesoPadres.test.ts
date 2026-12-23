import { describe, expect, it } from 'vitest'
import { accesoAbierto, desdeCuando, esPadreDeFamilia, nombreDelCiclo, textoDeRelacion, textosAfecta, type AccesoPadres } from './accesoPadres'

const ZONA = 'America/Monterrey'
const base: AccesoPadres = { suspendido: false, cambiadoEn: null, cambiadoPor: null, cargaPendiente: false, afecta: null }

describe('acceso de padres (spec 028)', () => {
  it('encendido = Abierto = `suspendido: false`', () => {
    expect(accesoAbierto({ suspendido: false })).toBe(true)
    expect(accesoAbierto({ suspendido: true })).toBe(false)
  })

  it('padre: todo escolar que no sea personal, también sin el dato; los demás tipos nunca', () => {
    expect(esPadreDeFamilia({ tipo: 'escolar', puesto: 'padre de familia' })).toBe(true)
    expect(esPadreDeFamilia({ tipo: 'escolar', puesto: null })).toBe(true)
    expect(esPadreDeFamilia({ tipo: 'escolar', puesto: 'docente' })).toBe(false)
    expect(esPadreDeFamilia({ tipo: 'residente', puesto: null })).toBe(false)
  })

  it('la relación se lee «Padre de familia» o «Personal escolar»; vacía, null', () => {
    expect(textoDeRelacion('padre de familia')).toBe('Padre de familia')
    expect(textoDeRelacion('docente')).toBe('Personal escolar')
    expect(textoDeRelacion(null)).toBeNull()
  })

  it('desde cuándo y quién, en la hora de la privada', () => {
    expect(desdeCuando(base, ZONA)).toEqual({ estado: 'Abierto', quien: 'Nunca se ha suspendido.' })
    const cambiado = { ...base, cambiadoEn: '2026-12-21T15:10:00.000Z', cambiadoPor: { id: 'u', nombre: 'Rosa Garza' } }
    expect(desdeCuando({ ...cambiado, suspendido: true }, ZONA)).toEqual({ estado: 'Suspendido desde el 21 dic 2026, 09:10', quien: 'Lo suspendió Rosa Garza.' })
    expect(desdeCuando(cambiado, ZONA)).toEqual({ estado: 'Abierto desde el 21 dic 2026, 09:10', quien: 'Lo reabrió Rosa Garza.' })
    expect(desdeCuando({ ...cambiado, cambiadoPor: null }, ZONA).quien).toBeNull()
  })

  it('afecta: singulares y sin renglón cuando a nadie le falta el dato', () => {
    expect(textosAfecta({ titulares: 62, tags: 71, sinPuesto: 4 })).toEqual({ padres: '62 padres de familia', tags: '71 TAGs', sinDato: '4 no tienen el dato de padre o personal y cuentan como padres.' })
    expect(textosAfecta({ titulares: 1, tags: 1, sinPuesto: 0 })).toEqual({ padres: '1 padre de familia', tags: '1 TAG', sinDato: null })
    expect(textosAfecta({ titulares: 2, tags: 2, sinPuesto: 1 }).sinDato).toBe('1 no tiene el dato de padre o personal y cuenta como padre.')
  })

  it('nombre del ciclo derivado de los años', () => {
    expect(nombreDelCiclo('2026-08-31', '2027-07-09')).toBe('2026-2027')
    expect(nombreDelCiclo('2027-01-11', '2027-12-10')).toBe('2027')
  })
})
