import { describe, expect, it } from 'vitest'
import { ErrorDeApi } from '../../api/errores'
import {
  debePedirAPagar, ofertaSegunPrivada, renovarLlaveTras,
  CONSULTA_CADA_MS, CONSULTA_HASTA_MS, desenlace, errorDelPagar, esDevolucionPorAnulacion, esUrlDeOpenpay, gruposAPagar, mesesDelPago, motivoDeDevolucion, ofertaDeInicio, resumenAPagar,
  resumenDelPago, siguienteConsulta, siguienteTrasCrear, type ConceptoPago, type EstadoPago, type RenglonAPagar,
} from './pago'

const error = (estado: number, codigo: string, mensaje = 'Mensaje de la API.', detalles?: Record<string, unknown>) => new ErrorDeApi(estado, { codigo, mensaje, detalles })

describe('esUrlDeOpenpay (S4: solo el formulario de Openpay)', () => {
  it('acepta https solo en los hosts exactos de HOST_OPENPAY de la API (sandbox y producción)', () => {
    expect(esUrlDeOpenpay('https://sandbox-api.openpay.mx/v1/m1/charges/tr1/card_capture')).toBe(true)
    expect(esUrlDeOpenpay('https://api.openpay.mx/pago?x=1')).toBe(true)
    expect(esUrlDeOpenpay('https://API.OPENPAY.MX/a')).toBe(true) // el host no distingue mayúsculas
  })

  it('rechaza otros subdominios y el dominio raíz de openpay.mx (R1)', () => {
    for (const url of ['https://www.openpay.mx/pago', 'https://OPENPAY.MX/a', 'https://openpay.mx/a', 'https://dashboard.openpay.mx/a', 'https://x.api.openpay.mx/a']) {
      expect(esUrlDeOpenpay(url), url).toBe(false)
    }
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

  it('409 TERMINOS_DESACTUALIZADOS: bloqueo «Los términos cambiaron» con recargar (no es una compuerta ni se reintenta)', () => {
    expect(errorDelPagar(error(409, 'TERMINOS_DESACTUALIZADOS'))).toEqual({
      tipo: 'bloqueo', titulo: 'Los términos cambiaron.', texto: 'Recarga la página para leer los nuevos y aceptarlos.', recargar: true,
    })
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

describe('ofertaDeInicio (frame 01)', () => {
  it('con la vista previa, el botón con el total de la API; en cero, nada', () => {
    expect(ofertaDeInicio({ data: { totalCentavos: 120000, pagoEnCurso: null }, isPending: false })).toEqual({ tipo: 'boton', totalCentavos: 120000 })
    expect(ofertaDeInicio({ data: { totalCentavos: 0, pagoEnCurso: null }, isPending: false })).toEqual({ tipo: 'nada' })
  })

  it('con un pago en curso, «continuar» con SU total congelado (la vista previa trae 0), no el botón ni «nada»', () => {
    const pagoEnCurso = { id: 'p1', totalCentavos: 90000, expiraEn: '2026-12-20T07:00:00.000Z' }
    expect(ofertaDeInicio({ data: { totalCentavos: 0, pagoEnCurso }, isPending: false })).toEqual({ tipo: 'continuar', totalCentavos: 90000 })
  })

  it('NADA_QUE_PAGAR: sin botón ni bloque; TOPE_EXCEDIDO y no disponible: la caja con el mensaje de la API', () => {
    expect(ofertaDeInicio({ error: error(422, 'NADA_QUE_PAGAR'), isPending: false })).toEqual({ tipo: 'nada' })
    expect(ofertaDeInicio({ error: error(422, 'TOPE_EXCEDIDO', 'Por favor paga en la caja.'), isPending: false })).toEqual({ tipo: 'caja', texto: 'Por favor paga en la caja.' })
    expect(ofertaDeInicio({ error: error(422, 'PAGO_EN_LINEA_NO_DISPONIBLE', 'Puedes pagar en la caja.'), isPending: false })).toEqual({ tipo: 'caja', texto: 'Puedes pagar en la caja.' })
  })

  it('otro error (servidor o red): la caja de siempre, sin el mensaje técnico; cargando: esperando', () => {
    expect(ofertaDeInicio({ error: error(500, 'ERROR', 'Falló.'), isPending: false })).toEqual({ tipo: 'caja', texto: null })
    expect(ofertaDeInicio({ error: new Error('x'), isPending: false })).toEqual({ tipo: 'caja', texto: null })
    expect(ofertaDeInicio({ isPending: true })).toEqual({ tipo: 'esperando' })
  })
})

const renglon = (situacion: RenglonAPagar['situacion'], tagId: string, meses: number, fechaLimite: string | null): RenglonAPagar => ({
  tipo: 'mensual', situacion, estadoCobranza: 'MOROSO', tagId, numero: '00027781', unidad: null, desdeMes: '2026-12', hastaMes: '2026-12', meses,
  precioUnitarioCentavos: 30000, importeCentavos: 30000 * meses, fechaLimite,
})

describe('gruposAPagar y resumenAPagar (frame 02)', () => {
  it('«Debes» primero y «Lo del mes» (lo por vencer) con su fecha límite; un grupo vacío no sale', () => {
    const g = gruposAPagar([renglon('por_vencer', 't1', 1, '2026-12-25'), renglon('debe', 't1', 2, null), renglon('por_vencer', 't2', 1, '2026-12-25')])
    expect(g.map((x) => [x.titulo, x.renglones.length])).toEqual([['Debes', 1], ['Lo del mes · a más tardar el 25 dic', 2]])
    expect(gruposAPagar([renglon('por_vencer', 't1', 1, null)]).map((x) => x.titulo)).toEqual(['Lo del mes'])
    expect(gruposAPagar([renglon('debe', 't1', 1, '2026-12-20')]).map((x) => x.titulo)).toEqual(['Debes'])
  })

  it('cuenta mensualidades y TAGs distintos (el que debe y además vence cuenta una vez) y la cuota de la casa', () => {
    expect(resumenAPagar([renglon('debe', 't1', 2, null), renglon('por_vencer', 't1', 1, null), renglon('por_vencer', 't2', 1, null)])).toBe('4 mensualidades · 2 TAGs')
    expect(resumenAPagar([{ tipo: 'cuota_unidad', tagId: null, meses: 1 }])).toBe('1 mensualidad · cuota de la casa')
  })
})

const concepto = (desdeMes: string, hastaMes: string, tagId: string | null = 't1'): ConceptoPago => ({
  tipo: tagId ? 'mensual' : 'cuota_unidad', tagId, numero: tagId ? '00027781' : null, unidad: tagId ? null : 'CN-031', desdeMes, hastaMes, meses: 1,
})

describe('el regreso: lo que pagaste y por qué se devolvió (frames 05 y 07)', () => {
  it('los meses van del primero al último de todos los conceptos', () => {
    expect(mesesDelPago([concepto('2026-12', '2026-12', 't2'), concepto('2026-10', '2026-12')])).toBe('oct, nov y dic 2026')
    expect(mesesDelPago([])).toBeNull()
    expect(resumenDelPago([concepto('2026-10', '2026-12'), concepto('2026-12', '2026-12', 't2')])).toBe('oct, nov y dic 2026 · 2 TAGs')
    expect(resumenDelPago([concepto('2026-12', '2026-12', null)])).toBe('dic 2026 · cuota de la casa')
  })

  it('cada código de motivoLegible de keyloop-api tiene su frase en español; el desconocido no se inventa', () => {
    const c = [concepto('2026-10', '2026-12')]
    expect(motivoDeDevolucion('MES_YA_PAGADO', c)).toBe('oct, nov y dic 2026 ya se pagaron en la caja')
    expect(motivoDeDevolucion('MES_YA_PAGADO', [])).toBe('esos meses ya se pagaron en la caja')
    expect(motivoDeDevolucion('TOTAL_CAMBIO', c)).toBe('cambió el precio mientras pagabas')
    expect(motivoDeDevolucion('TAG_SUSPENDIDO', c)).toBe('un TAG se suspendió')
    expect(motivoDeDevolucion('CASA_SUSPENDIDA', c)).toBe('un TAG se suspendió')
    expect(motivoDeDevolucion('TITULAR_EN_BAJA', c)).toBe('tu cuenta cambió en la caja')
    expect(motivoDeDevolucion('MODALIDAD_CAMBIO', c)).toBe('tu cuenta cambió en la caja')
    expect(motivoDeDevolucion('MONTO_DISTINTO', c)).toBe('el monto no coincidió')
    expect(motivoDeDevolucion('CARGO_DISTINTO', c)).toBe('el monto no coincidió')
    expect(motivoDeDevolucion('REEMBOLSADO_FUERA', c)).toBe('el cargo ya se había devuelto')
    for (const m of ['OTRO', 'PAGO_RECHAZADO', 'SIN_CARGO', 'PAGO_YA_NO_APLICA:MES_YA_PAGADO', null]) expect(motivoDeDevolucion(m, c), String(m)).toBeNull()
  })
})

describe('ofertaSegunPrivada (frame 01; mutante M4 del tester)', () => {
  const conMonto = { data: { totalCentavos: 120000, pagoEnCurso: null }, isPending: false }
  it('sin pagosEnLinea no hay botón aunque la vista previa traiga monto: el bloque de la caja', () => {
    expect(ofertaSegunPrivada({ data: { privada: { pagosEnLinea: false } }, isPending: false }, conMonto)).toBeNull()
  })
  it('con pagosEnLinea, el botón con el total de la API', () => {
    expect(ofertaSegunPrivada({ data: { privada: { pagosEnLinea: true } }, isPending: false }, conMonto)).toEqual({ tipo: 'boton', totalCentavos: 120000 })
  })
  it('Inicio cargando: esperando; Inicio con error: el bloque de la caja', () => {
    expect(ofertaSegunPrivada({ isPending: true }, conMonto)).toEqual({ tipo: 'esperando' })
    expect(ofertaSegunPrivada({ isPending: false }, conMonto)).toBeNull()
  })
})

describe('debePedirAPagar', () => {
  it('solo con pagosEnLinea en true; sin Inicio o con la privada apagada, no', () => {
    expect(debePedirAPagar({ data: { privada: { pagosEnLinea: true } }, isPending: false })).toBe(true)
    expect(debePedirAPagar({ data: { privada: { pagosEnLinea: false } }, isPending: false })).toBe(false)
    expect(debePedirAPagar({ isPending: true })).toBe(false)
  })
})

describe('renovarLlaveTras (R2: una Idempotency-Key por intención)', () => {
  it('se renueva tras el éxito y tras un 4xx (respuesta definitiva)', () => {
    expect(renovarLlaveTras(null)).toBe(true)
    expect(renovarLlaveTras(error(429, 'DEMASIADOS_INTENTOS'))).toBe(true)
    expect(renovarLlaveTras(error(409, 'TERMINOS_DESACTUALIZADOS'))).toBe(true)
    expect(renovarLlaveTras(error(422, 'NADA_QUE_PAGAR'))).toBe(true)
  })
  it('se reutiliza tras un error de red, un 5xx o algo que no es de la API (no se sabe si se creó el pago)', () => {
    expect(renovarLlaveTras(new ErrorDeApi(0, { codigo: 'SIN_CONEXION', mensaje: 'x' }))).toBe(false)
    expect(renovarLlaveTras(error(502, 'PASARELA_FALLO'))).toBe(false)
    expect(renovarLlaveTras(error(500, 'ERROR'))).toBe(false)
    expect(renovarLlaveTras(new Error('x'))).toBe(false)
    expect(renovarLlaveTras(new ErrorDeApi(204, { codigo: 'RARO', mensaje: 'x' }))).toBe(false) // un ErrorDeApi sin 4xx no es definitivo
  })
})

describe('devolución por anulación del ticket (spec 020 F2, T-7, Q4)', () => {
  it('solo TICKET_ANULADO usa la frase propia; no es un «ya no aplicaba»', () => {
    expect(esDevolucionPorAnulacion('TICKET_ANULADO')).toBe(true)
    for (const m of ['MES_YA_PAGADO', 'REEMBOLSADO_FUERA', 'MONTO_DISTINTO', null]) expect(esDevolucionPorAnulacion(m), String(m)).toBe(false)
    expect(motivoDeDevolucion('TICKET_ANULADO', [])).toBeNull()
  })
})
