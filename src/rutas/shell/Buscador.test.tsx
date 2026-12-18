// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createRef } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { tema } from '../../tema/tema'
import { Buscador } from './Buscador'

// Spec 017 (UX-W2-4, P-A): el filtro de estado viaja a la API como `estado` (filtro del servidor, antes del tope de 10).
// Lo pidió el tester de W-2: hasta ahora esta mutación solo la detectaba el e2e. API simulada, datos ficticios.

const busquedas = vi.hoisted(() => [] as URLSearchParams[])

vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const falsa = (entrada: Request) => {
    const url = new URL(entrada.url)
    if (url.pathname === '/api/v1/busqueda') busquedas.push(url.searchParams)
    return Promise.resolve(new Response(JSON.stringify({ resultados: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})

afterEach(() => {
  cleanup()
  busquedas.length = 0
})

it('ofrece Todos, Moroso y Suspendido (spec 019); cada uno manda su `estado` con la misma consulta y Todos no lo manda', async () => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ThemeProvider theme={tema}>
        <MemoryRouter><Buscador campo={createRef<HTMLInputElement>()} /></MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  )
  const campo = screen.getByRole('combobox', { name: 'Buscar' })
  fireEvent.focus(campo)
  fireEvent.change(campo, { target: { value: 'robles' } })
  await waitFor(() => expect(busquedas).toHaveLength(1))
  expect(busquedas[0]!.get('q')).toBe('robles')
  expect(busquedas[0]!.has('estado')).toBe(false)

  const filtro = screen.getByRole('group', { name: 'Filtrar por estado' })
  expect([...filtro.querySelectorAll('[role="button"], button')].map((b) => b.textContent)).toEqual(['Todos', 'Moroso', 'Suspendido'])

  fireEvent.click(screen.getByRole('button', { name: 'Moroso' }))
  await waitFor(() => expect(busquedas).toHaveLength(2))
  expect(busquedas[1]!.get('q')).toBe('robles')
  expect(busquedas[1]!.get('estado')).toBe('moroso')
  expect(screen.getByRole('button', { name: 'Moroso' }).getAttribute('aria-pressed')).toBe('true')

  fireEvent.click(screen.getByRole('button', { name: 'Suspendido' }))
  await waitFor(() => expect(busquedas).toHaveLength(3))
  expect(busquedas[2]!.get('q')).toBe('robles')
  expect(busquedas[2]!.get('estado')).toBe('suspendido')

  // "Todos" vuelve a la consulta sin filtro, que ya está en caché: no hace falta otra petición, y ninguna lleva `estado` vacío.
  fireEvent.click(screen.getByRole('button', { name: 'Todos' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Todos' }).getAttribute('aria-pressed')).toBe('true'))
  expect(busquedas.every((b) => b.get('estado') !== '')).toBe(true)
  // Monta MUI y espera 2 consultas con su debounce: con la suite completa en paralelo pasa de los 5 s (review de W-3, N3; como Precios).
}, 20_000)
