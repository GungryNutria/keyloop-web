import { describe, expect, it } from 'vitest'
import { diasDelMes, estadoDelAjuste, mesesDelTicket, notaDeCargo, notaDeProductividad, nTickets, operacionDelAjuste, rangoDeHora } from './textos'

describe('textos del reporte de cierre completo (spec 037)', () => {
  it('meses del ticket: uno, rango en el año, cruce de año y con hueco', () => {
    const p = (...periodos: [string, string][]) => mesesDelTicket({ periodos: periodos.map(([desde, hasta]) => ({ desde, hasta })), conceptos: [] })
    expect(p(['2026-12', '2026-12'])).toBe('dic 2026')
    expect(p(['2027-01', '2027-06'])).toBe('ene a jun 2027')
    expect(p(['2026-12', '2027-03'])).toBe('dic 2026 a mar 2027')
    expect(p(['2026-10', '2026-10'], ['2026-12', '2026-12'])).toBe('oct 2026, dic 2026')
  })
  it('meses y además un concepto: salen ambos; sin meses, solo el concepto; sin nada, «—»', () => {
    const periodos = [{ desde: '2026-12', hasta: '2026-12' }]
    expect(mesesDelTicket({ periodos, conceptos: ['nuevo_tag'] })).toBe('dic 2026 · TAG nuevo')
    expect(mesesDelTicket({ periodos, conceptos: ['porta_tag', 'reposicion'] })).toBe('dic 2026 · Porta TAG · Reposición')
    expect(mesesDelTicket({ periodos: [], conceptos: ['reposicion'] })).toBe('Reposición')
    expect(mesesDelTicket({ periodos: [], conceptos: [] })).toBe('—')
  })
  it('la nota de productividad reparte los tickets solo si hubo pagos en línea', () => {
    expect(notaDeProductividad({ tickets: 14, ticketsEnCaja: 12, horasDeReloj: 9 })).toContain('Ese día hubo 12 tickets en caja y 2 en línea.')
    expect(notaDeProductividad({ tickets: 2, ticketsEnCaja: 0, horasDeReloj: 0 })).toContain('0 tickets en caja y 2 en línea.')
    const soloCaja = notaDeProductividad({ tickets: 12, ticketsEnCaja: 12, horasDeReloj: 9 })
    expect(soloCaja).toBe('Tickets por hora = tickets cobrados en caja ÷ horas de reloj de la primera a la última con cobros en caja, aunque alguna esté vacía; los pagos en línea no cuentan. Cliente atendido = titular distinto con un ticket vigente.')
  })
  it('ajustes, horas, conteos, cargo y días del mes', () => {
    expect(operacionDelAjuste({ tipo: 'ticket_anulado', folio: 2036 })).toBe('Ticket 2036')
    expect(operacionDelAjuste({ tipo: 'gasto_cancelado', folio: 62 })).toBe('Gasto 62')
    expect(operacionDelAjuste({ tipo: 'saldo_ajustado', folio: null })).toBe('Saldo del corte')
    expect(estadoDelAjuste({ tipo: 'saldo_ajustado' })).toBe('Ajustado')
    expect(rangoDeHora(9)).toBe('09:00–09:59')
    expect([nTickets(1), nTickets(2)]).toEqual(['1 ticket', '2 tickets'])
    expect(notaDeCargo(1740)).toBe('Aparte se cobraron $17.40 de cargo por servicio en línea; no es ingreso de la privada.')
    expect(['2026-12-17', '2027-02-01', '2028-02-29'].map(diasDelMes)).toEqual([31, 28, 29])
  })
})
