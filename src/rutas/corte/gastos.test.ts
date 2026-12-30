import { describe, expect, it } from 'vitest'
import { ErrorDeApi } from '../../api/errores'
import {
  cancelable, cancelacionPendiente, errorAlRegistrar, gastoQueSeGuardo, gastosQueCuentan, lineaDeTarjeta, porFolioDescendente, resumenDeErrores, textoDeGastos, validarGasto,
  type Gasto,
} from './gastos'

const gasto = (folio: number, extra: Partial<Gasto> = {}): Gasto => ({
  id: `g${folio}`, folio, montoCentavos: 10000, concepto: 'Garrafones de agua', autorizo: null, estado: 'registrado',
  registradoPor: { id: 'u1', nombre: 'caja.norte' }, creadoEn: '2026-12-14T18:05:00.000Z', cancelacion: null, solicitudCancelacionId: null, ...extra,
})

describe('estado de un gasto (API-3, UX-D4)', () => {
  it('pendiente = solicitud abierta con el gasto registrado; solo se cancela lo que no tiene solicitud', () => {
    expect(cancelacionPendiente(gasto(1, { solicitudCancelacionId: 's1' }))).toBe(true)
    expect(cancelable(gasto(1, { solicitudCancelacionId: 's1' }))).toBe(false)
    expect(cancelable(gasto(1))).toBe(true)
    expect(cancelable(gasto(1, { estado: 'cancelado' }))).toBe(false)
    expect(cancelacionPendiente(gasto(1, { estado: 'cancelado', solicitudCancelacionId: 's1' }))).toBe(false)
  })
})

describe('lista del día', () => {
  it('ordena por folio descendente sin mutar la entrada', () => {
    const entrada = [gasto(13), gasto(15), gasto(14)]
    expect(porFolioDescendente(entrada).map((g) => g.folio)).toEqual([15, 14, 13])
    expect(entrada.map((g) => g.folio)).toEqual([13, 15, 14])
  })
  it('los cancelados no cuentan en k (R-5)', () => {
    expect(gastosQueCuentan([gasto(13, { estado: 'cancelado' }), gasto(14), gasto(15, { solicitudCancelacionId: 's' })])).toBe(2)
    expect(textoDeGastos(1)).toBe('1 gasto')
    expect(textoDeGastos(2)).toBe('2 gastos')
  })
  it('línea de la tarjeta: quién registró solo para supervisor y admin', () => {
    expect(lineaDeTarjeta(gasto(14, { autorizo: 'Administración' }), '09:12', false)).toBe('Folio 14 · 09:12 · Autorizó: Administración')
    expect(lineaDeTarjeta(gasto(14, { autorizo: 'Administración' }), '09:12', true)).toBe('Folio 14 · 09:12 · caja.norte · Autorizó: Administración')
    expect(lineaDeTarjeta(gasto(15), '12:05', false)).toBe('Folio 15 · 12:05')
  })
})

describe('validarGasto (frame 03)', () => {
  it('monto vacío, cero y concepto en blanco', () => {
    expect(validarGasto({ monto: null, concepto: ' ' })).toEqual({ monto: 'Escribe el monto del gasto.', concepto: 'Escribe el concepto.' })
    expect(validarGasto({ monto: 0, concepto: 'Agua' })).toEqual({ monto: 'El monto debe ser mayor que $0.00.' })
    expect(validarGasto({ monto: 5, concepto: 'Agua' })).toEqual({})
  })
  it('resume cuántos campos revisar', () => {
    expect(resumenDeErrores(2)).toBe('Revisa 2 campos marcados.')
    expect(resumenDeErrores(1)).toBe('Revisa 1 campo marcado.')
  })
})

describe('errorAlRegistrar', () => {
  const error = (estado: number, codigo: string, mensaje: string, campos?: { campo: string; codigo: string; mensaje: string }[]) =>
    new ErrorDeApi(estado, { codigo, mensaje, campos })
  it('409 DIA_CERRADO tiene su propia alerta', () => {
    expect(errorAlRegistrar(error(409, 'DIA_CERRADO', 'La caja de este día ya se cerró.'))).toEqual({ tipo: 'diaCerrado' })
  })
  it('los 422 de monto y concepto van al campo con el mensaje de la API', () => {
    expect(errorAlRegistrar(error(422, 'MONTO_INVALIDO', 'El monto del gasto debe ser mayor que cero.'))).toEqual({ tipo: 'campos', errores: { monto: 'El monto del gasto debe ser mayor que cero.' } })
    expect(errorAlRegistrar(error(422, 'CONCEPTO_REQUERIDO', 'El gasto necesita un concepto.'))).toEqual({ tipo: 'campos', errores: { concepto: 'El gasto necesita un concepto.' } })
  })
  it('los campos[] de la validación van a su campo; lo demás, a la alerta', () => {
    expect(errorAlRegistrar(error(400, 'VALIDACION', 'Hay datos inválidos.', [{ campo: 'autorizo', codigo: 'maxLength', mensaje: 'Hasta 80.' }]))).toEqual({ tipo: 'campos', errores: { autorizo: 'Hasta 80.' } })
    expect(errorAlRegistrar(error(400, 'VALIDACION', 'Hay datos inválidos.', [{ campo: 'Idempotency-Key', codigo: 'invalido', mensaje: 'Falta.' }]))).toEqual({ tipo: 'general', mensaje: 'Hay datos inválidos.' })
    expect(errorAlRegistrar(new Error('x'))).toEqual({ tipo: 'general', mensaje: 'Algo salió mal. Reintenta.' })
  })
})

describe('gastoQueSeGuardo: se perdió la respuesta', () => {
  const cuerpo = { montoCentavos: 10000, concepto: 'Garrafones de agua' }
  const antes = new Set(['g14'])
  it('uno nuevo, de esa persona y con los mismos datos', () => {
    expect(gastoQueSeGuardo([gasto(14), gasto(15)], antes, cuerpo, 'u1')?.folio).toBe(15)
    expect(gastoQueSeGuardo([gasto(14), gasto(15, { autorizo: 'Laura' })], antes, { ...cuerpo, autorizo: 'Laura' }, 'u1')?.folio).toBe(15)
  })
  it('no el que ya estaba, ni el de otra persona, ni con otros datos', () => {
    for (const items of [[gasto(14)], [gasto(15, { registradoPor: { id: 'u2', nombre: 'super.norte' } })], [gasto(15, { montoCentavos: 10001 })], [gasto(15, { concepto: 'Agua' })], [gasto(15, { autorizo: 'Laura' })]]) {
      expect(gastoQueSeGuardo(items, antes, cuerpo, 'u1')).toBeNull()
    }
  })
})
