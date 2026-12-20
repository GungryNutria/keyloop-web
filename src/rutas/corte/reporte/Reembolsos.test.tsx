// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { tema } from '../../../tema/tema'
import { ReembolsosDelDia } from '../ReembolsosDelDia'
import { DelDia } from './DelDia'
import { Resultados } from './Resultados'
import { montoNegativo, NOTA_DEVOLUCIONES, NOTA_EN_LINEA, notaDeResultados, type Reporte } from './textos'

// Spec 019, PR-B (keyloop-api #73, mockup 25): el reporte de cierre con y sin reembolsos. Datos ficticios.

type Tabla = Reporte['resultados']['dia']
const tabla = (e: number, t: number, tr: number, g: number, reembolsos?: Tabla['reembolsos']): Tabla => ({
  filas: [
    { etiqueta: 'efectivo', valores: [e, -g], total: e - g },
    { etiqueta: 'tarjeta', valores: [t, 0], total: t },
    { etiqueta: 'transferencia', valores: [tr, 0], total: tr },
  ],
  totalesColumna: [e + t + tr, -g],
  // La API ya descuenta los reembolsos del Total.
  granTotal: e + t + tr - g + (reembolsos?.totalCentavos ?? 0),
  ...(reembolsos ? { reembolsos } : {}),
} as Tabla)

const R = (efectivo: number, transferencia: number) => ({
  totalCentavos: -(efectivo + transferencia),
  porMetodo: [{ metodo: 'efectivo' as const, centavos: -efectivo }, { metodo: 'transferencia' as const, centavos: -transferencia }],
})

const reporte = (conReembolsos: boolean): Reporte => ({
  fecha: '2026-12-20', hoy: '2026-12-20', privada: { id: 'p1', nombre: 'Demo Norte' }, empresa: 'Ejemplo', zonaHoraria: 'America/Monterrey',
  estado: 'cerrado', mtdDesde: '2026-12-01', ytdDesde: '2026-01-01', datosDesde: null, metodos: ['efectivo', 'tarjeta', 'transferencia'],
  resultados: {
    dia: tabla(625000, 360000, 480000, 168000, conReembolsos ? R(120000, 90000) : undefined),
    mtd: tabla(7064000, 4839000, 6280000, 2347300, conReembolsos ? R(120000, 90000) : undefined),
    ytd: tabla(26831500, 13148000, 17620500, 15762800, conReembolsos ? R(120000, 90000) : undefined),
  },
  efectivoEnCaja: {
    cerradoPor: { id: 'u1', nombre: 'Luis Ejemplo' }, cerradoEn: '2026-12-20T21:03:00Z', horaCierre: '21:03', saldoInicialCentavos: 421530,
    efectivoCobradoCentavos: 685000, gastosEfectivoCentavos: 232550, ...(conReembolsos ? { reembolsosEfectivoCentavos: 120000 } : {}),
    retiroBancoCentavos: 500000, saldoCalculadoCentavos: 253980, ajusteSaldoCentavos: 0, saldoAContinuarCentavos: 253980, contadoCentavos: 753980,
    diferenciaCentavos: 0, movimientosPosteriores: 0, efectoPosteriorCentavos: 0,
  },
  productividad: { clientesAtendidos: 10, tickets: 12, totalCentavos: 1465000, horasConActividad: 5, ticketsPorHoraDecimas: 24, ticketPromedioCentavos: 122083, horas: [] },
  reembolsosDelDia: conReembolsos ? [{
    id: 'r1', en: '2026-12-20T16:10:00Z', hora: '16:10', concepto: 'Suspensión del TAG 0005 1290', titularNombre: 'Mariana Ejemplo',
    autorizoPor: { id: 'u1', nombre: 'Luis Ejemplo' }, metodo: 'efectivo', montoCentavos: 120000, ticketFolios: [1301, 1342],
  }] : [],
} as unknown as Reporte)

const pintar = (nodo: React.ReactNode) => render(<ThemeProvider theme={tema}><MemoryRouter>{nodo}</MemoryRouter></ThemeProvider>)
afterEach(cleanup)

describe('textos de la fila − Reembolsos', () => {
  it('el monto lleva el signo menos tipográfico (U+2212) y el cero va sin signo', () => {
    expect(montoNegativo(-210000)).toBe('−$2,100.00')
    expect(montoNegativo(0)).toBe('$0.00')
  })
  it('la nota dice en qué periodo restan solo si hay reembolsos', () => {
    expect(notaDeResultados(false)).toBe('Neto = ingresos − gastos. Todos los gastos son en efectivo.')
    expect(notaDeResultados(true)).toContain('en el periodo en que se aprobaron')
    expect(notaDeResultados(true, false, true)).toBe(`Neto = ingresos − gastos; el Total descuenta además los reembolsos (efectivo, transferencia y en línea). Todos los gastos son en efectivo. ${NOTA_DEVOLUCIONES}`)
    expect(notaDeResultados(true, true, true)).toBe(`Neto = ingresos − gastos; el Total descuenta además los reembolsos (efectivo, transferencia y en línea). Todos los gastos son en efectivo. ${NOTA_DEVOLUCIONES} ${NOTA_EN_LINEA}`)
  })
})

describe('Resultados', () => {
  it('sin reembolsos la tabla es la de siempre: sin fila ni nota nueva', () => {
    pintar(<Resultados reporte={reporte(false)} />)
    expect(screen.queryByRole('rowheader', { name: '− Reembolsos' })).toBeNull()
    expect(screen.getByText('Neto = ingresos − gastos. Todos los gastos son en efectivo.')).toBeTruthy()
  })
  it('con reembolsos: la fila va antes del Total, con su desglose por método, y el Total la descuenta', () => {
    pintar(<Resultados reporte={reporte(true)} />)
    const filas = screen.getAllByRole('row')
    const i = filas.findIndex((f) => within(f).queryByRole('rowheader', { name: '− Reembolsos' }))
    expect(i).toBeGreaterThan(0)
    expect(within(filas[i + 1]!).getByRole('rowheader').textContent).toBe('Total')
    const fila = filas[i]!
    expect(fila.textContent).toContain('−$2,100.00')
    expect(fila.textContent).toContain('Efectivo −$1,200.00')
    expect(fila.textContent).toContain('Transferencia −$900.00')
    // DÍA: 14,650 − 1,680 − 2,100 = 10,870.
    expect(filas[i + 1]!.textContent).toContain('$10,870.00')
    expect(screen.getByText(/en el periodo en que se aprobaron/)).toBeTruthy()
  })
  it('T-0 019 (frame 08): «En línea» en − Reembolsos en los tres periodos, el Total la descuenta y la nota lo explica', () => {
    const r = reporte(true)
    const enLinea = (t: Tabla, c: number): Tabla => ({
      ...t, granTotal: t.granTotal - c,
      reembolsos: { totalCentavos: t.reembolsos!.totalCentavos - c, porMetodo: [...t.reembolsos!.porMetodo, { metodo: 'en_linea', centavos: -c }] },
    })
    r.resultados = { dia: enLinea(r.resultados.dia, 60000), mtd: enLinea(r.resultados.mtd, 150000), ytd: enLinea(r.resultados.ytd, 150000) }
    pintar(<Resultados reporte={r} />)
    const fila = screen.getByRole('rowheader', { name: '− Reembolsos' }).closest('tr')!
    const celdas = within(fila).getAllByRole('cell').map((c) => c.textContent)
    expect(celdas[2]).toBe('−$2,700.00Efectivo −$1,200.00Transferencia −$900.00En línea −$600.00')
    expect(celdas[5]).toContain('En línea −$1,500.00')
    expect(celdas[8]).toContain('En línea −$1,500.00')
    // DÍA: 14,650 − 1,680 − 2,700 = 10,270.
    expect(within(screen.getByRole('rowheader', { name: 'Total' }).closest('tr')!).getAllByRole('cell')[2]!.textContent).toBe('$10,270.00')
    expect(screen.getByText(/reembolsos \(efectivo, transferencia y en línea\)/).textContent).toContain(NOTA_DEVOLUCIONES)
  })
})

describe('Efectivo en caja y Reembolsos del día', () => {
  it('sin reembolsos no aparece la línea ni la sección', () => {
    pintar(<><DelDia reporte={reporte(false)} /><ReembolsosDelDia reembolsos={[]} veLosPagos /></>)
    expect(screen.queryByText('Reembolsos en efectivo')).toBeNull()
    expect(screen.queryByRole('region', { name: /^Reembolsos del día/ })).toBeNull()
  })
  it('con reembolsos: la línea en Efectivo en caja y la sección con quién aprobó y los folios', () => {
    const r = reporte(true)
    pintar(<><DelDia reporte={r} /><ReembolsosDelDia reembolsos={r.reembolsosDelDia} veLosPagos /></>)
    const linea = screen.getByText('Reembolsos en efectivo').closest('div')!
    expect(linea.textContent).toContain('$1,200.00')
    const seccion = screen.getByRole('region', { name: 'Reembolsos del día (1)' })
    expect(seccion.textContent).toContain('Suspensión del TAG 0005 1290 · Mariana Ejemplo')
    expect(seccion.textContent).toContain('Aprobó Luis Ejemplo · tickets 1301 y 1342')
    expect(seccion.textContent).toContain('Efectivo')
  })
  it('T-0 019 (frame 08): la nota dice dónde está la devolución a la tarjeta; el enlace, solo para quien ve Pagos en línea', () => {
    const r = reporte(true)
    const nota = 'Solo lo que salió de la caja; la devolución a la tarjeta está en Pagos en línea.'
    pintar(<ReembolsosDelDia reembolsos={r.reembolsosDelDia} veLosPagos />)
    expect(screen.getByText(/^Solo lo que salió de la caja/).textContent).toBe(nota)
    expect(screen.getByRole('link', { name: 'Pagos en línea' }).getAttribute('href')).toBe('/pagos-en-linea')
    cleanup()
    pintar(<ReembolsosDelDia reembolsos={r.reembolsosDelDia} veLosPagos={false} />)
    expect(screen.getByText(/^Solo lo que salió de la caja/).textContent).toBe(nota)
    expect(screen.queryByRole('link', { name: 'Pagos en línea' })).toBeNull()
  })
})
