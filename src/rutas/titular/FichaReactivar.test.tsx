// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import { DatosSinGuardarProvider } from '../../componentes/DatosSinGuardar'
import { tema } from '../../tema/tema'
import { FichaTitular } from './Ficha'

// Spec 017 (W-3, UX-W3-3): el diálogo Reactivar exige motivo y la mutación manda `accion: 'reactivar'` con él. El tester de W-3
// vio que esas mutaciones (M3: no exigir motivo; M4: mandar otra acción) solo las detectaba el e2e. API simulada, datos ficticios.

const estado = vi.hoisted(() => ({ cuerpos: [] as unknown[] }))

const json = (cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: 200, headers: { 'Content-Type': 'application/json' } })

const tag = (id: string, numero: string, estadoAdmin: string, extra: Record<string, unknown> = {}) => ({
  id, numero, pagadoHasta: '2026-06', estadoCobranza: 'SUSPENDER', suspension: 'MOROSO', mesesAtraso: 6, estadoAdmin, noReactivable: null, sinCobro: false,
  vehiculo: null, motivoEstado: null, bajaEn: null, reemplazaA: null, reemplazadoPor: null, adeudoPrevio: null, ...extra,
})

const FICHA = {
  id: 'maria', tipo: 'residente', nombre: 'María Ejemplo', celular: '5555550101', telefonoProvisional: false, correo: null, estado: 'activo', motivoBaja: null,
  tenencia: 'propietario', razonSocial: null, conFactura: false, escuela: null, puesto: null, alumno: null, nivel: null, dependenciaMotivo: null,
  comentarios: null, nota: null, unidad: { id: 'u101', clave: 'UNO-A-101' }, vehiculos: [], ultimosTickets: [], datosFiscales: [], avisosWhatsapp: { acepta: false, actualizadoEn: null, origen: null },
  tags: [tag('t1', '10000001', 'activo'), tag('b1', '00037745', 'cancelado', { motivoEstado: 'sacado', bajaEn: '2026-12-04T16:00:00.000Z' })],
}

vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const falsa = async (entrada: Request) => {
    const url = new URL(entrada.url)
    if (url.pathname === '/api/v1/sesion') return json({ usuario: { id: 'u3', nombre: 'super', rol: 'supervisor' }, empresa: { id: 'e1', nombre: 'Demo' }, privadas: [], privadaActiva: null, requiereElegirPrivada: false })
    if (url.pathname === '/api/v1/configuracion') return json({ zonaHoraria: 'America/Monterrey', periodoEnCurso: '2026-12', hoy: '2026-12-05' })
    if (url.pathname === '/api/v1/titulares/maria') return json(FICHA)
    if (url.pathname === '/api/v1/tags/b1/estado' && entrada.method === 'POST') {
      estado.cuerpos.push(await entrada.json())
      return json(FICHA)
    }
    return new Response(JSON.stringify({ codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' }), { status: 404, headers: { 'Content-Type': 'application/json' } })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})

afterEach(() => {
  cleanup()
  estado.cuerpos = []
})

it('Reactivar no confirma sin motivo (ni con solo espacios) y manda accion "reactivar" con el motivo', async () => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ThemeProvider theme={tema}>
        <AvisosProvider>
          <DatosSinGuardarProvider>
            <MemoryRouter initialEntries={['/titular/maria']}>
              <Routes><Route path="/titular/:id" element={<FichaTitular />} /></Routes>
            </MemoryRouter>
          </DatosSinGuardarProvider>
        </AvisosProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Dados de baja (1)' }))
  fireEvent.click(screen.getByRole('button', { name: 'Reactivar el TAG 00037745' }))
  const dialogo = await screen.findByRole('dialog', { name: 'Reactivar el TAG 00037745' })
  const confirmar = within(dialogo).getByRole('button', { name: 'Reactivar TAG' }) as HTMLButtonElement
  const motivo = within(dialogo).getByRole('textbox', { name: /Motivo/ })

  expect(confirmar.disabled).toBe(true)
  fireEvent.change(motivo, { target: { value: '   ' } })
  expect(confirmar.disabled).toBe(true)
  fireEvent.click(confirmar)
  expect(estado.cuerpos).toEqual([])

  fireEvent.change(motivo, { target: { value: '  Regresó a vivir a la privada ' } })
  expect(confirmar.disabled).toBe(false)
  fireEvent.click(confirmar)
  await waitFor(() => expect(estado.cuerpos).toEqual([{ accion: 'reactivar', motivo: 'Regresó a vivir a la privada' }]))
}, 20_000)
