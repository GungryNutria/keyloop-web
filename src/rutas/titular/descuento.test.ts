import { describe, expect, it } from 'vitest'
import { ErrorDeApi } from '../../api/errores'
import { avisoDeExceso, cuerpoDeDescuento, erroresDeApi, totalDeDescuento, validarDescuento, type DescuentoAplicado, type TagElegible } from './descuento'

const TAGS: TagElegible[] = [
  { clave: 'tm1', numero: '10000001', ref: { tagId: 'tm1' }, detalle: 'Mensualidad, 1 mes', importeCentavos: 9000 },
  { clave: 'alta-0', numero: '10000888', ref: { tagIndiceAlta: 0 }, detalle: 'Mensualidad, 1 mes', importeCentavos: 9000 },
]
const porTag: DescuentoAplicado = { alcance: 'tags', montoCentavos: 0, tags: [{ clave: 'tm1', montoCentavos: 500 }, { clave: 'alta-0', montoCentavos: 700 }], motivo: 'Convenio' }
const e422 = (codigo: string, detalles?: Record<string, unknown>, mensaje = 'El descuento del TAG pasa de lo que paga ese TAG.') => new ErrorDeApi(422, { codigo, mensaje, detalles })

describe('cuerpoDeDescuento (spec 006)', () => {
  it('del total manda solo el monto y la justificación', () => {
    expect(cuerpoDeDescuento({ alcance: 'total', montoCentavos: 30000, tags: [], motivo: 'x' }, TAGS)).toEqual({ alcance: 'total', montoCentavos: 30000, motivo: 'x' })
  })
  it('por TAG nombra cada TAG como lo conoce la API (tagId o tagIndiceAlta)', () => {
    expect(cuerpoDeDescuento(porTag, TAGS)).toEqual({ alcance: 'tags', motivo: 'Convenio', tags: [{ tagId: 'tm1', montoCentavos: 500 }, { tagIndiceAlta: 0, montoCentavos: 700 }] })
    expect(totalDeDescuento(porTag, TAGS)).toBe(1200)
  })
  it('un TAG que salió del ticket deja de contar; sin ninguno no hay descuento', () => {
    expect(totalDeDescuento(porTag, [TAGS[0]!])).toBe(500)
    expect(cuerpoDeDescuento(porTag, [])).toBeUndefined()
  })
})

describe('validarDescuento', () => {
  it('pide monto, al menos un TAG, el monto de cada TAG y la justificación', () => {
    expect(validarDescuento({ alcance: 'total', montoCentavos: 0, tags: [], motivo: ' ' }, TAGS)).toEqual({ monto: 'Escribe el monto del descuento.', motivo: 'Escribe la justificación del descuento.' })
    expect(validarDescuento({ alcance: 'tags', montoCentavos: 0, tags: [], motivo: 'x' }, TAGS)).toEqual({ tags: 'Elige al menos un TAG.' })
    expect(validarDescuento({ ...porTag, tags: [{ clave: 'tm1', montoCentavos: 0 }] }, TAGS)).toEqual({ porTag: { tm1: 'Escribe el descuento para 10000001.' } })
  })
})

describe('erroresDeApi (422 en su campo)', () => {
  it('DESCUENTO_EXCEDE del total va bajo Monto con el máximo', () => {
    expect(erroresDeApi(e422('DESCUENTO_EXCEDE', { maximoCentavos: 620999 }), 'total', TAGS)).toEqual({ monto: 'Máximo $6,209.99. El descuento no puede pasar de lo que se cobra antes de IVA ni dejar el total en $0.' })
  })
  it('por TAG: tagId de un TAG existente y tagIndiceAlta de uno del alta', () => {
    expect(erroresDeApi(e422('DESCUENTO_EXCEDE', { tagId: 'tm1', maximoCentavos: 9000 }), 'tags', TAGS)).toEqual({ porTag: { tm1: 'Máximo $90.00. El descuento del TAG pasa de lo que paga ese TAG.' } })
    expect(erroresDeApi(e422('DESCUENTO_TAG_INVALIDO', { tagIndiceAlta: 0 }), 'tags', TAGS)).toEqual({ porTag: { 'alta-0': 'El descuento del TAG pasa de lo que paga ese TAG.' } })
  })
  it('MOTIVO_REQUERIDO del descuento va bajo Justificación; otros errores no son del descuento', () => {
    expect(erroresDeApi(e422('MOTIVO_REQUERIDO', undefined, 'El descuento necesita una justificación.'), 'total', TAGS)).toEqual({ motivo: 'Escribe la justificación del descuento.' })
    expect(erroresDeApi(e422('TOTAL_CAMBIO'), 'total', TAGS)).toBeNull()
  })
  it('el MOTIVO_REQUERIDO del ajuste (el núcleo lo revisa antes) no se pinta bajo Justificación: va como error general', () => {
    expect(erroresDeApi(e422('MOTIVO_REQUERIDO', undefined, 'El ajuste necesita un motivo.'), 'tags', TAGS)).toEqual({ general: 'El ajuste necesita un motivo.' })
  })
  it('el talón avisa cuando un cambio del cobro deja el descuento arriba del tope', () => {
    expect(avisoDeExceso(e422('DESCUENTO_EXCEDE', { maximoCentavos: 120000 }))).toBe('El descuento ya pasa del máximo ($1,200.00) con los cambios del cobro. Edita o quita el descuento.')
    expect(avisoDeExceso(e422('AJUSTE_NEGATIVO'))).toBeNull()
  })
})
