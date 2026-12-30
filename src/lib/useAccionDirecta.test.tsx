// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { errorDeRed } from '../api/errores'
import { DE_SONDEO, type Cabeceras } from '../api/sondeo'
import { useAccionDirecta } from './accionDirecta'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })

it('en duda, lo que relee sola lleva `X-Sondeo`; lo que relee por la persona, no (SCRUM-73)', async () => {
  const clientes = new QueryClient()
  const pedidas: (Cabeceras | undefined)[] = []
  const alTerminar = vi.fn()
  let hecha = false
  const { result } = renderHook(() => useAccionDirecta<null, string>({
    enviar: () => Promise.reject(errorDeRed()), yaHecha: [], alTerminar,
    releer: async (cabeceras) => { pedidas.push(cabeceras); return hecha ? 'hecha' : null },
  }), { wrapper: ({ children }) => <QueryClientProvider client={clientes}>{children}</QueryClientProvider> })
  const pasan = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
  act(() => result.current.enviar(null))
  await pasan(50)
  expect(result.current.enDuda).toBe(true)
  expect(pedidas).toEqual([undefined])
  await pasan(5_000)
  act(() => { window.dispatchEvent(new Event('online')) })
  await pasan(0)
  expect(pedidas).toEqual([undefined, DE_SONDEO, DE_SONDEO])
  hecha = true
  await pasan(5_000)
  expect(alTerminar).toHaveBeenCalledExactlyOnceWith('hecha')
})
