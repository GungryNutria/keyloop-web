// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import { DatosSinGuardarProvider } from '../../componentes/DatosSinGuardar'
import { tema } from '../../tema/tema'
import { FichaTitular } from './Ficha'

// Spec 031 (AC-18): la fila «Portal» de la ficha y restablecer la contraseña desde la caja. API simulada, datos ficticios.

const FICHA = {
  id: 'mariana', tipo: 'residente', nombre: 'Mariana Robles Ibarra', celular: '8187654321', telefonoProvisional: false, correo: null, estado: 'activo', motivoBaja: null,
  tenencia: 'propietario', razonSocial: null, conFactura: false, escuela: null, puesto: null, alumno: null, nivel: null, dependenciaMotivo: null,
  comentarios: null, nota: null, unidad: { id: 'u114', clave: 'CR-114' }, vehiculos: [], tags: [], ultimosTickets: [], datosFiscales: [],
  avisosWhatsapp: { acepta: false, actualizadoEn: null, origen: null },
}
const ACTIVADO = { ...FICHA, portal: { activadoEn: '2026-12-04T01:21:00.000Z' } }
const SIN_ACTIVAR = { ...FICHA, portal: { activadoEn: null } }

const falso = vi.hoisted(() => ({ rol: 'cajero', ficha: {} as unknown, respuesta: [200, null] as [number, unknown], alRestablecer: null as unknown, pedidos: [] as string[] }))

vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })
  const fetch = async (r: Request) => {
    const { pathname } = new URL(r.url)
    if (pathname === '/api/v1/sesion') return json({ usuario: { id: 'u1', nombre: 'Ana', rol: falso.rol }, empresa: { id: 'e1', nombre: 'Demo' }, privadas: [], privadaActiva: null, requiereElegirPrivada: false })
    if (pathname === '/api/v1/configuracion') return json({ zonaHoraria: 'America/Monterrey', periodoEnCurso: '2026-12', hoy: '2026-12-23' })
    if (pathname === '/api/v1/titulares/mariana') return json(falso.ficha)
    if (pathname === '/api/v1/titulares/mariana/portal/restablecer' && r.method === 'POST') {
      falso.pedidos.push(await r.text())
      if (falso.alRestablecer) falso.ficha = falso.alRestablecer
      return json(falso.respuesta[1], falso.respuesta[0])
    }
    return json({ codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' }, 404)
  }
  return { ...m, api: m.crearCliente('http://localhost', fetch as typeof globalThis.fetch) }
})

beforeEach(() => { Object.assign(falso, { rol: 'cajero', ficha: ACTIVADO, respuesta: [200, SIN_ACTIVAR], alRestablecer: null, pedidos: [] }) })
afterEach(cleanup)

async function abrir() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ThemeProvider theme={tema}>
        <AvisosProvider>
          <DatosSinGuardarProvider>
            <MemoryRouter initialEntries={['/titular/mariana']}><Routes><Route path="/titular/:id" element={<FichaTitular />} /></Routes></MemoryRouter>
          </DatosSinGuardarProvider>
        </AvisosProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  )
  return within(await screen.findByRole('region', { name: 'Datos' }))
}

async function abrirDialogo() {
  const datos = await abrir()
  await userEvent.click(datos.getByRole('button', { name: 'Restablecer contraseña' }))
  const dialogo = within(await screen.findByRole('dialog', { name: 'Restablecer contraseña del portal' }))
  return { datos, dialogo, restablecer: dialogo.getByRole<HTMLButtonElement>('button', { name: 'Restablecer' }) }
}

describe('AC-18: el portal en la ficha', () => {
  it.each(['cajero', 'supervisor', 'administrador'])('%s ve el estado y el botón', async (rol) => {
    falso.rol = rol
    const datos = await abrir()
    expect(datos.getByText('Activado el 3 dic 2026, 19:21')).toBeTruthy()
    expect(datos.getByRole('button', { name: 'Restablecer contraseña' })).toBeTruthy()
  })

  it('sin activar: lo dice y no hay botón', async () => {
    falso.ficha = SIN_ACTIVAR
    const datos = await abrir()
    expect(datos.getByText('Sin activar')).toBeTruthy()
    expect(datos.getByText('Se activa cuando entra con su celular y crea su contraseña.')).toBeTruthy()
    expect(datos.queryByRole('button', { name: 'Restablecer contraseña' })).toBeNull()
  })

  it('sin `portal` en la respuesta no aparece nada', async () => {
    falso.ficha = FICHA
    const datos = await abrir()
    expect(datos.queryByText('Portal')).toBeNull()
    expect(datos.queryByRole('button', { name: 'Restablecer contraseña' })).toBeNull()
  })

  it('pide identificar al titular; al confirmar pasa a «Sin activar», avisa y el foco va a «Datos»', async () => {
    const { datos, dialogo, restablecer } = await abrirDialogo()
    expect(document.activeElement).toBe(dialogo.getByRole('button', { name: 'Cancelar' }))
    expect(dialogo.getByText('81 8765 4321')).toBeTruthy()
    expect(restablecer.disabled).toBe(true)
    await userEvent.click(dialogo.getByRole('checkbox', { name: 'Ya identifiqué a Mariana Robles Ibarra' }))
    await userEvent.click(restablecer)
    expect(await datos.findByText('Sin activar')).toBeTruthy()
    expect(screen.getByText('Contraseña restablecida. Pídele que cree la nueva ahora.')).toBeTruthy()
    // La casilla vive solo en la pantalla: la petición no lleva cuerpo.
    expect(falso.pedidos).toEqual([''])
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Datos' })))
  })

  it('409 PORTAL_SIN_ACTIVAR cierra el diálogo y relee la ficha', async () => {
    Object.assign(falso, { respuesta: [409, { codigo: 'PORTAL_SIN_ACTIVAR', mensaje: 'x' }], alRestablecer: SIN_ACTIVAR })
    const { datos, dialogo, restablecer } = await abrirDialogo()
    await userEvent.click(dialogo.getByRole('checkbox'))
    await userEvent.click(restablecer)
    expect(await screen.findByText('El portal ya estaba sin activar.')).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(datos.getByText('Sin activar')).toBeTruthy()
  })

  it.each([
    ['TITULAR_EN_BAJA', 409, { ...FICHA, estado: 'baja', motivoBaja: 'Se mudó' }],
    ['SIN_CELULAR', 422, { ...FICHA, celular: null }],
  ])('%s: relee la ficha y el mensaje sigue en el diálogo aunque la fila ya no exista', async (codigo, estado, despues) => {
    Object.assign(falso, { respuesta: [estado, { codigo, mensaje: `Mensaje de ${codigo}` }], alRestablecer: despues })
    const { datos, dialogo, restablecer } = await abrirDialogo()
    await userEvent.click(dialogo.getByRole('checkbox'))
    await userEvent.click(restablecer)
    expect((await dialogo.findByRole('alert')).textContent).toBe(`Mensaje de ${codigo}`)
    await waitFor(() => expect(datos.queryByText('Portal')).toBeNull())
    expect(dialogo.getByRole('alert')).toBeTruthy()
    expect(dialogo.getByText('81 8765 4321')).toBeTruthy()
    await userEvent.click(dialogo.getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Datos' })))
  })

  it('otro error: su mensaje en el diálogo y se puede reintentar', async () => {
    falso.respuesta = [500, { codigo: 'ERROR', mensaje: 'Algo salió mal. Reintenta.' }]
    const { dialogo, restablecer } = await abrirDialogo()
    await userEvent.click(dialogo.getByRole('checkbox'))
    await userEvent.click(restablecer)
    expect((await dialogo.findByRole('alert')).textContent).toBe('Algo salió mal. Reintenta.')
    expect(restablecer.disabled).toBe(false)
  })
})
