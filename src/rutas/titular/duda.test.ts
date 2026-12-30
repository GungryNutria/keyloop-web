// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { ErrorDeApi, errorDeRed } from '../../api/errores'
import { borrarAjenas, borrarAltaEnCurso, CADUCA_MS, claveDeAlta, tirarCaducadas } from '../../lib/altaEnCurso'
import { borrarDudas, deQuienEs, guardarDuda, leerDudas, quitarDuda, sigueEnDuda, type Duda } from './duda'

// SCRUM-76: el envío del que no se supo (datos ficticios).
const clave = claveDeAlta('u1', 'p1')
const de = 'titular.maria'
const duda = (llave: string, total = 9000): Omit<Duda, 'desde'> => ({ envio: { clave: llave, total, borrador: { titularId: 'maria', renglones: [], metodo: 'efectivo' } as unknown as Duda['envio']['borrador'] }, nombre: 'María Ejemplo', llegada: { casa: null } })
const llaves = (c = clave, d: string | null = de, ahora?: number) => leerDudas(c, d, ahora).map((x) => x.envio.clave)
afterEach(() => sessionStorage.clear())

describe('la duda guardada', () => {
  it('es de ese usuario, en esa privada y de ese cobro', () => {
    guardarDuda(clave, de, duda('a'))
    expect(localStorage.length).toBe(0)
    expect(leerDudas(clave, de)[0]).toMatchObject(duda('a'))
    expect(llaves(claveDeAlta('u2', 'p1'))).toEqual([])
    expect(llaves(claveDeAlta('u1', 'p2'))).toEqual([])
    expect(llaves(clave, 'titular.otra')).toEqual([])
    expect(llaves(clave, null)).toEqual([])
  })

  it('un reintento no la cambia ni le alarga la vida', () => {
    guardarDuda(clave, de, duda('a'), 0)
    guardarDuda(clave, de, duda('a', 1), 1000)
    expect(leerDudas(clave, de, 1000)).toEqual([{ ...duda('a'), desde: 0 }])
  })

  it('caduca a las 2 h aunque después se guarde otra, y al arrancar se tira', () => {
    guardarDuda(clave, de, duda('a'), 0)
    guardarDuda(clave, de, duda('b'), 1000)
    expect(llaves(clave, de, CADUCA_MS)).toEqual(['a', 'b'])
    expect(llaves(clave, de, CADUCA_MS + 1)).toEqual(['b'])
    expect(llaves(clave, de, CADUCA_MS + 1001)).toEqual([])
    tirarCaducadas(CADUCA_MS + 1001)
    expect(sessionStorage.length).toBe(0)
  })

  it('la API contestó: se quita solo ese envío; guardado, también los de antes, no uno posterior', () => {
    for (const x of ['a', 'b', 'c']) guardarDuda(clave, de, duda(x))
    borrarDudas(clave, de, 'otro')
    expect(llaves()).toEqual(['a', 'b', 'c'])
    borrarDudas(clave, de, 'b')
    expect(llaves()).toEqual(['c'])
    quitarDuda(clave, de, 'c')
    expect(sessionStorage.length).toBe(0)
  })

  it('se borra al cancelar, al salir de la sesión y al entrar otra persona', () => {
    for (const borrar of [() => borrarDudas(clave, de), () => borrarAltaEnCurso(), () => borrarAjenas(claveDeAlta('u2', 'p1'))]) {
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
