import { describe, expect, it } from 'vitest'
import { ErrorDeApi } from '../../api/errores'
import { ajusteDe, estaAjustado, type CierreHecho } from './cierre'
import { antesDeCorregir, avisosAlCajero, comoQuedo, errorAlCorregir, MSG_SIN_RED, pesosORaya, piezasMovidas } from './correccion'
import { piezasDe } from './denominaciones'

const quien = { id: 'u4', nombre: 'admin.demo' }
const c: CierreHecho = {
  id: 'c28', fecha: '2026-12-28', contadoCentavos: 300000, diferenciaCentavos: 0, retiroBancoCentavos: 100000, saldoCalculadoCentavos: 200000, ajusteSaldoCentavos: 0, saldoAContinuarCentavos: 150000,
  observaciones: null, cerradoPor: quien, cerradoEn: '2026-12-29T03:00:00.000Z', ajuste: null, contadoDesglose: [{ denominacionCentavos: 50000, cantidad: 6 }], retiroDesglose: [{ denominacionCentavos: 50000, cantidad: 2 }],
  retiroRecibe: null, ajusteDesglose: null, saldoDesglose: [{ denominacionCentavos: 50000, cantidad: 3 }], version: 2, corregido: true, correccionCentavos: -50000, correccionDesglose: [{ denominacionCentavos: 50000, cantidad: -1 }], correcciones: [],
}

describe('un corte corregido no es un corte ajustado', () => {
  it('la corrección no cuenta como ajuste, y un ajuste encima sí se nota', () => {
    expect(estaAjustado(c)).toBe(false)
    expect(estaAjustado({ ...c, ajusteSaldoCentavos: 50000, ajusteDesglose: [{ denominacionCentavos: 50000, cantidad: 1 }], saldoAContinuarCentavos: 200000, saldoDesglose: [{ denominacionCentavos: 50000, cantidad: 4 }] })).toBe(true)
  })
  it('al cajero no le llega el saldo de un corte corregido: no se deduce nada', () => {
    expect(estaAjustado({ ...c, ajusteSaldoCentavos: null, saldoAContinuarCentavos: null, saldoDesglose: null, version: undefined, correccionCentavos: undefined, correccionDesglose: undefined, correcciones: undefined })).toBe(false)
  })
  it('sin desglose el ajuste sigue saliendo del saldo calculado', () => {
    expect(ajusteDe(205000, { saldoCalculadoCentavos: 200000, saldoAContinuarCentavos: 200000 })).toMatchObject({ ajusteCentavos: 5000 })
  })
})

describe('textos', () => {
  it('un saldo que no llegó es una raya', () => {
    expect([pesosORaya(null), pesosORaya(undefined), pesosORaya(0)]).toEqual(['—', '—', '$0.00'])
  })
  it('las piezas sin signo, en singular y en plural', () => {
    expect(piezasMovidas(piezasDe([{ denominacionCentavos: 50000, cantidad: -1 }, { denominacionCentavos: 1000, cantidad: -2 }]))).toBe('1 billete de $500 y 2 monedas de $10')
  })
  it('cómo quedó y desde cuándo', () => {
    expect([comoQuedo(-50000), comoQuedo(10000), comoQuedo(0)]).toEqual(['faltaban $500.00', 'sobraban $100.00', 'cuadraba'])
    expect([antesDeCorregir(false), antesDeCorregir(true)]).toEqual(['Al cerrar', 'Sin la corrección'])
  })
  it('al cajero solo se le dice que hubo una corrección', () => {
    expect(avisosAlCajero({ saldoInicialCorregido: null }, { corregido: false })).toEqual([])
    expect(avisosAlCajero({ saldoInicialCorregido: { cierreFecha: '2026-12-28' } }, { corregido: true }).join(' ')).not.toMatch(/\$|28/)
  })
})

describe('lo que contesta la API', () => {
  const de = (estado: number, codigo: string, detalles?: Record<string, unknown>) => errorAlCorregir(new ErrorDeApi(estado, { codigo, mensaje: 'Mensaje de la API.', detalles }))
  it('cada error va a su lugar', () => {
    expect(de(409, 'CIFRAS_CAMBIARON')).toEqual({ tipo: 'cambiaron' })
    expect(de(422, 'EFECTIVO_INSUFICIENTE', { maximoCentavos: 95000 })).toEqual({ tipo: 'piezas', mensaje: 'Mensaje de la API.', maximoCentavos: 95000 })
    expect(de(422, 'CORRECCION_MAYOR_QUE_SALDO').tipo).toBe('piezas')
    expect(de(422, 'MOTIVO_REQUERIDO').tipo).toBe('motivo')
    expect(de(409, 'SOLICITUD_PENDIENTE')).toMatchObject({ tipo: 'general', duda: false })
    expect(de(403, 'SIN_PERMISO')).toEqual({ tipo: 'general', mensaje: 'Mensaje de la API.', duda: false })
  })
  it('sin red o con un 500 no se sabe si se guardó', () => {
    expect(de(0, 'SIN_RED')).toEqual({ tipo: 'general', mensaje: MSG_SIN_RED, duda: true })
    expect(de(500, 'ERROR_INTERNO')).toMatchObject({ tipo: 'general', duda: true })
  })
})
