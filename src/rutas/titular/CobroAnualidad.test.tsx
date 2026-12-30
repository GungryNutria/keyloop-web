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

// Spec 040 (A2): «+» o ↑ hasta 12 meses es la anualidad, que es lo único a lo que la API le da la promo. API simulada; mes $90, TAG $200.
interface Renglon { tagId?: string; tagIndiceAlta?: number; esquema: string; meses?: number; desde?: string }
interface Cuerpo { renglones: Renglon[]; extras?: { nuevoTag?: number }; totalEsperadoCentavos?: number }
const api = { tipo: 'residente', propuesta: [] as unknown[], casa: undefined as unknown, vistas: [] as Cuerpo[], tickets: [] as Cuerpo[] }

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
        ? { ...base, tipo: 'anual', desdeMes: '2026-12', hastaMes: '2027-11', mesesCubiertos: 12, mesesCobrados: 11, mesesRegalo: 1, precioUnitarioCentavos: 9000, importeCentavos: 99000 }
        : { ...base, tipo: 'mensual', mesesCobrados: r.meses, precioUnitarioCentavos: 9000, importeCentavos: (r.meses ?? 0) * 9000 })),
      ...(b.extras?.nuevoTag ? [{ ...base, tipo: 'nuevo_tag', precioUnitarioCentavos: 20000, importeCentavos: 20000 }] : []),
    ]
    const total = renglones.reduce((s, r) => s + r.importeCentavos, 0)
    return { renglones, tags: [], subtotalCentavos: total, ajusteCentavos: 0, descuentoCentavos: 0, extrasCentavos: 0, totalSinIvaCentavos: total, ivaBp: 0, ivaCentavos: 0, totalCentavos: total, portaTagGratis: false }
  }
  const falsa = async (entrada: Request) => {
    const ruta = new URL(entrada.url).pathname.replace('/api/v1', '')
    const cuerpo = entrada.method === 'POST' ? ((await entrada.clone().json()) as Cuerpo) : null
    if (ruta === '/configuracion') return json(200, { modalidadCobro: api.casa ? 'por_casa' : 'por_tag', periodoEnCurso: '2026-12', portaTagGratis: false, metodosPago: { activos: ['efectivo'], porOmision: 'efectivo' } })
    if (ruta === '/tarifas/vigente') return json(200, { id: 'tf', mensualResidente: 9000, nuevoTag: 20000, reposicion: 15000, portaTag: 3000 })
    if (ruta === '/cobro/propuesta') return json(200, { titularId: 'maria', nombre: 'María Ejemplo', renglones: api.propuesta, avisos: [], cuotaCasa: api.casa })
    if (ruta === '/titulares/maria') return json(200, { id: 'maria', nombre: 'María Ejemplo', tipo: api.tipo, nota: null, vehiculos: [], tags: [] })
    if (ruta === '/busqueda') return json(200, { resultados: [] })
    if (ruta === '/cobro/vista-previa') { api.vistas.push(cuerpo!); return json(200, vistaDe(cuerpo!)) }
    if (ruta === '/tickets') { api.tickets.push(cuerpo!); return json(201, { ...vistaDe(cuerpo!), id: 't1', tagsCreados: [] }) }
    return json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})

afterEach(() => {
  cleanup()
  Object.assign(api, { tipo: 'residente', propuesta: [], casa: undefined, vistas: [], tickets: [] })
})

const ALTA = { nombre: 'Rosa Pendiente', titular: { tipo: 'residente', nombre: 'Rosa Pendiente', celular: '5555550102', unidadId: 'u102' }, tags: [{ numero: '10000009' }] }
function montar(alta?: typeof ALTA) {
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

const mas = () => screen.getByRole<HTMLButtonElement>('button', { name: /^Un mes más para/ })
const menos = () => screen.getByRole<HTMLButtonElement>('button', { name: /^Un mes menos para/ })
const meses = () => screen.getByRole('group', { name: /^Meses de/ }).textContent
const anualidad = () => screen.getByRole('button', { name: 'Anualidad' }).getAttribute('aria-pressed')
const talon = () => screen.getByRole('region', { name: 'Vista previa del cobro' })
const conTotal = (total: string) => waitFor(() => {
  expect(within(talon()).getByRole('status').textContent).toBe(total)
  expect(talon().querySelector('[aria-busy]')!.getAttribute('aria-busy')).toBe('false')
}, { timeout: 3000 })
const anuncio = () => document.getElementById('anuncio-meses')!.textContent
type Usuario = ReturnType<typeof userEvent.setup>
const veces = async (n: number, f: () => Promise<void>) => { for (let i = 0; i < n; i++) await f() }
/** El mismo botón, sin buscarlo en cada clic: así también se ve que nunca se desmonta. */
const pulsarMas = (u: Usuario, n: number) => { const boton = mas(); return veces(n, () => u.click(boton)) }
const confirmar = async (u: Usuario) => {
  await u.click(screen.getByRole('button', { name: /^Confirmar/ }))
  await screen.findByText('Ticket guardado')
}
const agregar = async (u: Usuario) => {
  await u.click(await screen.findByRole('button', { name: 'Agregar TAG nuevo' }))
  await u.type(screen.getByLabelText('Número del TAG nuevo (8 dígitos)'), '10000009')
}

describe('A2: 12 meses con «+» o ↑ es la anualidad (spec 040)', () => {
  it('TAG nuevo de un residente: 11 clics en «+» mandan esquema anual a la vista previa y al ticket, con la promo', async () => {
    const u = montar()
    await agregar(u)
    await pulsarMas(u, 11)
    expect(meses()).toContain('12 meses')
    expect(anualidad()).toBe('true')
    await conTotal('$1,190.00')
    expect(api.vistas.at(-1)!.renglones).toEqual([{ tagIndiceAlta: 0, esquema: 'anual' }])
    expect(talon().textContent).toContain('Promo: 1 mes de regalo')
    expect(anuncio()).toBe('Anualidad, dic 2026 a nov 2027')
    // El foco se queda en «+», que se apaga sin soltarlo; otro clic no hace nada.
    expect(document.activeElement).toBe(mas())
    expect(mas().getAttribute('aria-disabled')).toBe('true')
    await u.click(mas())
    expect(meses()).toContain('12 meses')
    await confirmar(u)
    expect(api.tickets.map((t) => t.renglones)).toEqual([[{ tagIndiceAlta: 0, esquema: 'anual' }]])
  })

  it('en el alta (/alta/cobrar), con ↑; ↓ regresa a 11 mensualidades', async () => {
    const u = montar(ALTA)
    await waitFor(() => expect(mas()).toBeTruthy())
    screen.getByRole('group', { name: 'TAG 10000009' }).focus()
    await veces(11, () => u.keyboard('{ArrowUp}'))
    expect(anualidad()).toBe('true')
    await conTotal('$1,190.00')
    expect(api.vistas.at(-1)!.renglones).toEqual([{ tagIndiceAlta: 0, esquema: 'anual' }])
    await u.keyboard('{ArrowDown}')
    expect(meses()).toContain('11 meses')
    expect(anualidad()).toBe('false')
    expect(anuncio()).toBe('11 meses, dic 2026 a oct 2027')
    await conTotal('$1,190.00')
    expect(api.vistas.at(-1)!.renglones).toEqual([{ tagIndiceAlta: 0, esquema: 'mensual', meses: 11 }])
    await u.keyboard('{ArrowUp}')
    await waitFor(() => expect(api.vistas.at(-1)!.renglones).toEqual([{ tagIndiceAlta: 0, esquema: 'anual' }]))
    await conTotal('$1,190.00')
    await confirmar(u)
    expect(api.tickets[0]!.renglones).toEqual([{ tagIndiceAlta: 0, esquema: 'anual' }])
  })

  it('«−» desde Anualidad regresa a 11, también si se eligió con su botón desde 1 mes', async () => {
    const u = montar()
    await agregar(u)
    await u.click(screen.getByRole('button', { name: 'Anualidad' }))
    await u.click(menos())
    expect(meses()).toContain('11 meses')
    expect(anualidad()).toBe('false')
    expect(document.activeElement).toBe(menos())
  })

  it('TAG existente sin meses vencidos: igual, con el mes desde el que se cobra', async () => {
    api.propuesta = [renglonDe()]
    const u = montar()
    await waitFor(() => expect(mas()).toBeTruthy())
    await pulsarMas(u, 11)
    await conTotal('$990.00')
    expect(api.vistas.at(-1)!.renglones).toEqual([{ tagId: 't1', esquema: 'anual', desde: '2026-12' }])
  })

  it('con meses vencidos, 12 siguen siendo mensualidades; en Anualidad «−» queda apagado', async () => {
    api.propuesta = [renglonDe({ estadoActual: 'SUSPENDER', desdeMes: '2026-10', meses: 3, anualidad: { desde: '2026-12', hasta: '2027-11', vencidas: { desde: '2026-10', meses: 2 } } })]
    const u = montar()
    await waitFor(() => expect(mas()).toBeTruthy())
    await pulsarMas(u, 9)
    expect(meses()).toContain('12 meses')
    expect(anualidad()).toBe('false')
    await conTotal('$1,080.00')
    expect(api.vistas.at(-1)!.renglones).toEqual([{ tagId: 't1', esquema: 'mensual', desde: '2026-10', meses: 12 }])
    await u.click(screen.getByRole('button', { name: 'Anualidad' }))
    expect(menos().disabled).toBe(true)
  })

  it('proveedor: 12 siguen siendo mensualidades', async () => {
    api.tipo = 'proveedor'
    const u = montar()
    await agregar(u)
    await pulsarMas(u, 11)
    expect(meses()).toContain('12 meses')
    await conTotal('$1,280.00')
    expect(api.vistas.at(-1)!.renglones).toEqual([{ tagIndiceAlta: 0, esquema: 'mensual', meses: 12 }])
  })
})

describe('TAG nuevo de solo plástico, en una privada por casa', () => {
  it('↑ y ↓ sobre su tarjeta no le ponen meses: los paga la casa', async () => {
    api.casa = { clave: 'UNO-A-101', pagadoHasta: '2026-12', estadoActual: 'OK', suspensionActual: null, desdeMes: '2027-01', meses: 1, precioUnitarioCentavos: 9000, tagsCubiertos: [], reanuda: null }
    const u = montar()
    await agregar(u)
    screen.getByRole('group', { name: 'TAG nuevo 1' }).focus()
    await u.keyboard('{ArrowUp}{ArrowUp}{ArrowDown}')
    await conTotal('$200.00')
    expect(api.vistas.flatMap((v) => v.renglones)).toEqual([])
    expect(anuncio()).toBe('')
  })

  it('Alt A tampoco le pone anualidad; a los TAGs que pagan lo suyo, sí', async () => {
    api.casa = { clave: 'UNO-A-101', pagadoHasta: '2026-12', estadoActual: 'OK', suspensionActual: null, desdeMes: '2027-01', meses: 1, precioUnitarioCentavos: 9000, tagsCubiertos: [], reanuda: null }
    api.propuesta = [renglonDe()]
    const u = montar()
    await agregar(u)
    act(() => atajos['cobro-anualidad']!())
    await conTotal('$1,190.00')
    expect(api.vistas.at(-1)!.renglones).toEqual([{ tagId: 't1', esquema: 'anual', desde: '2026-12' }])
    // Con todos los que pagan en anualidad, el atajo la quita: el plástico no cuenta.
    act(() => atajos['cobro-anualidad']!())
    await conTotal('$290.00')
    expect(api.vistas.at(-1)!.renglones).toEqual([{ tagId: 't1', esquema: 'mensual', desde: '2026-12', meses: 1 }])
  })
})
