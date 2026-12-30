// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { ErrorDeApi, errorDeRed } from '../../api/errores'
import { borrarAjenas, borrarAltaEnCurso, CADUCA_MS, claveDeAlta, tirarCaducadas } from '../../lib/altaEnCurso'
import { borrarDuda, deQuienEs, guardarDuda, leerDuda, sigueEnDuda, type Duda } from './duda'

// SCRUM-76: el envío del que no se supo (datos ficticios).
const clave = claveDeAlta('u1', 'p1')
const de = 'titular.maria'
const duda = (llave: string, total = 9000): Duda => ({ envio: { clave: llave, total, borrador: { titularId: 'maria', renglones: [], metodo: 'efectivo' } as unknown as Duda['envio']['borrador'] }, nombre: 'María Ejemplo', llegada: { casa: null } })
const llave = (c = clave, d: string | null = de, ahora?: number) => leerDuda(c, d, ahora)?.envio.clave ?? null
afterEach(() => sessionStorage.clear())

describe('la duda guardada', () => {
  it('es de ese usuario, en esa privada y de ese cobro', () => {
    guardarDuda(clave, de, duda('a'))
    expect(localStorage.length).toBe(0)
    expect(leerDuda(clave, de)).toEqual(duda('a'))
    expect(llave(claveDeAlta('u2', 'p1'))).toBeNull()
    expect(llave(claveDeAlta('u1', 'p2'))).toBeNull()
    expect(llave(clave, 'titular.otra')).toBeNull()
    expect(llave(clave, null)).toBeNull()
  })

  it('caduca a las 2 h y al arrancar se tira; un reintento no la cambia ni le alarga la vida', () => {
    guardarDuda(clave, de, duda('a'), 0)
    guardarDuda(clave, de, duda('a', 1), 1000)
    expect(leerDuda(clave, de, CADUCA_MS)).toEqual(duda('a'))
    expect(llave(clave, de, CADUCA_MS + 1)).toBeNull()
    tirarCaducadas(CADUCA_MS + 1)
    expect(sessionStorage.length).toBe(0)
  })

  it('un envío que contesta tarde no borra uno posterior', () => {
    guardarDuda(clave, de, duda('a'))
    borrarDuda(clave, de)
    guardarDuda(clave, de, duda('b'))
    borrarDuda(clave, de, 'a')
    expect(llave()).toBe('b')
    borrarDuda(clave, de, 'b')
    expect(sessionStorage.length).toBe(0)
  })

  it('se borra al cancelar, al salir de la sesión y al entrar otra persona', () => {
    for (const borrar of [() => borrarDuda(clave, de), () => borrarAltaEnCurso(), () => borrarAjenas(claveDeAlta('u2', 'p1'))]) {
      guardarDuda(clave, de, duda('a'))
      expect(sessionStorage.length).toBe(1)
      borrar()
      expect(sessionStorage.length).toBe(0)
    }
  })
})

it('de quién es: el titular, o la referencia del alta', () => {
  expect(deQuienEs('maria', 'r1')).toBe('titular.maria')
  expect(deQuienEs(undefined, 'r1')).toBe('alta.r1')
  expect(deQuienEs(undefined, undefined)).toBeNull()
})

it('un 429 no resuelve la duda, pero tampoco la crea', () => {
  const e = (estado: number) => new ErrorDeApi(estado, { codigo: 'X', mensaje: 'x' })
  expect([errorDeRed(), e(503)].map((x) => sigueEnDuda(x, false))).toEqual([true, true])
  expect([true, false].map((ya) => sigueEnDuda(e(429), ya))).toEqual([true, false])
  expect(sigueEnDuda(e(409), true)).toBe(false)
})
