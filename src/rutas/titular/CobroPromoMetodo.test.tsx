// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, createRoutesFromElements, Route, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import { DatosSinGuardarProvider } from '../../componentes/DatosSinGuardar'
import { tema } from '../../tema/tema'
import { Cobro } from './Cobro'
import { estadoDelCobro } from './porCobrar.pruebas'

// Cada promo aplica solo con los métodos que aceptó el administrador; la API calcula con el método del borrador. API simulada: el mes
// de regalo acepta efectivo y transferencia; mes $90.
interface Renglon { tagId?: string; tagIndiceAlta?: number; esquema: string; meses?: number; desde?: string }
interface Cuerpo { metodo: string; renglones: Renglon[]; extras?: { nuevoTag?: number; portaTagNuevo?: number }; totalEsperadoCentavos?: number }
const api = { tipo: 'residente', propuesta: [] as unknown[], casa: undefined as unknown, vistas: [] as Cuerpo[], tickets: [] as Cuerpo[], porOmision: 'efectivo', portaMetodos: undefined as string[] | undefined, activos: ['efectivo', 'tarjeta', 'transferencia'], mesMetodos: undefined as string[] | undefined }
const REGALO = ['efectivo', 'transferencia']

/** El renglón de un TAG existente en la propuesta: paga desde dic 2026. */
const renglonDe = (cambio: object = {}) => ({
  tagId: 't1', numero: '10000001', estadoActual: 'OK', suspensionActual: null, esquema: 'mensual', desdeMes: '2026-12', meses: 1, vigenteHastaSugerida: null,
  anualidad: { desde: '2026-12', hasta: '2027-11', vencidas: null }, ...cambio,
})

/** Los atajos de la pantalla (Alt A…), para pulsarlos aquí. */
const atajos: Record<string, () => void> = {}
vi.mock('../shell/Shell', () => ({ useAtajo: (id: string, f: () => void) => { atajos[id] = f } }))
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
  const vistaDe = (b: Cuerpo) => {
    const base = { tagId: null, numero: null, sinNumero: false, desdeMes: null, hastaMes: null, mesesCubiertos: null, mesesCobrados: null, mesesRegalo: 0, cantidadRegalo: 0, vigenteHasta: null, cantidad: 1 }
    const renglones = [
      ...b.renglones.map((r) => (r.esquema === 'anual'
        ? REGALO.includes(b.metodo)
          ? { ...base, tipo: 'anual', desdeMes: '2026-12', hastaMes: '2027-11', mesesCubiertos: 12, mesesCobrados: 11, mesesRegalo: 1, precioUnitarioCentavos: 9000, importeCentavos: 99000 }
          : { ...base, tipo: 'anual', desdeMes: '2026-12', hastaMes: '2027-11', mesesCubiertos: 12, mesesCobrados: 12, mesesRegalo: 0, precioUnitarioCentavos: 9000, importeCentavos: 108000 }
        : { ...base, tipo: 'mensual', mesesCobrados: r.meses, precioUnitarioCentavos: 9000, importeCentavos: (r.meses ?? 0) * 9000 })),
      ...(b.extras?.nuevoTag ? [{ ...base, tipo: 'nuevo_tag', precioUnitarioCentavos: 20000, importeCentavos: 20000 }] : []),
    ]
    const total = renglones.reduce((s, r) => s + r.importeCentavos, 0)
    return { renglones, tags: [], subtotalCentavos: total, ajusteCentavos: 0, descuentoCentavos: 0, extrasCentavos: 0, totalSinIvaCentavos: total, ivaBp: 0, ivaCentavos: 0, totalCentavos: total, portaTagGratis: false }
  }
  const falsa = async (entrada: Request) => {
    const ruta = new URL(entrada.url).pathname.replace('/api/v1', '')
    const cuerpo = entrada.method === 'POST' ? ((await entrada.clone().json()) as Cuerpo) : null
    if (ruta === '/configuracion') {
      return json(200, {
        modalidadCobro: 'por_tag', periodoEnCurso: '2026-12', metodosPago: { activos: api.activos, porOmision: api.porOmision }, ...(api.mesMetodos ? { mesRegaloMetodos: api.mesMetodos } : {}),
        portaTagGratis: !!api.portaMetodos, ...(api.portaMetodos ? { portaTagGratisMetodos: api.portaMetodos } : {}),
      })
    }
    if (ruta === '/tarifas/vigente') return json(200, { id: 'tf', mensualResidente: 9000, nuevoTag: 20000, reposicion: 15000, portaTag: 3000 })
    if (ruta === '/cobro/propuesta') return json(200, { titularId: 'maria', nombre: 'María Ejemplo', renglones: api.propuesta, avisos: [], cuotaCasa: api.casa })
    if (ruta === '/titulares/maria') return json(200, { id: 'maria', nombre: 'María Ejemplo', tipo: api.tipo, nota: null, vehiculos: [], tags: [] })
    if (ruta === '/busqueda') return json(200, { resultados: [] })
    if (ruta === '/cobro/vista-previa') { api.vistas.push(cuerpo!); return json(200, { ...vistaDe(cuerpo!), portaTagGratis: !!api.portaMetodos && api.portaMetodos.includes(cuerpo!.metodo) }) }
    if (ruta === '/tickets') { api.tickets.push(cuerpo!); return json(201, { ...vistaDe(cuerpo!), id: 't1', tagsCreados: [] }) }
    return json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})

afterEach(() => {
  cleanup()
  Object.assign(api, { tipo: 'residente', propuesta: [], casa: undefined, vistas: [], tickets: [], porOmision: 'efectivo', portaMetodos: undefined, activos: ['efectivo', 'tarjeta', 'transferencia'], mesMetodos: undefined })
})

function montar(alta?: object) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ThemeProvider theme={tema}>
        <AvisosProvider>
          <DatosSinGuardarProvider>
            <RouterProvider router={createMemoryRouter(createRoutesFromElements(<>
                <Route path="/alta/cobrar" element={<Cobro />} />
                <Route path="/titular/:id/cobrar" element={<Cobro />} />
                <Route path="/ticket/:id" element={<p>Ticket guardado</p>} />
              </>), { initialEntries: [alta ? { pathname: '/alta/cobrar', state: estadoDelCobro({ alta }) } : '/titular/maria/cobrar'] })} />
          </DatosSinGuardarProvider>
        </AvisosProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  )
  return userEvent.setup({ pointerEventsCheck: 0 })
}

const talon = () => screen.getByRole('region', { name: 'Vista previa del cobro' })
const conTotal = (total: string) => waitFor(() => {
  expect(within(talon()).getByRole('status').textContent).toBe(total)
  expect(talon().querySelector('[aria-busy]')!.getAttribute('aria-busy')).toBe('false')
}, { timeout: 3000 })
const metodo = (nombre: string) => screen.getByRole('button', { name: nombre })
const AVISO = 'El mes de regalo no aplica con tarjeta.'

describe('promos según el método de pago', () => {
  it('anualidad: con tarjeta cobra 12 y lo dice; al volver a efectivo regresa a 11 sin perder la anualidad', async () => {
    api.propuesta = [renglonDe()]
    const u = montar()
    await u.click(await screen.findByRole('button', { name: 'Anualidad' }))
    // Sin método elegido se ve la promo como hoy.
    await conTotal('$990.00')
    expect(talon().textContent).toContain('Promo: 1 mes de regalo')
    expect(screen.queryByText(AVISO)).toBeNull()

    await u.click(metodo('Tarjeta'))
    await conTotal('$1,080.00')
    expect(api.vistas.at(-1)!.metodo).toBe('tarjeta')
    expect(talon().textContent).not.toContain('Promo: 1 mes de regalo')
    expect(await screen.findByText(AVISO)).toBeTruthy()

    await u.click(metodo('Efectivo'))
    await conTotal('$990.00')
    expect(screen.queryByText(AVISO)).toBeNull()
    expect(screen.getByRole('button', { name: 'Anualidad' }).getAttribute('aria-pressed')).toBe('true')

    await u.click(metodo('Tarjeta'))
    await conTotal('$1,080.00')
    await u.click(screen.getByRole('button', { name: /^Confirmar/ }))
    await screen.findByText('Ticket guardado')
    expect(api.tickets.at(-1)).toMatchObject({ metodo: 'tarjeta', totalEsperadoCentavos: 108000 })
  })

  it('con `mesRegaloMetodos` de la configuración avisa sin haber probado otro método (solo tarjeta en la caja)', async () => {
    api.propuesta = [renglonDe()]
    api.porOmision = 'tarjeta'
    api.activos = ['tarjeta']
    api.mesMetodos = REGALO
    const u = montar()
    await u.click(await screen.findByRole('button', { name: 'Anualidad' }))
    await conTotal('$1,080.00')
    expect((await screen.findByText(AVISO)).getAttribute('role')).toBe('status')
    expect(api.vistas.every((v) => v.metodo === 'tarjeta')).toBe(true)
  })

  it('porta TAG gratis: sin método calcula con uno que lo acepta; con tarjeta no va gratis y lo dice', async () => {
    api.porOmision = 'tarjeta'
    api.portaMetodos = ['efectivo', 'transferencia']
    const u = montar()
    await u.click(await screen.findByRole('button', { name: 'Agregar TAG nuevo' }))
    await u.type(screen.getByLabelText('Número del TAG nuevo (8 dígitos)'), '10000009')
    await waitFor(() => expect(api.vistas.at(-1)?.extras?.portaTagNuevo).toBe(1))
    expect(api.vistas.at(-1)!.metodo).toBe('efectivo')
    expect(screen.getByLabelText('Porta tag gratis (promo)')).toBeTruthy()

    await u.click(metodo('Tarjeta'))
    expect(await screen.findByText('El porta TAG gratis no aplica con tarjeta.')).toBeTruthy()
    await waitFor(() => expect(api.vistas.at(-1)!.metodo).toBe('tarjeta'))
    await u.click(metodo('Transferencia'))
    await waitFor(() => expect(screen.queryByText('El porta TAG gratis no aplica con tarjeta.')).toBeNull())
    expect(screen.getByLabelText('Porta tag gratis (promo)')).toBeTruthy()
  })

  it('API anterior sin métodos del porta TAG: calcula con el de omisión, como antes', async () => {
    api.porOmision = 'tarjeta'
    const u = montar()
    await u.click(await screen.findByRole('button', { name: 'Agregar TAG nuevo' }))
    await u.type(screen.getByLabelText('Número del TAG nuevo (8 dígitos)'), '10000009')
    await waitFor(() => expect(api.vistas.length).toBeGreaterThan(0))
    expect(api.vistas.at(-1)!.metodo).toBe('tarjeta')
  })
})
