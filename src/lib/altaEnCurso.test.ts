// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BorradorAlta } from '../rutas/alta/datos'
import { actualizarAltaEnCurso, borrarAjenas, borrarAltaEnCurso, CADUCA_MS, claveDeAlta, guardarAltaEnCurso, guardarDelHistorial, hayAltaEnCurso, leerAltaEnCurso, leerAltaGuardada, leerDelHistorial, tirarCaducadas } from './altaEnCurso'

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

  it('al arrancar se tiran las caducadas y nada más', () => {
    guardarAltaEnCurso(clave, 'e1', borrador, 0)
    guardarAltaEnCurso(claveDeAlta('u1', 'p2'), 'e1', borrador, CADUCA_MS)
    sessionStorage.setItem('otra.cosa', 'x')
    tirarCaducadas(CADUCA_MS + 1)
    expect(Object.keys(sessionStorage).sort()).toEqual(['caja.altaEnCurso.u1.p2', 'otra.cosa'])
  })

  it('el cobro que se recarga lee lo guardado sin importar la entrada, si no caducó', () => {
    guardarAltaEnCurso(clave, 'e1', borrador, 0)
    expect(leerAltaGuardada(clave, CADUCA_MS)).toEqual(borrador)
    expect(leerAltaGuardada(clave, CADUCA_MS + 1)).toBeNull()
  })
})

describe('lo que lleva una navegación', () => {
  afterEach(() => { vi.restoreAllMocks(); borrarAltaEnCurso() })
  const mia = claveDeAlta('u1', 'norte')
  const dato = { nombre: 'Rosa Pendiente' }

  it('solo lo lee el mismo usuario en la misma privada, y con otra referencia no hay nada', () => {
    const ref = guardarDelHistorial(mia, dato)
    expect(leerDelHistorial(mia, ref)).toEqual(dato)
    expect(leerDelHistorial(claveDeAlta('u2', 'norte'), ref)).toBeNull()
    expect(leerDelHistorial(claveDeAlta('u1', 'sur'), ref)).toBeNull()
    expect(leerDelHistorial(mia, 'otra')).toBeNull()
    // Lo que traía el historial de antes: los datos en lugar de la referencia.
    expect(leerDelHistorial(mia, dato)).toBeNull()
  })
  it('salir y entrar otra persona lo borran', () => {
    const ref = guardarDelHistorial(mia, dato)
    borrarAjenas(mia)
    expect(leerDelHistorial(mia, ref)).toEqual(dato)
    borrarAjenas(claveDeAlta('u2', 'norte'))
    expect(leerDelHistorial(mia, ref)).toBeNull()
    const otra = guardarDelHistorial(mia, dato)
    borrarAltaEnCurso()
    expect(leerDelHistorial(mia, otra)).toBeNull()
  })
  it('al arrancar, lo caducado se tira', () => {
    const ref = guardarDelHistorial(mia, dato)
    tirarCaducadas()
    expect(leerDelHistorial(mia, ref)).toEqual(dato)
    tirarCaducadas(Date.now() + CADUCA_MS + 1)
    expect(leerDelHistorial(mia, ref)).toBeNull()
  })
  it('sin almacenamiento se guarda en memoria, y salir también lo borra', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('bloqueado') })
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('bloqueado') })
    const ref = guardarDelHistorial(mia, dato)
    expect(leerDelHistorial(mia, ref)).toEqual(dato)
    borrarAltaEnCurso()
    expect(leerDelHistorial(mia, ref)).toBeNull()
  })
})
