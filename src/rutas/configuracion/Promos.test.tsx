// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import { tema } from '../../tema/tema'
import { Promos } from './Promos'

// La API simulada (contrato keyloop-api PR #127): GET /promos con `hoy` de la privada y PUT /promos/{tipo}.
const peticiones: { metodo: string; ruta: string; cuerpo?: unknown }[] = []
let promo = { activa: true, inicio: null as string | null, fin: null as string | null, aplicaHoy: true }
const PORTA_APAGADA = { activa: false, inicio: null as string | null, fin: null as string | null, aplicaHoy: false, regaladosMes: 0 }
let porta = { ...PORTA_APAGADA }
/** Las relecturas de GET /promos fallan (después de la primera). */
let fallaRelectura = false
let modalidad = 'por_tag'
/** Con qué métodos aplica el mes de regalo; `undefined` = una API anterior que no los manda. */
let metodosMes: string[] | undefined
const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })

vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const falsa = async (entrada: Request) => {
    const ruta = new URL(entrada.url).pathname
    const cuerpo = entrada.method === 'GET' ? undefined : ((await entrada.clone().json()) as unknown)
    peticiones.push({ metodo: entrada.method, ruta, cuerpo })
    if (ruta === '/api/v1/promos') {
      if (fallaRelectura && peticiones.filter((p) => p.ruta === ruta).length > 1) return json(500, { codigo: 'ERROR_INTERNO', mensaje: 'Algo salió mal.' })
      return json(200, { hoy: '2026-12-21', promos: [{ tipo: 'mes_regalo', ...promo, ...(metodosMes ? { metodos: metodosMes } : {}) }, { tipo: 'porta_tag_gratis', ...porta }] })
    }
    if (ruta === '/api/v1/promos/porta_tag_gratis') {
      const c = cuerpo as { activa: boolean; inicio: string | null; fin: string | null }
      porta = { ...porta, ...c, aplicaHoy: c.activa }
      return json(200, { tipo: 'porta_tag_gratis', ...porta })
    }
    if (ruta === '/api/v1/promos/mes_regalo') {
      const c = cuerpo as { activa: boolean; inicio: string | null; fin: string | null; metodos?: string[] }
      promo = { activa: c.activa, inicio: c.inicio, fin: c.fin, aplicaHoy: false }
      if (metodosMes && c.metodos) metodosMes = c.metodos
      return json(200, { tipo: 'mes_regalo', ...promo, ...(metodosMes ? { metodos: metodosMes } : {}) })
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
  porta = { ...PORTA_APAGADA }
  fallaRelectura = false
  modalidad = 'por_tag'
  metodosMes = undefined
})

// Dos tarjetas con los mismos controles: cada prueba dice en cuál está.
const enMes = () => within(screen.getByRole('region', { name: '1 mes de regalo en la anualidad' }))
const enPorta = () => within(screen.getByRole('region', { name: 'Porta TAG gratis' }))
const revisar = (en = enMes) => en().getByRole('button', { name: 'Revisar cambio' }) as HTMLButtonElement

describe('Configuración › Promos (spec 024)', () => {
  it('activa sin fechas: switch encendido, «Hoy, lun 21 dic» de la API, ejemplo con la mensualidad y Revisar deshabilitado (frame 01)', async () => {
    montar()
    const interruptor = await screen.findByRole('switch', { name: '1 mes de regalo en la anualidad' })
    expect((interruptor as HTMLInputElement).checked).toBe(true)
    expect(enMes().getByText('Activa')).toBeTruthy()
    const hoy = enMes().getByRole('status')
    expect(hoy.textContent).toContain('Hoy, lun 21 dic')
    expect(hoy.textContent).toContain('Aplica hoy')
    expect(enMes().getByText(/la anualidad cuesta/).textContent).toBe('Ejemplo: con la mensualidad de residente de $500.00, la anualidad cuesta $5,500.00 en lugar de $6,000.00.')
    expect(enMes().getByText('Vacío: sin fecha de inicio.')).toBeTruthy()
    expect(enMes().getByText('Vacío: sin fecha de fin.')).toBeTruthy()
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
    await screen.findByRole('switch', { name: '1 mes de regalo en la anualidad' })
    const desde = enMes().getByLabelText('Desde (opcional)')
    const hasta = enMes().getByLabelText('Hasta (opcional)')
    fireEvent.change(desde, { target: { value: '2027-02-01' } })
    fireEvent.change(hasta, { target: { value: '2027-01-15' } })
    fireEvent.blur(hasta)
    expect(enMes().getByRole('alert').textContent).toBe('La fecha «Hasta» no puede ser antes de «Desde».')
    expect(revisar().disabled).toBe(true)
    // La franja sigue con lo guardado y lo dice.
    expect(enMes().getByRole('status').textContent).toContain('Es lo guardado. Tus cambios aplican cuando los confirmes.')
  })

  it('Revisar cambio → Confirmar: antes y después, nota con «Desde» futuro, PUT con lo editado y aviso (frame 06)', async () => {
    promo = { activa: false, inicio: null, fin: null, aplicaHoy: false }
    const u = userEvent.setup()
    montar()
    await u.click(await screen.findByRole('switch', { name: '1 mes de regalo en la anualidad' }))
    expect(enMes().getByText('Activa')).toBeTruthy()
    fireEvent.change(enMes().getByLabelText('Desde (opcional)'), { target: { value: '2027-01-01' } })
    fireEvent.change(enMes().getByLabelText('Hasta (opcional)'), { target: { value: '2027-01-31' } })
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
      await screen.findByRole('switch', { name: '1 mes de regalo en la anualidad' })
      const hoy = enMes().getByRole('status')
      expect(hoy.textContent).toContain('Hoy, lun 21 dic')
      expect(hoy.textContent).toContain('Empieza el vie 1 ene 2027')
      fireEvent.change(enMes().getByLabelText('Hasta (opcional)'), { target: { value: '2027-01-31' } })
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

describe('Configuración › Promos: Porta TAG gratis (spec 033)', () => {
  const lista = () => screen.findByRole('switch', { name: 'Porta TAG gratis' })

  it('apagada: sus textos, la franja y los regalados del mes, sin el ejemplo de la anualidad', async () => {
    porta = { ...PORTA_APAGADA, regaladosMes: 4 }
    montar()
    expect(((await lista()) as HTMLInputElement).checked).toBe(false)
    expect(enPorta().getByText('Cada TAG nuevo que se vende en caja lleva su porta TAG sin costo. El porta TAG suelto y el de una reposición se cobran.')).toBeTruthy()
    expect(enPorta().getByRole('status').textContent).toContain('El porta TAG de un TAG nuevo se cobra a su precio.')
    const tarjeta = screen.getByRole('region', { name: 'Porta TAG gratis' })
    expect(tarjeta.textContent).toContain('Regalados este mes: 4')
    expect(tarjeta.textContent).not.toMatch(/anualidad|12 meses/)
    // El conteo solo viene en la del porta TAG.
    expect(screen.getByRole('region', { name: '1 mes de regalo en la anualidad' }).textContent).not.toContain('Regalados')
  })

  it('AC-22: guardarla manda el PUT a su tipo y no borra lo que se edita en la del mes de regalo', async () => {
    const u = userEvent.setup()
    montar()
    await lista()
    fireEvent.change(enMes().getByLabelText('Desde (opcional)'), { target: { value: '2027-01-01' } })
    await u.click(await lista())
    await u.click(revisar(enPorta))
    const panel = screen.getByRole('region', { name: 'Confirmar cambio: promo de apagada a activa' })
    expect(panel.textContent).toContain('Aplica a los TAGs nuevos que se vendan en caja desde que confirmes. Los tickets ya emitidos no cambian. El porta TAG suelto y el de una reposición se siguen cobrando.')
    const lecturas = (ruta: string) => peticiones.filter((p) => p.metodo === 'GET' && p.ruta === ruta).length
    const antes = lecturas('/api/v1/configuracion')
    await u.click(within(panel).getByRole('button', { name: /^Confirmar/ }))

    await waitFor(() => expect(enPorta().getByRole('status').textContent).toContain('Aplica hoy'))
    expect(peticiones.filter((p) => p.metodo === 'PUT')).toEqual([{ metodo: 'PUT', ruta: '/api/v1/promos/porta_tag_gratis', cuerpo: { activa: true, inicio: null, fin: null } }])
    // La relectura ya terminó, y con ella la configuración que lee la caja.
    await waitFor(() => { expect(lecturas('/api/v1/promos')).toBe(2); expect(lecturas('/api/v1/configuracion')).toBe(antes + 1) })
    expect((enMes().getByLabelText('Desde (opcional)') as HTMLInputElement).value).toBe('2027-01-01')
    expect(revisar().disabled).toBe(false)
  })

  it('AC-22, al revés: guardar la del mes de regalo conserva lo editado en la del porta TAG, aunque falle la relectura', async () => {
    fallaRelectura = true
    const u = userEvent.setup()
    montar()
    await lista()
    fireEvent.change(enPorta().getByLabelText('Hasta (opcional)'), { target: { value: '2027-01-31' } })
    await u.click(screen.getByRole('switch', { name: '1 mes de regalo en la anualidad' }))
    await u.click(revisar())
    await u.click(within(screen.getByRole('region', { name: 'Confirmar cambio: promo de activa a apagada' })).getByRole('button', { name: /^Confirmar/ }))
    await waitFor(() => expect(enMes().getByRole('status').textContent).toContain('Las anualidades se cobran completas: 12 meses.'))
    await waitFor(() => expect(peticiones.filter((p) => p.metodo === 'GET' && p.ruta === '/api/v1/promos')).toHaveLength(2))
    expect(peticiones.find((p) => p.metodo === 'PUT')!.ruta).toBe('/api/v1/promos/mes_regalo')
    expect((enPorta().getByLabelText('Hasta (opcional)') as HTMLInputElement).value).toBe('2027-01-31')
  })

  it('API anterior sin métodos: no hay casillas y aplica con los tres', async () => {
    montar()
    await lista()
    expect(enMes().queryByRole('checkbox')).toBeNull()
    expect(enMes().getByText(/con efectivo, transferencia y tarjeta\./)).toBeTruthy()
  })
})

describe('métodos de pago de cada promo', () => {
  it('casillas con lo guardado; la última no se quita; marcar tarjeta manda los métodos en el PUT', async () => {
    metodosMes = ['efectivo', 'transferencia']
    const u = userEvent.setup()
    montar()
    await screen.findByRole('switch', { name: 'Porta TAG gratis' })
    const tarjeta = enMes().getByRole('checkbox', { name: 'Tarjeta' }) as HTMLInputElement
    expect(tarjeta.checked).toBe(false)
    expect((enMes().getByRole('checkbox', { name: 'Efectivo' }) as HTMLInputElement).checked).toBe(true)
    expect(enMes().getByText(/con efectivo y transferencia\./)).toBeTruthy()
    expect(enMes().getByRole('status').textContent).toContain('Solo con efectivo o transferencia.')

    // La última marcada no se quita (la API pide al menos uno): para que no aplique, se apaga.
    await u.click(enMes().getByRole('checkbox', { name: 'Efectivo' }))
    const transferencia = enMes().getByRole('checkbox', { name: 'Transferencia' }) as HTMLInputElement
    // No se apaga con `disabled`: recibe el foco y dice por qué (aria-describedby); el clic no la quita.
    expect(transferencia.disabled).toBe(false)
    expect(transferencia.getAttribute('aria-disabled')).toBe('true')
    transferencia.focus()
    expect(document.activeElement).toBe(transferencia)
    expect(document.getElementById(transferencia.getAttribute('aria-describedby')!)!.textContent).toBe('Necesita al menos un método. Para que no aplique, apaga la promo.')
    await u.click(transferencia)
    expect(transferencia.checked).toBe(true)
    await u.click(enMes().getByRole('checkbox', { name: 'Efectivo' }))
    expect(transferencia.getAttribute('aria-disabled')).toBeNull()
    await u.click(tarjeta)
    await u.click(revisar())
    const panel = screen.getByRole('region', { name: 'Confirmar cambio: métodos de pago de efectivo y transferencia a efectivo, transferencia y tarjeta' })
    await u.click(within(panel).getByRole('button', { name: /^Confirmar/ }))
    await waitFor(() => expect(peticiones.find((p) => p.metodo === 'PUT')).toEqual({
      metodo: 'PUT', ruta: '/api/v1/promos/mes_regalo', cuerpo: { activa: true, inicio: null, fin: null, metodos: ['efectivo', 'transferencia', 'tarjeta'] },
    }))
  })
})
