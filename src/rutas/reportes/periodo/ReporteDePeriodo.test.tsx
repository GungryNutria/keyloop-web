// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Rol, SesionVista } from '../../../sesion/sesion'
import { tema } from '../../../tema/tema'
import { ReporteDePeriodo } from './ReporteDePeriodo'
import type { FilaDePeriodo, ReportePeriodo, TipoDePeriodo } from './textos'

vi.mock('../../../api/cliente', async (original) => {
  const m = await original<typeof import('../../../api/cliente')>()
  const falsa = async (pedido: Request) => {
    const { pathname, search } = new URL(pedido.url)
    if (pathname.endsWith('/configuracion')) return json(200, { hoy: HOY })
    pedidas.push(pathname + search)
    return responder()
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})

// Spec 054: los totales son los de la API (aquí no cuadran a propósito) y «Sin cerrar» sale de `diasSinCerrar`. El recorrido, en e2e/reportes-periodo.spec.ts.
const HOY = '2026-12-03'
const fila = (clave: string, x: Partial<FilaDePeriodo> = {}): FilaDePeriodo => ({
  clave, efectivoCentavos: 0, tarjetaCentavos: 0, transferenciaCentavos: 0, enLineaCentavos: 0, cobradoCentavos: 0, gastosCentavos: 0, devolucionesCentavos: 0, netoCentavos: 0, tickets: 0, cortes: 0, diasSinCerrar: 0, ...x,
})
const reporte = (x: Partial<ReportePeriodo> = {}): ReportePeriodo => ({
  tipo: 'mes', periodo: '2026-12', desde: '2026-12-01', hasta: HOY, hoy: HOY, enCurso: true, privada: { id: 'p1', nombre: 'Demo Norte' }, empresa: 'Accesos Demo', zonaHoraria: 'America/Monterrey', datosDesde: '2026-10-01',
  metodos: ['efectivo', 'tarjeta'],
  resultados: { filas: [{ etiqueta: 'efectivo', valores: [70000, 0], total: 70000 }, { etiqueta: 'tarjeta', valores: [30000, 0], total: 30000 }], totalesColumna: [111100, -22200], granTotal: 99900 },
  formaDePago: { segmentos: [{ metodo: 'efectivo', centavos: 70000, porcentajeDecimas: 700 }, { metodo: 'tarjeta', centavos: 30000, porcentajeDecimas: 300 }], granTotalCentavos: 111100 },
  tickets: 77,
  cortes: { diasCerrados: 0, diasSinCerrar: 0, retiroCentavos: null, faltantesCentavos: null, sobrantesCentavos: null, diasConCambios: 0, efectoPosteriorCentavos: 0, cortesCorregidos: 0, faltantesAlCerrarCentavos: null, sobrantesAlCerrarCentavos: null, cambioDesdeAntes: false },
  filas: [fila('2026-12-01', { efectivoCentavos: 70000, cobradoCentavos: 70000, netoCentavos: 70000, tickets: 1 }), fila('2026-12-02', { devolucionesCentavos: 500, netoCentavos: -500, diasSinCerrar: 1 }), fila(HOY, { tarjetaCentavos: 30000, cobradoCentavos: 30000, netoCentavos: 30000, tickets: 1 })],
  ...x,
})

const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
let pedidas: string[]
let responder: () => Response | Promise<Response>
beforeEach(() => {
  pedidas = []
  Element.prototype.scrollIntoView = () => {} // jsdom no lo trae
  responder = () => json(200, reporte())
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: /min-width/.test(query), media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false, onchange: null }))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const Direccion = () => { const { pathname, search } = useLocation(); return <p data-testid="direccion">{pathname + search}</p> }
function abrir({ tipo = 'mes', busqueda = '', rol = 'supervisor' }: { tipo?: TipoDePeriodo; busqueda?: string; rol?: Rol } = {}) {
  const sesion = { usuario: { id: 'u', nombre: 'Demo', rol }, privadas: [], privadaActiva: { id: 'p1', nombre: 'Demo Norte' } } as unknown as SesionVista
  render(
    <ThemeProvider theme={tema}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={[`/reportes/${tipo}${busqueda}`]}>
          <Direccion />
          <Routes><Route path={`/reportes/${tipo}`} element={<ReporteDePeriodo sesion={sesion} tipo={tipo} />} /><Route path="*" element={<p>otra pantalla</p>} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </ThemeProvider>,
  )
}
const direccion = () => screen.getByTestId('direccion').textContent
const renglon = (nombre: RegExp) => within(screen.getByRole('table', { name: 'Día por día' })).getByRole('row', { name: nombre })

describe('reporte del mes', () => {
  it('muestra los totales de la API sin recalcularlos', async () => {
    abrir()
    const resumen = await screen.findByRole('region', { name: 'Cobrado, gastos y neto' })
    expect(resumen.textContent).toBe('Cobrado$1,111.0077 tickets−Gastos$222.00en efectivo=Neto$999.00')
    expect(renglon(/^Total/).textContent).toBe('Total$1,111.00−$222.00$999.00770 cerrados')
    expect(pedidas).toEqual(['/api/v1/reportes/mes?mes=2026-12'])
  })

  it('«Sin cerrar» solo donde lo dice `diasSinCerrar`; lo demás, «—» o «En curso»', async () => {
    abrir()
    await screen.findByRole('table', { name: 'Día por día' })
    expect(within(renglon(/mar 1 dic/)).getAllByRole('cell').at(-1)!.textContent).toBe('—')
    expect(within(renglon(/mié 2 dic/)).getAllByRole('cell').at(-1)!.textContent).toBe('Sin cerrar')
    expect(within(renglon(/jue 3 dic/)).getAllByRole('cell').at(-1)!.textContent).toBe('En curso')
  })

  it('sin días cerrados, los tres montos del corte van con «—»', async () => {
    abrir()
    const cortes = await screen.findByRole('region', { name: 'Cortes de caja' })
    expect(within(cortes).getAllByRole('definition').map((d) => d.textContent)).toEqual(['—', '—', '—'])
    expect(cortes.textContent).toContain('Sin días cerrados')
    expect(document.body.textContent).not.toMatch(/banco/i)
  })

  it('con IVA y cargo por servicio: informativos, fuera del total', async () => {
    responder = () => json(200, reporte({ resultados: { ...reporte().resultados, ivaIncluido: { centavos: 1600 }, cargoServicio: { centavos: 800 } } }))
    abrir()
    const tabla = await screen.findByRole('table', { name: 'Por forma de pago' })
    expect(within(tabla).getByRole('row', { name: /IVA incluido/ }).textContent).toBe('IVA incluidoinformativo · fuera del total———$16.00')
    expect(screen.getByText(/Aparte se cobraron \$8\.00 de cargo por servicio/)).toBeTruthy()
  })

  it('tocar cualquier celda del renglón abre su día', async () => {
    abrir()
    await screen.findByRole('table', { name: 'Día por día' })
    await userEvent.click(within(renglon(/mar 1 dic/)).getAllByRole('cell')[0]!)
    expect(direccion()).toBe('/reportes/dia?fecha=2026-12-01')
  })

  it('mientras llega otro mes no deja las cifras del anterior, y en el límite la flecha no hace nada', async () => {
    abrir()
    await screen.findByRole('region', { name: 'Cobrado, gastos y neto' })
    const siguiente = screen.getByRole('button', { name: 'Mes siguiente' })
    expect(siguiente.getAttribute('aria-disabled')).toBe('true')
    await userEvent.click(siguiente)
    expect(direccion()).toBe('/reportes/mes')
    responder = () => new Promise(() => {})
    await userEvent.click(screen.getByRole('button', { name: 'Mes anterior: nov 2026' }))
    expect(direccion()).toBe('/reportes/mes?mes=2026-11')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Reporte del mes · nov 2026')
    expect(screen.queryByRole('region', { name: 'Cobrado, gastos y neto' })).toBeNull()
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Descargar PDF' }).disabled).toBe(true)
    // El primer mes con datos (oct 2026) ya se sabe por la respuesta anterior.
    await userEvent.click(screen.getByRole('button', { name: 'Mes anterior: oct 2026' }))
    expect(screen.getByRole('button', { name: 'Mes anterior' }).getAttribute('aria-disabled')).toBe('true')
  })
})

describe('direcciones y permisos', () => {
  it.each([['mes', '?mes=', '2026-12'], ['anio', '?anio=', '2026']] as const)('%s vacío en la dirección: el periodo actual, no el esqueleto para siempre', async (tipo, busqueda, actual) => {
    abrir({ tipo, busqueda })
    expect(await screen.findByRole('region', { name: 'Cobrado, gastos y neto' })).toBeTruthy()
    expect(pedidas).toEqual([`/api/v1/reportes/${tipo}?${tipo}=${actual}`])
  })

  it.each([['mes', 'Mes siguiente: ene 2027', '/reportes/mes?mes=2027-01'], ['anio', 'Año siguiente: 2027', '/reportes/anio?anio=2027']] as const)('%s abierto al cambiar de año: «siguiente» se enciende con el hoy de la respuesta', async (tipo, siguiente, destino) => {
    responder = () => json(200, reporte({ tipo, hasta: '2026-12-31', hoy: '2027-01-01', enCurso: false }))
    abrir({ tipo })
    await userEvent.click(await screen.findByRole('button', { name: siguiente }))
    expect(direccion()).toBe(destino)
  })

  it.each([['mes', '?mes=abc', 'El mes va como AAAA-MM.', 'Ver dic 2026', '/reportes/mes?mes=2026-12'], ['anio', '?anio=26', 'El año va como AAAA.', 'Ver 2026', '/reportes/anio?anio=2026']] as const)('%s mal escrito: el mensaje de la API y regreso al actual', async (tipo, busqueda, mensaje, boton, destino) => {
    responder = () => json(400, { codigo: 'VALIDACION', mensaje: 'Hay datos inválidos en la solicitud.', campos: [{ campo: tipo, codigo: 'matches', mensaje }] })
    abrir({ tipo, busqueda })
    expect((await screen.findByRole('alert')).textContent).toBe(mensaje + boton)
    await userEvent.click(screen.getByRole('button', { name: boton }))
    expect(direccion()).toBe(destino)
  })

  it.each([['mes', 'Reporte del mes'], ['anio', 'Reporte del año']] as const)('cajero en %s: sin permiso y sin pedir nada', async (tipo, titulo) => {
    abrir({ tipo, rol: 'cajero' })
    expect(await screen.findByRole('heading', { name: `${titulo} es del supervisor y el administrador` })).toBeTruthy()
    await new Promise((r) => setTimeout(r, 50))
    expect(pedidas).toEqual([])
  })
})
