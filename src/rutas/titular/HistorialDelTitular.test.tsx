// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { tema } from '../../tema/tema'
import { HistorialDelTitular } from './HistorialDelTitular'

// Seguimiento de la 016 (B-1): con ?pagina= fuera de rango, mientras llega la última página la respuesta conservada
// (placeholderData, UX-D9) es la vacía del rango inválido y no se pinta. Datos ficticios.

const estado = vi.hoisted(() => ({ peticiones: [] as string[] }))
const json = (cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: 200, headers: { 'Content-Type': 'application/json' } })

vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const falsa = (entrada: Request) => {
    const url = new URL(entrada.url)
    estado.peticiones.push(url.search)
    // La página 99 no existe (30 movimientos): vacía. La 2 no llega nunca, para mirar el estado intermedio.
    if (url.searchParams.get('pagina') === '99') return Promise.resolve(json({ items: [], cantidad: 30, primerRegistro: null }))
    return new Promise<Response>(() => {})
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})

afterEach(cleanup)

function Ubicacion() {
  return <output data-testid="url">{useLocation().search}</output>
}

it('?pagina=99 va a la 2 y, mientras llega, no pinta la lista vacía conservada ni el conteo', async () => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ThemeProvider theme={tema}>
        <MemoryRouter initialEntries={['/titular/maria?vista=historial&pagina=99']}>
          <HistorialDelTitular id="maria" zona="America/Monterrey" />
          <Ubicacion />
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  )
  await waitFor(() => expect(estado.peticiones.some((q) => q.includes('pagina=2&'))).toBe(true))
  expect(screen.getByTestId('url').textContent).toBe('?vista=historial&pagina=2')
  expect(screen.queryByRole('list', { name: 'Movimientos del titular' })).toBeNull()
  expect(screen.queryByText(/de 30 movimientos/)).toBeNull()
})
