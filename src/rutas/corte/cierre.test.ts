import { describe, expect, it } from 'vitest'
import { ErrorDeApi } from '../../api/errores'
import {
  ajusteDe, cambioDelEsperado, cifrasVistas, cuentaDe, cuerpoDelCierre, diferenciaDe, errorAlCerrar, esMiCierre, esperadoDe, ID_CAMPO, idContado, idRetiro, MSG_API_SIN_DESGLOSE, MSG_OBSERVACIONES, origenDelSaldo,
  pideObservaciones, retiroDeMas, sePuedeContar, soloPagosEnLinea, textoDeDiaSinCerrar, textoDeEfectivoPosterior, textoDeGastosDelCierre, textoDeMovimiento, textoDeTickets, textosDelCambioDeDia, textoSinContar,
  validarConteo,
  type CierreDia, type CierreHecho, type Conteo,
} from './cierre'
import { calcularCaptura, SIN_CONTAR, type Denominacion } from './denominaciones'

// Escenario de los frames 06 a 12 (diseño 010-012): Demo Norte, lun 14 dic 2026.
const abierto: CierreDia = {
  fecha: '2026-12-14', hoy: '2026-12-14', estado: 'abierto', requiereSaldoInicial: false, saldoInicialCorregido: null,
  saldoInicial: { centavos: 421530, origen: 'arrastre', desdeCierre: '2026-12-13', diasSinCerrar: [] },
  efectivoCobradoCentavos: 685000, gastosEfectivoCentavos: 232550, reembolsosEfectivoCentavos: 0, reembolsos: [], esperadoCentavos: 873980, ticketsEfectivo: 9, gastosRegistrados: 3, gastosCancelados: 1,
  cierre: null, movimientosPosteriores: [], efectoPosteriorCentavos: 0, saldoConMovimientosCentavos: null, efectivoPosteriorCentavos: 0, ajustePendiente: null, esUltimoCierre: false,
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
    expect(esperadoDe({ ...primero, requiereSaldoInicial: false, saldoInicialCorregido: null, estado: 'fueraDeOrden' }, 500)).toBeNull()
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
    expect(origenDelSaldo(primero)).toBe('Se captura al contar.')
    expect(textoDeDiaSinCerrar({ fecha: '2026-12-15', efectivoCentavos: 512000, gastosCentavos: 98000 })).toBe('mar 15 dic 2026 sin cerrar: efectivo $5,120.00 − gastos $980.00')
  })
  it('movimientos posteriores (D-12)', () => {
    const base = { montoCentavos: 60000, en: '2026-12-15T03:40:00.000Z', efectoCentavos: -60000 }
    expect(textoDeMovimiento({ ...base, tipo: 'ticket_anulado', folio: 1287, metodo: 'efectivo', hora: '21:40' })).toBe('Ticket 1287 anulado · efectivo · 21:40')
    expect(textoDeMovimiento({ ...base, tipo: 'ticket_cobrado', folio: 1290, metodo: 'tarjeta', hora: '21:50' })).toBe('Ticket 1290 cobrado después del cierre · tarjeta · 21:50')
    expect(textoDeMovimiento({ ...base, tipo: 'gasto_cancelado', folio: 15, metodo: null, hora: '22:05' })).toBe('Gasto 15 cancelado · 22:05')
  })
})

/** Lo escrito: vacío donde no se dice, o `resto` («Poner 0 en las vacías»). */
const escrito = (x: Partial<Record<Denominacion, number>>, resto = '0') => calcularCaptura((d) => (x[d] === undefined ? resto : String(x[d])))
// Contado 9,390.00 − retiro 7,400.00 = 1,990.00, con un esperado de 9,440.00 (frames de la spec 053).
const CONTADO = escrito({ 100000: 2, 50000: 10, 20000: 6, 10000: 7, 5000: 5, 2000: 4, 1000: 8, 500: 11, 200: 8, 100: 7, 50: 4 })
const RETIRO = { nombre: ' Laura Muestra ', piezas: escrito({ 100000: 2, 50000: 10, 20000: 2 }, '') }
const conteo: Conteo = { inicial: null, piezas: CONTADO, retiro: RETIRO, observaciones: ' Faltan $50. ' }
const dia = { requiereSaldoInicial: false, saldoInicialCorregido: null, esperado: 944000 }

describe('cuenta del conteo (spec 053)', () => {
  it('AC-1: 3 billetes de $200 y 50 monedas de $5 son $850.00', () => {
    expect(cuentaDe({ ...conteo, piezas: escrito({ 20000: 3, 500: 50 }), retiro: null })).toEqual({ contado: 85000, retiro: 0, saldo: 85000 })
  })
  it('D5: el saldo a continuar es contado − retiro, no esperado − retiro', () => {
    expect(cuentaDe(conteo)).toEqual({ contado: 939000, retiro: 740000, saldo: 199000 })
  })
  it('D8: desde 50 centavos de diferencia se piden observaciones; menos, no', () => {
    expect([944000, 943970, 943951, 943950, 944049, 944050].map((contado) => pideObservaciones(contado, 944000))).toEqual([false, false, false, true, false, true])
  })
})

describe('validarConteo (spec 053)', () => {
  it('completo, no falta nada', () => {
    expect(validarConteo(conteo, dia)).toEqual({ errores: {}, foco: null })
  })
  it('vacía no es cero: dice cuáles faltan por contar y enfoca la primera', () => {
    const piezas = { ...CONTADO, 500: '', 50: '' }
    expect(validarConteo({ ...conteo, piezas, observaciones: '' }, dia)).toEqual({ errores: { contado: 'Faltan por contar: $5 y 50¢.' }, foco: idContado(500) })
    expect(textoSinContar([500])).toBe('Falta por contar: $5.')
    expect(validarConteo({ ...conteo, piezas: SIN_CONTAR, retiro: null }, dia).errores.contado).toBe('Cuenta los billetes y las monedas de la caja.')
  })
  it('AC-3: no se sacan más piezas de las que hay, aunque el total alcance', () => {
    const c = { ...conteo, retiro: { ...RETIRO, piezas: escrito({ 50000: 12 }, '') } }
    expect(cuentaDe(c).retiro).toBeLessThan(cuentaDe(c).contado)
    expect(retiroDeMas(c)).toEqual([50000])
    expect(validarConteo(c, dia).foco).toBe(idRetiro(50000))
  })
  it('un retiro lleva quién lo recibe; un nombre sin piezas no es un retiro; abierto y vacío es no retirar', () => {
    expect(validarConteo({ ...conteo, retiro: { ...RETIRO, nombre: ' ' } }, dia)).toEqual({ errores: { recibe: 'Escribe el nombre de quien lo recibe.' }, foco: ID_CAMPO.recibe })
    expect(validarConteo({ ...conteo, retiro: { nombre: 'Laura Muestra', piezas: SIN_CONTAR } }, dia)).toEqual({ errores: { retiro: 'Escribe cuántas piezas salen o quita el retiro.' }, foco: idRetiro(100000) })
    expect(validarConteo({ ...conteo, retiro: { nombre: '', piezas: SIN_CONTAR } }, dia).foco).toBeNull()
  })
  it('observaciones desde 50 centavos de diferencia, y el saldo inicial en el primer cierre', () => {
    expect(validarConteo({ ...conteo, observaciones: '  ' }, dia)).toEqual({ errores: { observaciones: MSG_OBSERVACIONES }, foco: ID_CAMPO.observaciones })
    expect(validarConteo({ ...conteo, observaciones: '' }, { ...dia, esperado: 939030 }).foco).toBeNull()
    expect(validarConteo(conteo, { requiereSaldoInicial: true, esperado: null })).toEqual({ errores: { saldoInicial: 'Escribe el saldo inicial de la caja.' }, foco: ID_CAMPO.saldoInicial })
  })
})

describe('cuerpoDelCierre (spec 053)', () => {
  it('los totales salen de las piezas y solo van las que no son cero', () => {
    const c = cuerpoDelCierre(conteo, { ...dia, fecha: '2026-12-29' })
    expect(c).toMatchObject({ fecha: '2026-12-29', esperadoCentavos: 944000, contadoCentavos: 939000, retiroBancoCentavos: 740000, retiroRecibe: 'Laura Muestra', observaciones: 'Faltan $50.' })
    expect(c.retiroDesglose).toEqual([{ denominacionCentavos: 100000, cantidad: 2 }, { denominacionCentavos: 50000, cantidad: 10 }, { denominacionCentavos: 20000, cantidad: 2 }])
    const suma = (xs: { denominacionCentavos: number; cantidad: number }[]) => xs.reduce((t, x) => t + x.denominacionCentavos * x.cantidad, 0)
    expect([suma(c.contadoDesglose!), suma(c.retiroDesglose!)]).toEqual([939000, 740000])
    expect(c).not.toHaveProperty('saldoInicialCentavos')
  })
  it('sin retiro no manda ni sus piezas ni quién lo recibe; una caja vacía manda la lista vacía, no nada', () => {
    const c = cuerpoDelCierre({ inicial: 5000, piezas: escrito({}), retiro: { nombre: '', piezas: SIN_CONTAR }, observaciones: '' }, { fecha: '2026-12-29', requiereSaldoInicial: true, esperado: 0 })
    expect(c).toEqual({ fecha: '2026-12-29', esperadoCentavos: 0, contadoCentavos: 0, retiroBancoCentavos: 0, contadoDesglose: [], saldoInicialCentavos: 5000 })
  })
})

describe('esMiCierre: se perdió la respuesta, no el cierre', () => {
  const cuerpo = cuerpoDelCierre(conteo, { ...dia, fecha: '2026-12-29' })
  const hecho = { cerradoPor: { id: 'u1', nombre: 'caja.norte' }, contadoDesglose: cuerpo.contadoDesglose!, retiroBancoCentavos: 740000, retiroDesglose: cuerpo.retiroDesglose! } as CierreHecho
  it('misma persona y mismas piezas', () => {
    expect(esMiCierre(hecho, 'u1', conteo)).toBe(true)
  })
  it('otra persona, otras piezas con el mismo total, otro retiro o un cierre sin desglose: no', () => {
    expect(esMiCierre(hecho, 'u2', conteo)).toBe(false)
    expect(esMiCierre(hecho, 'u1', { ...conteo, piezas: { ...CONTADO, 10000: '6', 5000: '7' } })).toBe(false)
    expect(esMiCierre(hecho, 'u1', { ...conteo, retiro: null })).toBe(false)
    expect(esMiCierre({ ...hecho, contadoDesglose: null }, 'u1', conteo)).toBe(false)
  })
})

describe('errorAlCerrar', () => {
  it('reparte los errores de POST /cierres', () => {
    expect(errorAlCerrar(error(409, 'CIFRAS_CAMBIARON', 'Entraron movimientos.'))).toEqual({ tipo: 'cifras', mensaje: 'Entraron movimientos.' })
    expect(errorAlCerrar(error(422, 'RETIRO_MAYOR_QUE_CONTADO', 'El retiro…'))).toEqual({ tipo: 'campos', errores: { retiro: 'El retiro…' } })
    expect(errorAlCerrar(error(422, 'RETIRO_SIN_RECIBE', 'Escribe…'))).toEqual({ tipo: 'campos', errores: { recibe: 'Escribe…' } })
    expect(errorAlCerrar(error(400, 'VALIDACION', 'Hay datos inválidos.', [{ campo: 'observaciones', codigo: 'max', mensaje: 'Máximo 300.' }]))).toEqual({ tipo: 'campos', errores: { observaciones: 'Máximo 300.' } })
    expect(errorAlCerrar(error(409, 'CIERRE_FUERA_DE_ORDEN', 'Los cierres van en orden.'))).toEqual({ tipo: 'refrescar', mensaje: 'Los cierres van en orden.' })
    expect(errorAlCerrar(error(403, 'SOLO_DIA_DE_HOY', 'Solo hoy.'))).toEqual({ tipo: 'refrescar', mensaje: 'Solo hoy.' })
    expect(errorAlCerrar(error(500, 'ERROR', 'Falló.'))).toEqual({ tipo: 'general', mensaje: 'Falló.' })
    expect(errorAlCerrar(new Error('x'))).toEqual({ tipo: 'general', mensaje: 'Algo salió mal. Reintenta.' })
  })
  it('la API de antes de la spec 053 rechaza el desglose: se dice, sin mandarlo de otra forma', () => {
    expect(errorAlCerrar(error(400, 'VALIDACION', 'Hay datos inválidos.', [{ campo: 'contadoDesglose', codigo: 'whitelistValidation', mensaje: 'x' }]))).toEqual({ tipo: 'general', mensaje: MSG_API_SIN_DESGLOSE })
  })
  it('SCRUM-79: un día atrasado que dejaría la caja en negativo dice el mensaje de la API', () => {
    expect(errorAlCerrar(error(422, 'EFECTIVO_INSUFICIENTE', 'Este corte dejaría la caja en negativo.'))).toMatchObject({ mensaje: 'Este corte dejaría la caja en negativo.' })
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

describe('avisos al contar (spec 053)', () => {
  it('efectivo de días posteriores: entró, salió, nada, o la API no lo manda', () => {
    expect(textoDeEfectivoPosterior({ efectivoPosteriorCentavos: 100000 })).toEqual({ que: 'Después de este día entraron $1,000.00 en efectivo, ya restado lo que salió.', hacer: 'Sepáralos: no van en este conteo.' })
    expect(textoDeEfectivoPosterior({ efectivoPosteriorCentavos: -30000 })).toEqual({
      que: 'Después de este día salieron $300.00 en efectivo.',
      hacer: 'Ya no están en la caja, pero ese día sí estaban: súmalos a este conteo. Anótalos en los billetes y monedas con que se pagó; si no lo sabes, en los que sumen esa cantidad.',
    })
    for (const x of [0, null, undefined]) expect(textoDeEfectivoPosterior({ efectivoPosteriorCentavos: x as number | null })).toBeNull()
  })

  it('cambio de día: solo con el cierre a la vista se afirma que quedó cerrado', () => {
    const t = { usuarioId: 'u1', privadaId: 'p1', dia: '2026-12-29', paso: 'cambioElDia' } as const
    expect(textosDelCambioDeDia({ ...t, enDuda: false }, '2026-12-28').titulo).toBe('Cambió el día mientras contabas.')
    expect(textosDelCambioDeDia({ ...t, enDuda: true }, '2026-12-29').titulo).toBe('El mar 29 dic 2026 ya quedó cerrado.')
    for (const ultimo of ['2026-12-28', '2026-12-30', null]) expect(textosDelCambioDeDia({ ...t, enDuda: true }, ultimo).titulo).toBe('No sabemos si el mar 29 dic 2026 quedó cerrado.')
  })
})

describe('conteo a medias (SCRUM-83)', () => {
  const visto = cifrasVistas(abierto)
  const conGasto = { ...abierto, esperadoCentavos: 838980, gastosEfectivoCentavos: 267550, gastosRegistrados: 4 }
  const agregado = { ...visto, agregado: { folio: 17, centavos: 35000 } }
  it('no avisa si el esperado es el mismo o no se sabe cuál se vio', () => {
    expect(cambioDelEsperado(visto, abierto, false)).toBeNull()
    expect(cambioDelEsperado(undefined, conGasto, false)).toBeNull()
    expect(cambioDelEsperado(cifrasVistas(primero), conGasto, false)).toBeNull()
  })
  it('nombra el gasto solo si él explica todo el cambio', () => {
    expect(cambioDelEsperado(agregado, conGasto, false)).toEqual({ cifras: { antes: 873980, ahora: 838980 }, gasto: 17 })
    // El gasto fue de otra persona: no se sabe cuál.
    expect(cambioDelEsperado(visto, conGasto, false)).toEqual({ cifras: { antes: 873980, ahora: 838980 }, gasto: null })
    // Además entró un cobro, salió una devolución, hubo otro gasto o se canceló uno.
    for (const otro of [
      { esperadoCentavos: 848980, efectivoCobradoCentavos: 695000 }, { esperadoCentavos: 828980, reembolsosEfectivoCentavos: 10000 },
      { esperadoCentavos: 828980, gastosEfectivoCentavos: 277550, gastosRegistrados: 5 }, { gastosCancelados: 2 },
      { efectivoCobradoCentavos: 695000, reembolsosEfectivoCentavos: 10000 },
    ]) expect(cambioDelEsperado(agregado, { ...conGasto, ...otro }, false)?.gasto).toBeNull()
  })
  it('un cobro cambia el esperado sin nombrar nada', () => {
    expect(cambioDelEsperado(visto, { ...abierto, esperadoCentavos: 883980, efectivoCobradoCentavos: 695000 }, false)).toEqual({ cifras: { antes: 873980, ahora: 883980 }, gasto: null })
  })
  it('al cajero, sin cifras si cambió el saldo inicial (spec 057); con ellas si solo hubo movimientos', () => {
    const corregido = { ...abierto, esperadoCentavos: 823980, saldoInicial: { ...abierto.saldoInicial!, centavos: 371530 } }
    expect(cambioDelEsperado(visto, corregido, true)).toEqual({ cifras: null, gasto: null })
    // También si además entró un cobro.
    expect(cambioDelEsperado(visto, { ...corregido, esperadoCentavos: 833980, efectivoCobradoCentavos: 695000 }, true)).toEqual({ cifras: null, gasto: null })
    expect(cambioDelEsperado(visto, corregido, false)).toEqual({ cifras: { antes: 873980, ahora: 823980 }, gasto: null })
    expect(cambioDelEsperado(agregado, conGasto, true)).toEqual({ cifras: { antes: 873980, ahora: 838980 }, gasto: 17 })
  })
  it('se puede contar un día abierto, sin ajuste pendiente y con saldo inicial', () => {
    expect(sePuedeContar(abierto, false)).toBe(true)
    expect(sePuedeContar(primero, false)).toBe(false)
    expect(sePuedeContar(primero, true)).toBe(true)
    expect(sePuedeContar({ ...abierto, ajustePendiente: { cierreFecha: '2026-12-13' } as CierreDia['ajustePendiente'] }, true)).toBe(false)
    for (const estado of ['cerrado', 'fueraDeOrden'] as const) expect(sePuedeContar({ ...abierto, estado }, true)).toBe(false)
  })
})
