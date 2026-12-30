// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { borrarConteo, borrarConteos, claveDeConteo, guardarConteo, leerConteo } from './conteoEnCurso'

const HOY = '2026-12-29'
const mia = claveDeConteo('u1', 'norte', HOY)
const deOtro = claveDeConteo('u2', 'norte', HOY)
const deOtraPrivada = claveDeConteo('u1', 'sur', HOY)
const quedan = () => [mia, deOtro, deOtraPrivada].filter((k) => sessionStorage.getItem(k) !== null)

afterEach(() => sessionStorage.clear())

describe('conteo en curso (spec 053)', () => {
  const sembrar = () => { for (const k of [mia, deOtro, deOtraPrivada]) guardarConteo(k, HOY, { piezas: 1 }) }

  it('es por usuario, privada y día, y al día siguiente ya no vale', () => {
    guardarConteo(mia, HOY, { piezas: 3 })
    expect(leerConteo(mia, HOY)).toEqual({ piezas: 3 })
    expect(leerConteo(deOtro, HOY)).toBeNull()
    expect(leerConteo(deOtraPrivada, HOY)).toBeNull()
    expect(leerConteo(claveDeConteo('u1', 'norte', '2026-12-28'), HOY)).toBeNull()
    expect(leerConteo(mia, '2026-12-30')).toBeNull()
  })
  it('al cerrar se borra solo ese', () => {
    sembrar()
    borrarConteo(mia)
    expect(quedan()).toEqual([deOtro, deOtraPrivada])
  })
  it('al entrar quedan los de quien entra; al elegir privada, los de esa; al cerrar sesión, ninguno', () => {
    sembrar()
    borrarConteos({ usuarioId: 'u1' })
    expect(quedan()).toEqual([mia, deOtraPrivada])
    borrarConteos({ privadaId: 'norte' })
    expect(quedan()).toEqual([mia])
    borrarConteos()
    expect(quedan()).toEqual([])
  })
  it('los de otro día se tiran, y lo demás guardado en la pestaña no se toca', () => {
    sessionStorage.setItem('caja.altaEnCurso.u1.norte', 'x')
    guardarConteo(mia, HOY, {})
    borrarConteos({ hoy: HOY })
    expect(quedan()).toEqual([mia])
    borrarConteos({ hoy: '2026-12-30' })
    expect(quedan()).toEqual([])
    expect(sessionStorage.getItem('caja.altaEnCurso.u1.norte')).toBe('x')
  })
  it('algo ilegible no truena', () => {
    sessionStorage.setItem(mia, '{')
    expect(leerConteo(mia, HOY)).toBeNull()
  })
})
