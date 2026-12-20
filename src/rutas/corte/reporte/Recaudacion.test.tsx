// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { tema } from '../../../tema/tema'
import { Recaudacion } from './Recaudacion'
import type { Reporte } from './textos'

// Spec 020 F2, T-7 (review de #81, tester): la recaudación diaria con «En línea». Cada método en su columna; el pago en línea
// nunca se suma al efectivo. Montos distintos por método para que un cruce de columnas se note. Datos ficticios.

type Dia = Reporte['recaudacionDiaria']['dias'][number]
const dia = (d: number, e: number, t: number, tr: number, l: number): Dia => ({
  dia: d, fecha: `2026-12-${String(d).padStart(2, '0')}`, efectivoCentavos: e, tarjetaCentavos: t, transferenciaCentavos: tr, enLineaCentavos: l,
  totalCentavos: e + t + tr + l, porcentajeDecimas: null,
})

const reporte = (conEnLinea: boolean): Reporte => ({
  fecha: '2026-12-14',
  metodos: conEnLinea ? ['efectivo', 'tarjeta', 'transferencia', 'en_linea'] : ['efectivo', 'tarjeta', 'transferencia'],
  recaudacionDiaria: {
    dias: [dia(13, 1000, 2000, 3000, conEnLinea ? 4000 : 0), dia(14, 10000, 20000, 30000, conEnLinea ? 150000 : 0)],
    total: { efectivoCentavos: 11000, tarjetaCentavos: 22000, transferenciaCentavos: 33000, enLineaCentavos: conEnLinea ? 154000 : 0, totalCentavos: conEnLinea ? 220000 : 66000 },
  },
} as unknown as Reporte)

const montar = (r: Reporte) => render(<ThemeProvider theme={tema}><Recaudacion reporte={r} /></ThemeProvider>)
const tabla = () => screen.getByRole('table', { name: /^Recaudación diaria MTD/ })
const celdas = (fila: HTMLElement) => within(fila).getAllByRole('cell').map((c) => c.textContent)
const filaQue = (empieza: string) => within(tabla()).getAllByRole('row').find((f) => within(f).queryAllByRole('cell')[0]?.textContent === empieza)!

afterEach(cleanup)

describe('Recaudación diaria con pagos en línea', () => {
  it('cada método en su columna: el efectivo del día no incluye lo de en línea', () => {
    montar(reporte(true))
    expect(within(tabla()).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['DÍA', 'Efectivo', 'Tarjeta', 'Transferencia', 'En línea', 'Total del día', '% del mes'])
    expect(celdas(filaQue('14'))).toEqual(['14', '$100.00', '$200.00', '$300.00', '$1,500.00', '$2,100.00', '—'])
    expect(celdas(filaQue('13'))).toEqual(['13', '$10.00', '$20.00', '$30.00', '$40.00', '$100.00', '—'])
  })
  it('la fila Total MTD: el efectivo es el total de efectivo, y en línea va aparte', () => {
    montar(reporte(true))
    expect(celdas(filaQue('Total MTD'))).toEqual(['Total MTD', '$110.00', '$220.00', '$330.00', '$1,540.00', '$2,200.00', '100.0 %'])
  })
  it('sin pagos en línea no hay columna y el efectivo sigue igual', () => {
    montar(reporte(false))
    expect(within(tabla()).queryByRole('columnheader', { name: 'En línea' })).toBeNull()
    expect(celdas(filaQue('14'))).toEqual(['14', '$100.00', '$200.00', '$300.00', '$600.00', '—'])
    expect(celdas(filaQue('Total MTD'))).toEqual(['Total MTD', '$110.00', '$220.00', '$330.00', '$660.00', '100.0 %'])
  })
})
