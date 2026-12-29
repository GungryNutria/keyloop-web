import { describe, expect, it } from 'vitest'
import { ErrorDeApi } from '../../api/errores'
import {
  ajusteDe, cifrasQueCambiaron, diferenciaDe, errorAlCerrar, esperadoDe, MSG_OBSERVACIONES, MSG_RETIRO, origenDelSaldo, saldoAContinuarDe,
  soloPagosEnLinea, textoDeDiaSinCerrar, textoDeGastosDelCierre, textoDeMovimiento, textoDeTickets, validarCierre, type CierreDia,
} from './cierre'

// Escenario de los frames 06 a 12 (diseño 010-012): Demo Norte, lun 14 dic 2026.
const abierto: CierreDia = {
  fecha: '2026-12-14', hoy: '2026-12-14', estado: 'abierto', requiereSaldoInicial: false,
  saldoInicial: { centavos: 421530, origen: 'arrastre', desdeCierre: '2026-12-13', diasSinCerrar: [] },
  efectivoCobradoCentavos: 685000, gastosEfectivoCentavos: 232550, reembolsosEfectivoCentavos: 0, reembolsos: [], esperadoCentavos: 873980, ticketsEfectivo: 9, gastosRegistrados: 3, gastosCancelados: 1,
  cierre: null, movimientosPosteriores: [], efectoPosteriorCentavos: 0, saldoConMovimientosCentavos: null, ajustePendiente: null, esUltimoCierre: false,
  ultimoCierreFecha: '2026-12-13', primerCierreFecha: '2026-10-01', ticketsConSaldo: [], dineroRetenido: [], anuladosSinAutorizacion: { filas: [], porUsuario: [], total: { veces: 0, devueltoCentavos: 0, cobradoCentavos: 0 } },
}
const primero: CierreDia = { ...abierto, requiereSaldoInicial: true, saldoInicial: null, esperadoCentavos: null, ultimoCierreFecha: null, primerCierreFecha: null }
const error = (estado: number, codigo: string, mensaje: string, campos?: { campo: string; codigo: string; mensaje: string }[]) => new ErrorDeApi(estado, { codigo, mensaje, campos })

describe('esperado y saldo (D-1, D-14)', () => {
  it('usa el esperado de la API', () => {
    expect(esperadoDe(abierto, null)).toBe(873980)
  })
  it('primer cierre: la API lo da nulo y sale del saldo capturado + efectivo − gastos', () => {
    expect(esperadoDe(primero, null)).toBeNull()
    expect(esperadoDe(primero, 0)).toBe(452450)
    expect(esperadoDe(primero, 10000)).toBe(462450)
  })
  it('spec 019: en el primer cierre los reembolsos en efectivo también restan del esperado', () => {
    expect(esperadoDe({ ...primero, reembolsosEfectivoCentavos: 120000 }, 0)).toBe(332450)
  })
  it('sin saldo inicial fuera del primer cierre (día anterior al primero) no hay esperado', () => {
    expect(esperadoDe({ ...primero, requiereSaldoInicial: false, estado: 'fueraDeOrden' }, 500)).toBeNull()
  })
  it('saldo a continuar = esperado − retiro, no contado − retiro (D-1): con faltante, parte del esperado (frame 06)', () => {
    // Faltan $50.00: contado − retiro daría $2,689.80; el saldo correcto es $2,739.80.
    expect(saldoAContinuarDe({ esperado: 873980, contado: 868980, retiro: 600000 })).toBe(273980)
    // Sobran $100.00: contado − retiro daría $2,839.80.
    expect(saldoAContinuarDe({ esperado: 873980, contado: 883980, retiro: 600000 })).toBe(273980)
  })
  it('retiro vacío vale 0 (frame 10)', () => {
    expect(saldoAContinuarDe({ esperado: 687980, contado: null, retiro: null })).toBe(687980)
  })
})

describe('diferencia (UX-D14)', () => {
  it('sin contado pide escribirlo; igual cuadra; menos faltan; más sobran', () => {
    expect(diferenciaDe(null, 873980)).toEqual({ tipo: 'vacia' })
    expect(diferenciaDe(873980, 873980)).toEqual({ tipo: 'cuadra' })
    expect(diferenciaDe(868980, 873980)).toEqual({ tipo: 'faltan', texto: 'Faltan $50.00' })
    expect(diferenciaDe(874030, 873980)).toEqual({ tipo: 'sobran', texto: 'Sobran $0.50' })
  })
})

describe('textos del flujo', () => {
  it('tickets y gastos con plural y cancelados', () => {
    expect(textoDeTickets(0)).toBe('Sin tickets en efectivo')
    expect(textoDeTickets(1)).toBe('1 ticket en efectivo')
    expect(textoDeTickets(9)).toBe('9 tickets en efectivo')
    expect(textoDeGastosDelCierre(0, 0)).toBe('Sin gastos')
    expect(textoDeGastosDelCierre(3, 1)).toBe('3 gastos (sin 1 cancelado)')
    expect(textoDeGastosDelCierre(1, 2)).toBe('1 gasto (sin 2 cancelados)')
  })
  it('origen del saldo inicial: arrastre, días sin cerrar, primer cierre y forma corta del día cerrado', () => {
    expect(origenDelSaldo(abierto)).toBe('Saldo a continuar del cierre del dom 13 dic 2026.')
    expect(origenDelSaldo(abierto, true)).toBe('Del cierre del dom 13 dic 2026.')
    const conDias = { ...abierto, saldoInicial: { ...abierto.saldoInicial!, diasSinCerrar: [{ fecha: '2026-12-15', efectivoCentavos: 512000, gastosCentavos: 98000, netoCentavos: 414000 }] } }
    expect(origenDelSaldo(conDias)).toBe('Arrastrado: último cierre más 1 día sin cerrar.')
    expect(origenDelSaldo(primero)).toBe('Se captura arriba.')
    expect(textoDeDiaSinCerrar({ fecha: '2026-12-15', efectivoCentavos: 512000, gastosCentavos: 98000 })).toBe('mar 15 dic 2026 sin cerrar: efectivo $5,120.00 − gastos $980.00')
  })
  it('movimientos posteriores (D-12)', () => {
    const base = { montoCentavos: 60000, en: '2026-12-15T03:40:00.000Z', efectoCentavos: -60000 }
    expect(textoDeMovimiento({ ...base, tipo: 'ticket_anulado', folio: 1287, metodo: 'efectivo', hora: '21:40' })).toBe('Ticket 1287 anulado · efectivo · 21:40')
    expect(textoDeMovimiento({ ...base, tipo: 'ticket_cobrado', folio: 1290, metodo: 'tarjeta', hora: '21:50' })).toBe('Ticket 1290 cobrado después del cierre · tarjeta · 21:50')
    expect(textoDeMovimiento({ ...base, tipo: 'gasto_cancelado', folio: 15, metodo: null, hora: '22:05' })).toBe('Gasto 15 cancelado · 22:05')
  })
})

describe('validarCierre (Q5)', () => {
  const v = { requiereSaldoInicial: false, saldoInicial: null, contado: 868980, retiro: 600000, observaciones: '', esperado: 873980 }
  it('con diferencia exige observaciones', () => {
    expect(validarCierre(v)).toEqual({ observaciones: MSG_OBSERVACIONES })
    expect(validarCierre({ ...v, observaciones: '  ' })).toEqual({ observaciones: MSG_OBSERVACIONES })
    expect(validarCierre({ ...v, observaciones: 'Faltan $50 de cambio' })).toEqual({})
  })
  it('si cuadra no las exige', () => {
    expect(validarCierre({ ...v, contado: 873980 })).toEqual({})
  })
  it('contado obligatorio, retiro ≤ contado y saldo inicial en el primer cierre', () => {
    expect(validarCierre({ ...v, contado: null })).toEqual({ contado: 'Escribe lo contado.' })
    expect(validarCierre({ ...v, retiro: 900000, observaciones: 'x' })).toEqual({ retiro: MSG_RETIRO })
    expect(validarCierre({ ...v, requiereSaldoInicial: true, esperado: null, observaciones: 'x' })).toEqual({ saldoInicial: 'Escribe el saldo inicial de la caja.' })
  })
})

describe('errorAlCerrar', () => {
  it('reparte los errores de POST /cierres', () => {
    expect(errorAlCerrar(error(409, 'DIA_CERRADO', 'Ese día ya está cerrado.'))).toEqual({ tipo: 'diaCerrado' })
    expect(errorAlCerrar(error(409, 'CIFRAS_CAMBIARON', 'Entraron movimientos.'))).toEqual({ tipo: 'cifras', mensaje: 'Entraron movimientos.' })
    expect(errorAlCerrar(error(422, 'RETIRO_MAYOR_QUE_CONTADO', 'El retiro…'))).toEqual({ tipo: 'campos', errores: { retiro: 'El retiro…' } })
    expect(errorAlCerrar(error(400, 'VALIDACION', 'Hay datos inválidos.', [{ campo: 'contadoCentavos', codigo: 'min', mensaje: 'Mínimo 0.' }]))).toEqual({ tipo: 'campos', errores: { contado: 'Mínimo 0.' } })
    expect(errorAlCerrar(error(409, 'CIERRE_FUERA_DE_ORDEN', 'Los cierres van en orden.'))).toEqual({ tipo: 'refrescar', mensaje: 'Los cierres van en orden.' })
    expect(errorAlCerrar(error(500, 'ERROR', 'Falló.'))).toEqual({ tipo: 'general', mensaje: 'Falló.' })
    expect(errorAlCerrar(new Error('x'))).toEqual({ tipo: 'general', mensaje: 'Algo salió mal. Reintenta.' })
  })
})

describe('cifrasQueCambiaron (D-11)', () => {
  it('marca las filas que cambiaron', () => {
    const despues = { ...abierto, efectivoCobradoCentavos: 715000, ticketsEfectivo: 10, esperadoCentavos: 903980 }
    expect(cifrasQueCambiaron(abierto, despues)).toEqual(['efectivo', 'esperado'])
    expect(cifrasQueCambiaron(abierto, abierto)).toEqual([])
  })
  it('spec 019: un reembolso aprobado mientras se cuenta marca su fila', () => {
    const despues = { ...abierto, reembolsosEfectivoCentavos: 120000, esperadoCentavos: 753980 }
    expect(cifrasQueCambiaron(abierto, despues)).toEqual(['reembolsos', 'esperado'])
  })
  it('en el primer cierre (esperado nulo en la API) también marca el esperado que se ve', () => {
    const despues = { ...primero, efectivoCobradoCentavos: 715000 }
    expect(cifrasQueCambiaron(primero, despues, 100000)).toEqual(['efectivo', 'esperado'])
  })
})

describe('ajusteDe (UX-D6)', () => {
  const cierre = { saldoCalculadoCentavos: 273980, saldoAContinuarCentavos: 273980 }
  it('el ajuste es el total sobre el saldo calculado', () => {
    expect(ajusteDe(278530, cierre)).toEqual({ ajusteCentavos: 4550, sinCambio: false })
    expect(ajusteDe(null, cierre)).toBeNull()
  })
  it('igual al saldo a continuar actual no cambia nada; volver a 0 con un ajuste previo sí es cambio', () => {
    expect(ajusteDe(273980, cierre)).toEqual({ ajusteCentavos: 0, sinCambio: true })
    expect(ajusteDe(273980, { ...cierre, saldoAContinuarCentavos: 278530 })).toEqual({ ajusteCentavos: 0, sinCambio: false })
  })
})

describe('movimientos después del cierre con pagos en línea (spec 020 F2, frame 11)', () => {
  it('solo tickets en línea ⇒ no hace falta ajuste', () => {
    expect(soloPagosEnLinea([{ metodo: 'en_linea' }])).toBe(true)
    expect(soloPagosEnLinea([{ metodo: 'en_linea' }, { metodo: 'en_linea' }])).toBe(true)
  })
  it('cualquier otro movimiento (o ninguno) ⇒ la frase de siempre', () => {
    expect(soloPagosEnLinea([])).toBe(false)
    expect(soloPagosEnLinea([{ metodo: 'en_linea' }, { metodo: 'efectivo' }])).toBe(false)
    expect(soloPagosEnLinea([{ metodo: 'tarjeta' }])).toBe(false)
    expect(soloPagosEnLinea([{ metodo: null }])).toBe(false)
  })
  it('el movimiento dice «en línea», no «tarjeta»', () => {
    expect(textoDeMovimiento({ tipo: 'ticket_cobrado', folio: 1352, metodo: 'en_linea', hora: '22:14', montoCentavos: 30000, en: '2026-12-19T04:14:00.000Z', efectoCentavos: 0 })).toBe('Ticket 1352 cobrado después del cierre · en línea · 22:14')
  })
})
