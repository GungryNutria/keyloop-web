import { describe, expect, it } from 'vitest'
import { ErrorDeApi } from '../../api/errores'
import type { CierreDia, CierreHecho } from './cierre'
import { calcularPiezas, type Denominacion } from './denominaciones'
import { cuerpoDelMovimiento, errorAlMover, netoDespuesDelCorte, pesos, piezasDeMas, seGuardo } from './movimiento'

const quien = { id: 'u4', nombre: 'admin.demo' }
const c: CierreHecho = {
  id: 'c29', fecha: '2026-12-29', contadoCentavos: 10_020_000, diferenciaCentavos: 0, retiroBancoCentavos: 0, saldoCalculadoCentavos: 10_020_000, ajusteSaldoCentavos: 0, saldoAContinuarCentavos: 10_020_000,
  observaciones: null, cerradoPor: quien, cerradoEn: '2026-12-30T03:00:00.000Z', ajuste: null, contadoDesglose: [{ denominacionCentavos: 100000, cantidad: 100 }, { denominacionCentavos: 20000, cantidad: 1 }],
  retiroDesglose: null, retiroRecibe: null, ajusteDesglose: null, saldoDesglose: [{ denominacionCentavos: 100000, cantidad: 100 }, { denominacionCentavos: 20000, cantidad: 1 }], version: 3, corregido: false,
}
const ajustado: CierreHecho = { ...c, ajusteSaldoCentavos: 30000, ajusteDesglose: [{ denominacionCentavos: 20000, cantidad: 2 }, { denominacionCentavos: 10000, cantidad: -1 }] }
const sinDesglose: CierreHecho = { ...c, contadoDesglose: null, saldoDesglose: null }
const mueve = (x: Partial<Record<Denominacion, number>>) => calcularPiezas((d) => x[d] ?? 0)

describe('lo que se manda', () => {
  it('meter y quitar: el signo sale del botón', () => {
    expect(cuerpoDelMovimiento(c, 'meter', mueve({ 50000: 1 }), ' Cambio ')).toEqual({ ajusteCentavos: 50000, ajusteDesglose: [{ denominacionCentavos: 50000, cantidad: 1 }], motivo: 'Cambio', versionVista: 3 })
    expect(cuerpoDelMovimiento(c, 'quitar', mueve({ 20000: 1 }), 'x')).toMatchObject({ ajusteCentavos: -20000, ajusteDesglose: [{ denominacionCentavos: 20000, cantidad: -1 }] })
  })
  it('se suma al ajuste anterior, en pesos y en piezas', () => {
    expect(cuerpoDelMovimiento(ajustado, 'meter', mueve({ 50000: 1, 10000: 1 }), 'x')).toMatchObject({ ajusteCentavos: 90000, ajusteDesglose: [{ denominacionCentavos: 50000, cantidad: 1 }, { denominacionCentavos: 20000, cantidad: 2 }] })
    expect(cuerpoDelMovimiento(ajustado, 'quitar', mueve({ 20000: 1 }), 'x')).toMatchObject({ ajusteCentavos: 10000, ajusteDesglose: [{ denominacionCentavos: 20000, cantidad: 1 }, { denominacionCentavos: 10000, cantidad: -1 }] })
  })
  it('un corte sin desglose manda solo el monto, sumado al anterior', () => {
    expect(cuerpoDelMovimiento({ ...sinDesglose, ajusteSaldoCentavos: -1550 }, 'meter', mueve({ 50000: 1 }), 'x')).toEqual({ ajusteCentavos: 48450, motivo: 'x', versionVista: 3 })
  })
})

it('el tope por pieza solo aplica al quitar y si el corte guarda los billetes', () => {
  const hay = mueve({ 20000: 1 })
  expect(piezasDeMas('quitar', mueve({ 20000: 2, 50: 1 }), hay)).toEqual([20000, 50])
  expect([piezasDeMas('quitar', mueve({ 20000: 1 }), hay), piezasDeMas('meter', mueve({ 20000: 9 }), hay), piezasDeMas('quitar', mueve({ 20000: 9 }), null)]).toEqual([[], [], []])
})

describe('lo que se movió después del corte', () => {
  const hoy = (x: object) => ({
    estado: 'abierto', cierre: null, saldoInicial: { centavos: 0, origen: 'arrastre', desdeCierre: '2026-12-29', diasSinCerrar: [{ fecha: '2026-12-30', efectivoCentavos: 5000, gastosCentavos: 2000, netoCentavos: 3000 }] },
    efectivoCobradoCentavos: 10000, gastosEfectivoCentavos: 4000, reembolsosEfectivoCentavos: 1000, ...x,
  }) as unknown as CierreDia
  it('suma los días sin cerrar y lo de hoy', () => expect(netoDespuesDelCorte(c, hoy({}))).toBe(8000))
  it('el corte es de hoy: nada', () => expect(netoDespuesDelCorte(c, hoy({ cierre: c }))).toBe(0))
  it('ya hay otro corte: no se sabe', () => {
    expect(netoDespuesDelCorte(c, hoy({ cierre: { ...c, id: 'c30' } }))).toBeNull()
    expect(netoDespuesDelCorte({ id: 'c28', fecha: '2026-12-28' }, hoy({}))).toBeNull()
  })
})

describe('se perdió la respuesta', () => {
  const cuerpo = cuerpoDelMovimiento(c, 'meter', mueve({ 50000: 1 }), 'Cambio')
  const ajuste = { motivo: 'Cambio', solicitadoPor: quien, autorizoPor: quien, en: '2026-12-30T15:00:00.000Z', movimientoCentavos: null, movimientoDesglose: null }
  const quedo: CierreHecho = { ...c, version: 4, ajusteSaldoCentavos: 50000, ajusteDesglose: cuerpo.ajusteDesglose!, ajuste }
  const ve = (cierre: CierreHecho, ajustePendiente: CierreDia['ajustePendiente'] = null, usuarioId = 'u4') => seGuardo({ cierre, ajustePendiente }, c, cuerpo, usuarioId)
  it('quedó si el corte trae ese ajuste, de esta persona', () => expect(ve(quedo)).toBe(true))
  it('no quedó si nada cambió, o si lo hizo otra persona', () => expect([ve(c), ve(quedo, null, 'u9'), ve({ ...quedo, ajusteDesglose: null })]).toEqual([false, false, false]))
  it('un supervisor lo ve pendiente', () => expect(ve(c, { cierreFecha: c.fecha, ajusteCentavos: 50000, ajusteDesglose: cuerpo.ajusteDesglose })).toBe(true))
})

it('textos', () => {
  expect([pesos(50000), pesos(4550), pesos(10_020_000)]).toEqual(['$500', '$45.50', '$100,200'])
  const e = (codigo: string, detalles?: Record<string, unknown>) => errorAlMover(new ErrorDeApi(422, { codigo, mensaje: 'M', ...(detalles ? { detalles } : {}) }))
  expect(e('EFECTIVO_INSUFICIENTE', { maximoCentavos: 20000 })).toEqual({ cifra: 'Solo hay $200 en la caja: no se puede quitar más.' })
  expect([e('AJUSTE_MAYOR_QUE_SALDO'), e('MOTIVO_REQUERIDO'), e('SOLICITUD_PENDIENTE')]).toEqual([{ cifra: 'M' }, { motivo: 'M' }, { general: 'M' }])
})
