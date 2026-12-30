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

// Spec 033 (T-2, AC-15 a AC-21): el porta TAG gratis en la caja. API simulada con el contrato de keyloop-api PR #127; precios F1:
// mes $90, TAG $200, porta TAG $30. El titular no debe nada: el ticket solo lleva lo que se agrega.
interface Cuerpo {
  alta?: { tags: unknown[] }
  renglones: { meses?: number }[]
  extras?: { nuevoTag?: number; portaTag?: number; portaTagNuevo?: number }
  metodo: string
  totalEsperadoCentavos?: number
}
const api = {
  /** Lo que dice GET /configuracion y lo que decide la API al calcular: pueden no coincidir (configuración vieja). */
  enConfiguracion: false,
  vigente: false,
  falla: false,
  vistas: [] as Cuerpo[],
  tickets: [] as Cuerpo[],
}

const vistaDe = (b: Cuerpo) => {
  const renglon = (tipo: string, cantidad: number, precio: number, importe = cantidad * precio, cantidadRegalo = 0) => ({
    tipo, tagId: null, numero: null, sinNumero: false, desdeMes: null, hastaMes: null, mesesCubiertos: null, mesesCobrados: null, mesesRegalo: 0, cantidadRegalo,
    vigenteHasta: null, cantidad, precioUnitarioCentavos: precio, importeCentavos: importe,
  })
  const nuevos = b.extras?.portaTagNuevo ?? 0
  const gratis = api.vigente ? nuevos : 0
  const cobrados = nuevos - gratis + (b.extras?.portaTag ?? 0)
  const renglones = [
    ...b.renglones.map((r) => renglon('mensual', r.meses ?? 1, 9000)),
    ...(b.extras?.nuevoTag ? [renglon('nuevo_tag', b.extras.nuevoTag, 20000)] : []),
    ...(gratis ? [renglon('porta_tag', gratis, 3000, 0, gratis)] : []),
    ...(cobrados ? [renglon('porta_tag', cobrados, 3000)] : []),
  ]
  const total = renglones.reduce((s, r) => s + r.importeCentavos, 0)
  return { renglones, tags: [], subtotalCentavos: total, ajusteCentavos: 0, descuentoCentavos: 0, extrasCentavos: 0, totalSinIvaCentavos: total, ivaBp: 0, ivaCentavos: 0, totalCentavos: total, portaTagGratis: api.vigente }
}

vi.mock('../shell/Shell', () => ({ useAtajo: () => {} }))
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
  const falsa = async (entrada: Request) => {
    const ruta = new URL(entrada.url).pathname.replace('/api/v1', '')
    const cuerpo = entrada.method === 'POST' ? ((await entrada.clone().json()) as Cuerpo) : null
    if (ruta === '/configuracion') {
      return json(200, { modalidadCobro: 'por_tag', periodoEnCurso: '2026-12', portaTagGratis: api.enConfiguracion, metodosPago: { activos: ['efectivo', 'tarjeta'], porOmision: 'efectivo' } })
    }
    if (ruta === '/tarifas/vigente') return json(200, { id: 'tf', mensualResidente: 9000, nuevoTag: 20000, reposicion: 15000, portaTag: 3000 })
    if (ruta === '/cobro/propuesta') return json(200, { titularId: 'maria', nombre: 'María Ejemplo', renglones: [], avisos: [] })
    if (ruta === '/titulares/maria') return json(200, { id: 'maria', nombre: 'María Ejemplo', tipo: 'proveedor', nota: null, vehiculos: [], tags: [] })
    if (ruta === '/busqueda') return json(200, { resultados: [] })
    if (ruta === '/cobro/vista-previa') {
      api.vistas.push(cuerpo!)
      return api.falla ? json(500, { codigo: 'ERROR_INTERNO', mensaje: 'Algo salió mal.' }) : json(200, vistaDe(cuerpo!))
    }
    if (ruta === '/tickets') {
      api.tickets.push(cuerpo!)
      const vista = vistaDe(cuerpo!)
      if (vista.totalCentavos !== cuerpo!.totalEsperadoCentavos) return json(409, { codigo: 'TOTAL_CAMBIO', mensaje: 'El total cambió.', detalles: { vistaPrevia: vista } })
      return json(201, { ...vista, id: 't1', tagsCreados: [] })
    }
    return json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})

afterEach(() => {
  cleanup()
  Object.assign(api, { enConfiguracion: false, vigente: false, falla: false, vistas: [], tickets: [] })
})

function montar(promo: boolean, alta?: { tags: { numero: string }[] }) {
  api.enConfiguracion = promo
  api.vigente = promo
  const state = alta ? { alta: { nombre: 'María Ejemplo', titularId: 'maria', ...alta } } : null
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ThemeProvider theme={tema}>
        <AvisosProvider>
          <DatosSinGuardarProvider>
            <RouterProvider router={createMemoryRouter(createRoutesFromElements(<>
                <Route path="/titular/:id/cobrar" element={<Cobro />} />
                <Route path="/ticket/:id" element={<p>Ticket guardado</p>} />
              </>), { initialEntries: [{ pathname: '/titular/maria/cobrar', state: estadoDelCobro(state) }] })} />
          </DatosSinGuardarProvider>
        </AvisosProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  )
  return userEvent.setup({ pointerEventsCheck: 0 })
}

const tarjeta = (n: number) => screen.getByRole('group', { name: `TAG nuevo ${n}` })
const casilla = (n: number) => within(tarjeta(n)).getByRole<HTMLInputElement>('checkbox', { name: /^Porta tag/ })
const grupoSuelto = () => screen.getByRole('group', { name: 'Porta tag suelto' })
const suelto = () => within(grupoSuelto()).getByRole<HTMLButtonElement>('button', { name: 'Un porta tag más' })
const sueltoMenos = () => within(grupoSuelto()).getByRole<HTMLButtonElement>('button', { name: 'Un porta tag menos' })
const talon = () => screen.getByRole('region', { name: 'Vista previa del cobro' })
const agregar = async (u: ReturnType<typeof userEvent.setup>, n: number) => {
  await u.click(await screen.findByRole('button', { name: 'Agregar TAG nuevo' }))
  await u.type(within(tarjeta(n)).getByLabelText('Número del TAG nuevo (8 dígitos)'), `1000088${n}`)
}
const conTotal = (total: string) => waitFor(() => {
  expect(within(talon()).getByRole('status').textContent).toBe(total)
  expect(talon().querySelector('[aria-busy]')!.getAttribute('aria-busy')).toBe('false')
})
const extras = () => api.vistas.at(-1)!.extras
const confirmar = () => screen.getByRole<HTMLButtonElement>('button', { name: /^(Confirmar|Reintentar)/ })
/** Spec 034: el método no viene elegido. */
const enEfectivo = (u: ReturnType<typeof userEvent.setup>) => u.click(screen.getByRole('button', { name: 'Efectivo' }))

describe('caja: porta TAG gratis de cada TAG nuevo (spec 033)', () => {
  it('AC-15: con la promo la casilla nace marcada, el talón dice «Porta tag (promo) $0.00» y viaja portaTagNuevo sin portaTag', async () => {
    const u = montar(true)
    await agregar(u, 1)
    expect(casilla(1).checked).toBe(true)
    expect(within(tarjeta(1)).getByText('Porta tag gratis (promo)')).toBeTruthy()
    await conTotal('$290.00')
    expect(within(talon()).getByText('Porta tag (promo)').parentElement!.textContent).toBe('Porta tag (promo)$0.00')
    await enEfectivo(u)
    await u.click(confirmar())
    await screen.findByText('Ticket guardado')
    expect(api.tickets[0]!.extras).toEqual({ nuevoTag: 1, portaTagNuevo: 1 })
  })

  it('AC-16: la que quitó la cajera no se vuelve a marcar al agregar otro TAG ni al cambiar meses o método', async () => {
    const u = montar(true)
    await agregar(u, 1)
    await conTotal('$290.00')
    await u.click(casilla(1))
    await agregar(u, 2)
    await u.click(within(tarjeta(1)).getByRole('button', { name: /^Un mes más/ }))
    await u.click(screen.getByRole('button', { name: 'Tarjeta' }))
    await conTotal('$670.00')
    expect(casilla(1).checked).toBe(false)
    expect(casilla(2).checked).toBe(true)
    expect(api.vistas.at(-1)!.metodo).toBe('tarjeta')
    expect(extras()).toEqual({ nuevoTag: 2, portaTagNuevo: 1 })
  })

  it('AC-17: quitar el del TAG nuevo y agregar el suelto cobra $30: el suelto va en portaTag', async () => {
    const u = montar(true)
    await agregar(u, 1)
    await u.click(casilla(1))
    await u.click(suelto())
    await conTotal('$320.00')
    expect(extras()).toEqual({ nuevoTag: 1, portaTag: 1 })
    expect(within(talon()).getByText('Porta tag').parentElement!.textContent).toBe('Porta tag$30.00')
  })

  it('gratis y suelto juntos: dos renglones y solo se cobra el suelto', async () => {
    const u = montar(true)
    await agregar(u, 1)
    await u.click(suelto())
    await conTotal('$320.00')
    expect(extras()).toEqual({ nuevoTag: 1, portaTagNuevo: 1, portaTag: 1 })
    expect(within(talon()).getByText('Porta tag (promo)')).toBeTruthy()
    expect(within(talon()).getByText('Porta tag')).toBeTruthy()
  })

  it('AC-18: con la promo apagada nace sin marcar y con su precio; marcarla la cobra', async () => {
    const u = montar(false)
    await agregar(u, 1)
    expect(casilla(1).checked).toBe(false)
    expect(within(tarjeta(1)).getByText('Porta tag $30.00')).toBeTruthy()
    await conTotal('$290.00')
    expect(extras()).toEqual({ nuevoTag: 1 })
    await u.click(casilla(1))
    await conTotal('$320.00')
    expect(screen.queryByText(/promo/i)).toBeNull()
  })

  it('AC-19: la configuración decía vigente y la vista previa que no: la casilla sin tocar se desmarca y no cobra', async () => {
    const u = montar(true)
    api.vigente = false
    await agregar(u, 1)
    await conTotal('$290.00')
    expect(casilla(1).checked).toBe(false)
    expect(extras()).toEqual({ nuevoTag: 1 })
    await enEfectivo(u)
    await u.click(confirmar())
    await screen.findByText('Ticket guardado')
    expect(api.tickets).toHaveLength(1)
    expect(api.tickets[0]!.extras).toEqual({ nuevoTag: 1 })
  })

  it('AC-19: la marcada a mano se queda y se cobra aunque la promo se apague', async () => {
    const u = montar(true)
    await agregar(u, 1)
    await conTotal('$290.00')
    await u.click(casilla(1))
    await u.click(casilla(1))
    api.vigente = false
    await u.click(screen.getByRole('button', { name: 'Tarjeta' }))
    await conTotal('$320.00')
    expect(casilla(1).checked).toBe(true)
    expect(extras()).toEqual({ nuevoTag: 1, portaTagNuevo: 1 })
  })

  it('la última vigencia recibida se conserva aunque falle la siguiente vista previa (la casilla no oscila)', async () => {
    const u = montar(true)
    api.vigente = false
    await agregar(u, 1)
    await conTotal('$290.00')
    api.falla = true
    await u.click(screen.getByRole('button', { name: 'Tarjeta' }))
    expect((await within(talon()).findByRole('alert')).textContent).toBe('Algo salió mal.')
    expect(casilla(1).checked).toBe(false)
  })

  it('AC-20: la promo se apaga antes de confirmar: 409, la casilla se desmarca, el total se recalcula y no se confirma solo', async () => {
    const u = montar(true)
    await agregar(u, 1)
    await u.click(suelto())
    await conTotal('$320.00')
    api.vigente = false
    await enEfectivo(u)
    await u.click(confirmar())
    await waitFor(() => expect(casilla(1).checked).toBe(false))
    await conTotal('$320.00')
    expect(within(talon()).getByText('El total cambió.')).toBeTruthy()
    expect(within(talon()).queryByText('Porta tag (promo)')).toBeNull()
    expect(api.tickets).toHaveLength(1)
    // El segundo intento, ya de la cajera, cobra solo el suelto.
    await u.click(confirmar())
    await screen.findByText('Ticket guardado')
    expect(api.tickets[1]!.extras).toEqual({ nuevoTag: 1, portaTag: 1 })
  })
})

describe('porta tag suelto: la cantidad (spec 040, A3)', () => {
  it('dos sueltos viajan en portaTag, el talón dice «× 2» y el gratis del TAG nuevo no cambia', async () => {
    const u = montar(true)
    await agregar(u, 1)
    await u.click(suelto())
    await u.click(suelto())
    await conTotal('$350.00')
    expect(extras()).toEqual({ nuevoTag: 1, portaTagNuevo: 1, portaTag: 2 })
    expect(within(talon()).getByText('Porta tag × 2').parentElement!.textContent).toBe('Porta tag × 2$60.00')
    expect(within(talon()).getByText('Porta tag (promo)').parentElement!.textContent).toBe('Porta tag (promo)$0.00')
    expect(grupoSuelto().textContent).toContain('$60.00')
    expect(casilla(1).checked).toBe(true)
    await enEfectivo(u)
    await u.click(confirmar())
    await screen.findByText('Ticket guardado')
    expect(api.tickets[0]!.extras).toEqual({ nuevoTag: 1, portaTagNuevo: 1, portaTag: 2 })
  })

  it('de 0 a 50: en cada tope el botón se apaga sin perder el foco; en 0 no viaja', async () => {
    const u = montar(false)
    await screen.findByRole('group', { name: 'Porta tag suelto' })
    expect(sueltoMenos().getAttribute('aria-disabled')).toBe('true')
    const mas = suelto()
    for (let i = 0; i < 52; i++) await u.click(mas)
    expect(document.activeElement).toBe(mas)
    expect(mas.getAttribute('aria-disabled')).toBe('true')
    await conTotal('$1,500.00')
    expect(extras()).toEqual({ portaTag: 50 })
    const menos = sueltoMenos()
    for (let i = 0; i < 51; i++) await u.click(menos)
    expect(document.activeElement).toBe(menos)
    await conTotal('—')
    expect(extras()).toEqual({ portaTag: 50 })
  })
})

describe('alta con varios TAGs: una casilla para todos (spec 033)', () => {
  const tags = [{ numero: '10000881' }, { numero: '10000882' }, { numero: '10000883' }]

  it('AC-21: 3 TAGs mandan portaTagNuevo 3; al quitarla no se manda y no se vuelve a marcar', async () => {
    const u = montar(true, { tags })
    const todos = await screen.findByRole<HTMLInputElement>('checkbox', { name: 'Porta tag de los 3 TAGs nuevos: gratis (promo)' })
    expect(todos.checked).toBe(true)
    await conTotal('$870.00')
    expect(extras()).toEqual({ nuevoTag: 3, portaTagNuevo: 3 })
    expect(within(talon()).getByText('Porta tag × 3 (promo)').parentElement!.textContent).toBe('Porta tag × 3 (promo)$0.00')
    await u.click(todos)
    await u.click(screen.getByRole('button', { name: 'Tarjeta' }))
    await waitFor(() => expect(api.vistas.at(-1)).toMatchObject({ metodo: 'tarjeta', extras: { nuevoTag: 3 } }))
    expect(extras()).not.toHaveProperty('portaTagNuevo')
    expect(todos.checked).toBe(false)
  })

  it('un solo TAG lo dice en singular; si la promo se apaga la casilla sale y no se cobra', async () => {
    const u = montar(true, { tags: tags.slice(0, 1) })
    expect(await screen.findByRole('checkbox', { name: 'Porta tag del TAG nuevo: gratis (promo)' })).toBeTruthy()
    await conTotal('$290.00')
    api.vigente = false
    await u.click(screen.getByRole('button', { name: 'Tarjeta' }))
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: /gratis \(promo\)/ })).toBeNull())
    await conTotal('$290.00')
    expect(extras()).toEqual({ nuevoTag: 1 })
  })

  it('AC-18: con la promo apagada no hay casilla en el alta', async () => {
    montar(false, { tags })
    await screen.findByRole('region', { name: 'Vista previa del cobro' })
    await conTotal('$870.00')
    expect(screen.queryAllByRole('checkbox')).toEqual([])
    expect(extras()).toEqual({ nuevoTag: 3 })
  })
})
