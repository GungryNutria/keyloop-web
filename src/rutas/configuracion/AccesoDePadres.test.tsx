// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { tema } from '../../tema/tema'
import { AccesoDePadres } from './AccesoDePadres'

// Spec 028: el interruptor es el ACCESO. Encendido = «Abierto» = `suspendido: false`. API simulada, datos ficticios.
const estado = vi.hoisted(() => ({ suspendido: false, falla: false, puestos: [] as unknown[] }))

vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { 'Content-Type': 'application/json' } })
  const falsa = async (entrada: Request) => {
    if (entrada.method === 'PUT') {
      const b = (await entrada.json()) as { suspendido: boolean }
      estado.puestos.push(b)
      if (estado.falla) return json({ codigo: 'ERROR_INTERNO', mensaje: 'No se pudo guardar.' }, 500)
      estado.suspendido = b.suspendido
    }
    return json({ suspendido: estado.suspendido, cambiadoEn: null, cambiadoPor: null, cargaPendiente: false, afecta: { titulares: 2, tags: 3, sinPuesto: 0 } })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})

beforeEach(() => { estado.suspendido = false; estado.falla = false; estado.puestos = [] })
afterEach(cleanup)

const montar = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <ThemeProvider theme={tema}><MemoryRouter><AccesoDePadres zona="America/Monterrey" /></MemoryRouter></ThemeProvider>
  </QueryClientProvider>,
)
const interruptor = () => screen.findByRole<HTMLInputElement>('switch', { name: 'Acceso de padres de familia', hidden: true })

it('`suspendido: false` se ve encendido y «Abierto»; apagarlo manda `suspendido: true` solo al confirmar', async () => {
  montar()
  const sw = await interruptor()
  expect(sw.checked).toBe(true)
  expect(screen.getByText('Abierto', { selector: 'label *' })).toBeTruthy()

  await userEvent.click(sw)
  expect(sw.checked).toBe(true)
  expect(estado.puestos).toEqual([])
  await waitFor(() => expect(document.activeElement?.textContent).toBe('Cancelar'))

  await userEvent.click(screen.getByRole('button', { name: 'Solo suspender' }))
  await waitFor(() => expect(estado.puestos).toEqual([{ suspendido: true }]))
  await waitFor(async () => expect((await interruptor()).checked).toBe(false))
  expect(screen.getByText('Suspendido', { selector: 'label *' })).toBeTruthy()
}, 20_000)

it('`suspendido: true` se ve apagado; reabrir manda `suspendido: false`', async () => {
  estado.suspendido = true
  montar()
  const sw = await interruptor()
  expect(sw.checked).toBe(false)
  await userEvent.click(sw)
  await userEvent.click(screen.getByRole('button', { name: 'Solo reabrir' }))
  await waitFor(() => expect(estado.puestos).toEqual([{ suspendido: false }]))
  await waitFor(async () => expect((await interruptor()).checked).toBe(true))
}, 20_000)

it('si falla, el error sale en el diálogo y el interruptor no se mueve', async () => {
  estado.falla = true
  montar()
  await userEvent.click(await interruptor())
  await userEvent.click(screen.getByRole('button', { name: 'Solo suspender' }))
  expect((await screen.findByRole('alert')).textContent).toBe('No se pudo guardar.')
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect((await interruptor()).checked).toBe(true)
}, 20_000)
