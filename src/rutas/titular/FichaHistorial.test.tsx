// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import { DatosSinGuardarProvider } from '../../componentes/DatosSinGuardar'
import { tema } from '../../tema/tema'
import { FichaTitular } from './Ficha'

// Spec 016 (T-2): visibilidad por rol (AC-1, AC-2) y el filtro que reinicia la página (AC-3). API simulada, datos ficticios.

const estado = vi.hoisted(() => ({ rol: 'supervisor', peticiones: [] as string[] }))

const json = (cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: 200, headers: { 'Content-Type': 'application/json' } })

const FICHA = {
  id: 'maria', tipo: 'residente', nombre: 'María Ejemplo', celular: '5555550101', telefonoProvisional: false, correo: null, estado: 'activo', motivoBaja: null,
  tenencia: 'propietario', razonSocial: null, conFactura: false, escuela: null, puesto: null, alumno: null, nivel: null, dependenciaMotivo: null,
  comentarios: null, nota: null, unidad: { id: 'u101', clave: 'UNO-A-101' }, vehiculos: [], tags: [], ultimosTickets: [], datosFiscales: [], avisosWhatsapp: { acepta: false, actualizadoEn: null, origen: null },
}
const movimiento = (id: number) => ({
  id, en: '2026-12-14T23:43:00.000Z', tipo: 'tags', accion: 'sacar', frase: `Se sacó el TAG 1000000${id}.`, autor: 'usuario',
  usuario: { id: 'u1', nombre: 'Ana Prueba' }, autorizo: null, antes: {}, despues: {}, motivo: null,
})

vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const falsa = (entrada: Request) => {
    const url = new URL(entrada.url)
    estado.peticiones.push(`${url.pathname}${url.search}`)
    if (url.pathname === '/api/v1/sesion') return Promise.resolve(json({ usuario: { id: 'u1', nombre: 'prueba', rol: estado.rol }, empresa: { id: 'e1', nombre: 'Demo' }, privadas: [], privadaActiva: null, requiereElegirPrivada: false }))
    if (url.pathname === '/api/v1/configuracion') return Promise.resolve(json({ zonaHoraria: 'America/Monterrey', periodoEnCurso: '2026-12', hoy: '2026-12-05' }))
    if (url.pathname === '/api/v1/titulares/maria') return Promise.resolve(json(FICHA))
    if (url.pathname === '/api/v1/titulares/maria/historial') return Promise.resolve(json({ items: [movimiento(1), movimiento(2)], cantidad: 48, primerRegistro: '2026-10-01T15:00:00.000Z' }))
    return Promise.resolve(new Response(JSON.stringify({ codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' }), { status: 404, headers: { 'Content-Type': 'application/json' } }))
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})

beforeEach(() => { estado.peticiones = [] })
afterEach(cleanup)

/** La búsqueda de la URL actual, para leerla desde la prueba. */
function Ubicacion() {
  return <output data-testid="url">{useLocation().search}</output>
}
const ubicacion = () => screen.getByTestId('url').textContent

function montar(rol: string, entrada: string) {
  estado.rol = rol
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ThemeProvider theme={tema}>
        <AvisosProvider>
          <DatosSinGuardarProvider>
            <MemoryRouter initialEntries={[entrada]}>
              <Routes><Route path="/titular/:id" element={<><FichaTitular /><Ubicacion /></>} /></Routes>
            </MemoryRouter>
          </DatosSinGuardarProvider>
        </AvisosProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  )
}

const historiales = () => estado.peticiones.filter((p) => p.startsWith('/api/v1/titulares/maria/historial'))

it('cajero: ni pestañas ni llamada al historial, aunque la URL lo pida (AC-2)', async () => {
  montar('cajero', '/titular/maria?vista=historial')
  await screen.findByRole('heading', { level: 2, name: 'Datos' })
  expect(screen.queryByRole('tablist')).toBeNull()
  expect(screen.queryByRole('tab', { name: 'Historial' })).toBeNull()
  expect(historiales()).toEqual([])
})

it('supervisor: pestañas; la ficha no pide el historial hasta abrir la pestaña (AC-1, UX-D2)', async () => {
  montar('supervisor', '/titular/maria')
  const pestana = await screen.findByRole('tab', { name: 'Historial' })
  expect(screen.getByRole('tab', { name: 'Ficha' }).getAttribute('aria-selected')).toBe('true')
  expect(historiales()).toEqual([])
  fireEvent.click(pestana)
  expect(await screen.findByText('Se sacó el TAG 10000001.')).toBeTruthy()
  expect(ubicacion()).toBe('?vista=historial')
  expect(historiales()).toEqual(['/api/v1/titulares/maria/historial?tipo=todos&pagina=1&tamano=25'])
})

it('administrador: el filtro manda `tipo` y vuelve a la página 1 (AC-3)', async () => {
  montar('administrador', '/titular/maria?vista=historial&pagina=2')
  await screen.findByText('26–48 de 48 movimientos')
  expect(historiales()).toEqual(['/api/v1/titulares/maria/historial?tipo=todos&pagina=2&tamano=25'])
  const tags = screen.getByRole('button', { name: 'TAGs' })
  expect(tags.getAttribute('aria-pressed')).toBe('false')
  fireEvent.click(tags)
  await waitFor(() => expect(historiales()).toContain('/api/v1/titulares/maria/historial?tipo=tags&pagina=1&tamano=25'))
  expect(ubicacion()).toBe('?vista=historial&tipo=tags')
  await waitFor(() => expect(screen.getByRole('button', { name: 'TAGs' }).getAttribute('aria-pressed')).toBe('true'))
})
