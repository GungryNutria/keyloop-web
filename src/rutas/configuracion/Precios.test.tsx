// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import { tema } from '../../tema/tema'
import { Precios } from './Precios'

// La API simulada: una privada recién creada no tiene tarifa (404 NO_ENCONTRADO en /tarifas/vigente).
const peticiones: { metodo: string; ruta: string; cuerpo?: unknown }[] = []
let tarifaVigente: () => Response
const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
const NO_ENCONTRADO = () => json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró lo que buscas.' })

vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const falsa = async (entrada: Request) => {
    const ruta = new URL(entrada.url).pathname
    const cuerpo = entrada.method === 'GET' ? undefined : ((await entrada.clone().json()) as unknown)
    peticiones.push({ metodo: entrada.method, ruta, cuerpo })
    if (ruta === '/api/v1/tarifas/vigente') return tarifaVigente()
    if (ruta === '/api/v1/tarifas') return json(201, {})
    return json(200, { metodosPago: { activos: ['efectivo'], porOmision: 'efectivo' } })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})

function montar() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ThemeProvider theme={tema}>
        <AvisosProvider>
          <MemoryRouter>
            <Precios />
          </MemoryRouter>
        </AvisosProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  )
}

afterEach(() => {
  cleanup()
  peticiones.length = 0
})

describe('Precios de una privada sin tarifa (REQ-94)', () => {
  it('404 en /tarifas/vigente: muestra el formulario de primeros precios, no un error, y guarda sin "antes"', async () => {
    tarifaVigente = NO_ENCONTRADO
    const u = userEvent.setup()
    montar()

    expect(await screen.findByText('Esta privada aún no tiene precios. Captúralos para poder cobrar.')).toBeTruthy()
    expect(screen.queryByText('Reintentar')).toBeNull()
    expect(screen.queryByText('No se encontró lo que buscas.')).toBeNull()

    const revisar = screen.getByRole('button', { name: 'Revisar precios' })
    expect((revisar as HTMLButtonElement).disabled).toBe(true)

    for (const etiqueta of ['Residente · mensualidad', 'Proveedor · mensualidad', 'Personal especial · mensualidad', 'Escolar · ciclo', 'Nuevo TAG', 'Reposición', 'Porta tag']) {
      const campo = screen.getByLabelText(etiqueta) as HTMLInputElement
      expect(campo.value).toBe('')
      await u.type(campo, '100')
    }
    expect((revisar as HTMLButtonElement).disabled).toBe(true)
    await u.type(screen.getByLabelText(/Tasa de IVA/), '16')
    expect((revisar as HTMLButtonElement).disabled).toBe(false)

    await u.click(revisar)
    const panel = await screen.findByRole('region', { name: 'Confirmar los primeros precios' })
    expect(within(panel).queryAllByText(/→/)).toHaveLength(0)
    expect(within(panel).getAllByText('$100.00').length).toBe(7)

    await u.click(within(panel).getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(peticiones.some((p) => p.metodo === 'POST' && p.ruta === '/api/v1/tarifas')).toBe(true))
    const cuerpo = peticiones.find((p) => p.metodo === 'POST')?.cuerpo
    expect(cuerpo).toMatchObject({ mensualResidente: 10000, ivaBp: 1600 })
    // Spec 024 (D-T1): el campo obsoleto no viaja; la API cobra siempre 12.
    expect(cuerpo).not.toHaveProperty('anualidadMesesCobrados')
    // Teclea 9 campos con userEvent: con la suite completa en paralelo pasa de los 5 s por omisión (tester de W-2, spec 017).
  }, 20_000)

  it('spec 024 (D-6): sin el campo de la anualidad y con la frase que lleva a Promos', async () => {
    tarifaVigente = () => json(200, { id: 'tf', vigenteDesde: '2026-01-01', mensualResidente: 50000, mensualProveedor: 60000, mensualPersonalEspecial: 30000, cicloEscolar: 240000, nuevoTag: 25000, reposicion: 20000, portaTag: 8000, anualidadMesesCobrados: 12, ivaBp: 1600, mensualUnidad: 0 })
    montar()
    expect(await screen.findByText(/La anualidad cobra los 12 meses\. El mes de regalo se activa en/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Promos' }).getAttribute('href')).toBe('/configuracion/promos')
    expect(screen.queryByLabelText(/Anualidad/)).toBeNull()
    expect(screen.queryByText(/meses que se cobran/)).toBeNull()
  })

  it('otro error (500) sigue siendo un error con Reintentar', async () => {
    tarifaVigente = () => json(500, { codigo: 'ERROR_INTERNO', mensaje: 'Algo falló en el servidor.' })
    montar()
    expect(await screen.findByText('Algo falló en el servidor.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
    expect(screen.queryByText(/aún no tiene precios/)).toBeNull()
  })
})
