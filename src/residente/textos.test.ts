import { describe, expect, it } from 'vitest'
import { ErrorDeApi } from '../api/errores'
import {
  avisoDePago, cuentaRegresiva, estadoDelCodigo, fechaCorta, formatoCelular, fraseDelTag, limiteDeIntentos, mesesDelConcepto, normalizarCelular, numeroDeTag, primerNombre, reglasDeContrasena, textoDeAvisos,
  type ConceptoAdeudo,
} from './textos'

const concepto = (c: Partial<ConceptoAdeudo>): ConceptoAdeudo => ({
  tipo: 'mensual', tagId: 't1', numero: '00042210', unidad: null, desdeMes: '2026-12', hastaMes: '2026-12', meses: 1,
  estadoCobranza: 'MOROSO', ultimoDiaPago: '2026-12-25', precioUnitarioCentavos: 30000, importeCentavos: 30000, ...c,
})
const tag = { estadoAdmin: 'activo' as const, estadoCobranza: 'OK' as const, pagadoHasta: '2027-04', sinCobro: false, suspendido: null }

describe('celular', () => {
  it('normaliza a 10 dígitos con separadores y lada 52, +52 o 521', () => {
    expect(normalizarCelular('55 1234 5678')).toBe('5512345678')
    expect(normalizarCelular('(55) 1234-5678')).toBe('5512345678')
    expect(normalizarCelular('+52 55 1234 5678')).toBe('5512345678')
    expect(normalizarCelular('5215512345678')).toBe('5512345678')
  })
  it('rechaza lo que no son 10 dígitos', () => {
    expect(normalizarCelular('551234567')).toBeNull()
    expect(normalizarCelular('55123456789')).toBeNull()
    expect(normalizarCelular('55 1234 567a')).toBeNull()
    expect(normalizarCelular('')).toBeNull()
  })
  it('se escribe en grupos 2-4-4 y deja igual el enmascarado de la API', () => {
    expect(formatoCelular('5512345678')).toBe('55 1234 5678')
    expect(formatoCelular('••• ••• 5678')).toBe('••• ••• 5678')
  })
})

describe('último día de pago', () => {
  it('es la fecha inclusiva de la API, sin año', () => {
    expect(fechaCorta('2026-12-25')).toBe('25 dic')
    expect(fechaCorta('2027-01-05')).toBe('5 ene')
    expect(() => fechaCorta('2026-12')).toThrow(RangeError)
  })
  it('MOROSO dentro de plazo dice "a más tardar el" (D1, nunca "antes del")', () => {
    expect(avisoDePago(concepto({}))).toBe('Paga dic 2026 a más tardar el 25 dic')
    expect(avisoDePago(concepto({ ultimoDiaPago: null }))).toBeNull()
  })
})

describe('meses de un concepto', () => {
  it('uno, varios del mismo año o un rango largo', () => {
    expect(mesesDelConcepto({ desdeMes: '2026-12', hastaMes: '2026-12' })).toBe('dic 2026')
    expect(mesesDelConcepto({ desdeMes: '2026-11', hastaMes: '2026-12' })).toBe('nov y dic 2026')
    expect(mesesDelConcepto({ desdeMes: '2026-10', hastaMes: '2026-12' })).toBe('oct, nov y dic 2026')
    expect(mesesDelConcepto({ desdeMes: '2026-03', hastaMes: '2026-12' })).toBe('mar–dic 2026 (10 meses)')
    expect(mesesDelConcepto({ desdeMes: '2026-12', hastaMes: '2027-01' })).toBe('dic 2026–ene 2027 (2 meses)')
  })
})

describe('frase del TAG por estado', () => {
  it('Moroso (SUSPENDER) no abre', () => {
    expect(fraseDelTag({ ...tag, estadoCobranza: 'SUSPENDER' })).toBe('No abre la pluma. Paga para reactivarlo.')
  })
  it('MOROSO interno se ve al corriente, con su último día', () => {
    expect(fraseDelTag({ ...tag, estadoCobranza: 'MOROSO' }, concepto({}))).toBe('Abre la pluma. Paga dic 2026 a más tardar el 25 dic.')
    expect(fraseDelTag({ ...tag, estadoCobranza: 'MOROSO' })).toBe('Abre la pluma.')
  })
  it('al corriente dice hasta cuándo pagó', () => {
    expect(fraseDelTag(tag)).toBe('Abre la pluma. Pagado hasta abr 2027.')
    expect(fraseDelTag({ ...tag, estadoCobranza: 'AVISAR', pagadoHasta: null })).toBe('Abre la pluma.')
  })
  it('suspendido vigente manda sobre el enum; uno futuro no', () => {
    expect(fraseDelTag({ ...tag, estadoCobranza: 'SUSPENDER', suspendido: { desde: '2026-10', vigente: true, adeudoPrevio: null, pagadoHasta: null } }))
      .toBe('No abre la pluma ni genera cobro mientras esté suspendido.')
    expect(fraseDelTag({ ...tag, suspendido: { desde: '2027-01', vigente: false, adeudoPrevio: null, pagadoHasta: null } })).toBe('Abre la pluma. Pagado hasta abr 2027.')
  })
  it('pendiente de activar no abre, aunque esté al corriente', () => {
    expect(fraseDelTag({ ...tag, estadoAdmin: 'pendiente_activar' })).toBe('Aún no abre la pluma. Acércate a la caja.')
    expect(fraseDelTag({ ...tag, estadoAdmin: 'pendiente_activar', estadoCobranza: 'MOROSO' }, concepto({}))).toBe('Aún no abre la pluma. Acércate a la caja.')
  })
  it('sin pagos y cubierto por la casa', () => {
    expect(fraseDelTag({ ...tag, estadoCobranza: 'SIN_PAGO', pagadoHasta: null })).toBe('Aún no tiene pagos. Acércate a la caja.')
    expect(fraseDelTag({ ...tag, sinCobro: true })).toBeNull()
  })
})

describe('estados de la pantalla del código', () => {
  const err = (estado: number, codigo: string, mensaje: string, detalles?: Record<string, unknown>) => new ErrorDeApi(estado, { codigo, mensaje, detalles })

  it('código incorrecto con los intentos que da la API', () => {
    expect(estadoDelCodigo(err(422, 'CODIGO_INCORRECTO', 'El código no coincide. Te quedan 2 intentos.'))).toEqual({ tipo: 'incorrecto', mensaje: 'El código no coincide. Te quedan 2 intentos.' })
  })
  it('agotado, vencido o sin código piden uno nuevo', () => {
    for (const c of ['CODIGO_AGOTADO', 'CODIGO_VENCIDO', 'SIN_CODIGO']) expect(estadoDelCodigo(err(422, c, 'm')).tipo).toBe('sinCodigo')
  })
  it('el límite de envíos dice a qué hora se puede pedir otro', () => {
    const ahora = new Date(2026, 11, 18, 18, 0, 0)
    expect(estadoDelCodigo(err(429, 'DEMASIADOS_ENVIOS', 'Pediste muchos códigos.', { reintentarEnSegundos: 2400 }), ahora))
      .toEqual({ tipo: 'limite', mensaje: 'Pediste muchos códigos.', hora: '18:40' })
  })
  it('la espera de 60 s entre códigos no es el límite: cuenta regresiva, sin hora', () => {
    expect(estadoDelCodigo(err(429, 'DEMASIADOS_ENVIOS', 'Espera 42 segundos para pedir otro código.', { reintentarEnSegundos: 42 })))
      .toEqual({ tipo: 'espera', segundos: 42 })
    expect(estadoDelCodigo(err(429, 'DEMASIADOS_ENVIOS', 'm', { reintentarEnSegundos: 60 })).tipo).toBe('espera')
    expect(estadoDelCodigo(err(429, 'DEMASIADOS_ENVIOS', 'm', { reintentarEnSegundos: 61 })).tipo).toBe('limite')
    expect(estadoDelCodigo(err(429, 'DEMASIADOS_INTENTOS', 'm', { reintentarEnSegundos: 30 })).tipo).toBe('limite')
  })
  it('502 ENVIO_FALLIDO lleva su propio mensaje', () => {
    expect(estadoDelCodigo(err(502, 'ENVIO_FALLIDO', 'No pudimos mandar el código por WhatsApp. Intenta de nuevo en unos minutos.')))
      .toEqual({ tipo: 'error', mensaje: 'No pudimos mandar el código por WhatsApp. Intenta de nuevo en unos minutos.' })
  })
  it('un error que no es de la API', () => {
    expect(estadoDelCodigo(new Error('x')).tipo).toBe('error')
  })
})

describe('límite de intentos con contraseña (spec 031)', () => {
  const limite = (detalles?: Record<string, unknown>) => new ErrorDeApi(429, { codigo: 'DEMASIADOS_INTENTOS', mensaje: 'Espera o recupera tu contraseña.', detalles })
  it('dice la hora, o que espere si la API no la da; nunca el mensaje de la API', () => {
    const ahora = new Date(2026, 11, 23, 18, 25, 0)
    expect(limiteDeIntentos(limite({ reintentarEnSegundos: 900 }), ahora)).toEqual({ hasta: ahora.getTime() + 900_000, texto: 'Podrás intentar de nuevo a las 18:40.' })
    expect(limiteDeIntentos(limite(), ahora)).toEqual({ hasta: null, texto: 'Espera unos minutos y vuelve a intentar.' })
  })
  it('más de una hora (los topes por red llegan a 24): ni hora ni minutos', () => {
    const ahora = new Date(2026, 11, 23, 18, 25, 0)
    expect(limiteDeIntentos(limite({ reintentarEnSegundos: 3600 }), ahora)?.texto).toBe('Podrás intentar de nuevo a las 19:25.')
    for (const s of [3601, 86_400]) expect(limiteDeIntentos(limite({ reintentarEnSegundos: s }), ahora)).toEqual({ hasta: null, texto: 'Intenta de nuevo más tarde o pide ayuda en la caja.' })
  })
  it('otro error no es el límite', () => {
    expect(limiteDeIntentos(new ErrorDeApi(401, { codigo: 'CONTRASENA_INCORRECTA', mensaje: 'x' }))).toBeNull()
    expect(limiteDeIntentos(new Error('x'))).toBeNull()
  })
})

describe('pequeños formatos', () => {
  it('cuenta regresiva, número de TAG, nombre y contraseña', () => {
    expect(cuentaRegresiva(60)).toBe('1:00')
    expect(cuentaRegresiva(42)).toBe('0:42')
    expect(cuentaRegresiva(-3)).toBe('0:00')
    expect(numeroDeTag('00027781')).toBe('0002 7781')
    expect(primerNombre('Ana López Ruiz')).toBe('Ana')
    expect(reglasDeContrasena('abcdefgh')).toEqual({ largo: true, numero: false })
    expect(reglasDeContrasena('abc1')).toEqual({ largo: false, numero: true })
  })
})

describe('tarjeta Avisos del Perfil (spec 021, D-7)', () => {
  it('maquetas 13 y 14: se guarda el permiso, sin prometer avisos (spec 055)', () => {
    expect(textoDeAvisos(true, '5512345678')).toBe('Guardamos tu permiso. Todavía no enviamos avisos.')
    expect(textoDeAvisos(false, '5512345678')).toBe('Todavía no enviamos avisos. Puedes dejar tu permiso desde ahora.')
    expect(textoDeAvisos(false, null)).toBe('Sin celular registrado. Para recibirlos, acércate a la caja.')
  })
})
