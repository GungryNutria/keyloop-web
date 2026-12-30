// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { DatosSinGuardarProvider, useAntesDeSalir } from '../../componentes/DatosSinGuardar'
import { SalidaEnDuda } from './SalidaEnDuda'

afterEach(cleanup)

function montar() {
  const x = { onSalir: vi.fn(), onSeguir: vi.fn(), cerrar: vi.fn(), resolver: () => {}, salir: () => {} }
  function Pantalla() {
    const [activa, setActiva] = useState(true)
    const antesDeSalir = useAntesDeSalir()
    Object.assign(x, { resolver: () => setActiva(false), salir: () => antesDeSalir(x.cerrar) })
    return <SalidaEnDuda activa={activa} enviando nombre="María Ejemplo" pasa={() => false} onSalir={x.onSalir} onSeguir={x.onSeguir} />
  }
  const router = createMemoryRouter([{ path: '/cobro', element: <DatosSinGuardarProvider><Pantalla /></DatosSinGuardarProvider> }, { path: '/', element: <p>Caja</p> }], { initialEntries: ['/cobro'] })
  render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router} /></QueryClientProvider>)
  return { x, router }
}

it('si la API contesta con la pregunta abierta, se cierra, se queda y cuenta como «Seguir aquí»', async () => {
  const { x, router } = montar()
  await act(() => router.navigate('/'))
  expect(screen.getByRole('dialog')).toBeTruthy()
  act(() => x.resolver())
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(router.state.location.pathname).toBe('/cobro')
  expect(x.onSeguir).toHaveBeenCalledTimes(1)
  expect(x.onSalir).not.toHaveBeenCalled()
})

it('cerrar sesión: pregunta en duda; resuelta la duda, la pregunta se quita y la siguiente sale directo', async () => {
  const { x } = montar()
  act(() => x.salir())
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(x.cerrar).not.toHaveBeenCalled()
  act(() => x.resolver())
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  act(() => x.salir())
  expect(x.cerrar).toHaveBeenCalledTimes(1)
})
