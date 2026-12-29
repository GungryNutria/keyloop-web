// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import type { BorradorAlta } from '../rutas/alta/datos'
import { actualizarAltaEnCurso, borrarAltaEnCurso, CADUCA_MS, claveDeAlta, guardarAltaEnCurso, hayAltaEnCurso, leerAltaEnCurso } from './altaEnCurso'

// El alta en curso guardada mientras se cobra (datos ficticios).
const borrador: BorradorAlta = { tipo: 'residente', d: { nombre: 'Rosa Ejemplo' }, unidad: null, vehiculos: [{ marcaModelo: 'Sedán', placas: 'ABC1234' }], tags: [{ numero: '10000881', vehiculo: '0' }], fiscales: null }
const clave = claveDeAlta('u1', 'p1')
afterEach(() => sessionStorage.clear())

describe('altaEnCurso', () => {
  it('va a sessionStorage, por usuario y privada, y regresa para la misma entrada del historial', () => {
    guardarAltaEnCurso(clave, 'e1', borrador, 1000)
    expect(localStorage.length).toBe(0)
    expect(Object.keys(sessionStorage)).toEqual(['caja.altaEnCurso.u1.p1'])
    expect(leerAltaEnCurso(claveDeAlta('u1', 'p2'), 'e1', 1000)).toBeNull()
    expect(leerAltaEnCurso(clave, 'e1', 1000)).toEqual(borrador)
  })

  it('otra entrada (un alta nueva) no la hereda y la tira', () => {
    guardarAltaEnCurso(clave, 'e1', borrador, 1000)
    expect(leerAltaEnCurso(clave, 'e2', 1000)).toBeNull()
    expect(hayAltaEnCurso(clave, 1000)).toBe(false)
  })

  it('caduca a las 2 h', () => {
    guardarAltaEnCurso(clave, 'e1', borrador, 0)
    expect(hayAltaEnCurso(clave, CADUCA_MS)).toBe(true)
    expect(hayAltaEnCurso(clave, CADUCA_MS + 1)).toBe(false)
    expect(leerAltaEnCurso(clave, 'e1', CADUCA_MS + 1)).toBeNull()
    expect(sessionStorage.length).toBe(0)
  })

  it('la facturación capturada en el cobro también regresa', () => {
    guardarAltaEnCurso(clave, 'e1', borrador, 1000)
    const fiscales = { rfc: 'XAXX010101000' } as NonNullable<BorradorAlta['fiscales']>
    actualizarAltaEnCurso<BorradorAlta>(clave, { fiscales })
    expect(leerAltaEnCurso<BorradorAlta>(clave, 'e1', 1000)?.fiscales).toEqual(fiscales)
  })

  it('borrar con clave tira solo esa; sin clave, todas (cerrar sesión o cambiar de privada) y nada más', () => {
    guardarAltaEnCurso(clave, 'e1', borrador)
    guardarAltaEnCurso(claveDeAlta('u1', 'p2'), 'e1', borrador)
    sessionStorage.setItem('otra.cosa', 'x')
    borrarAltaEnCurso(clave)
    expect(Object.keys(sessionStorage).sort()).toEqual(['caja.altaEnCurso.u1.p2', 'otra.cosa'])
    borrarAltaEnCurso()
    expect(Object.keys(sessionStorage)).toEqual(['otra.cosa'])
  })
})
