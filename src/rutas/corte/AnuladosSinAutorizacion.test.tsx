// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { components } from '../../api/tipos'
import { tema } from '../../tema/tema'
import { AnuladosSinAutorizacion, conSigno, fraseDeDiferencia, textoDeDiferencia } from './AnuladosSinAutorizacion'

// Spec 052 (docs/diseno/052, frames 16 y 17): «Anulados y cobrados de nuevo sin autorización» del corte y del reporte. Datos ficticios; las
// cifras, incluido el total, las manda la API.
type Anulados = components['schemas']['AnuladosSinAutorizacionDto']
const CAJA = { id: 'u1', nombre: 'caja.norte' }
const SUPER = { id: 'u3', nombre: 'super.norte' }
const fila = (hora: string, usuario: typeof CAJA, motivo: string, anulado: [number, string, number, 'efectivo' | 'tarjeta' | 'en_linea'], nuevo: [number, number], metodo: 'efectivo' | 'tarjeta' | 'transferencia') => ({
  en: `2026-12-29T${hora}:00.000Z`, hora, usuario, motivo,
  anulado: { ticketId: `t${anulado[0]}`, folio: anulado[0], dia: anulado[1], totalCentavos: anulado[2], metodo: anulado[3] },
  nuevo: { ticketId: `t${nuevo[0]}`, folio: nuevo[0], totalCentavos: nuevo[1] },
  diferenciaCentavos: nuevo[1] - anulado[2], diferenciaMetodo: metodo,
})
const ANULADOS: Anulados = {
  filas: [
    fila('11:20', CAJA, 'Se cobraron 5 meses y solo eran 2', [98, '2026-12-28', 50000, 'efectivo'], [101, 20000], 'efectivo'),
    fila('12:05', CAJA, 'Faltó cobrar dos meses', [99, '2026-12-29', 50000, 'tarjeta'], [102, 70000], 'tarjeta'),
    fila('13:40', SUPER, 'Se cobró el TAG de otra casa', [95, '2026-12-28', 30000, 'en_linea'], [104, 10000], 'transferencia'),
  ],
  porUsuario: [{ usuario: CAJA, veces: 2, devueltoCentavos: 30000, cobradoCentavos: 20000 }, { usuario: SUPER, veces: 1, devueltoCentavos: 20000, cobradoCentavos: 0 }],
  total: { veces: 3, devueltoCentavos: 50000, cobradoCentavos: 20000 },
}

const pintar = (anulados: Anulados | null | undefined, ancho = 1366) => {
  vi.stubGlobal('matchMedia', (q: string) => {
    const max = /max-width:\s*([\d.]+)px/.exec(q)
    return { matches: !!max && ancho <= Number(max[1]), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }
  })
  render(<ThemeProvider theme={tema}><AnuladosSinAutorizacion anulados={anulados} /></ThemeProvider>)
}
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('textos de la diferencia', () => {
  it('con signo, y cómo salió o entró', () => {
    expect([conSigno(-30000), conSigno(20000), conSigno(0)]).toEqual(['−$300.00', '+$200.00', '$0.00'])
    expect(textoDeDiferencia(ANULADOS.filas[0]!)).toBe('devuelto en efectivo')
    expect(textoDeDiferencia(ANULADOS.filas[1]!)).toBe('cobrado con tarjeta')
    expect(textoDeDiferencia({ diferenciaCentavos: 0, diferenciaMetodo: null })).toBe('')
    expect(fraseDeDiferencia(ANULADOS.filas[2]!)).toBe('Se devolvieron $200.00 por transferencia.')
    expect(fraseDeDiferencia({ diferenciaCentavos: 0, diferenciaMetodo: null })).toBe('Sin diferencia.')
  })
})

describe('la sección', () => {
  it('en escritorio: una operación por renglón con su motivo debajo, el total por usuario de la API y la nota', () => {
    pintar(ANULADOS)
    expect(screen.getByRole('heading', { name: 'Anulados y cobrados de nuevo sin autorización (3)' })).toBeTruthy()
    const tabla = screen.getByRole('table', { name: 'Anulados y cobrados de nuevo sin autorización (3)' })
    const grupos = within(tabla).getAllByRole('rowgroup').slice(1)
    expect(grupos.map((g) => within(g).getAllByRole('row').map((r) => r.textContent))).toEqual([
      ['11:20caja.norte98 · $500.0028 dic · en efectivo101 · $200.00−$300.00devuelto en efectivo', 'Motivo: Se cobraron 5 meses y solo eran 2'],
      ['12:05caja.norte99 · $500.0029 dic · con tarjeta102 · $700.00+$200.00cobrado con tarjeta', 'Motivo: Faltó cobrar dos meses'],
      ['13:40super.norte95 · $300.0028 dic · en línea104 · $100.00−$200.00devuelto por transferencia', 'Motivo: Se cobró el TAG de otra casa'],
    ])
    const porUsuario = screen.getByRole('region', { name: 'Anulados y cobrados de nuevo sin autorización, por usuario, desplazable' })
    expect(within(porUsuario).getAllByRole('row').map((r) => r.textContent)).toEqual([
      'UsuarioVecesDevueltoCobrado', 'caja.norte2$300.00$200.00', 'super.norte1$200.00$0.00', 'Total3$500.00$200.00',
    ])
    expect(document.body.textContent).toContain('No se suma aquí. Lo devuelto ya está en Devoluciones del día y lo cobrado en los ingresos. Diferencia: + se cobró lo que faltaba, − se devolvió lo que sobraba.')
  })

  it('en el celular: una lista, sin tabla de operaciones', () => {
    pintar(ANULADOS, 360)
    const lista = screen.getByRole('list', { name: 'Anulados y cobrados de nuevo sin autorización (3)' })
    const [primera] = within(lista).getAllByRole('listitem')
    expect(primera!.textContent).toBe('Ticket 98 → 101−$300.0011:20 · caja.norteAnulado: $500.00 en efectivo · 28 dicNuevo: $200.00. Se devolvieron $300.00 en efectivo.Motivo: Se cobraron 5 meses y solo eran 2')
    expect(screen.getAllByRole('table')).toHaveLength(1)
  })

  it.each([['sin filas', { filas: [], porUsuario: [], total: { veces: 0, devueltoCentavos: 0, cobradoCentavos: 0 } }], ['de una API anterior a la 052', undefined]])('%s no sale', (_, x) => {
    pintar(x)
    expect(document.body.textContent).toBe('')
  })
})
