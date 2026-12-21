// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import { tema } from '../../tema/tema'
import { Promos } from './Promos'

// La API simulada (contrato keyloop-api PR #99): GET /promos con `hoy` de la privada y PUT /promos/mes_regalo.
const peticiones: { metodo: string; ruta: string; cuerpo?: unknown }[] = []
let promo = { activa: true, inicio: null as string | null, fin: null as string | null, aplicaHoy: true }
let modalidad = 'por_tag'
const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })

vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const falsa = async (entrada: Request) => {
    const ruta = new URL(entrada.url).pathname
    const cuerpo = entrada.method === 'GET' ? undefined : ((await entrada.clone().json()) as unknown)
    peticiones.push({ metodo: entrada.method, ruta, cuerpo })
    if (ruta === '/api/v1/promos') return json(200, { hoy: '2026-12-21', promos: [{ tipo: 'mes_regalo', ...promo }] })
    if (ruta === '/api/v1/promos/mes_regalo') {
      const c = cuerpo as { activa: boolean; inicio: string | null; fin: string | null }
      promo = { activa: c.activa, inicio: c.inicio, fin: c.fin, aplicaHoy: false }
      return json(200, { tipo: 'mes_regalo', ...promo })
    }
    if (ruta === '/api/v1/tarifas/vigente') return json(200, { id: 'tf', vigenteDesde: '2026-01-01', mensualResidente: 50000, anualidadMesesCobrados: 12 })
    return json(200, { modalidadCobro: modalidad, metodosPago: { activos: ['efectivo'], porOmision: 'efectivo' } })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})

function montar() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ThemeProvider theme={tema}>
        <AvisosProvider>
          <Promos />
        </AvisosProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  )
}

afterEach(() => {
  cleanup()
  peticiones.length = 0
  promo = { activa: true, inicio: null, fin: null, aplicaHoy: true }
  modalidad = 'por_tag'
})

const revisar = () => screen.getByRole('button', { name: 'Revisar cambio' }) as HTMLButtonElement

describe('Configuración › Promos (spec 024)', () => {
  it('activa sin fechas: switch encendido, «Hoy, lun 21 dic» de la API, ejemplo con la mensualidad y Revisar deshabilitado (frame 01)', async () => {
    montar()
    const interruptor = await screen.findByRole('switch', { name: '1 mes de regalo en la anualidad' })
    expect((interruptor as HTMLInputElement).checked).toBe(true)
    expect(screen.getByText('Activa')).toBeTruthy()
    const hoy = screen.getByRole('status')
    expect(hoy.textContent).toContain('Hoy, lun 21 dic')
    expect(hoy.textContent).toContain('Aplica hoy')
    expect(screen.getByText(/la anualidad cuesta/).textContent).toBe('Ejemplo: con la mensualidad de residente de $500.00, la anualidad cuesta $5,500.00 en lugar de $6,000.00.')
    expect(screen.getByText('Vacío: sin fecha de inicio.')).toBeTruthy()
    expect(screen.getByText('Vacío: sin fecha de fin.')).toBeTruthy()
    expect(screen.queryByText(/Solo para TAGs que pagan su mensualidad/)).toBeNull()
    expect(revisar().disabled).toBe(true)
  })

  it('privada por casa: la nota de los TAGs que pagan su mensualidad (frame 11)', async () => {
    modalidad = 'por_unidad'
    montar()
    expect(await screen.findByText('Solo para TAGs que pagan su mensualidad; la cuota de la casa se cobra por meses.')).toBeTruthy()
  })

  it('«Hasta» antes de «Desde»: error bajo «Hasta» y Revisar deshabilitado (frame 05)', async () => {
    montar()
    const desde = await screen.findByLabelText('Desde (opcional)')
    const hasta = screen.getByLabelText('Hasta (opcional)')
    fireEvent.change(desde, { target: { value: '2027-02-01' } })
    fireEvent.change(hasta, { target: { value: '2027-01-15' } })
    fireEvent.blur(hasta)
    expect(screen.getByRole('alert').textContent).toBe('La fecha «Hasta» no puede ser antes de «Desde».')
    expect(revisar().disabled).toBe(true)
    // La franja sigue con lo guardado y lo dice.
    expect(screen.getByRole('status').textContent).toContain('Es lo guardado. Tus cambios aplican cuando los confirmes.')
  })

  it('Revisar cambio → Confirmar: antes y después, nota con «Desde» futuro, PUT con lo editado y aviso (frame 06)', async () => {
    promo = { activa: false, inicio: null, fin: null, aplicaHoy: false }
    const u = userEvent.setup()
    montar()
    await u.click(await screen.findByRole('switch', { name: '1 mes de regalo en la anualidad' }))
    expect(screen.getByText('Activa')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Desde (opcional)'), { target: { value: '2027-01-01' } })
    fireEvent.change(screen.getByLabelText('Hasta (opcional)'), { target: { value: '2027-01-31' } })
    await u.click(revisar())

    const panel = screen.getByRole('region', { name: 'Confirmar 3 cambios' })
    expect(panel.textContent).toContain('Promode apagada a activa')
    expect(panel.textContent).toContain('Desdede vacío a vie 1 ene 2027')
    expect(panel.textContent).toContain('Hastade vacío a dom 31 ene 2027')
    expect(within(panel).getByText(/^Aplica a los cobros en caja desde el vie 1 ene 2027\. Los tickets ya emitidos no cambian\. El pago en línea sigue cobrando 12 meses\./)).toBeTruthy()

    await u.click(within(panel).getByRole('button', { name: /^Confirmar/ }))
    await waitFor(() => expect(peticiones.some((p) => p.metodo === 'PUT')).toBe(true))
    expect(peticiones.find((p) => p.metodo === 'PUT')).toEqual({ metodo: 'PUT', ruta: '/api/v1/promos/mes_regalo', cuerpo: { activa: true, inicio: '2027-01-01', fin: '2027-01-31' } })
    expect(await screen.findByText('Promo guardada. Los tickets ya emitidos no cambian.')).toBeTruthy()
    // Se relee: la franja ya dice lo guardado.
    expect(await screen.findByText('Empieza el vie 1 ene 2027')).toBeTruthy()
  })

  it('usa `hoy` de la API, nunca el reloj del navegador (que aquí va en jun 2027)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime('2027-06-15T18:00:00Z')
    try {
      promo = { activa: true, inicio: '2027-01-01', fin: null, aplicaHoy: false }
      montar()
      const hoy = await screen.findByRole('status')
      expect(hoy.textContent).toContain('Hoy, lun 21 dic')
      expect(hoy.textContent).toContain('Empieza el vie 1 ene 2027')
      fireEvent.change(screen.getByLabelText('Hasta (opcional)'), { target: { value: '2027-01-31' } })
      fireEvent.click(revisar())
      const panel = screen.getByRole('region', { name: /^Confirmar cambio: hasta/ })
      // Con el reloj del navegador el 1 ene 2027 ya habría pasado y diría «desde que confirmes».
      expect(panel.textContent).toContain('Aplica a los cobros en caja desde el vie 1 ene 2027.')
    } finally {
      vi.useRealTimers()
    }
  })

  it('apagar sin fechas: un solo cambio y la nota «desde que confirmes»', async () => {
    const u = userEvent.setup()
    montar()
    await u.click(await screen.findByRole('switch', { name: '1 mes de regalo en la anualidad' }))
    await u.click(revisar())
    const panel = screen.getByRole('region', { name: 'Confirmar cambio: promo de activa a apagada' })
    expect(panel.textContent).toContain('Aplica a los cobros en caja desde que confirmes.')
  })
})
