// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import type { SesionVista } from '../sesion/sesion'
import { tema } from '../tema/tema'
import { Tickets } from './Tickets'

// La lista de tickets: el método, si pidió factura (spec 044) y las entregas en $0.00 (spec 042). API simulada y datos ficticios.
const fila = (folio: number, x: object) => ({ id: `t${folio}`, folio, estado: 'vigente', fecha: '2026-12-27T17:20:00.000Z', titular: `Persona ${folio}`, cajeroId: 'u1', cajeroNombre: 'caja.norte', autor: 'usuario', metodo: 'efectivo', totalCentavos: 9000, entroCentavos: 9000, privada: { id: 'p1', nombre: 'Demo Norte' }, ...x })
const ITEMS = [fila(125, { requiereFactura: true, totalCentavos: 10440, entroCentavos: 10440 }), fila(124, { requiereFactura: false }), fila(123, { requiereFactura: false, totalCentavos: 0, entroCentavos: 0 }), fila(122, { metodo: 'transferencia' })]
vi.mock('../api/cliente', async (original) => {
  const m = await original<typeof import('../api/cliente')>()
  const falsa = async () => new Response(JSON.stringify({ items: ITEMS, cantidad: 4, pagina: 1, tamano: 50, totalCentavos: 28440, totalesPorPrivada: null }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})
afterEach(cleanup)

it('dice «con factura» solo en los que la pidieron', async () => {
  const sesion = { usuario: { id: 'u', nombre: 'Demo', rol: 'supervisor' }, privadas: [], privadaActiva: { id: 'p1', nombre: 'Demo Norte' } } as unknown as SesionVista
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ThemeProvider theme={tema}><MemoryRouter><Tickets sesion={sesion} /></MemoryRouter></ThemeProvider></QueryClientProvider>)
  const tabla = await screen.findByRole('table', { name: 'Tickets' })
  const metodo = within(tabla).getAllByRole('columnheader').findIndex((c) => c.textContent === 'Método')
  // El 122 es de una API anterior, que no manda el dato.
  expect(within(tabla).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[metodo]!.textContent)).toEqual(['Efectivo · con factura', 'Efectivo', 'Sin cobro', 'Transferencia'])
})
