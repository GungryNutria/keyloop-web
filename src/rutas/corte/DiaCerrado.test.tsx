// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import { tema } from '../../tema/tema'
import type { CierreDia, CierreHecho } from './cierre'
import { DiaCerrado } from './DiaCerrado'

// Spec 053 (frames 10, 11, 15 y 17). Cifras ficticias: esperado 9,440.00, contado 9,390.00, retiro 7,400.00.
const pieza = (denominacionCentavos: 100000 | 50000 | 20000 | 10000 | 5000 | 2000 | 1000 | 500 | 200 | 100 | 50, cantidad: number) => ({ denominacionCentavos, cantidad })
const CONTADO = [pieza(100000, 2), pieza(50000, 10), pieza(20000, 6), pieza(10000, 7), pieza(5000, 5), pieza(2000, 4), pieza(1000, 8), pieza(500, 11), pieza(200, 8), pieza(100, 7), pieza(50, 4)]
const QUEDA = [pieza(20000, 4), pieza(10000, 7), pieza(5000, 5), pieza(2000, 4), pieza(1000, 8), pieza(500, 11), pieza(200, 8), pieza(100, 7), pieza(50, 4)]
const cierre: CierreHecho = {
  id: 'c29', fecha: '2026-12-29', contadoCentavos: 939000, diferenciaCentavos: -5000, retiroBancoCentavos: 740000, saldoCalculadoCentavos: 199000, ajusteSaldoCentavos: 0,
  saldoAContinuarCentavos: 199000, observaciones: 'Faltan $50.', cerradoPor: { id: 'u3', nombre: 'super.norte' }, cerradoEn: '2026-12-30T03:03:00.000Z', ajuste: null,
  contadoDesglose: CONTADO, retiroDesglose: [pieza(100000, 2), pieza(50000, 10), pieza(20000, 2)], retiroRecibe: 'Laura Muestra', ajusteDesglose: null, saldoDesglose: QUEDA, corregido: false,
}
const AJUSTE = {
  ajusteSaldoCentavos: 5000, saldoAContinuarCentavos: 204000, ajusteDesglose: [pieza(5000, 1)], saldoDesglose: QUEDA.map((p) => (p.denominacionCentavos === 5000 ? pieza(5000, 6) : p)),
  ajuste: { motivo: 'Apareció un billete.', solicitadoPor: { id: 'u3', nombre: 'super.norte' }, autorizoPor: { id: 'u4', nombre: 'admin.demo' }, en: '2026-12-30T14:10:00.000Z', movimientoCentavos: null, movimientoDesglose: null },
}
/** Lo que la API le manda del ajuste al cajero, lo haya o no. */
const SIN_AJUSTE = { ajusteSaldoCentavos: null, ajuste: null, ajusteDesglose: null }
const dia = (c: Partial<CierreHecho> = {}): CierreDia => ({
  fecha: '2026-12-29', hoy: '2026-12-29', estado: 'cerrado', cajaConfigurada: true, saldoInicialCorregido: null, saldoInicial: { centavos: 121550, origen: 'arrastre', desdeCierre: '2026-12-28', diasSinCerrar: [] },
  efectivoCobradoCentavos: 985000, gastosEfectivoCentavos: 132550, reembolsosEfectivoCentavos: 30000, reembolsos: [], esperadoCentavos: 944000, ticketsEfectivo: 14, gastosRegistrados: 3, gastosCancelados: 0,
  cierre: { ...cierre, ...c }, movimientosPosteriores: [], efectoPosteriorCentavos: 0, saldoConMovimientosCentavos: 199000, efectivoPosteriorCentavos: null, ajustePendiente: null, esUltimoCierre: true, ultimoCierreFecha: '2026-12-29',
  primerCierreFecha: '2026-12-01', ticketsConSaldo: [], dineroRetenido: [], anuladosSinAutorizacion: { filas: [], porUsuario: [], total: { veces: 0, devueltoCentavos: 0, cobradoCentavos: 0 } },
})
const pintar = (d: CierreDia, rol: 'cajero' | 'supervisor' = 'supervisor') => render(
  <ThemeProvider theme={tema}><QueryClientProvider client={new QueryClient()}><MemoryRouter><AvisosProvider>
    <DiaCerrado d={d} privadaId="p1" usuarioId="u3" rol={rol} zona="America/Monterrey" otroConteo={null} />
  </AvisosProvider></MemoryRouter></QueryClientProvider></ThemeProvider>,
)
const texto = () => document.body.textContent!
const renglones = () => within(screen.getByRole('table', { name: 'Billetes y monedas del cierre' })).getAllByRole('row').map((r) => r.textContent)
afterEach(cleanup)

it('con desglose: el saldo sale de lo contado, con lo que se retiró, quién lo recibió y lo que queda de cada pieza', () => {
  pintar(dia())
  expect(texto()).toContain('Retiro para corteLo recibió Laura Muestra$7,400.00')
  expect(texto()).toContain('Saldo a continuarContado − retiro$1,990.00')
  expect(texto()).not.toMatch(/Saldo calculado|Ajuste acumulado|Sin desglose|[Bb]anco/)
  expect(renglones().slice(0, 5)).toEqual(['PiezaContadoRetiroQueda', '$1,0002−20', '$50010−100', '$2006−24', '$100707'])
  expect(renglones().at(-1)).toBe('Total$9,390.00−$7,400.00$1,990.00')
})

it('con un ajuste: sus piezas, su motivo y el saldo con él', () => {
  pintar(dia(AJUSTE))
  expect(texto()).toContain('Ajuste acumuladoLo que se ha metido y quitado, sumado. Último motivo: Apareció un billete. · Autorizó admin.demo · Se hizo el mié 30 dic 2026.+$50.00')
  expect(texto()).toContain('Saldo a continuarContado − retiro ± ajuste$2,040.00')
  expect(renglones().find((r) => r!.startsWith('$505'))).toBe('$5050+16')
})

it('un ajuste que solo cambia piezas ($0.00) también se ve', () => {
  pintar(dia({ ...AJUSTE, ajusteSaldoCentavos: 0, saldoAContinuarCentavos: 199000, ajusteDesglose: [pieza(5000, 2), pieza(10000, -1)] }))
  expect(texto()).toContain('Ajuste acumuladoLo que se ha metido y quitado, sumado. Último motivo: Apareció un billete. · Autorizó admin.demo · Se hizo el mié 30 dic 2026.$0.00')
  expect(renglones()[0]).toBe('PiezaContadoRetiroAjusteQueda')
})

it('un cierre de antes no cambia ni una cifra: sin desglose, parte del esperado y conserva su ajuste en pesos', () => {
  const viejo = { retiroBancoCentavos: 822450, saldoCalculadoCentavos: 121550, ajusteSaldoCentavos: -1550, saldoAContinuarCentavos: 120000, contadoDesglose: null, retiroDesglose: null, retiroRecibe: null, ajusteDesglose: null }
  pintar(dia(viejo))
  expect(texto()).toContain('Saldo calculadoEsperado − retiro$1,215.50')
  expect(texto()).toContain('Ajuste acumulado−$15.50')
  expect(texto()).toContain('Saldo a continuar$1,200.00')
  expect(texto()).toContain('Sin desglose')
  expect(screen.queryByRole('table')).toBeNull()
  const antes = texto()
  cleanup()
  // La API anterior a la spec 053 ni siquiera manda los campos.
  const sinCampos = Object.fromEntries(Object.entries({ ...cierre, ...viejo }).filter(([k]) => !k.endsWith('Desglose') && k !== 'retiroRecibe')) as unknown as CierreHecho
  pintar({ ...dia(), cierre: sinCampos })
  expect(texto()).toBe(antes)
})

it('AC-6: el cajero ve el conteo, sin el ajuste ni una fórmula que sin él no cuadra', () => {
  pintar(dia({ ...AJUSTE, ...SIN_AJUSTE }), 'cajero')
  expect(texto()).not.toMatch(/ajuste|Contado − retiro|Queda/i)
  expect(texto()).toContain('Saldo a continuar$2,040.00')
  expect(screen.queryByRole('button')).toBeNull()
})

it('el cajero, si no hubo ajuste, ve la fórmula y lo que queda aunque la API no le diga nada del ajuste', () => {
  for (const nada of [SIN_AJUSTE, { ajusteSaldoCentavos: undefined, ajuste: undefined, ajusteDesglose: undefined }]) {
    pintar(dia(nada as unknown as Partial<CierreHecho>), 'cajero')
    expect(texto()).toContain('Saldo a continuarContado − retiro$1,990.00')
    expect(renglones()[0]).toBe('PiezaContadoRetiroQueda')
    cleanup()
  }
})

const DEVOLUCION = { movimientosPosteriores: [{ tipo: 'ticket_anulado', folio: 120, metodo: 'efectivo', en: '2026-12-30T04:10:00.000Z', hora: '22:10', efectoCentavos: -30000 }], efectoPosteriorCentavos: -30000 } as unknown as Partial<CierreDia>

it('movimientos después de un cierre con desglose: se dicen, sin sugerir otro saldo', () => {
  pintar({ ...dia(), ...DEVOLUCION })
  expect(texto()).toContain('Efecto en la caja−$300.00')
  expect(texto()).toContain('El saldo a continuar sale de lo que se contó: pide un ajuste solo si este dinero entró o salió de la caja después de contar.')
  expect(texto()).not.toContain('sería')
  cleanup()
  pintar({ ...dia(), ...DEVOLUCION }, 'cajero')
  expect(texto()).toContain('se contó: avisa a un supervisor solo si este dinero entró o salió de la caja después de contar.')
})

it('movimientos después de un cierre de antes: dice cuánto quitar, no otro saldo', () => {
  pintar({ ...dia({ contadoDesglose: null, retiroDesglose: null, saldoDesglose: null }), ...DEVOLUCION, saldoConMovimientosCentavos: 91550 })
  expect(texto()).toContain('Si nadie lo ha anotado, hay que quitar $300: usa «Pedir ajuste de saldo».')
})
