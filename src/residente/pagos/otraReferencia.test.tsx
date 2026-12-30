// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { tema } from '../../tema/tema'
import { claves, type Yo } from '../api'
import { AVISO_VIGENTE } from '../aviso-privacidad/versiones'
import { rutasResidente } from '../rutas'
import { TERMINOS_CONDICIONES_VIGENTES } from '../terminos/versiones'
import type { APagar, PagoEnLinea } from './pago'

// Spec 025: Pagar no decide con una vista previa guardada de cuando la referencia seguía abierta (tester de #87). Con el router y el cliente
// de verdad; solo el `fetch` es simulado, y la respuesta de a-pagar se retiene para ver la pantalla mientras llega. Datos ficticios.

const falso = vi.hoisted(() => {
  const estado = { respuestas: {} as Record<string, () => Promise<[number, unknown]>> }
  const Base = globalThis.Request
  globalThis.Request = class extends Base { constructor(url: string, init?: RequestInit) { super(new URL(url, 'http://localhost'), init) } } as typeof Request
  globalThis.fetch = (async (r: Request) => {
    const ruta = new URL(r.url).pathname.replace('/api/v1/residente', '')
    const [codigo, cuerpo] = await (estado.respuestas[ruta]?.() ?? Promise.resolve([404, { codigo: 'NO_ENCONTRADO', mensaje: 'x' }]))
    return new Response(JSON.stringify(cuerpo), { status: codigo as number, headers: { 'content-type': 'application/json' } })
  }) as typeof fetch
  return estado
})
afterEach(cleanup)

const ID = 'e4444444-0000-4000-8000-000000000001'
const PAGO = `/residente/pagos/${ID}`
const YO: Yo = {
  celular: '5512345678',
  titulares: [{ id: 't1', nombre: 'Ana López Ruiz', privada: { id: 'p1', nombre: 'Demo Norte' }, unidad: 'CN-031' }],
  titularActivoId: 't1',
  avisoPrivacidad: { vigente: AVISO_VIGENTE.version, aceptado: true },
  terminos: { vigente: TERMINOS_CONDICIONES_VIGENTES.version, aceptado: true },
}
const CANCELADO: PagoEnLinea = {
  id: ID, medio: 'spei', estado: 'expirado', totalCentavos: 30000, cargoServicioCentavos: 600, importeCentavos: 30600, url: null, expiraEn: '2026-12-23T00:40:00.000Z',
  spei: null, division: null, ticketId: null, folio: null, periodo: '2026-12', conceptos: [], motivo: 'CANCELADO', recibidoCentavos: null, recibidoEn: null,
  aDevolverCentavos: null, claveRastreo: null, creadoEn: '2026-12-22T00:40:00.000Z', aplicadoEn: null, reembolsadoEn: null,
}
const vacia: APagar = {
  variante: null, periodo: '2026-12', renglones: [], division: [], medio: null, subtotalCentavos: 0, ivaCentavos: 0, totalCentavos: 0, cargoServicioCentavos: 0, importeCentavos: 0, pagoEnCurso: null,
}
const CON_PAGO_ABIERTO: APagar = {
  ...vacia, pagoEnCurso: { id: ID, medio: 'spei', totalCentavos: 30000, cargoServicioCentavos: 600, importeCentavos: 30600, expiraEn: '2026-12-23T00:40:00.000Z' },
}

/** En la referencia ya cancelada, con la vista previa que guardó Pagar cuando seguía abierta; la nueva se responde con `responder`. */
async function generarOtra() {
  let responder!: (r: [number, unknown]) => void
  const respuesta = new Promise<[number, unknown]>((r) => { responder = r })
  falso.respuestas = { [`/pagos/${ID}`]: () => Promise.resolve([200, CANCELADO]), '/pagos/a-pagar': () => respuesta }
  const clientes = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  clientes.setQueryData(claves.yo, YO)
  clientes.setQueryData(claves.aPagarCon(null), CON_PAGO_ABIERTO)
  const router = createMemoryRouter([rutasResidente], { initialEntries: [PAGO] })
  const visitadas: string[] = []
  render(
    <ThemeProvider theme={tema}>
      <QueryClientProvider client={clientes}><RouterProvider router={router} /></QueryClientProvider>
    </ThemeProvider>,
  )
  const liga = await screen.findByRole('link', { name: 'Generar otra referencia' })
  router.subscribe((s) => { visitadas.push(s.location.pathname) })
  await userEvent.click(liga)
  await screen.findByRole('heading', { name: 'Pagar en línea' })
  return { router, responder, visitadas }
}

describe('«Generar otra referencia» con la vista previa vieja en la caché', () => {
  it('espera la vista nueva en Pagar, sin rebotar a la referencia cerrada', async () => {
    const { router, responder, visitadas } = await generarOtra()
    responder([200, vacia])
    expect(await screen.findByText('No tienes nada que pagar en este momento.')).toBeTruthy()
    expect(router.state.location.pathname).toBe('/residente/pagar')
    expect(visitadas).not.toContain(PAGO)
  })

  it('si la API confirma que hay un pago abierto, sí lleva a su referencia', async () => {
    const { router, responder } = await generarOtra()
    responder([200, CON_PAGO_ABIERTO])
    await waitFor(() => expect(router.state.location.pathname).toBe(PAGO))
  })

  it('si no se puede confirmar, ofrece reintentar en lugar de decidir con lo viejo', async () => {
    const { router, responder } = await generarOtra()
    responder([500, { codigo: 'ERROR', mensaje: 'Algo salió mal. Reintenta.' }])
    expect(await screen.findByText('No pudimos cargar lo que pagas. Revisa tu conexión y reintenta.')).toBeTruthy()
    expect(router.state.location.pathname).toBe('/residente/pagar')
  })
})
