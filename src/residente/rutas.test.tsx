// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { tema } from '../tema/tema'
import { claves, type Yo } from './api'
import { rutasResidente } from './rutas'

// Spec 023 (AC-16, R-6): `ConSesion` manda a la re-aceptación con solo leer `yo`, sin esperar un 409 de la API. Las llamadas a la API
// quedan pendientes para siempre: si la compuerta de la ruta faltara, nada más llevaría a la re-aceptación.

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const yo = (aceptado: boolean, terminos = true): Yo => ({
  celular: '5512345678',
  titulares: [{ id: 't1', nombre: 'Ana López Ruiz', privada: { id: 'p1', nombre: 'Demo Norte' }, unidad: 'CN-031' }],
  titularActivoId: 't1',
  avisoPrivacidad: { vigente: '2026-12-20', aceptado },
  terminos: { vigente: '2026-12-21', aceptado: terminos },
})

function abrir(ruta: string, datos: Yo) {
  vi.stubGlobal('fetch', () => new Promise<Response>(() => {}))
  const clientes = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  clientes.setQueryData(claves.yo, datos)
  const router = createMemoryRouter([rutasResidente], { initialEntries: [ruta] })
  render(
    <ThemeProvider theme={tema}>
      <QueryClientProvider client={clientes}><RouterProvider router={router} /></QueryClientProvider>
    </ThemeProvider>,
  )
  return router
}

describe('ConSesion: compuerta del aviso de privacidad (spec 023)', () => {
  it.each(['/residente', '/residente/tickets', '/residente/perfil', '/residente/elegir'])('sin aceptar, %s lleva a la re-aceptación', async (ruta) => {
    const router = abrir(ruta, yo(false))
    await waitFor(() => expect(router.state.location.pathname).toBe('/residente/aviso-privacidad/aceptar'))
  })

  it('con el aviso aceptado, la ruta protegida se queda donde está', async () => {
    const router = abrir('/residente/tickets', yo(true))
    await new Promise((r) => setTimeout(r, 50))
    expect(router.state.location.pathname).toBe('/residente/tickets')
  })

  it('la re-aceptación no se exige a sí misma (sin bucle) y la página pública no pide sesión', async () => {
    const router = abrir('/residente/aviso-privacidad/aceptar', yo(false))
    await new Promise((r) => setTimeout(r, 50))
    expect(router.state.location.pathname).toBe('/residente/aviso-privacidad/aceptar')
    cleanup()
    const publica = abrir('/residente/aviso-privacidad', yo(false))
    await new Promise((r) => setTimeout(r, 50))
    expect(publica.state.location.pathname).toBe('/residente/aviso-privacidad')
  })
})

describe('ConSesion: compuerta de los términos y condiciones (spec 025, T-5)', () => {
  it('con el aviso aceptado pero sin los T&C, también lleva a la aceptación (pantalla combinada)', async () => {
    const router = abrir('/residente/tickets', yo(true, false))
    await waitFor(() => expect(router.state.location.pathname).toBe('/residente/aviso-privacidad/aceptar'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Actualizamos nuestros documentos' })).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: /términos y condiciones/i })).toBeTruthy()
  })

  it('la página pública de los T&C no pide sesión ni aceptación', async () => {
    const router = abrir('/residente/terminos', yo(false, false))
    await new Promise((r) => setTimeout(r, 50))
    expect(router.state.location.pathname).toBe('/residente/terminos')
  })
})
