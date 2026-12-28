// @vitest-environment jsdom
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useFacturacion } from './datos'

// ¿Hay facturación? Solo un 404, u otra forma de respuesta, dicen que no. Lo demás es no saber.
const CATALOGO = { regimenes: [{ clave: '612', nombre: 'Prueba', fisica: true, moral: false }], usos: [{ clave: 'G03', nombre: 'Prueba', regimenes: ['612'] }] }
let responde: () => Response = () => json(200, CATALOGO)
const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  return { ...m, api: m.crearCliente('http://localhost', (async () => responde()) as typeof fetch) }
})
afterEach(() => { cleanup(); onlineManager.setOnline(true) })
function usar() {
  const clientes = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return renderHook(() => useFacturacion(true), { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={clientes}>{children}</QueryClientProvider> }).result
}

describe('useFacturacion', () => {
  it.each([['un 404', () => json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'x' })], ['otra forma de respuesta', () => json(200, { regimenes: [] })]])('%s la apaga', async (_, r) => {
    responde = r
    const x = usar()
    await waitFor(() => expect(x.current.esperando).toBe(false))
    expect([x.current.catalogo, x.current.fallo]).toEqual([null, null])
  })
  it.each([['un 500', () => json(500, { codigo: 'ERROR_INTERNO', mensaje: 'x' })], ['un 403', () => json(403, { codigo: 'SIN_PERMISO', mensaje: 'x' })]])('%s es no saber', async (_, r) => {
    responde = r
    const x = usar()
    await waitFor(() => expect(x.current.fallo).not.toBeNull())
    expect([x.current.catalogo, x.current.esperando]).toEqual([null, false])
  })
  it('sin red también es no saber, y no se queda en pausa', async () => {
    onlineManager.setOnline(false)
    responde = () => { throw new TypeError('sin red') }
    const x = usar()
    await waitFor(() => expect(x.current.fallo).not.toBeNull())
    expect([x.current.catalogo, x.current.esperando]).toEqual([null, false])
    responde = () => json(200, CATALOGO)
    await act(async () => { expect(await x.current.reintentar()).toEqual(CATALOGO) })
    await waitFor(() => expect(x.current.fallo).toBeNull())
  })
})
