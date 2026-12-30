import { describe, expect, it } from 'vitest'
import { ErrorDeApi } from '../../api/errores'
import type { Documento, DocumentosAlta } from '../documentos/textos'
import { ESPERA_SUBIDA, faltanAlDarDeAlta, motivoDeBloqueo, motivoSinFirmas, NO_SE_GUARDAN, pasoQueFalta, rechazoDelCobro, rechazoSinTag, renglonesDelAlta, vanALaFicha } from './reglasDocumentos'

// Spec 050 (F1), paso 4 del alta: las reglas sin pantalla. Datos inventados.
const doc = (clase: Documento['clase'], x: Partial<Documento> = {}): Documento => ({ id: `d-${clase}`, clase, descripcion: null, origen: 'fotos', paginas: 2, bytes: 1, subidoEn: '2026-12-29T17:28:00.000Z', subidoPor: { id: 'u1', nombre: 'caja.norte' }, enSuCelular: false, ...x })
const lista = (requeridos: DocumentosAlta['requeridos'], documentos: Documento[]): DocumentosAlta => ({
  habilitado: true, venceEn: '2026-12-30T17:00:00.000Z', vencida: false, vencidos: [], acepta: [...requeridos, 'adicional'], requeridos,
  faltan: requeridos.filter((c) => !documentos.some((d) => d.clase === c)), documentos, firmas: [], firmasPendientes: [], enlaceFirma: null,
})

describe('Siguiente: por qué no se puede seguir', () => {
  it('residente: lo que falta, con los nombres cortos', () => {
    expect(motivoDeBloqueo({ subiendo: false, caido: false, residente: true, faltan: ['ine', 'comprobante_domicilio'] })).toBe('Para seguir, sube la INE y el comprobante.')
    expect(motivoDeBloqueo({ subiendo: false, caido: false, residente: true, faltan: ['comprobante_domicilio'] })).toBe('Para seguir, sube el comprobante.')
    expect(motivoDeBloqueo({ subiendo: false, caido: false, residente: true, faltan: ['ine', 'comprobante_domicilio', 'contrato_arrendamiento'] })).toBe('Para seguir, sube la INE, el comprobante y el contrato.')
    expect(motivoDeBloqueo({ subiendo: false, caido: false, residente: true, faltan: [] })).toBeNull()
  })
  it('primero lo que se sube, luego el almacén, luego lo que falta', () => {
    expect(motivoDeBloqueo({ subiendo: true, caido: true, residente: true, faltan: ['ine'] })).toBe(ESPERA_SUBIDA)
    expect(motivoDeBloqueo({ subiendo: false, caido: true, residente: true, faltan: ['ine'] })).toBe(NO_SE_GUARDAN)
  })
  it('a quien no es residente solo lo detiene una subida en curso: sin almacén sigue', () => {
    expect(motivoDeBloqueo({ subiendo: false, caido: true, residente: false, faltan: [] })).toBeNull()
    expect(motivoDeBloqueo({ subiendo: true, caido: false, residente: false, faltan: [] })).toBe(ESPERA_SUBIDA)
  })
})

describe('los renglones del residente', () => {
  it('en su orden; lo vencido se marca y el contrato que ya no se pide va al final', () => {
    const d = lista(['ine', 'comprobante_domicilio'], [doc('contrato_arrendamiento'), doc('comprobante_domicilio')])
    expect(renglonesDelAlta(d, ['ine']).map((r) => [r.clase, r.estado])).toEqual([['ine', 'vencio'], ['comprobante_domicilio', 'listo'], ['contrato_arrendamiento', 'sobra']])
    expect(renglonesDelAlta(d, []).map((r) => r.estado)).toEqual(['falta', 'listo', 'sobra'])
  })
  it('inquilino: el contrato se pide; si nunca se subió y ya no se pide, no sale', () => {
    expect(renglonesDelAlta(lista(['ine', 'comprobante_domicilio', 'contrato_arrendamiento'], []), []).map((r) => r.clase)).toEqual(['ine', 'comprobante_domicilio', 'contrato_arrendamiento'])
    expect(renglonesDelAlta(lista(['ine', 'comprobante_domicilio'], []), []).map((r) => r.clase)).toEqual(['ine', 'comprobante_domicilio'])
  })
})

describe('el Resumen: lo que pasa a la ficha', () => {
  const d = lista(['ine', 'comprobante_domicilio'], [doc('contrato_arrendamiento'), doc('ine'), doc('adicional', { id: 'a1', descripcion: 'Carta poder' }), doc('adicional', { id: 'a2', descripcion: 'Acta constitutiva' })])
  it('residente: lo pedido que ya se subió y los adicionales; el contrato que sobra no', () => {
    expect(vanALaFicha(d, true)).toEqual(['INE', 'Carta poder', 'Acta constitutiva'])
  })
  it('los demás: solo los adicionales', () => {
    expect(vanALaFicha(d, false)).toEqual(['Carta poder', 'Acta constitutiva'])
    expect(vanALaFicha(lista([], []), false)).toEqual([])
  })
})

describe('422 DOCUMENTOS_REQUERIDOS al dar de alta', () => {
  const rechazo = (faltan: unknown) => new ErrorDeApi(422, { codigo: 'DOCUMENTOS_REQUERIDOS', mensaje: 'Faltan documentos del titular.', detalles: { faltan, requeridos: ['ine'], vencidos: [] } })
  it('lo que falta sale de detalles.faltan; otro error no es este', () => {
    expect(faltanAlDarDeAlta(rechazo(['ine', 'otra']))).toEqual({ documentos: ['ine'], firmas: [] })
    expect(faltanAlDarDeAlta(new ErrorDeApi(422, { codigo: 'VALIDACION', mensaje: 'x' }))).toBeNull()
    expect(faltanAlDarDeAlta(new Error('x'))).toBeNull()
  })
  it('en el cobro y en el alta sin TAG (frames 13 y 15)', () => {
    expect(rechazoDelCobro({ documentos: ['ine'], firmas: [] })).toBe('No se guardó el alta y no se cobró nada: falta la INE. Lo subido se guarda 24 horas. Vuelve a Documentos para subirlo.')
    expect(rechazoSinTag({ documentos: ['ine'], firmas: [] })).toBe('Falta la INE. Lo subido se guarda 24 horas. Vuelve a Documentos para subirlo.')
    expect(rechazoSinTag({ documentos: ['ine', 'comprobante_domicilio'], firmas: [] })).toBe('Faltan la INE y el comprobante. Lo subido se guarda 24 horas. Vuelve a Documentos para subirlos.')
  })
  it('F2, por firmar (frames 24 y 25): lleva a «Firmas»; si también faltan documentos, ganan ellos', () => {
    const conFirmas = (faltan: string[], ...clases: string[]) => faltanAlDarDeAlta(new ErrorDeApi(422, { codigo: 'DOCUMENTOS_REQUERIDOS', mensaje: 'x', detalles: { faltan, firmas: clases.map((clase) => ({ clase, titulo: 'x', version: 'v1', motivo: 'SIN_FIRMAR' })) } }))!
    const una = conFirmas([], 'reglamento', 'otra')
    expect(una.firmas.map((f) => f.clase)).toEqual(['reglamento'])
    expect(pasoQueFalta(una)).toBe('Firmas')
    expect(rechazoDelCobro(una)).toBe('No se guardó el alta y no se cobró nada: falta firmar el reglamento. Vuelve a Firmas.')
    expect(rechazoSinTag(conFirmas([], 'aviso_privacidad', 'reglamento'))).toBe('Falta firmar el aviso de privacidad y el reglamento. Vuelve a Firmas.')
    const todo = conFirmas(['ine'], 'reglamento')
    expect(pasoQueFalta(todo)).toBe('Documentos')
    expect(rechazoSinTag(todo)).toBe('Falta la INE. Lo subido se guarda 24 horas. Vuelve a Documentos para subirlo.')
  })
})

describe('Siguiente en «Firmas»', () => {
  it('lo que falta firmar; sin almacén gana', () => {
    expect(motivoSinFirmas(false, [{ clase: 'aviso_privacidad' }, { clase: 'reglamento' }])).toBe('Para seguir, falta firmar el aviso de privacidad y el reglamento.')
    expect(motivoSinFirmas(false, [{ clase: 'reglamento' }])).toBe('Para seguir, falta firmar el reglamento.')
    expect(motivoSinFirmas(true, [{ clase: 'reglamento' }])).toBe('No se puede seguir: las firmas no se pueden guardar ahora.')
    expect(motivoSinFirmas(false, [])).toBeNull()
  })
})
