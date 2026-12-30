// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, createRoutesFromElements, Route, RouterProvider } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import { DatosSinGuardarProvider } from '../../componentes/DatosSinGuardar'
import { tema } from '../../tema/tema'
import { Cobro } from './Cobro'

const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })

// Privada sin tarifa: /tarifas/vigente y la propuesta de cobro responden 404 genérico.
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const falsa = (entrada: Request) => {
    const ruta = new URL(entrada.url).pathname
    if (ruta === '/api/v1/configuracion') return Promise.resolve(json(200, { metodosPago: { activos: ['efectivo'], porOmision: 'efectivo' } }))
    return Promise.resolve(json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró lo que buscas.' }))
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})

afterEach(cleanup)

it('Cobro sin tarifa vigente: la caja ve que faltan los precios, no un error genérico', async () => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ThemeProvider theme={tema}>
        <AvisosProvider>
          <DatosSinGuardarProvider>
            <RouterProvider router={createMemoryRouter(createRoutesFromElements(<><Route path="/titular/:id/cobro" element={<Cobro />} /></>), { initialEntries: ['/titular/maria/cobro'] })} />
          </DatosSinGuardarProvider>
        </AvisosProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  )
  expect(await screen.findByText('Falta configurar los precios de esta privada; pide al administrador que los capture.')).toBeTruthy()
  expect(screen.queryByText('No se encontró lo que buscas.')).toBeNull()
})
