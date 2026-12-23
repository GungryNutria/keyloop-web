import { describe, expect, it } from 'vitest'
import type { RenglonAPagar } from './pago'
import {
  cambiarOpcion, celularEnmascarado, conceptoDelPago, cubre, desenlaceSpei, enGrupos, esBbva, esPagoDeVarios, lineasDelResumen, montoParaCopiar, ofreceAnualidad,
  pagadosHasta, pagasteSpei, pagosDeLaDivision, paraCopiar, seleccionDe, siguienteConsultaSpei, tagsDelPagar, vencimiento, vencimientoCorto,
} from './spei'

// Escenario ficticio del diseño 025 (Demo Norte, dic 2026): TAG 0002 7781 debe oct y nov ($500 c/u) y le toca dic; TAG 0004 2210 al corriente.

const r = (x: Partial<RenglonAPagar> & Pick<RenglonAPagar, 'tagId' | 'desdeMes' | 'hastaMes' | 'meses'>): RenglonAPagar => ({
  tipo: 'mensual', situacion: 'por_vencer', estadoCobranza: 'OK', numero: x.tagId === 't1' ? '00027781' : '00042210', unidad: null,
  precioUnitarioCentavos: 50000, importeCentavos: 50000 * x.meses, fechaLimite: '2026-12-25', tagsIncluidos: null, pago: 1, opcionAnual: null, ...x,
})
const opcion = (elegida: boolean, vencidas: { desde: string; meses: number } | null, extra = 0) => ({
  elegida, vencidas, desde: '2026-12', hasta: '2027-11', importeCentavos: 600000 + extra, vencidasCentavos: extra,
})

// En mensualidad: las vencidas y el mes; la oferta de anualidad en el último renglón de cada TAG.
const mensual = {
  renglones: [
    r({ tagId: 't1', desdeMes: '2026-10', hastaMes: '2026-11', meses: 2, situacion: 'debe', estadoCobranza: 'MOROSO', fechaLimite: null }),
    r({ tagId: 't1', desdeMes: '2026-12', hastaMes: '2026-12', meses: 1, estadoCobranza: 'MOROSO', opcionAnual: opcion(false, { desde: '2026-10', meses: 2 }, 100000) }),
    r({ tagId: 't2', desdeMes: '2026-12', hastaMes: '2026-12', meses: 1, opcionAnual: opcion(false, null) }),
  ],
  division: [],
}
// El TAG 0002 7781 en anualidad: sus vencidas y los 12 meses; ya no trae su mensualidad.
const conAnual = {
  renglones: [
    r({ tagId: 't1', desdeMes: '2026-10', hastaMes: '2026-11', meses: 2, situacion: 'debe', estadoCobranza: 'MOROSO', fechaLimite: null }),
    r({ tipo: 'anual', tagId: 't1', desdeMes: '2026-12', hastaMes: '2027-11', meses: 12, importeCentavos: 600000, estadoCobranza: 'MOROSO', opcionAnual: opcion(true, { desde: '2026-10', meses: 2 }, 100000) }),
    r({ tagId: 't2', desdeMes: '2026-12', hastaMes: '2026-12', meses: 1, opcionAnual: opcion(false, null) }),
  ],
  division: [],
}

describe('tagsDelPagar (frames 02 y 03, D-2)', () => {
  it('por TAG: las vencidas aparte (van en las dos opciones), la mensualidad sin ellas y la anualidad de 12 meses', () => {
    const [a, b] = tagsDelPagar(mensual)
    expect(a).toMatchObject({
      tagId: 't1', numero: '00027781', elegida: 'mensual',
      vencidas: { meses: 'oct y nov 2026', detalle: '2 × $500.00', centavos: 100000 },
      mensual: { meses: 'dic 2026', centavos: 50000, fechaLimite: '2026-12-25' },
      anual: { desde: '2026-12', hasta: '2027-11', centavos: 600000 },
    })
    expect(b).toMatchObject({ tagId: 't2', vencidas: null, mensual: { centavos: 50000 }, elegida: 'mensual' })
  })

  it('un TAG en anualidad toma el monto de su mensualidad de la vista sin anualidad; sin ella, todavía no se sabe', () => {
    expect(tagsDelPagar(conAnual, mensual)[0]).toMatchObject({ elegida: 'anual', mensual: { meses: 'dic 2026', centavos: 50000 } })
    expect(tagsDelPagar(conAnual)[0]!.mensual.centavos).toBeNull()
    // Si la «vista sin anualidad» también lo trae en anualidad (solo sus vencidas como mensuales), tampoco se inventa.
    expect(tagsDelPagar(conAnual, conAnual)[0]!.mensual).toEqual({ meses: 'dic 2026', centavos: null, fechaLimite: null })
  })

  it('Q-5: un TAG sin `opcionAnual` no ofrece anualidad', () => {
    const sinOpcion = { renglones: [r({ tagId: 't2', desdeMes: '2026-12', hastaMes: '2026-12', meses: 1 })], division: [] }
    expect(tagsDelPagar(sinOpcion)[0]!.anual).toBeNull()
    expect(ofreceAnualidad(sinOpcion)).toBe(false)
    expect(ofreceAnualidad(mensual)).toBe(true)
  })
})

describe('la selección de anualidades', () => {
  it('sale de la API (`elegida`) y se cambia TAG por TAG, ordenada', () => {
    expect(seleccionDe(mensual)).toEqual([])
    expect(seleccionDe(conAnual)).toEqual(['t1'])
    expect(cambiarOpcion(['t1'], 't0', true)).toEqual(['t0', 't1'])
    expect(cambiarOpcion(['t1'], 't1', true)).toEqual(['t1'])
    expect(cambiarOpcion(['t0', 't1'], 't1', false)).toEqual(['t0'])
  })
})

describe('lineasDelResumen (D-3)', () => {
  it('mensualidades («N meses · M TAGs») y la anualidad de un TAG con lo que cubre', () => {
    expect(lineasDelResumen(conAnual)).toEqual([
      { concepto: 'Mensualidades', detalle: '3 meses · 2 TAGs', centavos: 150000 },
      { concepto: 'Anualidad', detalle: 'TAG 0002 7781 · dic 2026 – nov 2027', centavos: 600000 },
    ])
  })
  it('la cuota de la casa (frame 05)', () => {
    const casa = { renglones: [r({ tipo: 'cuota_unidad', tagId: null, numero: null, unidad: 'CN-031', desdeMes: '2026-12', hastaMes: '2026-12', meses: 1 })] }
    expect(lineasDelResumen(casa)).toEqual([{ concepto: 'Cuota de la casa', detalle: 'dic 2026', centavos: 50000 }])
  })
  it('cubre: «dic 2026 – nov 2027»', () => expect(cubre('2026-12', '2027-11')).toBe('dic 2026 – nov 2027'))
})

describe('pagosDeLaDivision (frame 06, Q1-A y Q-3 B)', () => {
  const grande = {
    renglones: [
      r({ tagId: 't1', desdeMes: '2026-10', hastaMes: '2026-11', meses: 2, pago: 1 }),
      r({ tipo: 'anual', tagId: 't1', desdeMes: '2026-12', hastaMes: '2027-11', meses: 12, importeCentavos: 600000, pago: 1 }),
      r({ tipo: 'anual', tagId: 't2', desdeMes: '2026-12', hastaMes: '2027-11', meses: 12, importeCentavos: 600000, pago: 2 }),
      r({ tipo: 'anual', tagId: 't3', numero: '00051290', desdeMes: '2026-12', hastaMes: '2027-11', meses: 12, importeCentavos: 600000, pago: 2 }),
    ],
    division: [
      { numero: 1, tagIds: ['t1'], anual: ['t1'], cuotaCasa: false, totalCentavos: 700000, cargoServicioCentavos: 600, importeCentavos: 700600 },
      { numero: 2, tagIds: ['t2', 't3'], anual: ['t2', 't3'], cuotaCasa: false, totalCentavos: 1200000, cargoServicioCentavos: 600, importeCentavos: 1200600 },
    ],
  }
  it('cada pago con sus TAGs (los que llevan lo mismo, juntos) y su cargo; «de» es el número del último', () => {
    expect(pagosDeLaDivision(grande)).toEqual([
      { numero: 1, de: 2, lineas: ['TAG 0002 7781 · oct y nov 2026 + anualidad'], cuotasCentavos: 700000, cargoCentavos: 600, importeCentavos: 700600 },
      { numero: 2, de: 2, lineas: ['TAG 0004 2210 y 0005 1290 · anualidad'], cuotasCentavos: 1200000, cargoCentavos: 600, importeCentavos: 1200600 },
    ])
    expect(esPagoDeVarios(grande)).toBe(true)
  })
  it('una división ya empezada: el único pago que falta es «2 de 2» y sigue siendo de varios', () => {
    const resto = { renglones: grande.renglones.filter((x) => x.pago === 2), division: [grande.division[1]!] }
    expect(pagosDeLaDivision(resto).map((p) => [p.numero, p.de])).toEqual([[2, 2]])
    expect(esPagoDeVarios(resto)).toBe(true)
    expect(esPagoDeVarios({ division: [grande.division[0]!] })).toBe(false)
    // Frame 11: el pago que falta dice el periodo de la anualidad.
    expect(pagosDeLaDivision(resto, { conPeriodo: true })[0]!.lineas).toEqual(['TAG 0004 2210 y 0005 1290 · anualidad dic 2026 – nov 2027'])
  })
})

describe('la referencia (frame 07)', () => {
  it('CLABE y referencia en grupos de 4; al portapapeles sin espacios y el monto como 2506.00', () => {
    expect(enGrupos('012180001234567897')).toBe('0121 8000 1234 5678 97')
    expect(paraCopiar('0121 8000 1234 5678 97')).toBe('012180001234567897')
    expect(montoParaCopiar(250600)).toBe('2506.00')
  })
  it('el vencimiento en la hora de Monterrey, con el día de la semana; corto, sin el año', () => {
    expect(vencimiento('2026-12-23T00:40:00.000Z')).toBe('mar 22 dic 2026 a las 18:40')
    expect(vencimientoCorto('2026-12-23T00:40:00.000Z')).toBe('mar 22 dic a las 18:40')
  })
  it('BBVA solo si la API manda el convenio (Q-2)', () => {
    expect(esBbva({ convenio: '1234567' })).toBe(true)
    expect(esBbva({ convenio: null })).toBe(false)
  })
  it('qué pagas, sin montos por concepto', () => {
    expect(conceptoDelPago([{ tipo: 'mensual', tagId: 't1', meses: 3 }, { tipo: 'mensual', tagId: 't2', meses: 1 }])).toEqual({ concepto: 'Mensualidades', detalle: '4 meses · 2 TAGs' })
    expect(conceptoDelPago([{ tipo: 'mensual', tagId: 't1', meses: 2 }, { tipo: 'anual', tagId: 't1', meses: 12 }])).toEqual({ concepto: 'Mensualidades y anualidad', detalle: '14 meses · 1 TAG' })
    expect(conceptoDelPago([{ tipo: 'cuota_unidad', tagId: null, meses: 1 }])).toEqual({ concepto: 'Cuota de la casa', detalle: '1 mes' })
  })
})

describe('desenlaceSpei y la consulta (frames 07 y 10 a 14)', () => {
  const spei = { clabe: '012180001234567897', banco: 'BBVA', referencia: '1234', venceEn: '2026-12-23T00:40:00.000Z', importeCentavos: 250600, convenio: null }
  const ahora = new Date('2026-12-22T12:00:00.000Z')
  it('cada estado con su pantalla; la cancelada se distingue de la vencida por el motivo (Q-1)', () => {
    const d = (estado: Parameters<typeof desenlaceSpei>[0]['estado'], extra = {}) =>
      desenlaceSpei({ estado, motivo: null, spei: null, expiraEn: '2026-12-23T00:40:00.000Z', ...extra }, ahora)
    expect(d('creando')).toBe('preparando')
    expect(d('pendiente', { spei })).toBe('esperando')
    expect(d('pendiente')).toBe('preparando')
    expect(d('pendiente', { expiraEn: '2026-12-22T11:00:00.000Z' })).toBe('vencida')
    expect(d('aplicado')).toBe('aplicado')
    expect(d('expirado')).toBe('vencida')
    expect(d('expirado', { motivo: 'CANCELADO' })).toBe('cancelada')
    expect(d('por_reembolsar')).toBe('devolviendo')
    expect(d('reembolsado')).toBe('devuelta')
    expect(d('rechazado')).toBe('rechazado')
  })
  it('se consulta cada 30 s esperando la transferencia, cada 3 s preparándola y nunca en un desenlace', () => {
    expect(siguienteConsultaSpei('esperando')).toBe(30_000)
    expect(siguienteConsultaSpei('preparando')).toBe(3_000)
    for (const d of ['aplicado', 'vencida', 'cancelada', 'devolviendo', 'devuelta', 'rechazado'] as const) expect(siguienteConsultaSpei(d)).toBe(false)
  })
})

describe('el aplicado y la devolución (frames 10, 11 y 14)', () => {
  it('«Pagaste»: mensualidades, o vencidas + anualidad, con los TAGs', () => {
    expect(pagasteSpei([
      { tipo: 'mensual', tagId: 't1', desdeMes: '2026-10', hastaMes: '2026-12' },
      { tipo: 'mensual', tagId: 't2', desdeMes: '2026-12', hastaMes: '2026-12' },
    ])).toBe('Mensualidades oct, nov y dic 2026 · 2 TAGs')
    expect(pagasteSpei([
      { tipo: 'mensual', tagId: 't1', desdeMes: '2026-10', hastaMes: '2026-11' },
      { tipo: 'anual', tagId: 't1', desdeMes: '2026-12', hastaMes: '2027-11' },
    ])).toBe('Oct y nov 2026 + anualidad · 1 TAG')
    expect(pagasteSpei([{ tipo: 'anual', tagId: 't1', desdeMes: '2026-12', hastaMes: '2027-11' }])).toBe('Anualidad dic 2026 – nov 2027 · 1 TAG')
    expect(pagasteSpei([])).toBeNull()
  })
  it('hasta cuándo quedó pagado cada TAG, agrupados por mes', () => {
    expect(pagadosHasta([
      { tipo: 'mensual', tagId: 't1', numero: '00027781', hastaMes: '2026-11' },
      { tipo: 'anual', tagId: 't1', numero: '00027781', hastaMes: '2027-11' },
      { tipo: 'mensual', tagId: 't2', numero: '00042210', hastaMes: '2026-12' },
    ])).toEqual([['nov 2027', ['0002 7781']], ['dic 2026', ['0004 2210']]])
  })
  it('el celular enmascarado (frame 14); otro formato, enmascarado entero (falla cerrado)', () => {
    expect(celularEnmascarado('8100000031')).toBe('81 •••• ••31')
    expect(celularEnmascarado('+52 8100000031')).toBe('+•• ••••••••••')
    expect(celularEnmascarado('810000003')).not.toMatch(/\d/)
  })
})
