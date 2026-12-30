// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { tema } from '../../../tema/tema'
import { DineroRetenido } from '../DineroRetenido'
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

describe('textos de la fila − Devoluciones', () => {
  it('el monto lleva el signo menos tipográfico (U+2212) y el cero va sin signo', () => {
    expect(montoNegativo(-210000)).toBe('−$2,100.00')
    expect(montoNegativo(0)).toBe('$0.00')
  })
  it('la nota dice en qué periodo restan solo si hay reembolsos', () => {
    expect(notaDeResultados(false)).toBe('Neto = ingresos − gastos. Todos los gastos son en efectivo.')
    expect(notaDeResultados(true)).toContain('en el periodo en que se aprobaron')
    expect(notaDeResultados(true, false, true)).toBe(`Neto = ingresos − gastos; el Total descuenta además las devoluciones (efectivo, transferencia y en línea). Todos los gastos son en efectivo. ${NOTA_DEVOLUCIONES}`)
    expect(notaDeResultados(true, true, true)).toBe(`Neto = ingresos − gastos; el Total descuenta además las devoluciones (efectivo, transferencia y en línea). Todos los gastos son en efectivo. ${NOTA_DEVOLUCIONES} ${NOTA_EN_LINEA}`)
  })
})

describe('Resultados', () => {
  it('sin reembolsos la tabla es la de siempre: sin fila ni nota nueva', () => {
    pintar(<Resultados reporte={reporte(false)} />)
    expect(screen.queryByRole('rowheader', { name: '− Devoluciones' })).toBeNull()
    expect(screen.getByText('Neto = ingresos − gastos. Todos los gastos son en efectivo.')).toBeTruthy()
  })
  it('con reembolsos: la fila va antes del Total, con su desglose por método, y el Total la descuenta', () => {
    pintar(<Resultados reporte={reporte(true)} />)
    const filas = screen.getAllByRole('row')
    const i = filas.findIndex((f) => within(f).queryByRole('rowheader', { name: '− Devoluciones' }))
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
  it('T-0 019 (frame 08): «En línea» en − Devoluciones en los tres periodos, el Total la descuenta y la nota lo explica', () => {
    const r = reporte(true)
    const enLinea = (t: Tabla, c: number): Tabla => ({
      ...t, granTotal: t.granTotal - c,
      reembolsos: { totalCentavos: t.reembolsos!.totalCentavos - c, porMetodo: [...t.reembolsos!.porMetodo, { metodo: 'en_linea', centavos: -c }] },
    })
    r.resultados = { dia: enLinea(r.resultados.dia, 60000), mtd: enLinea(r.resultados.mtd, 150000), ytd: enLinea(r.resultados.ytd, 150000) }
    pintar(<Resultados reporte={r} />)
    const fila = screen.getByRole('rowheader', { name: '− Devoluciones' }).closest('tr')!
    const celdas = within(fila).getAllByRole('cell').map((c) => c.textContent)
    expect(celdas[2]).toBe('−$2,700.00Efectivo −$1,200.00Transferencia −$900.00En línea −$600.00')
    expect(celdas[5]).toContain('En línea −$1,500.00')
    expect(celdas[8]).toContain('En línea −$1,500.00')
    // DÍA: 14,650 − 1,680 − 2,700 = 10,270.
    expect(within(screen.getByRole('rowheader', { name: 'Total' }).closest('tr')!).getAllByRole('cell')[2]!.textContent).toBe('$10,270.00')
    expect(screen.getByText(/devoluciones \(efectivo, transferencia y en línea\)/).textContent).toContain(NOTA_DEVOLUCIONES)
  })
})

describe('Efectivo en caja y Devoluciones del día', () => {
  it('sin reembolsos no aparece la línea ni la sección', () => {
    pintar(<><DelDia reporte={reporte(false)} /><ReembolsosDelDia reembolsos={[]} rol="supervisor" /></>)
    expect(screen.queryByText('Devoluciones en efectivo')).toBeNull()
    expect(screen.queryByRole('region', { name: /^Devoluciones del día/ })).toBeNull()
  })
  it('con reembolsos: la línea en Efectivo en caja y la sección con quién aprobó y los folios', () => {
    const r = reporte(true)
    pintar(<><DelDia reporte={r} /><ReembolsosDelDia reembolsos={r.reembolsosDelDia} rol="supervisor" /></>)
    const linea = screen.getByText('Devoluciones en efectivo').closest('div')!
    expect(linea.textContent).toContain('$1,200.00')
    const seccion = screen.getByRole('region', { name: 'Devoluciones del día (1)' })
    expect(seccion.textContent).toContain('Suspensión del TAG 0005 1290 · Mariana Ejemplo')
    expect(seccion.textContent).toContain('Aprobó Luis Ejemplo · tickets 1301 y 1342')
    expect(seccion.textContent).toContain('Efectivo')
  })
  it.each([['supervisor', true], ['administrador', true], ['cajero', false]] as const)('T-0 019 (frame 08): la nota dice dónde está la devolución; con %s, enlace = %s', (rol, enlace) => {
    pintar(<ReembolsosDelDia reembolsos={reporte(true).reembolsosDelDia} rol={rol} />)
    expect(screen.getByText(/^Solo lo que salió de la caja/).textContent).toBe('Solo lo que salió de la caja; la devolución de lo pagado en línea está en Pagos en línea.')
    const link = screen.queryByRole('link', { name: 'Pagos en línea' })
    expect(link?.getAttribute('href') ?? null).toBe(enlace ? '/pagos-en-linea' : null)
  })

  it('spec 043: de un anulado dice quién aprobó y de cuándo es; un sobrante, quién lo entregó', () => {
    const base = reporte(true).reembolsosDelDia![0]!
    pintar(<ReembolsosDelDia rol="supervisor" reembolsos={[
      { ...base, id: 'a', tipo: 'anulacion', concepto: 'Anulación del ticket 120', ticketFolios: [120], ticketFecha: '2026-12-13', autorizoPor: { id: 'u3', nombre: 'super.norte' } },
      { ...base, id: 'b', tipo: 'sobrante', concepto: 'Sobrante del ticket 120, al cobrar el 122', ticketFolios: [122], ticketFecha: '2026-12-14', autorizoPor: { id: 'u1', nombre: 'caja.norte' } },
    ]} />)
    const texto = screen.getByRole('region', { name: 'Devoluciones del día (2)' }).textContent
    expect(texto).toContain('Aprobó super.norte')
    expect(texto).toContain('Entregó caja.norte')
    expect(texto).not.toContain('Aprobó caja.norte')
  })
})

describe('Dinero que se quedó de tickets anulados (spec 043)', () => {
  const usado = { folio: 120, cobradoEl: '2026-12-26', cobradoCentavos: 54000, devueltoCentavos: 4000, quedoCentavos: 50000, destino: 'usado' as const, folioNuevo: 121 }
  it('dice qué pasó con cada uno y que no se suma aquí, sin total', () => {
    pintar(<DineroRetenido dia="2026-12-27" filas={[usado, { ...usado, folio: 118, destino: 'perdido', folioNuevo: null }]} />)
    const s = screen.getByRole('region', { name: 'Dinero que se quedó de tickets anulados' }).textContent
    expect(s).toContain('$540.00 · 26 dic')
    expect(s).toContain('Se usaron en el ticket 121')
    expect(s).toContain('Se perdieron el 27 dic: nadie los usó')
    expect(s).toContain('No se suma aquí. Este dinero ya se contó en el corte del día en que se cobró el ticket.')
    expect(s).not.toMatch(/a favor|Total/)
  })
  it('sin ninguno no aparece', () => {
    pintar(<DineroRetenido dia="2026-12-27" filas={[]} />)
    expect(screen.queryByText(/se quedó/)).toBeNull()
  })
})

describe('IVA incluido (spec 044)', () => {
  const NOTA = 'IVA de los tickets vigentes con factura; puede no coincidir con lo que entró ese día.'
  const montar = (r: Reporte) => render(<ThemeProvider theme={tema}><Resultados reporte={r} /></ThemeProvider>)
  it('un renglón informativo con su nota, y ningún total cambia', () => {
    const r = reporte(false)
    const total = () => screen.getByRole('row', { name: /^Total/ }).textContent
    montar(r)
    const antes = total()
    expect(screen.queryByText('IVA incluido')).toBeNull()
    expect(document.body.textContent).not.toContain(NOTA)
    cleanup()
    const con = (t: Tabla, centavos: number): Tabla => ({ ...t, ivaIncluido: { centavos } })
    montar({ ...r, resultados: { dia: con(r.resultados.dia, 0), mtd: con(r.resultados.mtd, 8640), ytd: con(r.resultados.ytd, 10080) } })
    expect(within(screen.getByRole('row', { name: /^IVA incluido/ })).getAllByRole('cell').map((x) => x.textContent)).toEqual(['—', '—', '$0.00', '—', '—', '$86.40', '—', '—', '$100.80'])
    // Después del Total: arriba parecería sumado.
    expect(screen.getAllByRole('row').at(-1)!.textContent).toMatch(/^IVA incluido/)
    expect(document.body.textContent).toContain(NOTA)
    expect(total()).toBe(antes)
  })
})
