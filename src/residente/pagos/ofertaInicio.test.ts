// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useOfertaDeInicio } from './ofertaInicio'

// Mutante M4 del tester (re-test de #80): la compuerta de la consulta `a-pagar` de Inicio. Sin pago en línea en la privada no se pide.

const useAPagar = vi.hoisted(() => vi.fn())
vi.mock('../api', () => ({ useAPagar }))

const conMonto = { data: { totalCentavos: 120000, pagoEnCurso: null, renglones: [], division: [] }, isPending: false }

describe('useOfertaDeInicio: compuerta de GET /residente/pagos/a-pagar', () => {
  beforeEach(() => {
    useAPagar.mockReset()
    useAPagar.mockReturnValue(conMonto)
  })

  it('sin pagosEnLinea no habilita la consulta ni ofrece el botón', () => {
    const { result } = renderHook(() => useOfertaDeInicio({ data: { privada: { pagosEnLinea: false } }, isPending: false }))
    expect(useAPagar).toHaveBeenCalledWith(false)
    expect(useAPagar).not.toHaveBeenCalledWith(true)
    expect(result.current).toBeNull()
  })

  it('mientras Inicio carga tampoco la pide (todavía no se sabe)', () => {
    renderHook(() => useOfertaDeInicio({ isPending: true }))
    expect(useAPagar).toHaveBeenCalledWith(false)
  })

  it('con pagosEnLinea la pide y ofrece el botón (sin monto desde la 025, D-1)', () => {
    const { result } = renderHook(() => useOfertaDeInicio({ data: { privada: { pagosEnLinea: true } }, isPending: false }))
    expect(useAPagar).toHaveBeenCalledWith(true)
    expect(result.current).toEqual({ tipo: 'boton', anualidad: false })
  })
})
