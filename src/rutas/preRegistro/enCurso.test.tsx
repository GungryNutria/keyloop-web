// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'
import { claveDeAlta } from '../../lib/altaEnCurso'
import type { BorradorAlta } from '../alta/datos'
import { dejarEnCurso, referenciaDe, useAltaRetomada } from './enCurso'

const CLAVE = claveDeAlta('u1', 'p1')
const borrador = { tipo: 'residente', d: { nombre: 'María Ejemplo' }, unidad: null, vehiculos: [], tags: [], altaId: 'pre-1', preRegistro: { id: 'pre-1', venceEn: '2026-12-31T17:40:00.000Z' } } as BorradorAlta
const cobro = { nombre: 'María Ejemplo', tags: [{ numero: '10000881' }] }
const leer = (clave: string, state: unknown) => renderHook(() => useAltaRetomada(clave, state))
beforeEach(() => sessionStorage.clear())

it('al historial va solo una referencia, sin datos ni el id', () => {
  const estado = dejarEnCurso(CLAVE, borrador, cobro)
  expect(Object.keys(estado)).toEqual(['retomada'])
  expect(estado.retomada).toMatch(/^[0-9a-f-]{36}$/)
})
it('el cobro lee lo guardado, siempre el mismo objeto', () => {
  const { result, rerender } = leer(CLAVE, dejarEnCurso(CLAVE, borrador, cobro))
  const { alta } = result.current
  expect(alta).toEqual({ ...cobro, borrador })
  sessionStorage.clear()
  rerender()
  expect(result.current.alta).toBe(alta)
})
it('sin nada que cobrar regresa al alta; con otra referencia u otra persona, a Caja', () => {
  const estado = dejarEnCurso(CLAVE, borrador)
  expect(leer(CLAVE, estado).result.current).toEqual({ volverA: { a: '/alta', state: estado } })
  expect(leer(claveDeAlta('u2', 'p1'), estado).result.current).toEqual({ volverA: { a: '/' } })
  expect(leer(CLAVE, { retomada: 'otra' }).result.current).toEqual({ volverA: { a: '/' } })
})
it('un estado de otra cosa no es una referencia', () => {
  for (const x of [null, undefined, {}, { retomada: '' }, { retomada: 3 }, { restaurar: borrador }]) expect(referenciaDe(x)).toBeNull()
})
