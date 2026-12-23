// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import type { SesionVista } from '../../sesion/sesion'
import { tema } from '../../tema/tema'
import { PagosEnLinea } from './PagosEnLinea'
import type { ListaPagos, PagoPanel } from './textos'

// Spec 020 F2, T-7 (review de #81, tester): lo que hasta ahora solo cubría el e2e, que no corre en CI. La API va simulada con el
// cliente tipado: se revisa lo que la pantalla manda (motivo al resolver, interruptor) y lo que muestra (cargo completo, sin tarjeta).

// Pintar la pantalla y buscar por rol en jsdom es puro CPU: con la máquina cargada pasa de los 5 s del test y del segundo de espera de
// Testing Library. Los topes son holgados a propósito; sin carga, cada test tarda menos de 2 s.
vi.setConfig({ testTimeout: 60_000 })
configure({ asyncUtilTimeout: 15_000 })

const PRIVADA = '11111111-1111-4111-8111-111111111111'
const CARGO = 'trzjaozcik8msyqshka4'
const peticiones: { metodo: string; ruta: string; cuerpo?: unknown }[] = []
const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })

const pago: PagoPanel = {
  medio: 'tarjeta', referencia: null, cargoServicioCentavos: 0, expiraEn: '2026-12-18T01:00:00.000Z', recibidoCentavos: null, aDevolverCentavos: null, titularCelular: null, claveRastreo: null, 
  id: 'p2', privadaId: PRIVADA, privadaNombre: 'Demo Norte', titularId: 'maria', titularNombre: 'Mariana Ejemplo', unidadClave: null, estado: 'aplicado',
  estadoDesde: '2026-12-17T16:12:00.000Z', totalCentavos: 30000, periodo: '2026-12', cargoId: CARGO, motivo: null, ticket: { id: 't1', folio: 1340, estado: 'vigente' },
  reembolso: { intentos: 0, error: null, reembolsadoEn: null }, creadoEn: '2026-12-17T16:12:00.000Z', actualizadoEn: '2026-12-17T16:12:00.000Z', devoluciones: [],
  alertas: [{ id: 'a2', pagoId: 'p2', privadaId: PRIVADA, tipo: 'CONTRACARGO', variante: 'chargeback_pending', detalle: {}, creadaEn: '2026-12-18T16:00:00.000Z', resolucion: null }],
}
const sinCargo: PagoPanel = { ...pago, id: 'p1', titularNombre: 'Jorge Muestra', cargoId: null, ticket: null, alertas: [] }
const lista = (): ListaPagos => ({
  barrido: { ultimaCorridaEn: null, atrasado: false, umbralMin: 45 }, pagarDisponible: true, privadas: [{ privadaId: PRIVADA, nombre: 'Demo Norte', activo: true }],
  alertasAbiertas: 1, items: [pago, sinCargo], total: 2, pagina: 1, tamano: 50,
})

vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const falsa = async (entrada: Request) => {
    const ruta = new URL(entrada.url).pathname
    const cuerpo = entrada.method === 'GET' ? undefined : ((await entrada.clone().json()) as unknown)
    peticiones.push({ metodo: entrada.method, ruta, cuerpo })
    if (ruta === '/api/v1/pagos-en-linea') return json(200, lista())
    if (ruta.endsWith('/resolver')) return json(200, { ...pago.alertas[0], resolucion: { en: '2026-12-18T17:00:00.000Z', usuarioId: 'u3', usuarioNombre: 'super.norte', motivo: 'x' } })
    if (ruta === '/api/v1/pagos-en-linea/activacion') return json(200, { privadaId: PRIVADA, activo: false, pagarDisponible: true })
    return json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})

const sesion = (rol: SesionVista['usuario']['rol']): SesionVista => ({
  usuario: { id: 'u3', nombre: 'super.norte', rol }, empresa: { id: 'e1', nombre: 'Empresa Ejemplo' }, privadas: [{ id: PRIVADA, nombre: 'Demo Norte' }],
  privadaActiva: { id: PRIVADA, nombre: 'Demo Norte', tieneLogo: false }, requiereElegirPrivada: false,
})

function montar(rol: SesionVista['usuario']['rol']) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ThemeProvider theme={tema}>
        <AvisosProvider>
          <MemoryRouter><PagosEnLinea sesion={sesion(rol)} /></MemoryRouter>
        </AvisosProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  )
}

afterEach(() => {
  cleanup()
  peticiones.length = 0
})

describe('«Pagos en línea» (render, API simulada)', () => {
  it('resolver manda el motivo escrito (recortado) a la alerta correcta', async () => {
    const u = userEvent.setup({ delay: null })
    montar('supervisor')
    // Primero una señal barata de que llegó la lista; `findByRole` con nombre recorre toda la tabla en cada intento y con la máquina
    // cargada pasaba de su segundo de espera (flaky). Ya con la lista, una sola consulta por rol, sin reloj.
    await screen.findByText('Mariana Ejemplo')
    await u.click(screen.getByRole('button', { name: 'Resolver la alerta Contracargo del pago de Mariana Ejemplo' }))
    const dialogo = screen.getByRole('dialog', { name: 'Resolver «Contracargo»' })
    // `fireEvent.change` y no `user.type`: tecla por tecla, con la máquina cargada, pasaba del tiempo del test (tester, #87).
    fireEvent.change(within(dialogo).getByLabelText('Qué se hizo (obligatorio)'), { target: { value: '  Se mandó la evidencia a Openpay  ' } })
    await u.click(within(dialogo).getByRole('button', { name: 'Resolver' }))
    await waitFor(() => expect(peticiones.filter((p) => p.metodo === 'POST')).toEqual([
      { metodo: 'POST', ruta: '/api/v1/pagos-en-linea/alertas/a2/resolver', cuerpo: { motivo: 'Se mandó la evidencia a Openpay' } },
    ]))
  })

  it('el supervisor no tiene el interruptor; el administrador sí, y manda el contrario con motivo', async () => {
    montar('supervisor')
    expect(await screen.findByText('Mariana Ejemplo')).toBeTruthy()
    expect(screen.queryByRole('switch')).toBeNull()
    expect(screen.queryByText(/Pago en línea en el portal/)).toBeNull()
    cleanup()

    const u = userEvent.setup({ delay: null })
    montar('administrador')
    await screen.findByText('Mariana Ejemplo')
    const interruptor = screen.getByRole('switch', { name: 'Pago en línea en el portal' })
    expect((interruptor as HTMLInputElement).checked).toBe(true)
    await u.click(interruptor)
    const dialogo = screen.getByRole('dialog', { name: 'Apagar el pago en línea en Demo Norte' })
    fireEvent.change(within(dialogo).getByLabelText('Motivo (obligatorio)'), { target: { value: 'Pausa del piloto' } })
    await u.click(within(dialogo).getByRole('button', { name: 'Apagar' }))
    await waitFor(() => expect(peticiones.filter((p) => p.metodo === 'PUT')).toEqual([
      { metodo: 'PUT', ruta: '/api/v1/pagos-en-linea/activacion', cuerpo: { activo: false, motivo: 'Pausa del piloto' } },
    ]))
  })

  it('muestra el cargo de Openpay completo (o «Sin cargo») y nunca datos de la tarjeta', async () => {
    montar('supervisor')
    await screen.findByText('Mariana Ejemplo')
    const tabla = screen.getByRole('table', { name: 'Pagos en línea' })
    const mariana = within(tabla).getAllByRole('row').find((f) => f.textContent?.includes('Mariana Ejemplo'))!
    expect(within(mariana).getByText(CARGO).textContent).toBe(CARGO)
    const jorge = within(tabla).getAllByRole('row').find((f) => f.textContent?.includes('Jorge Muestra'))!
    expect(jorge.textContent).toContain('Sin cargo')
    expect(tabla.textContent).not.toMatch(/\*{2,}|\b\d{4}[ -]?\d{4}\b|terminada en|vence/i)
  })
})
