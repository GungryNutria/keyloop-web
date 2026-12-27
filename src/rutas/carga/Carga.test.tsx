// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { SesionVista } from '../../sesion/sesion'
import { tema } from '../../tema/tema'
import { Carga } from './Carga'

// Safari (iPad) corta las consultas en vuelo al guardar un archivo: aquí el clic del enlace de descarga corta las que estén en
// vuelo y las que salgan en los `VENTANA_MS` siguientes. API simulada, datos ficticios.

const RESPUESTA_MS = 15
const VENTANA_MS = 5

const estado = vi.hoisted(() => ({
  peticiones: [] as string[],
  falla: null as string | null,
  cargas: [] as { id: string; generadaEn: string; generadaPor: { id: string; nombre: string }; filas: number; tags: number }[],
  guardados: [] as string[],
  enVuelo: new Set<() => void>(),
}))

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

const api = vi.hoisted(() => ({ responder: (() => Promise.reject(new Error('sin montar'))) as (metodo: string, camino: string) => Promise<Response> }))

vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const falsa = (r: Request) => api.responder(r.method, new URL(r.url).pathname)
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})

function contestar(clave: string): Response {
  if (estado.falla === clave) return json({ codigo: 'ERROR_INTERNO', mensaje: `Falló ${clave}.` }, 500)
  if (clave === 'POST /api/v1/cargas') {
    const nueva = { id: `cg-${estado.cargas.length + 1}`, generadaEn: '2026-12-27T18:00:00.000Z', generadaPor: { id: 'u1', nombre: 'super.norte' }, filas: 1, tags: 7 }
    estado.cargas = [nueva, ...estado.cargas]
    return json(nueva, 201)
  }
  if (clave === 'GET /api/v1/cargas') return json(estado.cargas)
  if (clave === 'POST /api/v1/cargas/vista-previa') {
    const primera = estado.cargas.length === 0
    return json({ cargaAnteriorId: estado.cargas[0]?.id ?? null, filas: 1, tags: 7, porOrganizacion: [], salen: [], entran: primera ? [{ tagId: 't1', numero: '20000001', titular: 'Titular Prueba', motivo: 'nuevo', reemplazadoPor: null }] : [] })
  }
  if (clave.endsWith('/archivo')) return new Response('xlsx', { headers: { 'Content-Disposition': 'attachment; filename="carga-panel-2026-12-27.xlsx"' } })
  return json({ codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' }, 404)
}

beforeEach(() => {
  Object.assign(estado, { peticiones: [], falla: null, cargas: [], guardados: [] })
  estado.enVuelo.clear()
  api.responder = (metodo, camino) => {
    const clave = `${metodo} ${camino}`
    estado.peticiones.push(clave)
    return new Promise((bien, mal) => {
      const cortar = () => { clearTimeout(t); mal(new TypeError('Load failed')) }
      const t = setTimeout(() => { estado.enVuelo.delete(cortar); bien(contestar(clave)) }, RESPUESTA_MS)
      estado.enVuelo.add(cortar)
    })
  }
  vi.stubGlobal('fetch', (ruta: string) => api.responder('GET', ruta))
  URL.createObjectURL = vi.fn(() => 'blob:prueba')
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    estado.guardados.push(this.download)
    setTimeout(() => { for (const cortar of estado.enVuelo) cortar(); estado.enVuelo.clear() }, VENTANA_MS)
  })
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

const generadas = () => estado.peticiones.filter((p) => p === 'POST /api/v1/cargas').length

async function descargar() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ThemeProvider theme={tema}>
        <MemoryRouter><Carga sesion={{ usuario: { id: 'u1', nombre: 'super.norte', rol: 'supervisor' }, privadaActiva: { id: 'p1', nombre: 'Privada Prueba' } } as unknown as SesionVista} /></MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  )
  const boton = await screen.findByRole('button', { name: 'Descargar' })
  await screen.findByText('Todavía no hay cargas.')
  await waitFor(() => expect(document.activeElement).toBe(boton))
  await userEvent.click(boton)
}

it('al descargar no queda ningún error aunque el navegador corte las consultas en vuelo, y las listas quedan al día', async () => {
  await descargar()
  expect((await screen.findByText(/^Carga descargada: 7 TAGs/)).getAttribute('role')).toBe('status')
  await new Promise((r) => setTimeout(r, 3 * (RESPUESTA_MS + VENTANA_MS)))

  expect(screen.queryByText(/No se pudo conectar/)).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(within(screen.getByRole('table', { name: 'Historial de cargas' })).getAllByRole('row')).toHaveLength(2)
  expect(screen.getByText(/^Sin cambios/)).toBeTruthy()
  expect(estado.guardados).toEqual(['carga-panel-2026-12-27.xlsx'])
  expect(generadas()).toBe(1)
})

it.each([
  ['la generación', 'POST /api/v1/cargas'],
  ['la descarga', 'GET /api/v1/cargas/cg-1/archivo'],
])('si falla %s se dice, no se anuncia la descarga y no se genera otra carga sola', async (_, clave) => {
  estado.falla = clave
  await descargar()
  expect((await screen.findByRole('alert')).textContent).toBe(`Falló ${clave}.`)
  expect(screen.queryByText(/^Carga descargada/)).toBeNull()
  expect(estado.guardados).toEqual([])
  expect(generadas()).toBe(1)
})

it('si al actualizar falla de verdad el historial, el archivo se descarga y la falla se muestra', async () => {
  const listo = descargar()
  await screen.findByText('Todavía no hay cargas.')
  estado.falla = 'GET /api/v1/cargas'
  await listo
  await screen.findByText(/^Carga descargada: 7 TAGs/)
  expect(await screen.findByText('Falló GET /api/v1/cargas.')).toBeTruthy()
  expect(estado.guardados).toHaveLength(1)
})
