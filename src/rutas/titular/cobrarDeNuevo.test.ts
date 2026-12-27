import { describe, expect, it } from 'vitest'
import type { Fila } from './Cobro'
import { puntoDePartida } from './cobrarDeNuevo'

// Spec 043 (T6 de la 040): con qué abre el cobro que sustituye a un ticket anulado. Datos ficticios.

type Entrada = Parameters<typeof puntoDePartida>[0]
const fila = (tagId: string, x: Partial<Fila> = {}): Fila => ({
  clave: tagId, tagId, altaIndice: null, numero: `1000000${tagId.slice(-1)}`, estadoActual: 'MOROSO', suspensionActual: null, reanuda: null, vencidas: null, original: 'mensual', esquema: 'mensual',
  desdeMes: '2026-12', meses: 1, vigenteHasta: '', anualidad: { desde: '2026-12', hasta: '2027-11' }, ...x,
})
const renglon = (tipo: string, x: object = {}) => ({ tipo, tagId: null, numero: null, cantidad: 1, mesesCubiertos: null, vigenteHasta: null, ...x }) as unknown as Entrada['anulado']['renglones'][number]
const tag = (tagId: string, numero: string) => ({ tagId, numero }) as unknown as Entrada['anulado']['tags'][number]
const partir = (x: { anulado: object; propuestas?: Fila[]; avisos?: object[]; tags?: object[]; enCasa?: boolean }) => puntoDePartida({
  propuestas: [], tipo: 'residente', hoy: '2026-12', enCasa: x.enCasa ?? false, nueva: (clave, numero) => fila('', { clave, tagId: null, numero, estadoActual: 'SIN_PAGO' }),
  ...x, avisos: (x.avisos ?? []) as Entrada['avisos'], ficha: { tags: x.tags ?? [], vehiculos: [{ id: 'v1' }] } as unknown as Entrada['ficha'],
  anulado: { renglones: [], tags: [], tagsReutilizables: [], ...x.anulado } as unknown as Entrada['anulado'],
})
const NUEVO = { tagId: 'n1', numero: '10000777', origen: 'nuevo', vehiculoId: 'v1', repone: null }
const REPOSICION = { tagId: 'r1', numero: '10000888', origen: 'reposicion', vehiculoId: 'v1', repone: { tagId: 'tm1', numero: '10000001' } }

describe('el cobro que sustituye abre con lo que llevaba el anulado', () => {
  it('con los mismos meses, no con los que propone el sistema', () => {
    const p = partir({ propuestas: [fila('tm1')], anulado: { tags: [tag('tm1', '10000001')], renglones: [renglon('mensual', { numero: '10000001', mesesCubiertos: 9, cantidad: 9 })] } })
    expect(p.filas).toMatchObject([{ tagId: 'tm1', esquema: 'mensual', meses: 9 }])
  })
  it('lo vencido y lo demás del mismo TAG se suman, y la anualidad vuelve como anualidad', () => {
    const varios = [renglon('mensual', { numero: '10000001', mesesCubiertos: 2 }), renglon('mensual', { numero: '10000001', mesesCubiertos: 1 })]
    expect(partir({ propuestas: [fila('tm1')], anulado: { tags: [tag('tm1', '10000001')], renglones: varios } }).filas[0]!.meses).toBe(3)
    expect(partir({ propuestas: [fila('tm1')], anulado: { tags: [tag('tm1', '10000001')], renglones: [renglon('anual', { numero: '10000001' })] } }).filas[0]!.esquema).toBe('anual')
  })
  it('de lo que no iba en el anulado, solo lo que debe', () => {
    const p = partir({ propuestas: [fila('tm1'), fila('tm2', { estadoActual: 'SUSPENDER' }), fila('tm3', { estadoActual: 'OK' })], anulado: { tags: [tag('tm1', '10000001')] } })
    expect(p.filas.map((f) => f.tagId)).toEqual(['tm1', 'tm2'])
  })
  it('un TAG del anulado que ya no se propone sale de la ficha; si tiene otra anulación pendiente, no', () => {
    const base = { anulado: { tags: [tag('tm3', '10000003')], renglones: [renglon('mensual', { numero: '10000003', mesesCubiertos: 2 })] }, tags: [{ id: 'tm3', numero: '10000003', pagadoHasta: '2026-12', estadoCobranza: 'OK' }] }
    expect(partir(base).filas).toMatchObject([{ tagId: 'tm3', desdeMes: '2027-01', meses: 2 }])
    expect(partir({ ...base, avisos: [{ tagId: 'tm3', numero: '10000003', motivo: 'ANULACION_PENDIENTE' }] }).filas).toEqual([])
  })
})

describe('los TAGs que canceló la anulación se pueden usar otra vez', () => {
  it('el nuevo viene puesto, con su número, su vehículo y sus meses', () => {
    const p = partir({ anulado: { tagsReutilizables: [NUEVO], renglones: [renglon('mensual', { numero: '10000777', mesesCubiertos: 4 })] }, avisos: [{ tagId: 'n1', numero: '10000777', motivo: 'CANCELADO' }] })
    expect(p.filas).toMatchObject([{ numero: '10000777', meses: 4, nuevo: { vehiculo: 'v1', porta: null } }])
    expect(p.numeros).toEqual(['10000777'])
    // «Está cancelado» no se dice de un TAG que aquí sí se usa.
    expect(p.avisos).toEqual([])
  })
  it('la reposición se arma en la tarjeta del TAG al que repone', () => {
    const p = partir({ propuestas: [fila('tm1')], anulado: { tagsReutilizables: [REPOSICION], renglones: [renglon('mensual', { numero: '10000888', mesesCubiertos: 5 })] } })
    expect(p.reponiendo).toEqual({ tm1: '10000888' })
    expect(p.filas).toMatchObject([{ tagId: 'tm1', meses: 5 }])
  })
  it('si el TAG al que reponía ya no está activo, no se precarga y se avisa', () => {
    const p = partir({ propuestas: [fila('tm1')], anulado: { tagsReutilizables: [{ ...REPOSICION, repone: null }] } })
    expect([p.reponiendo, p.sinRearmar]).toEqual([{}, ['10000888']])
  })
  it('en una casa con cuota el TAG no lleva meses propios y la cuota trae los del anulado', () => {
    const p = partir({ enCasa: true, anulado: { tagsReutilizables: [NUEVO, REPOSICION], renglones: [renglon('cuota_unidad', { mesesCubiertos: 3 })] } })
    expect(p.filas).toMatchObject([{ numero: '10000777', meses: 0 }])
    expect([p.reponiendo, p.mesesCasa]).toEqual([{ tm1: '10000888' }, 3])
  })
})
