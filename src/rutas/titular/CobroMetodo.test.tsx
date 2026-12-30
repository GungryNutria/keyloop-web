// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, createRoutesFromElements, Route, RouterProvider, useNavigate } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import { DatosSinGuardarProvider } from '../../componentes/DatosSinGuardar'
import { tema } from '../../tema/tema'
import { Cobro } from './Cobro'
import { estadoDelCobro } from './porCobrar.pruebas'

// Spec 034 (R1): el método de pago no viene elegido. API simulada con datos ficticios; un TAG debe un mes de $90.
interface Cuerpo { metodo: string; totalEsperadoCentavos?: number }
const inicial = () => ({
  activos: ['efectivo', 'tarjeta', 'transferencia'],
  porOmision: 'efectivo',
  precio: 9000,
  /** La API de hoy cobra lo mismo con cualquier método; esto simula que un día no fuera así. */
  recargoTarjeta: 0,
  vistas: [] as Cuerpo[],
  tickets: [] as Cuerpo[],
  atajos: {} as Record<string, () => void>,
})
const api = inicial()

const vistaDe = (b: Cuerpo) => {
  const total = api.precio + (b.metodo === 'tarjeta' ? api.recargoTarjeta : 0)
  const renglon = {
    tipo: 'mensual', tagId: 'tm1', numero: '10000001', sinNumero: false, desdeMes: '2026-12', hastaMes: '2026-12', mesesCubiertos: 1, mesesCobrados: 1, mesesRegalo: 0,
    cantidadRegalo: 0, vigenteHasta: null, cantidad: 1, precioUnitarioCentavos: total, importeCentavos: total,
  }
  return { renglones: [renglon], tags: [], subtotalCentavos: total, ajusteCentavos: 0, descuentoCentavos: 0, extrasCentavos: 0, totalSinIvaCentavos: total, ivaBp: 0, ivaCentavos: 0, totalCentavos: total, portaTagGratis: false }
}

vi.mock('../shell/Shell', () => ({ useAtajo: (id: string, accion: () => void) => { api.atajos[id] = accion } }))
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
  const falsa = async (entrada: Request) => {
    const ruta = new URL(entrada.url).pathname.replace('/api/v1', '')
    const cuerpo = entrada.method === 'POST' ? ((await entrada.clone().json()) as Cuerpo) : null
    if (ruta === '/configuracion') return json(200, { modalidadCobro: 'por_tag', periodoEnCurso: '2026-12', portaTagGratis: false, metodosPago: { activos: api.activos, porOmision: api.porOmision } })
    if (ruta === '/tarifas/vigente') return json(200, { id: 'tf', mensualResidente: 9000, nuevoTag: 20000, reposicion: 15000, portaTag: 3000 })
    if (ruta === '/cobro/propuesta') {
      return json(200, { titularId: 'maria', nombre: 'María Ejemplo', avisos: [], renglones: [{ tagId: 'tm1', numero: '10000001', estadoActual: 'MOROSO', suspensionActual: null, esquema: 'mensual', desdeMes: '2026-12', meses: 1, vigenteHastaSugerida: null, anualidad: null }] })
    }
    if (ruta === '/titulares/maria') return json(200, { id: 'maria', nombre: 'María Ejemplo', tipo: 'proveedor', nota: null, vehiculos: [], tags: [] })
    if (ruta === '/busqueda') return json(200, { resultados: [] })
    if (ruta === '/cobro/vista-previa') { api.vistas.push(cuerpo!); return json(200, vistaDe(cuerpo!)) }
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

afterEach(() => { cleanup(); Object.assign(api, inicial()) })

function Guardado() {
  const navegar = useNavigate()
  return <button onClick={() => navegar('/titular/maria/cobrar')}>Otro cobro</button>
}

let clientes: QueryClient
function montar(alta = false) {
  clientes = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const state = alta ? { alta: { nombre: 'Rosa Ficticia', titular: { tipo: 'proveedor', nombre: 'Rosa Ficticia' }, tags: [{ numero: '10000881' }] } } : null
  render(
    <QueryClientProvider client={clientes}>
      <ThemeProvider theme={tema}>
        <AvisosProvider>
          <DatosSinGuardarProvider>
            <RouterProvider router={createMemoryRouter(createRoutesFromElements(<>
                <Route path="/titular/:id/cobrar" element={<Cobro />} />
                <Route path="/alta/cobrar" element={<Cobro />} />
                <Route path="/ticket/:id" element={<Guardado />} />
              </>), { initialEntries: [{ pathname: alta ? '/alta/cobrar' : '/titular/maria/cobrar', state: estadoDelCobro(state) }] })} />
          </DatosSinGuardarProvider>
        </AvisosProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

const talon = () => screen.getByRole('region', { name: 'Vista previa del cobro' })
const conTotal = (total: string) => waitFor(() => {
  expect(within(talon()).getByRole('status').textContent).toBe(total)
  expect(talon().querySelector('[aria-busy]')!.getAttribute('aria-busy')).toBe('false')
})
const confirmar = () => screen.getByRole<HTMLButtonElement>('button', { name: /^Confirmar/ })
const metodo = (nombre: string) => screen.getByRole('button', { name: nombre })
const grupo = () => screen.getByRole('group', { name: 'Método (Alt M)' })
const elegidos = () => within(grupo()).queryAllByRole('button', { pressed: true }).map((b) => b.textContent)
const descripcion = (e: HTMLElement) => document.getElementById(e.getAttribute('aria-describedby') ?? '')?.textContent
const anuncio = () => document.getElementById('anuncio-metodo')!.textContent
/** Más de lo que dura un mismo impulso (500 ms). */
const pausa = () => act(() => new Promise((r) => setTimeout(r, 600)))
const AYUDA = 'Elige el método de pago para confirmar'

describe('caja: el método de pago no viene elegido (spec 034, R1)', () => {
  for (const alta of [false, true]) {
    it(`${alta ? 'alta' : 'cobro'}: muestra el total sin método, dice qué falta y Confirmar está deshabilitado hasta elegir`, async () => {
      const u = montar(alta)
      await screen.findByRole('region', { name: 'Vista previa del cobro' })
      await conTotal('$90.00')
      expect(elegidos()).toEqual([])
      expect(confirmar().disabled).toBe(true)
      expect(within(talon()).getByText(AYUDA)).toBeTruthy()
      expect(within(talon()).queryByText(/sin factura/)).toBeNull()
      expect(descripcion(grupo())).toBe('Falta elegir el método de pago.')
      expect(descripcion(confirmar())).toBe('Falta elegir el método de pago.')
      expect(document.getElementById('anuncio-metodo')!.textContent).toBe('Falta elegir el método de pago.')
      await u.click(metodo('Transferencia'))
      await waitFor(() => expect(confirmar().disabled).toBe(false))
      expect(within(talon()).queryByText(AYUDA)).toBeNull()
      expect(document.getElementById('metodo-falta')).toBeNull()
      await u.click(confirmar())
      await screen.findByText('Otro cobro')
      expect(api.tickets).toMatchObject([{ metodo: 'transferencia', totalEsperadoCentavos: 9000 }])
    })
  }

  it('Enter sin método no cobra ni elige: lleva el foco al grupo, también la segunda vez', async () => {
    const u = montar()
    await screen.findByRole('region', { name: 'Vista previa del cobro' })
    await conTotal('$90.00')
    await u.keyboard('{Enter}')
    expect(document.activeElement).toBe(grupo())
    await u.keyboard('{Enter}{Enter}')
    expect(elegidos()).toEqual([])
    expect(api.tickets).toHaveLength(0)
  })

  it('con el foco en el método: el primer Enter lo elige, otro de inmediato no cobra y el siguiente confirma', async () => {
    const u = montar()
    await screen.findByRole('region', { name: 'Vista previa del cobro' })
    await conTotal('$90.00')
    metodo('Efectivo').focus()
    await u.keyboard('{Enter}')
    await u.keyboard('{Enter}')
    await pausa()
    expect(elegidos()).toEqual(['Efectivo'])
    expect(api.tickets).toHaveLength(0)
    await u.keyboard('{Enter}')
    await screen.findByText('Otro cobro')
    expect(api.tickets).toMatchObject([{ metodo: 'efectivo' }])
  })

  it('Alt M elige el primero, después pasa al siguiente, y lo anuncia', async () => {
    montar()
    await screen.findByRole('region', { name: 'Vista previa del cobro' })
    await conTotal('$90.00')
    for (const m of ['Efectivo', 'Tarjeta', 'Transferencia', 'Efectivo']) {
      act(() => api.atajos['cobro-metodo']!())
      expect(elegidos()).toEqual([m])
      expect(document.getElementById('anuncio-metodo')!.textContent).toBe(`Método de pago: ${m}`)
    }
  })

  it('clic en Tarjeta y Enter repetido cobra, una sola vez', async () => {
    montar()
    await screen.findByRole('region', { name: 'Vista previa del cobro' })
    await conTotal('$90.00')
    // Un Enter cada 200 ms: la hora va en el evento para no depender de qué tan rápido corre la prueba.
    let hora = 10_000
    const enter = () => {
      const e = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
      Object.defineProperty(e, 'timeStamp', { value: (hora += 200) })
      fireEvent(metodo('Tarjeta'), e)
    }
    fireEvent.click(metodo('Tarjeta'))
    // El primero cae mientras se recalcula con Tarjeta: no confirma, y tampoco debe aplazar a los siguientes.
    enter()
    await waitFor(() => expect(confirmar().disabled).toBe(false))
    expect(api.tickets).toHaveLength(0)
    for (let i = 0; i < 9 && screen.queryByRole('button', { name: 'Tarjeta' }); i++) {
      enter()
      await act(() => new Promise((r) => setTimeout(r, 20)))
    }
    await screen.findByText('Otro cobro')
    expect(api.tickets).toHaveLength(1)
    expect(api.tickets).toMatchObject([{ metodo: 'tarjeta' }])
  })

  it('clic en Tarjeta, Alt M y Enter: cobra con Transferencia, la que se ve elegida', async () => {
    const u = montar()
    await screen.findByRole('region', { name: 'Vista previa del cobro' })
    await conTotal('$90.00')
    await u.click(metodo('Tarjeta'))
    act(() => api.atajos['cobro-metodo']!())
    expect(elegidos()).toEqual(['Transferencia'])
    expect(document.activeElement).toBe(grupo())
    await waitFor(() => expect(confirmar().disabled).toBe(false))
    await u.keyboard('{Enter}')
    await screen.findByText('Otro cobro')
    expect(api.tickets).toMatchObject([{ metodo: 'transferencia' }])
  })

  it('si el método elegido se desactiva y queda uno solo, no cambia a ese: hay que elegir otra vez', async () => {
    const u = montar()
    await screen.findByRole('region', { name: 'Vista previa del cobro' })
    await conTotal('$90.00')
    await u.click(metodo('Tarjeta'))
    await waitFor(() => expect(confirmar().disabled).toBe(false))
    Object.assign(api, { activos: ['efectivo'], porOmision: 'efectivo' })
    await act(() => clientes.invalidateQueries({ queryKey: ['configuracion'] }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Tarjeta' })).toBeNull())
    await conTotal('$90.00')
    expect(elegidos()).toEqual([])
    expect(confirmar().disabled).toBe(true)
    expect(anuncio()).toBe('Falta elegir el método de pago.')
    await u.click(document.body)
    await u.keyboard('{Enter}')
    expect(api.tickets).toHaveLength(0)
    act(() => api.atajos['cobro-metodo']!())
    expect(elegidos()).toEqual(['Efectivo'])
  })

  it('un Enter sostenido no confirma; uno suelto sí', async () => {
    const u = montar()
    await screen.findByRole('region', { name: 'Vista previa del cobro' })
    await conTotal('$90.00')
    act(() => api.atajos['cobro-metodo']!())
    await waitFor(() => expect(confirmar().disabled).toBe(false))
    fireEvent.keyDown(document.body, { key: 'Enter', repeat: true })
    await pausa()
    expect(api.tickets).toHaveLength(0)
    await u.keyboard('{Enter}')
    await screen.findByText('Otro cobro')
    expect(api.tickets).toHaveLength(1)
  })

  it('cambiar los meses no tapa que falta el método, y elegir con clic no deja dicho el anterior', async () => {
    const u = montar()
    await screen.findByRole('region', { name: 'Vista previa del cobro' })
    await conTotal('$90.00')
    await u.click(screen.getByRole('button', { name: /^Un mes más/ }))
    expect(document.getElementById('anuncio-meses')!.textContent).toMatch(/^2 meses/)
    expect(anuncio()).toBe('Falta elegir el método de pago.')
    act(() => api.atajos['cobro-metodo']!())
    expect(anuncio()).toBe('Método de pago: Efectivo')
    await u.click(metodo('Tarjeta'))
    expect(anuncio()).toBe('Método de pago: Tarjeta')
  })

  it('con un solo método en la privada, ese queda elegido y se confirma directo', async () => {
    Object.assign(api, { activos: ['transferencia'], porOmision: 'transferencia' })
    const u = montar()
    await screen.findByRole('region', { name: 'Vista previa del cobro' })
    await conTotal('$90.00')
    expect(elegidos()).toEqual(['Transferencia'])
    expect(screen.queryByText(AYUDA)).toBeNull()
    await u.click(confirmar())
    await screen.findByText('Otro cobro')
    expect(api.tickets).toMatchObject([{ metodo: 'transferencia' }])
  })

  it('al elegir se recalcula con ese método y Confirmar espera el total nuevo', async () => {
    api.recargoTarjeta = 500
    const u = montar()
    await screen.findByRole('region', { name: 'Vista previa del cobro' })
    await conTotal('$90.00')
    await u.click(metodo('Tarjeta'))
    expect(confirmar().disabled).toBe(true)
    await conTotal('$95.00')
    expect(api.vistas.at(-1)!.metodo).toBe('tarjeta')
    await u.click(confirmar())
    await screen.findByText('Otro cobro')
    expect(api.tickets).toMatchObject([{ metodo: 'tarjeta', totalEsperadoCentavos: 9500 }])
  })

  it('tras un 409 TOTAL_CAMBIO conserva el método que eligió la cajera y no confirma solo', async () => {
    const u = montar()
    await screen.findByRole('region', { name: 'Vista previa del cobro' })
    await conTotal('$90.00')
    await u.click(metodo('Tarjeta'))
    await conTotal('$90.00')
    api.precio = 10000
    await u.click(confirmar())
    await conTotal('$100.00')
    expect(within(talon()).getByText('El total cambió.')).toBeTruthy()
    expect(elegidos()).toEqual(['Tarjeta'])
    expect(api.tickets).toHaveLength(1)
    await u.click(confirmar())
    await screen.findByText('Otro cobro')
    expect(api.tickets[1]).toMatchObject({ metodo: 'tarjeta', totalEsperadoCentavos: 10000 })
  })

  it('al terminar un cobro, el siguiente empieza sin método', async () => {
    const u = montar()
    await screen.findByRole('region', { name: 'Vista previa del cobro' })
    await conTotal('$90.00')
    await u.click(metodo('Tarjeta'))
    await waitFor(() => expect(confirmar().disabled).toBe(false))
    await u.click(confirmar())
    await u.click(await screen.findByText('Otro cobro'))
    await screen.findByRole('region', { name: 'Vista previa del cobro' })
    await conTotal('$90.00')
    expect(elegidos()).toEqual([])
    expect(confirmar().disabled).toBe(true)
  })
})
