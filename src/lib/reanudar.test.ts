import { describe, expect, it } from 'vitest'
import {
  avisoDeReanudado, cargaDeLaCasa, efectoDeReanudar, estabaSuspendido, faltaPagar, leerPorReanudar, minimoParaReanudar, notaDelCobro, pagadoAntesDeSuspender, precioDelServicio, quedoSuspendido, sigueSuspendido, textoReanudar,
  textoReanudarPagado, yaReactivado,
} from './reanudar'

// Spec 036 (docs/diseno/036): textos exactos de los mockups aprobados. Datos ficticios.
const H = '2026-12'
const TAG = { tipo: 'tag' as const, numero: '10000001' }
const CASA = { tipo: 'casa' as const, clave: 'UNO-A-101', tags: 3 }
const SEP = { desde: '2026-09', hasta: '2026-09', meses: 1 }
const AGO_SEP = { desde: '2026-08', hasta: '2026-09', meses: 2 }

describe('leerPorReanudar', () => {
  it('sin motivo no se reanuda nada', () => {
    expect(leerPorReanudar({ tagId: 't1', motivo: ' Regresó ' })).toEqual({ tagId: 't1', motivo: 'Regresó' })
    expect(leerPorReanudar({ casa: true, motivo: 'Regresó' })).toEqual({ casa: true, motivo: 'Regresó' })
    for (const x of [null, undefined, 'x', {}, { tagId: 't1' }, { tagId: 't1', motivo: '  ' }, { motivo: 'x' }, { tagId: 3, motivo: 'x' }]) expect(leerPorReanudar(x)).toBeNull()
  })
})

describe('diálogo', () => {
  it('TAG: sigue suspendido y desde qué mes se cobra', () => {
    const t = textoReanudar(TAG, { desde: '2026-10', pagadoHasta: '2026-09', adeudoPrevio: null, periodoEnCurso: H })
    expect(t).toEqual({
      titulo: 'Reanudar el TAG 10000001', fuerte: 'Sigue suspendido hasta que confirmes el cobro.', resto: 'Si sales sin cobrar, no cambia nada.',
      nota: { fuerte: 'Se le cobra desde dic 2026, el mes en curso.', resto: 'Los meses suspendidos no se deben.' },
    })
  })
  it('con adeudo anterior nombra el mes; con lo pagado de más, que no cuenta', () => {
    const resto = (x: Partial<Parameters<typeof textoReanudar>[1]>) => textoReanudar(TAG, { desde: '2026-10', pagadoHasta: '2026-08', adeudoPrevio: null, periodoEnCurso: H, ...x }).nota?.resto
    expect(resto({ adeudoPrevio: SEP })).toBe('Los meses suspendidos no se deben. También se cobra sep 2026, que debía desde antes de la suspensión.')
    expect(resto({ adeudoPrevio: AGO_SEP })).toBe('Los meses suspendidos no se deben. También se cobran ago–sep 2026, que debía desde antes de la suspensión.')
    expect(resto({ pagadoHasta: '2026-10' })).toBe('Los meses suspendidos no se deben. Lo que ya había pagado no se toma en cuenta.')
    expect(resto({ pagadoHasta: null })).toBe('Los meses suspendidos no se deben.')
  })
  it('casa, escolar y camino directo', () => {
    const datos = { desde: '2026-10', pagadoHasta: '2027-07', adeudoPrevio: null, periodoEnCurso: H }
    expect(textoReanudar(CASA, datos)).toMatchObject({ titulo: 'Reanudar la casa UNO-A-101', fuerte: 'Sigue suspendida hasta que confirmes el cobro.' })
    expect(textoReanudar(TAG, { ...datos, escolar: true }).nota).toEqual({ fuerte: 'Se le cobra otra vez el ciclo escolar completo,', resto: 'aunque ya lo haya pagado.' })
    expect(textoReanudar(TAG, { ...datos, directo: true })).toMatchObject({ fuerte: '', resto: 'Aquí no hay nada que cobrar: se reactiva al darle Reanudar.', nota: null })
  })
})

describe('cobro', () => {
  it('nota de la tarjeta', () => {
    expect(notaDelCobro(TAG, null, H)).toEqual({ fuerte: 'Se reactiva al confirmar.', resto: 'Si sales sin cobrar, sigue suspendido.', detalle: null })
    expect(notaDelCobro(TAG, SEP, H).detalle).toBe('Son 2 meses: sep 2026, que debía desde antes de la suspensión, y dic 2026. Para reactivarlo hay que pagar los dos.')
    expect(notaDelCobro(CASA, AGO_SEP, H)).toMatchObject({ resto: 'Si sales sin cobrar, la casa sigue suspendida.', detalle: 'Son 3 meses: ago–sep 2026, que debía desde antes de la suspensión, y dic 2026. Para reactivarla hay que pagarlos todos.' })
    expect(notaDelCobro(TAG, null, H, true).detalle).toBe('Paga otra vez el ciclo escolar completo.')
  })
  it('lo que pasará al confirmar', () => {
    expect(efectoDeReanudar(TAG)).toBe('Al confirmar, el TAG 10000001 se reactiva y entra en la siguiente carga.')
    expect(efectoDeReanudar(TAG, true)).toBe('Al confirmar, el TAG 10000001 se reactiva y entra al reabrir el acceso de padres.')
    expect(efectoDeReanudar(CASA)).toBe('Al confirmar, la casa UNO-A-101 se reactiva y sus 3 TAGs entran en la siguiente carga.')
    expect(efectoDeReanudar({ ...CASA, tags: 1 })).toBe('Al confirmar, la casa UNO-A-101 se reactiva y su TAG entra en la siguiente carga.')
    expect(efectoDeReanudar({ ...CASA, tags: 0 })).toBe('Al confirmar, la casa UNO-A-101 se reactiva.')
    expect(sigueSuspendido(TAG)).toBe('El TAG 10000001 sigue suspendido.')
    expect(sigueSuspendido(CASA)).toBe('La casa UNO-A-101 sigue suspendida.')
  })
  it('el mínimo de meses llega al mes en curso, también al cruzar de año', () => {
    expect([minimoParaReanudar('2026-12', H), minimoParaReanudar('2026-11', H), minimoParaReanudar('2026-11', '2027-02'), minimoParaReanudar('2027-01', H)]).toEqual([1, 2, 4, 1])
  })
  it('la tira no pinta como pagado lo que ya no cuenta', () => {
    expect(pagadoAntesDeSuspender({ pagadoHasta: '2026-08', desde: '2026-10' })).toBe('2026-08')
    expect(pagadoAntesDeSuspender({ pagadoHasta: '2027-07', desde: '2026-10' })).toBe('2026-09')
    expect(pagadoAntesDeSuspender({ pagadoHasta: null, desde: '2026-10' })).toBeNull()
  })
  it('sin precio no hay nada que cobrar', () => {
    const t = { mensualResidente: 1, mensualProveedor: 2, mensualPersonalEspecial: 0, cicloEscolar: 4 }
    expect(['residente', 'proveedor', 'personal_especial', 'escolar', 'visita_programada'].map((x) => precioDelServicio(x, t))).toEqual([1, 2, 0, 4, 0])
  })
})

it('ticket y anulación', () => {
  expect(estabaSuspendido(TAG, '2026-10', 'entra en la siguiente carga')).toBe('Estaba suspendido desde oct 2026 · entra en la siguiente carga')
  expect(estabaSuspendido(TAG, '2026-10', null)).toBe('Estaba suspendido desde oct 2026')
  expect(estabaSuspendido(CASA, '2026-10', cargaDeLaCasa(3))).toBe('Estaba suspendida desde oct 2026 · sus 3 TAGs entran en la siguiente carga')
  expect(quedoSuspendido(TAG)).toBe('El TAG 10000001 quedó suspendido.')
  expect(quedoSuspendido(CASA)).toBe('La casa UNO-A-101 quedó suspendida.')
})

describe('mes en curso ya pagado (docs/diseno/036-mes-pagado)', () => {
  it('TAG: no se le cobra y entra en la siguiente carga', () => {
    expect(textoReanudarPagado(TAG, H, '2026-12', null)).toEqual({
      titulo: 'Reanudar el TAG 10000001', fuerte: 'Ya tiene pagado dic 2026: no se le cobra.', resto: 'Se reactiva al darle Reanudar.',
      nota: { fuerte: 'Queda pagado hasta dic 2026.', resto: 'Entra en la siguiente carga al panel.' },
    })
  })
  it('casa: cuenta sus TAGs solo si se saben', () => {
    const de = (n: number | null) => { const t = textoReanudarPagado(CASA, H, '2026-12', n); return [t.resto, t.nota.resto] }
    expect(textoReanudarPagado(CASA, H, '2026-12', 3).nota.fuerte).toBe('Queda pagada hasta dic 2026.')
    expect(de(3)).toEqual(['Se reactiva con sus 3 TAGs al darle Reanudar.', 'Sus 3 TAGs entran en la siguiente carga al panel.'])
    expect(de(1)).toEqual(['Se reactiva con su TAG al darle Reanudar.', 'Su TAG entra en la siguiente carga al panel.'])
    expect(de(0)).toEqual(['Se reactiva al darle Reanudar.', ''])
    expect(de(null)).toEqual(['Se reactiva con sus TAGs al darle Reanudar.', 'Sus TAGs entran en la siguiente carga al panel.'])
  })
  it('lo pagado por adelantado ya no vale', () => {
    expect(textoReanudarPagado(TAG, H, '2027-11', null).nota).toEqual({ fuerte: 'Los meses que pagó por adelantado (ene–nov 2027) ya no valen.', resto: 'Queda pagado hasta dic 2026. Desde ene 2027 se le vuelve a cobrar.' })
    expect(textoReanudarPagado(CASA, H, '2027-01', 3).nota).toEqual({ fuerte: 'El mes que pagó por adelantado (ene 2027) ya no vale.', resto: 'Queda pagada hasta dic 2026. Desde ene 2027 se le vuelve a cobrar.' })
  })
  it('avisos', () => {
    expect(avisoDeReanudado(TAG, H, '2026-12')).toBe('Se reanudó el TAG 10000001. Pagado hasta dic 2026.')
    expect(avisoDeReanudado(CASA, H, '2027-11')).toBe('Se reanudó la casa UNO-A-101. Pagada hasta dic 2026. Desde ene 2027 se le vuelve a cobrar.')
    expect(yaReactivado(TAG, H)).toBe('El TAG 10000001 ya se había reactivado. Pagado hasta dic 2026.')
    expect(yaReactivado(CASA, null)).toBe('La casa UNO-A-101 ya se había reactivado.')
    expect(faltaPagar('2027-01')).toBe('Falta pagar ene 2027: se reactiva al cobrarlo.')
    expect(faltaPagar(null)).toBe('Falta pagar el mes en curso: se reactiva al cobrarlo.')
  })
})
