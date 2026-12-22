// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { SesionVista } from '../../sesion/sesion'
import { tema } from '../../tema/tema'
import { AvisoDeCorte } from './AvisoDeCorte'

// Spec 017, W-4: visibilidad por rol, sin llamada para el cajero y sin aviso si GET /cargas falla. API simulada, datos ficticios.

const estado = vi.hoisted(() => ({ peticiones: [] as string[], fallaCargas: false, cargas: [] as unknown[], acceso: null as unknown }))
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const falsa = (entrada: Request) => {
    const url = new URL(entrada.url)
    estado.peticiones.push(url.pathname)
    if (url.pathname === '/api/v1/configuracion') return Promise.resolve(json({ zonaHoraria: 'America/Monterrey', hoy: '2026-12-27', corteDelPeriodo: '2026-12-26', periodoEnCurso: '2026-12' }))
    if (url.pathname === '/api/v1/configuracion/acceso-padres' && estado.acceso) return Promise.resolve(json(estado.acceso))
    if (url.pathname === '/api/v1/cargas') return Promise.resolve(estado.fallaCargas ? json({ codigo: 'ERROR_INTERNO', mensaje: 'Falló.' }, 500) : json(estado.cargas))
    return Promise.resolve(json({ codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' }, 404))
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})

beforeEach(() => { estado.peticiones = []; estado.fallaCargas = false; estado.cargas = []; estado.acceso = null })
afterEach(cleanup)

const sesion = (rol: SesionVista['usuario']['rol']) => ({ usuario: { id: 'u1', nombre: 'prueba', rol } }) as SesionVista

function montar(rol: SesionVista['usuario']['rol'], en: 'caja' | 'carga' = 'caja') {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ThemeProvider theme={tema}>
        <MemoryRouter><AvisoDeCorte sesion={sesion(rol)} en={en} /></MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  )
}

it('supervisor sin cargas después del corte: aviso con su región y el detalle', async () => {
  montar('supervisor')
  const region = await screen.findByRole('region', { name: 'Carga del periodo' })
  expect(region.textContent).toContain('Ya puedes descargar la carga del periodo.')
  expect(region.textContent).toContain('El corte fue el 26 dic 2026 y todavía no hay cargas.')
})

it('administrador en Carga: la línea termina en "Revisa el resumen y descarga." y no hay botón', async () => {
  estado.cargas = [{ id: 'c1', generadaEn: '2026-12-12T18:05:00.000Z', generadaPor: { id: 'u1', nombre: 'Prueba' }, filas: 1, tags: 1 }]
  montar('administrador', 'carga')
  const region = await screen.findByRole('region', { name: 'Carga del periodo' })
  expect(region.textContent).toContain('El corte fue el 26 dic 2026 y la última carga es del 12 dic 2026. Revisa el resumen y descarga.')
  expect(screen.queryByRole('button')).toBeNull()
})

it('cajero con el acceso abierto (o una API sin la spec 028): sin aviso y sin pedir las cargas', async () => {
  montar('cajero')
  await waitFor(() => expect(estado.peticiones).toContain('/api/v1/configuracion/acceso-padres'))
  await new Promise((r) => setTimeout(r, 50))
  expect(screen.queryByRole('region')).toBeNull()
  expect(estado.peticiones).not.toContain('/api/v1/cargas')
})

it('cajero con el acceso suspendido: «está suspendido», sin botón y sin pedir las cargas, aunque falte generarla (spec 028)', async () => {
  estado.acceso = { suspendido: true, cambiadoEn: '2026-12-21T15:10:00.000Z', cambiadoPor: { id: 'a', nombre: 'Rosa Garza' }, cargaPendiente: true, afecta: null }
  montar('cajero')
  const region = await screen.findByRole('region', { name: 'Carga del periodo' })
  expect(region.textContent).toBe('El acceso de padres de familia está suspendido.Desde el 21 dic 2026. Se les puede cobrar. Profesores y directores siguen entrando.')
  expect(screen.queryByRole('button')).toBeNull()
  expect(estado.peticiones).not.toContain('/api/v1/cargas')
})

it('si GET /cargas falla, no hay aviso ni error', async () => {
  estado.fallaCargas = true
  montar('supervisor')
  await waitFor(() => expect(estado.peticiones).toContain('/api/v1/cargas'))
  await new Promise((r) => setTimeout(r, 50))
  expect(screen.queryByRole('region')).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('con una carga desde el corte, no hay aviso', async () => {
  estado.cargas = [{ id: 'c1', generadaEn: '2026-12-26T15:00:00.000Z', generadaPor: { id: 'u1', nombre: 'Prueba' }, filas: 1, tags: 1 }]
  montar('supervisor')
  await waitFor(() => expect(estado.peticiones).toContain('/api/v1/cargas'))
  await new Promise((r) => setTimeout(r, 50))
  expect(screen.queryByRole('region')).toBeNull()
})

it('una carga con generadaEn ilegible no tumba la pantalla: sin aviso', async () => {
  estado.cargas = [{ id: 'c1', generadaEn: 'no-es-fecha', generadaPor: { id: 'u1', nombre: 'Prueba' }, filas: 1, tags: 1 }]
  montar('supervisor')
  await waitFor(() => expect(estado.peticiones).toContain('/api/v1/cargas'))
  await new Promise((r) => setTimeout(r, 50))
  expect(screen.queryByRole('region')).toBeNull()
})
