// @vitest-environment jsdom
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { act, cleanup, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cabecerasDeSondeo, useSondeoDe } from './sondeo'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })

const CLAVE = ['x']
function montar({ falla = (): boolean => false, observadores = 1, retry = 0 } = {}) {
  const clientes = new QueryClient({ defaultOptions: { queries: { retry, retryDelay: 1, refetchOnWindowFocus: false } } })
  const pedidas: boolean[] = []
  const useConsulta = () => {
    const q = useQuery({
      queryKey: CLAVE,
      queryFn: async (contexto) => {
        pedidas.push('X-Sondeo' in cabecerasDeSondeo(contexto))
        await new Promise((r) => setTimeout(r, 10))
        if (falla()) throw new Error('sin red')
        return pedidas.length
      },
    })
    useSondeoDe(q, 1000)
    return q
  }
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={clientes}>{children}</QueryClientProvider>
  const { result } = renderHook(() => Array.from({ length: observadores }, useConsulta)[0]!, { wrapper })
  const pasan = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
  return { clientes, pedidas, result, pasan }
}

it('solo la vuelta del reloj lleva la cabecera; abrir, releer y reintentar, no', async () => {
  const { clientes, pedidas, result, pasan } = montar()
  await pasan(20)
  expect(pedidas).toEqual([false])
  await pasan(1010)
  expect(pedidas).toEqual([false, true])
  await act(async () => { void clientes.invalidateQueries({ queryKey: CLAVE }); await vi.advanceTimersByTimeAsync(20) })
  expect(pedidas).toEqual([false, true, false])
  await act(async () => { void result.current.refetch(); await vi.advanceTimersByTimeAsync(20) })
  expect(pedidas).toEqual([false, true, false, false])
  await pasan(1010)
  expect(pedidas.at(-1)).toBe(true)
})

it('una acción a medio sondeo pide otra vez, sin la cabecera', async () => {
  const { clientes, pedidas, pasan } = montar()
  await pasan(1015)
  expect(pedidas).toEqual([false, true])
  await act(async () => { void clientes.invalidateQueries({ queryKey: CLAVE }); await vi.advanceTimersByTimeAsync(20) })
  expect(pedidas).toEqual([false, true, false])
})

it('con dos pantallas leyendo lo mismo se pregunta una vez, y si falla se sigue preguntando', async () => {
  let caida = false
  const { pedidas, result, pasan } = montar({ observadores: 2, falla: () => caida, retry: 1 })
  await pasan(20)
  caida = true
  await pasan(1030)
  // El reintento del mismo sondeo también la lleva.
  expect(pedidas).toEqual([false, true, true])
  expect(result.current.data).toBe(1)
  caida = false
  await pasan(1030)
  expect(pedidas).toEqual([false, true, true, true])
  expect(result.current.isError).toBe(false)
})
