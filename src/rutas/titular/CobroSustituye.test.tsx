// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, createRoutesFromElements, Route, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import { DatosSinGuardarProvider } from '../../componentes/DatosSinGuardar'
import { MISMO_IMPULSO_MS } from '../../lib/impulso'
import { tema } from '../../tema/tema'
import { Cobro } from './Cobro'

// Spec 043: el ticket 120 se cobró en $540.00, se devolvieron $40.00 y quedaron $500.00. El que lo sustituye cuesta $600.00, $500.00 o
// $300.00. API simulada: las cuentas del saldo las hace ella, como la real. Datos ficticios; cada mes, $100.00.
interface Cuerpo { metodo: string; sustituyeTicketId?: string; devolucionMetodo?: string; renglones: { tagId?: string; meses: number }[] }
type Fallo = { estado: number; codigo: string; mensaje: string; campos?: { campo: string; codigo: string; mensaje: string }[] }
const inicial = () => ({
  meses: 6, saldo: 50000, pagado: 'efectivo',
  vistas: [] as Cuerpo[], tickets: [] as { cuerpo: Cuerpo; llave: string | null }[],
  avisos: [] as object[], casaPorAutorizar: null as object | null,
  falloVista: null as Fallo | null, falloTicket: null as Fallo | null,
})
const api = inicial()

const vistaDe = (b: Cuerpo) => {
  const total = b.renglones.reduce((t, r) => t + r.meses * 10000, 0)
  const aFavor = b.sustituyeTicketId ? api.saldo : 0
  return {
    renglones: b.renglones.map((r) => ({ tipo: 'mensual', tagId: r.tagId, numero: '10000001', sinNumero: false, desdeMes: '2026-12', hastaMes: '2026-12', mesesCubiertos: r.meses, mesesCobrados: r.meses, mesesRegalo: 0, cantidadRegalo: 0, vigenteHasta: null, cantidad: r.meses, precioUnitarioCentavos: 10000, importeCentavos: r.meses * 10000 })),
    tags: [], subtotalCentavos: total, ajusteCentavos: 0, descuentoCentavos: 0, extrasCentavos: 0, totalSinIvaCentavos: total, ivaBp: 0, ivaCentavos: 0, totalCentavos: total, portaTagGratis: false,
    saldoAFavorCentavos: aFavor, saldoAplicadoCentavos: Math.min(aFavor, total), porCobrarCentavos: Math.max(0, total - aFavor), porDevolverCentavos: Math.max(0, aFavor - total),
  }
}
const anulado = () => ({
  id: 't120', folio: 120, estado: 'anulado', metodo: api.pagado, totalCentavos: 54000, tags: [{ tagId: 'tm1', numero: '10000001' }], tagsReutilizables: [], sustituidoPor: null,
  renglones: [{ tipo: 'mensual', tagId: 'tm1', numero: '10000001', cantidad: api.meses, mesesCubiertos: api.meses, vigenteHasta: null }],
  saldoSinDevolver: { centavos: api.saldo, venceEn: '2026-12-29T16:52:00.000Z', estado: 'disponible' }, plazoCobrarDeNuevo: { hasta: '2026-12-29T16:52:00.000Z', vencido: false },
})

vi.mock('../shell/Shell', () => ({ useAtajo: () => undefined }))
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
  const falsa = async (entrada: Request) => {
    const ruta = new URL(entrada.url).pathname.replace('/api/v1', '')
    const cuerpo = entrada.method === 'POST' ? ((await entrada.clone().json()) as Cuerpo) : null
    if (ruta === '/configuracion') return json(200, { modalidadCobro: 'por_tag', periodoEnCurso: '2026-12', hoy: '2026-12-27', portaTagGratis: false, metodosPago: { activos: ['efectivo', 'tarjeta', 'transferencia'], porOmision: 'efectivo' } })
    if (ruta === '/tarifas/vigente') return json(200, { id: 'tf', mensualResidente: 10000, nuevoTag: 20000, reposicion: 15000, portaTag: 3000 })
    if (ruta === '/cobro/propuesta') {
      const debe = { tagId: 'tm1', numero: '10000001', estadoActual: 'MOROSO', suspensionActual: null, esquema: 'mensual', desdeMes: '2026-12', meses: 1, vigenteHastaSugerida: null, anualidad: null, reanuda: null }
      return json(200, { titularId: 'maria', nombre: 'María Ejemplo', avisos: api.avisos, renglones: api.avisos.length ? [] : [debe], casaPorAutorizar: api.casaPorAutorizar })
    }
    if (ruta === '/titulares/maria') return json(200, { id: 'maria', nombre: 'María Ejemplo', tipo: 'residente', nota: null, vehiculos: [], tags: [] })
    if (ruta === '/tickets/t120') return json(200, anulado())
    if (ruta === '/cobro/vista-previa') { api.vistas.push(cuerpo!); return api.falloVista ? json(api.falloVista.estado, api.falloVista) : json(200, vistaDe(cuerpo!)) }
    if (ruta === '/tickets') {
      api.tickets.push({ cuerpo: cuerpo!, llave: entrada.headers.get('Idempotency-Key') })
      return api.falloTicket ? json(api.falloTicket.estado, api.falloTicket) : json(201, { ...vistaDe(cuerpo!), id: 't121', tagsCreados: [] })
    }
    return json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})

afterEach(() => { cleanup(); vi.useRealTimers(); Object.assign(api, inicial()) })

function montar(sustituye = true) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ThemeProvider theme={tema}><AvisosProvider><DatosSinGuardarProvider>
        <RouterProvider router={createMemoryRouter(createRoutesFromElements(<><Route path="/titular/:id/cobrar" element={<Cobro />} /><Route path="/ticket/:id" element={<p>Ticket guardado</p>} /></>), { initialEntries: [{ pathname: '/titular/maria/cobrar', state: sustituye ? { sustituye: 't120' } : null }] })} />
      </DatosSinGuardarProvider></AvisosProvider></ThemeProvider>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}
const talon = () => screen.getByRole('region', { name: 'Vista previa del cobro' })
/** Lo último del talón: lo que se cobra o se devuelve. */
const queda = async (nombre: string) => {
  await screen.findByRole('region', { name: 'Vista previa del cobro' })
  await waitFor(() => expect(within(talon()).getByRole('status').getAttribute('aria-label')).toBe(nombre))
  await waitFor(() => expect(talon().querySelector('[aria-busy]')!.getAttribute('aria-busy')).toBe('false'))
}
const confirmar = () => screen.getByRole<HTMLButtonElement>('button', { name: /^Confirmar/ })
/** jsdom fecha los eventos con el reloj; el navegador, desde que abrió la página, que es con lo que compara el cobro. */
const enter = (x: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...x })
  Object.defineProperty(e, 'timeStamp', { value: performance.now() })
  act(() => { document.body.dispatchEvent(e) })
}
const pausa = () => act(() => new Promise((r) => setTimeout(r, MISMO_IMPULSO_MS + 100)))

describe('el ticket que sustituye al 120, con $500.00 sin devolver', () => {
  it('de $600.00: abre con los meses del anulado, descuenta lo que hay a favor y cobra solo $100.00', async () => {
    const u = montar()
    await queda('A cobrar $100.00')
    expect(screen.getByText('Sustituye al ticket 120 · $500.00 a favor')).toBeTruthy()
    expect(screen.getByText('El saldo se usa en este cobro. Si no se usa antes del mar 29 dic, 10:52, se pierde.')).toBeTruthy()
    expect(talon().textContent).toContain('Total$600.00')
    expect(talon().textContent).toContain('A favor, del ticket 120−$500.00')
    expect(api.vistas[0]).toMatchObject({ sustituyeTicketId: 't120', renglones: [{ tagId: 'tm1', meses: 6 }] })
    // Falta el método, como en cualquier cobro: la diferencia sí se cobra.
    expect(confirmar().disabled).toBe(true)
    await u.click(screen.getByRole('button', { name: 'Tarjeta' }))
    await waitFor(() => expect(confirmar().disabled).toBe(false))
    await u.click(confirmar())
    await screen.findByText('Ticket guardado')
    expect(api.tickets.map((t) => t.cuerpo)).toMatchObject([{ sustituyeTicketId: 't120', metodo: 'tarjeta', totalEsperadoCentavos: 60000 }])
  })

  it('de $500.00: no se cobra ni se devuelve nada, y no pide método', async () => {
    api.meses = 5
    const u = montar()
    await queda('A cobrar $0.00')
    expect(screen.getByText('No se cobra nada: lo cubre el saldo.')).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'Método (Alt M)' })).toBeNull()
    expect(screen.queryByText('Cómo se devuelve')).toBeNull()
    await u.click(confirmar())
    await screen.findByText('Ticket guardado')
    expect(api.tickets).toHaveLength(1)
  })

  it('de $300.00: el cajero devuelve $200.00 al confirmar, sin otra autorización, y dice cómo', async () => {
    api.meses = 3
    const u = montar()
    await queda('A devolver $200.00')
    const como = screen.getByRole('group', { name: 'Cómo se devuelve' })
    expect(within(como).getByRole('button', { pressed: true }).textContent).toBe('Efectivo')
    expect(confirmar().textContent).toContain('Confirmar y devolver $200.00')
    await u.click(within(como).getByRole('button', { name: 'Transferencia' }))
    await queda('A devolver $200.00')
    await waitFor(() => expect(confirmar().disabled).toBe(false))
    await u.click(confirmar())
    await screen.findByText('Ticket guardado')
    expect(api.tickets.map((t) => t.cuerpo)).toMatchObject([{ sustituyeTicketId: 't120', devolucionMetodo: 'transferencia', totalEsperadoCentavos: 30000 }])
  })

  it('si el anulado se pagó con tarjeta, hay que elegir cómo se devuelve', async () => {
    Object.assign(api, { meses: 3, pagado: 'tarjeta' })
    const u = montar()
    await queda('A devolver $200.00')
    expect(confirmar().disabled).toBe(true)
    expect(within(talon()).getByText('Elige cómo se devuelve para confirmar')).toBeTruthy()
    await u.click(within(screen.getByRole('group', { name: 'Cómo se devuelve' })).getByRole('button', { name: 'Efectivo' }))
    await waitFor(() => expect(confirmar().disabled).toBe(false))
  })

  it('doble clic en Confirmar: un solo envío', async () => {
    api.meses = 5
    montar()
    await queda('A cobrar $0.00')
    // Los dos clics antes de que React repinte: el botón todavía no está apagado y solo lo detiene el candado.
    const boton = confirmar()
    act(() => { boton.click(); boton.click() })
    await screen.findByText('Ticket guardado')
    expect(api.tickets).toHaveLength(1)
  })

  it('el Enter que abrió el cobro no lo confirma; uno posterior sí', async () => {
    api.meses = 5
    montar()
    await queda('A cobrar $0.00')
    enter()
    await pausa()
    expect(api.tickets).toHaveLength(0)
    enter()
    await screen.findByText('Ticket guardado')
    expect(api.tickets).toHaveLength(1)
  })

  it.each([['al sustituir', true], ['en un cobro normal', false]])('un rechazo al confirmar dice lo que manda la API, no el detalle del campo: %s', async (_, sustituye) => {
    api.falloTicket = { estado: 422, codigo: 'DESDE_REQUERIDO', mensaje: 'Recarga la página para cobrar.', campos: [{ campo: 'renglones.0.desde', codigo: 'requerido', mensaje: 'Falta el mes desde el que se cobra.' }] }
    const u = montar(sustituye)
    await screen.findByRole('region', { name: 'Vista previa del cobro' })
    await u.click(screen.getByRole('button', { name: 'Tarjeta' }))
    await waitFor(() => expect(confirmar().disabled).toBe(false))
    await u.click(confirmar())
    expect((await within(talon()).findByRole('alert')).textContent).toContain('Recarga la página para cobrar.')
    expect(document.body.textContent).not.toContain('Falta el mes desde')
    expect(screen.queryByText('Ticket guardado')).toBeNull()
  })

  it('salvo en VALIDACION: su mensaje general no dice qué corregir, el del campo sí', async () => {
    api.falloTicket = { estado: 400, codigo: 'VALIDACION', mensaje: 'Hay datos inválidos en la solicitud.', campos: [{ campo: 'ajuste.motivo', codigo: 'maxLength', mensaje: 'El motivo del ajuste es muy largo.' }] }
    const u = montar(false)
    await screen.findByRole('region', { name: 'Vista previa del cobro' })
    await u.click(screen.getByRole('button', { name: 'Tarjeta' }))
    await waitFor(() => expect(confirmar().disabled).toBe(false))
    await u.click(confirmar())
    const alerta = await within(talon()).findByRole('alert')
    expect(alerta.textContent).toContain('El motivo del ajuste es muy largo.')
    expect(alerta.textContent).not.toContain('Hay datos inválidos')
  })

  it('con la caja de hoy cerrada no se devuelve lo que sobra, y lo capturado se conserva', async () => {
    // El texto depende de si el plazo del saldo (29 dic, 10:52 en Monterrey) termina hoy: el reloj se fija en el «hoy» de /configuracion.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-27T18:00:00.000Z'))
    Object.assign(api, { meses: 3, falloTicket: { estado: 409, codigo: 'DIA_CERRADO', mensaje: 'La caja de este día ya se cerró.' } })
    const u = montar()
    await queda('A devolver $200.00')
    await u.click(confirmar())
    expect((await within(talon()).findByRole('alert')).textContent).toContain('La caja de hoy ya está cerrada. Podrás devolver mañana. Hazlo antes del mar 29 dic, 10:52: ahí termina el plazo del saldo.')
    expect(confirmar().textContent).toContain('Confirmar y devolver $200.00')
    expect(screen.queryByText('Ticket guardado')).toBeNull()
  })

  it('si el plazo venció mientras se cobraba, lo dice y no se puede confirmar', async () => {
    api.falloVista = { estado: 422, codigo: 'SUSTITUCION_FUERA_DE_PLAZO', mensaje: 'Ya no se puede cobrar de nuevo.' }
    montar()
    await screen.findByRole('region', { name: 'Vista previa del cobro' })
    expect((await screen.findAllByText('El saldo del ticket 120 ya venció.')).length).toBeGreaterThan(0)
    expect(confirmar().disabled).toBe(true)
  })
})

describe('fuera del cobro abierto desde el anulado', () => {
  it('el cobro normal del mismo titular no dice «a favor» ni manda el ticket', async () => {
    montar(false)
    await queda('Total $100.00')
    expect(document.body.textContent).not.toMatch(/a favor|saldo/i)
    expect(api.vistas[0]).not.toHaveProperty('sustituyeTicketId')
    expect(api.vistas[0]).not.toHaveProperty('devolucionMetodo')
  })

  it('un TAG con la anulación de su ticket por autorizar no se cobra, y se dice cuál', async () => {
    api.avisos = [{ tagId: 'tm1', numero: '10000001', motivo: 'ANULACION_PENDIENTE', anulacion: { solicitudId: 's1', ticketId: 't120', folio: 120 } }]
    montar(false)
    expect(await screen.findByText('El ticket 120 tiene una anulación por autorizar')).toBeTruthy()
    expect(screen.getByText('El TAG 10000001 no se puede cobrar hasta que se resuelva.')).toBeTruthy()
    expect(api.vistas).toEqual([])
    expect(screen.getByRole('button', { name: /Agregar TAG nuevo/ })).toBeTruthy()
  })

  it('si es la casa, tampoco se le agrega un TAG nuevo', async () => {
    Object.assign(api, { avisos: [{ tagId: 'tm1', numero: '10000001', motivo: 'CUBIERTO_POR_CASA' }], casaPorAutorizar: { solicitudId: 's1', ticketId: 't120', folio: 120, unidadId: 'u1', clave: 'SM-12' } })
    montar(false)
    expect(await screen.findByText('La casa SM-12 no se puede cobrar hasta que se resuelva.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Agregar TAG nuevo/ })).toBeNull()
  })
})
