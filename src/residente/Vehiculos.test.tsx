// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ErrorDeApi } from '../api/errores'
import { AvisosProvider } from '../componentes/Avisos'
import { tema } from '../tema/tema'
import { consultas } from './api'
import { Vehiculos } from './Vehiculos'

// Spec 040 (A1): las placas en el portal. Datos ficticios.
afterEach(() => { cleanup(); vi.restoreAllMocks() })

async function abrir() {
  vi.spyOn(consultas, 'vehiculos').mockResolvedValue([{ id: 'v1', marcaModelo: 'Auto Demo', placas: null, marbete: { folio: 'M-1' }, tags: [] }])
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeProvider theme={tema}><AvisosProvider><MemoryRouter><Vehiculos /></MemoryRouter></AvisosProvider></ThemeProvider>
    </QueryClientProvider>,
  )
  const u = userEvent.setup({ pointerEventsCheck: 0 })
  await u.click(await screen.findByRole('button', { name: 'Completar' }))
  return { u, placas: screen.getByRole<HTMLInputElement>('textbox', { name: 'Placas' }) }
}

describe('completar las placas (spec 040, A1)', () => {
  it('se detiene en 8 letras o números y manda lo escrito', async () => {
    const completar = vi.spyOn(consultas, 'completarVehiculo').mockResolvedValue({} as never)
    const { u, placas } = await abrir()
    await u.type(placas, 'ABC-12-34567')
    expect(placas.value).toBe('ABC-12-345')
    await u.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(completar).toHaveBeenCalledWith('v1', { placas: 'ABC-12-345' })
  })

  it.each(['placas', 'vehiculo.0.placas', 'vehiculos.2.placas'])('el error de la API en %s sale junto al campo', async (campo) => {
    const mensaje = 'Las placas llevan 8 letras o números como máximo.'
    vi.spyOn(consultas, 'completarVehiculo').mockRejectedValue(new ErrorDeApi(400, { codigo: 'VALIDACION', mensaje: 'Hay datos inválidos en la solicitud.', campos: [{ campo, codigo: 'invalido', mensaje }] }))
    const { u, placas } = await abrir()
    await u.type(placas, 'ABC-123')
    await u.click(screen.getByRole('button', { name: 'Guardar' }))
    expect((await screen.findByRole('alert')).textContent).toBe(mensaje)
    expect(placas.getAttribute('aria-invalid')).toBe('true')
  })
})
