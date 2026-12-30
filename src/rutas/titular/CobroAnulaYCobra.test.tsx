// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, createRoutesFromElements, Route, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import { DatosSinGuardarProvider } from '../../componentes/DatosSinGuardar'
import { tema } from '../../tema/tema'
import { Cobro } from './Cobro'
import { estadoDelCobro } from './porCobrar.pruebas'

// Spec 052 (docs/diseno/052, frames 05 a 12): el ticket 98, vigente, se cobró en $500.00 (5 meses de $100.00). «Anular y cobrar de nuevo» lo
// anula al confirmar el cobro nuevo, en el mismo POST. API simulada: las cuentas las hace ella, con todo el total a favor. Datos ficticios.
interface Cuerpo { metodo: string; anulaTicketId?: string; motivoAnulacion?: string; sustituyeTicketId?: string; devolucionMetodo?: string; renglones: { tagId?: string; meses: number }[] }
type Fallo = { estado: number; codigo: string; mensaje: string; detalles?: object }
const MOTIVO = 'Se cobraron 5 meses y solo eran 2'
const inicial = () => ({
  pagado: 'efectivo',
  propuestas: [] as string[], vistas: [] as Cuerpo[], tickets: [] as { cuerpo: Cuerpo; llave: string | null }[],
  falloVista: null as Fallo | null, falloTicket: null as Fallo | null,
})
const api = inicial()

const vistaDe = (b: Cuerpo) => {
  const total = b.renglones.reduce((t, r) => t + r.meses * 10000, 0)
  const aFavor = b.anulaTicketId ? 50000 : 0
  return {
    renglones: b.renglones.map((r) => ({ tipo: 'mensual', tagId: r.tagId, numero: '10000001', sinNumero: false, desdeMes: '2026-11', hastaMes: '2026-12', mesesCubiertos: r.meses, mesesCobrados: r.meses, mesesRegalo: 0, cantidadRegalo: 0, vigenteHasta: null, cantidad: r.meses, precioUnitarioCentavos: 10000, importeCentavos: r.meses * 10000 })),
    tags: [], subtotalCentavos: total, ajusteCentavos: 0, descuentoCentavos: 0, extrasCentavos: 0, totalSinIvaCentavos: total, ivaBp: 0, ivaCentavos: 0, totalCentavos: total, portaTagGratis: false,
    saldoAFavorCentavos: aFavor, saldoAplicadoCentavos: Math.min(aFavor, total), porCobrarCentavos: Math.max(0, total - aFavor), porDevolverCentavos: Math.max(0, aFavor - total), saldoVenceEn: null,
  }
}
/** El 98, todavía vigente: no trae saldo ni TAGs reutilizables (eso lo dice la propuesta). */
const vigente = () => ({
  id: 't98', folio: 98, estado: 'vigente', metodo: api.pagado, totalCentavos: 50000, tags: [{ tagId: 'tm1', numero: '10000001' }], tagsReutilizables: [], sustituidoPor: null,
  renglones: [{ tipo: 'mensual', tagId: 'tm1', numero: '10000001', cantidad: 5, mesesCubiertos: 5, vigenteHasta: null }],
  saldoSinDevolver: null, plazoCobrarDeNuevo: null, plazoAnular: { hasta: '2026-12-30T17:10:00.000Z', vencido: false }, anulacionPendiente: null, anulacionSinAutorizacion: false,
})

vi.mock('../shell/Shell', () => ({ useAtajo: () => undefined }))
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
  const falsa = async (entrada: Request) => {
    const url = new URL(entrada.url)
    const ruta = url.pathname.replace('/api/v1', '')
    const cuerpo = entrada.method === 'POST' ? ((await entrada.clone().json()) as Cuerpo) : null
    if (ruta === '/configuracion') return json(200, { modalidadCobro: 'por_tag', periodoEnCurso: '2026-12', hoy: '2026-12-29', portaTagGratis: false, metodosPago: { activos: ['efectivo', 'tarjeta', 'transferencia'], porOmision: 'efectivo' } })
    if (ruta === '/tarifas/vigente') return json(200, { id: 'tf', mensualResidente: 10000, nuevoTag: 20000, reposicion: 15000, portaTag: 3000 })
    if (ruta === '/cobro/propuesta') {
      api.propuestas.push(url.search)
      // Como si el 98 ya estuviera anulado: el TAG vuelve a deber desde noviembre.
      const debe = { tagId: 'tm1', numero: '10000001', estadoActual: 'MOROSO', suspensionActual: null, esquema: 'mensual', desdeMes: '2026-11', meses: 2, vigenteHastaSugerida: null, anualidad: null, reanuda: null }
      return json(200, { titularId: 'maria', nombre: 'María Ejemplo', avisos: [], renglones: [debe], tagsReutilizables: [] })
    }
    if (ruta === '/titulares/maria') return json(200, { id: 'maria', nombre: 'María Ejemplo', tipo: 'residente', nota: null, vehiculos: [], tags: [] })
    if (ruta === '/tickets/t98') return json(200, vigente())
    if (ruta === '/cobro/vista-previa') { api.vistas.push(cuerpo!); return api.falloVista ? json(api.falloVista.estado, api.falloVista) : json(200, vistaDe(cuerpo!)) }
    if (ruta === '/tickets') {
      api.tickets.push({ cuerpo: cuerpo!, llave: entrada.headers.get('Idempotency-Key') })
      return api.falloTicket ? json(api.falloTicket.estado, api.falloTicket) : json(201, { ...vistaDe(cuerpo!), id: 't101', tagsCreados: [] })
    }
    return json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})

afterEach(() => { cleanup(); Object.assign(api, inicial()) })

function montar(meses = 2) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ThemeProvider theme={tema}><AvisosProvider><DatosSinGuardarProvider>
        <RouterProvider router={createMemoryRouter(createRoutesFromElements(<>
            <Route path="/titular/:id/cobrar" element={<Cobro />} />
            <Route path="/ticket/:id" element={<p>Ticket abierto</p>} />
              </>), { initialEntries: [{ pathname: '/titular/maria/cobrar', state: estadoDelCobro({ anula: 't98', motivo: `  ${MOTIVO} ` }) }] })} />
      </DatosSinGuardarProvider></AvisosProvider></ThemeProvider>
    </QueryClientProvider>,
  )
  const u = userEvent.setup()
  // El cobro abre con los 5 meses del 98; se corrigen con «−» o «+».
  const ajustar = async () => {
    await screen.findByRole('region', { name: 'Vista previa del cobro' })
    for (let i = 5; i > meses; i--) await u.click(screen.getByRole('button', { name: 'Un mes menos para 10000001' }))
    for (let i = 5; i < meses; i++) await u.click(screen.getByRole('button', { name: 'Un mes más para 10000001' }))
  }
  return { u, ajustar }
}
const talon = () => screen.getByRole('region', { name: 'Vista previa del cobro' })
const queda = async (nombre: string) => {
  await waitFor(() => expect(within(talon()).getByRole('status').getAttribute('aria-label')).toBe(nombre))
  await waitFor(() => expect(talon().querySelector('[aria-busy]')!.getAttribute('aria-busy')).toBe('false'))
}
const confirmar = () => within(talon()).getByRole<HTMLButtonElement>('button', { name: /^(Anular y|Reintentar)/ })

describe('anular el 98 y cobrar de nuevo, con sus $500.00 a favor', () => {
  it('500 → 200: se devuelven $300.00 en efectivo y un solo POST anula y cobra', async () => {
    const { ajustar } = montar(2)
    await ajustar()
    await queda('A devolver $300.00')
    const aviso = screen.getByText('Anula el ticket 98 · $500.00 a favor').closest('[role="note"]')!
    expect(aviso.textContent).toContain('Se anula al confirmar este cobro. Si cancelas, el ticket 98 sigue vigente.')
    expect(aviso.textContent).toContain(`Motivo: ${MOTIVO}`)
    expect(document.body.textContent).not.toContain('Sustituye al ticket')
    expect(api.propuestas[0]).toContain('anulaTicketId=t98')
    expect(api.vistas.at(-1)).toMatchObject({ anulaTicketId: 't98', motivoAnulacion: MOTIVO })
    expect(api.vistas.at(-1)).not.toHaveProperty('sustituyeTicketId')
    expect(within(screen.getByRole('group', { name: 'Cómo se devuelve' })).getByRole('button', { pressed: true }).textContent).toBe('Efectivo')
    expect(confirmar().textContent).toContain('Anular y devolver $300.00')
    await waitFor(() => expect(confirmar().disabled).toBe(false))
    // Dos clics antes del repintado: el candado de siempre deja pasar uno.
    const boton = confirmar()
    act(() => { boton.click(); boton.click() })
    await screen.findByText('Ticket abierto')
    expect(api.tickets).toHaveLength(1)
    expect(api.tickets[0]!.cuerpo).toMatchObject({ anulaTicketId: 't98', motivoAnulacion: MOTIVO, devolucionMetodo: 'efectivo', totalEsperadoCentavos: 20000 })
    expect(api.tickets[0]!.cuerpo).not.toHaveProperty('sustituyeTicketId')
  })

  it('500 → 700: faltan $200.00 y se cobran con el método de pago', async () => {
    const { u, ajustar } = montar(7)
    await ajustar()
    await queda('A cobrar $200.00')
    expect(screen.queryByText('Cómo se devuelve')).toBeNull()
    expect(confirmar().textContent).toContain('Anular y cobrar')
    expect(confirmar().disabled).toBe(true)
    await u.click(screen.getByRole('button', { name: 'Tarjeta' }))
    await waitFor(() => expect(confirmar().disabled).toBe(false))
    await u.click(confirmar())
    await screen.findByText('Ticket abierto')
    expect(api.tickets[0]!.cuerpo).toMatchObject({ anulaTicketId: 't98', metodo: 'tarjeta', totalEsperadoCentavos: 70000 })
  })

  it('cubre justo: «Anular y confirmar», sin método', async () => {
    const { ajustar } = montar(5)
    await ajustar()
    await queda('A cobrar $0.00')
    expect(confirmar().textContent).toContain('Anular y confirmar')
  })

  it.each([
    ['tarjeta', 'Se pagó con tarjeta: lo que sobre se devuelve en efectivo o por transferencia.'],
    ['en_linea', 'Se pagó en línea: lo que sobre no se regresa por Openpay; se devuelve en efectivo o por transferencia.'],
  ])('pagado %s: lo dice, y no propone cómo se devuelve', async (pagado, texto) => {
    api.pagado = pagado
    const { u, ajustar } = montar(2)
    await ajustar()
    await queda('A devolver $300.00')
    expect(screen.getByText(texto)).toBeTruthy()
    const como = screen.getByRole('group', { name: 'Cómo se devuelve' })
    expect(within(como).getAllByRole('button').map((b) => b.textContent)).toEqual(['Efectivo', 'Transferencia'])
    expect(within(como).queryByRole('button', { pressed: true })).toBeNull()
    expect(confirmar().disabled).toBe(true)
    await u.click(within(como).getByRole('button', { name: 'Transferencia' }))
    await waitFor(() => expect(confirmar().disabled).toBe(false))
    await u.click(confirmar())
    await screen.findByText('Ticket abierto')
    expect(api.tickets[0]!.cuerpo).toMatchObject({ anulaTicketId: 't98', devolucionMetodo: 'transferencia' })
  })

  it('Cancelar vuelve al ticket 98, que sigue vigente', async () => {
    const { u } = montar()
    await screen.findByRole('region', { name: 'Vista previa del cobro' })
    await u.click(within(talon()).getByRole('button', { name: /^Cancelar/ }))
    await screen.findByText('Ticket abierto')
    expect(api.tickets).toEqual([])
  })
})

describe('si falla, no se anuló ni se cobró', () => {
  const rechazo = async (fallo: Fallo, meses = 2) => {
    api.falloTicket = fallo
    const { u, ajustar } = montar(meses)
    await ajustar()
    await queda(meses < 5 ? 'A devolver $300.00' : 'A cobrar $200.00')
    if (meses > 5) await u.click(screen.getByRole('button', { name: 'Efectivo' }))
    await waitFor(() => expect(confirmar().disabled).toBe(false))
    await u.click(confirmar())
    const alerta = await within(talon()).findByRole('alert')
    expect(alerta.textContent).toContain('No se anuló ni se cobró')
    expect(screen.queryByText('Ticket abierto')).toBeNull()
    return alerta
  }

  it('caja cerrada con dinero por devolver', async () => {
    const alerta = await rechazo({ estado: 409, codigo: 'DIA_CERRADO', mensaje: 'La caja de este día ya se cerró.' })
    expect(alerta.textContent).toContain('La caja de hoy ya está cerrada: no se pueden devolver $300.00. El ticket 98 sigue vigente. Si el cobro nuevo no sale por menos, sí se puede.')
  })

  it('otra caja ya lo anuló y lo cobró: dice en qué ticket y lo enlaza', async () => {
    const alerta = await rechazo({ estado: 409, codigo: 'TICKET_YA_SUSTITUIDO', mensaje: 'El ticket 98 ya lo sustituyó el ticket 102.', detalles: { sustituidoPor: { id: 't102', folio: 102, estado: 'vigente', puedeVerlo: true } } })
    expect(alerta.textContent).toContain('El ticket 98 ya se anuló y se cobró de nuevo en el ticket 102. No se cobró otra vez.')
    expect(within(alerta).getByRole('link', { name: 'Ver el ticket 102' }).getAttribute('href')).toBe('/ticket/t102')
  })

  it('anulación pendiente', async () => {
    const alerta = await rechazo({ estado: 409, codigo: 'SOLICITUD_PENDIENTE', mensaje: 'El ticket 98 tiene una anulación por autorizar.' }, 7)
    expect(alerta.textContent).toContain('El ticket 98 tiene una anulación pendiente. Primero se autoriza o se rechaza. El ticket 98 sigue vigente.')
  })

  it('plazo de anular vencido: con la hora de la privada', async () => {
    const alerta = await rechazo({ estado: 422, codigo: 'ANULACION_FUERA_DE_PLAZO', mensaje: 'Ya no se puede anular el ticket 98.', detalles: { folio: 98, hasta: '2026-12-30T17:10:00.000Z' } }, 7)
    expect(alerta.textContent).toContain('Ya no se puede anular el ticket 98: el plazo terminó el mié 30 dic, 11:10. Sigue vigente.')
  })

  it('un rechazo de siempre dice lo de la API', async () => {
    const alerta = await rechazo({ estado: 422, codigo: 'TICKET_NO_ANULABLE', mensaje: 'Solo se anulan tickets vigentes.' })
    expect(alerta.textContent).toContain('Solo se anulan tickets vigentes.')
  })
})
