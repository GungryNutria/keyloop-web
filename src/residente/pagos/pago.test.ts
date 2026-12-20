import { describe, expect, it } from 'vitest'
import { ErrorDeApi } from '../../api/errores'
import { CONSULTA_CADA_MS, CONSULTA_HASTA_MS, desenlace, errorDelPagar, esUrlDeOpenpay, siguienteConsulta, siguienteTrasCrear, type EstadoPago } from './pago'

const error = (estado: number, codigo: string, mensaje = 'Mensaje de la API.', detalles?: Record<string, unknown>) => new ErrorDeApi(estado, { codigo, mensaje, detalles })

describe('esUrlDeOpenpay (S4: solo el formulario de Openpay)', () => {
  it('acepta https en openpay.mx y sus subdominios', () => {
    expect(esUrlDeOpenpay('https://sandbox-api.openpay.mx/v1/m1/charges/tr1/card_capture')).toBe(true)
    expect(esUrlDeOpenpay('https://api.openpay.mx/pago?x=1')).toBe(true)
    expect(esUrlDeOpenpay('https://OPENPAY.MX/a')).toBe(true)
  })

  it('rechaza otro host, otro protocolo, usuario o puerto y lo que no es URL', () => {
    for (const url of [
      'https://openpay.mx.evil.example/a', // el dominio al principio
      'https://evilopenpay.mx/a', // sin el punto
      'https://sandbox-api.openpay.mx@evil.example/a', // userinfo
      'https://user:pw@api.openpay.mx/a',
      'https://api.openpay.mx:8443/a',
      'http://api.openpay.mx/a',
      'javascript:alert(1)//.openpay.mx',
      '/residente/pagos/1',
      '',
      null,
      undefined,
      42,
    ]) {
      expect(esUrlDeOpenpay(url), String(url)).toBe(false)
    }
  })
})

describe('siguienteConsulta (cada 3 s hasta 60 s, solo abiertos)', () => {
  it('abiertos: cada 3 s antes de los 60 s y nunca después', () => {
    expect(siguienteConsulta('pendiente', 0)).toBe(CONSULTA_CADA_MS)
    expect(siguienteConsulta('creando', CONSULTA_HASTA_MS - 1)).toBe(3_000)
    expect(siguienteConsulta('pendiente', CONSULTA_HASTA_MS)).toBe(false)
  })

  it('cualquier desenlace detiene la consulta, aunque no haya pasado el tiempo', () => {
    for (const e of ['aplicado', 'rechazado', 'expirado', 'por_reembolsar', 'reembolsado'] as EstadoPago[]) expect(siguienteConsulta(e, 0), e).toBe(false)
    expect(siguienteConsulta(undefined, 0)).toBe(false)
  })
})

describe('desenlace: todos los estados del enum de keyloop-api (core/pago-en-linea.ts)', () => {
  it('mapea cada estado a su tarjeta', () => {
    expect(desenlace('creando', false)).toBe('preparando')
    expect(desenlace('pendiente', false)).toBe('confirmando')
    expect(desenlace('aplicado', false)).toBe('aplicado')
    expect(desenlace('rechazado', false)).toBe('rechazado')
    expect(desenlace('expirado', false)).toBe('expirado')
    expect(desenlace('por_reembolsar', false)).toBe('devolviendo')
    expect(desenlace('reembolsado', false)).toBe('devuelto')
  })

  it('tras 60 s, creando (seguimiento de la T-2) y pendiente dicen que sigue sin respuesta; un desenlace no cambia', () => {
    expect(desenlace('creando', true)).toBe('sin_respuesta')
    expect(desenlace('pendiente', true)).toBe('sin_respuesta')
    expect(desenlace('aplicado', true)).toBe('aplicado')
  })
})

describe('errorDelPagar', () => {
  it('429: bloqueo con «en una hora» (la API no manda cuándo) o con la hora si la manda', () => {
    const e = errorDelPagar(error(429, 'DEMASIADOS_INTENTOS'))
    expect(e).toMatchObject({ tipo: 'bloqueo', titulo: 'Llegaste al límite de intentos de pago por ahora.' })
    expect(e.texto).toContain('Podrás intentar otra vez en una hora.')
    const conHora = errorDelPagar(error(429, 'DEMASIADOS_INTENTOS', 'x', { reintentarEnSegundos: 600 }), new Date('2026-12-19T01:30:00Z'))
    expect(conHora.texto).toContain('a las 19:40') // Monterrey, UTC−6
  })

  it('tope, pago en curso, no disponible y correo: bloqueo con el mensaje de la API', () => {
    for (const [estado, codigo] of [[422, 'TOPE_EXCEDIDO'], [409, 'PAGO_EN_CURSO'], [422, 'PAGO_EN_LINEA_NO_DISPONIBLE'], [422, 'CORREO_REQUERIDO']] as const) {
      expect(errorDelPagar(error(estado, codigo, 'Por favor paga en la caja.')), codigo).toMatchObject({ tipo: 'bloqueo', texto: 'Por favor paga en la caja.' })
    }
  })

  it('NADA_QUE_PAGAR recarga; 502 y la red se pueden reintentar', () => {
    expect(errorDelPagar(error(422, 'NADA_QUE_PAGAR', 'No tienes nada que pagar.')).tipo).toBe('nada')
    expect(errorDelPagar(error(502, 'PASARELA_FALLO', 'No pudimos iniciar el pago.'))).toEqual({ tipo: 'error', texto: 'No pudimos iniciar el pago.' })
    expect(errorDelPagar(new ErrorDeApi(0, { codigo: 'SIN_CONEXION', mensaje: 'x' })).texto).toBe('Sin conexión. Reintenta cuando tengas señal.')
    expect(errorDelPagar(new Error('x')).tipo).toBe('error')
  })
})

describe('siguienteTrasCrear', () => {
  const pago = { id: 'p1', url: 'https://sandbox-api.openpay.mx/pago', totalCentavos: 120000 }

  it('con el mismo total y URL de Openpay, a Openpay', () => {
    expect(siguienteTrasCrear(pago, 120000)).toEqual({ a: 'openpay', url: pago.url })
  })

  it('sin URL (creando) o con una URL ajena, al regreso; nunca a la URL ajena', () => {
    expect(siguienteTrasCrear({ ...pago, url: null }, 120000)).toEqual({ a: 'regreso', id: 'p1' })
    expect(siguienteTrasCrear({ ...pago, url: 'https://evil.example/openpay.mx' }, 120000)).toEqual({ a: 'regreso', id: 'p1' })
  })

  it('si el total congelado no es el que vio, pide confirmar el nuevo antes de navegar', () => {
    expect(siguienteTrasCrear(pago, 90000)).toEqual({ a: 'reconfirmar', totalCentavos: 120000 })
  })
})
