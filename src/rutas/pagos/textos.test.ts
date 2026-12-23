import { describe, expect, it } from 'vitest'
import { consultaDePagos } from './datos'
import {
  aDevolverDe, celularEnGrupos, CLAVE_RASTREO, esDevolucionManual, lineaSpei, referenciaEnGrupos,
  alertaAbierta, avisoDeAnulacionEnLinea, consultaDelFiltro, devolucionDeAlerta, dialogoDeActivacion, ESTADO_PAGO, estadoDelBarrido, FILTRO_INICIAL, FILTROS, motivoDelPago, puedeVerPagosEnLinea, queHacer,
  textoDeActivacion, textoDelPie, textoDeResolucion, textoSinPagos, tituloDeAlerta, TITULO_ALERTA, type AlertaPago, type PagoPanel, type TipoAlerta,
} from './textos'

// Escenario ficticio del frame 12 (Demo Norte, dic 2026).
const pago = (extra: Partial<PagoPanel> = {}): PagoPanel => ({
  medio: 'tarjeta', referencia: null, cargoServicioCentavos: 0, expiraEn: '2026-12-18T01:00:00.000Z', recibidoCentavos: null, aDevolverCentavos: null, titularCelular: null, claveRastreo: null, 
  id: 'p1', privadaId: 'pn', privadaNombre: 'Demo Norte', titularId: 't1', titularNombre: 'Jorge Ejemplo', unidadClave: null, estado: 'aplicado',
  estadoDesde: '2026-12-18T00:30:00.000Z', totalCentavos: 60000, periodo: '2026-12', cargoId: 'tr_x', motivo: null, ticket: { id: 'k1', folio: 1340, estado: 'vigente' },
  reembolso: { intentos: 0, error: null, reembolsadoEn: null }, creadoEn: '2026-12-18T00:30:00.000Z', actualizadoEn: '2026-12-18T00:30:00.000Z', alertas: [], devoluciones: [], ...extra,
})
const alerta = (tipo: TipoAlerta, detalle: Record<string, unknown> = {}, resolucion: AlertaPago['resolucion'] = null, variante: string | null = null): AlertaPago => ({
  id: 'a1', pagoId: 'p1', privadaId: 'pn', tipo, variante, detalle, creadaEn: '2026-12-18T16:00:00.000Z', resolucion,
})

describe('permiso y filtros (spec 020 F2, T-7)', () => {
  it('solo supervisor y administrador (pago.ver); el cajero no', () => {
    expect(puedeVerPagosEnLinea('supervisor')).toBe(true)
    expect(puedeVerPagosEnLinea('administrador')).toBe(true)
    expect(puedeVerPagosEnLinea('cajero')).toBe(false)
  })
  it('por omisión «Con alerta» (S19), que pide conAlerta=true y ningún estado', () => {
    expect(FILTRO_INICIAL).toBe('con_alerta')
    expect(consultaDelFiltro('con_alerta')).toEqual({ conAlerta: true })
    expect(consultaDelFiltro('todos')).toEqual({})
  })
  it('cada filtro de estado pide un solo estado del contrato', () => {
    const estados = FILTROS.filter((f) => !['todos', 'con_alerta'].includes(f.valor)).map((f) => consultaDelFiltro(f.valor).estado)
    expect(estados).toEqual(['pendiente', 'aplicado', 'por_reembolsar', 'reembolsado', 'rechazado', 'expirado'])
  })
  it('la consulta lleva solo lo que tiene valor, con la página y su tamaño', () => {
    expect(consultaDePagos({ filtro: 'con_alerta', privadaId: 'pn', desde: '', hasta: '', pagina: 1 })).toEqual({ conAlerta: true, privadaId: 'pn', pagina: 1, tamano: 50 })
    expect(consultaDePagos({ filtro: 'aplicados', privadaId: undefined, desde: '2026-12-01', hasta: '2026-12-18', pagina: 2 }))
      .toEqual({ estado: 'aplicado', desde: '2026-12-01', hasta: '2026-12-18', pagina: 2, tamano: 50 })
  })
  it('vacío y pie según el filtro', () => {
    expect(textoSinPagos('con_alerta')).toBe('No hay alertas abiertas. Todo en orden.')
    expect(textoSinPagos('todos')).toBe('No hay pagos en línea con estos filtros.')
    expect(textoDelPie('con_alerta', 3, 3)).toBe('3 pagos con alerta abierta')
    // La API cuenta alertas y la tabla pagos: si no cuadran, el pie lo dice.
    expect(textoDelPie('con_alerta', 2, 3)).toBe('2 pagos con alerta abierta (3 alertas abiertas en total)')
    expect(textoDelPie('todos', 1, 3)).toBe('1 pago en línea')
  })
})

describe('estado y motivo del pago', () => {
  it('estados del frame 12', () => {
    expect(ESTADO_PAGO.pendiente.texto).toBe('En proceso')
    expect(ESTADO_PAGO.creando.texto).toBe('En proceso')
    expect(ESTADO_PAGO.por_reembolsar.texto).toBe('Reembolso pendiente')
    expect(ESTADO_PAGO.reembolsado.texto).toBe('Reembolsado')
    expect(ESTADO_PAGO.expirado.texto).toBe('Sin completar')
  })
  it('motivo legible, sin el detalle técnico de la pasarela', () => {
    expect(motivoDelPago({ estado: 'por_reembolsar', motivo: 'PAGO_YA_NO_APLICA:MES_YA_PAGADO' })).toBe('Ya no aplicaba: ya había otro pago de esos meses.')
    expect(motivoDelPago({ estado: 'reembolsado', motivo: 'PAGO_YA_NO_APLICA:OTRO_CODIGO' })).toBe('Ya no aplicaba: cambió la cuenta en la caja.')
    expect(motivoDelPago({ estado: 'por_reembolsar', motivo: 'TICKET_ANULADO' })).toBe('Se anuló el ticket.')
    expect(motivoDelPago({ estado: 'rechazado', motivo: 'PASARELA:3001 card declined' })).toBe('El banco u Openpay no autorizaron el cargo.')
  })
  it('sin motivo fuera de por_reembolsar, reembolsado y rechazado', () => {
    expect(motivoDelPago({ estado: 'aplicado', motivo: 'TICKET_ANULADO' })).toBeNull()
    expect(motivoDelPago({ estado: 'por_reembolsar', motivo: null })).toBeNull()
  })
})

describe('alertas: qué pasó y qué hacer', () => {
  it('cada tipo del contrato tiene título y qué hacer', () => {
    const tipos: TipoAlerta[] = ['MONTO_DISTINTO', 'CARGO_DISTINTO', 'REEMBOLSO_FALLIDO', 'REEMBOLSADO_FUERA', 'CONTRACARGO', 'SIN_CONCILIAR', 'ATORADO', 'TICKET_ANULADO']
    for (const t of tipos) {
      expect(TITULO_ALERTA[t], t).toBeTruthy()
      expect(queHacer(alerta(t), pago()), t).toMatch(/\.$/)
    }
  })
  it('reembolso fallido por saldo (4001) dice los intentos y revisar el saldo', () => {
    const p = pago({ estado: 'por_reembolsar', ticket: null })
    expect(queHacer(alerta('REEMBOLSO_FALLIDO', { intentos: 3, error: 'OPENPAY_4001' }), p))
      .toBe('3 intentos: Openpay sin saldo suficiente (4001). Se reintenta solo, cada vez más espaciado (hasta cada 4 horas); si sigue, revisa el saldo en Openpay.')
    expect(queHacer(alerta('REEMBOLSO_FALLIDO', { intentos: 1, error: 'TIMEOUT' }), p)).toBe('1 intento: Openpay no aceptó la devolución. Se reintenta solo, cada vez más espaciado (hasta cada 4 horas); si sigue, revisa el saldo en Openpay.')
  })
  it('monto distinto con los dos montos; reembolsado fuera con el folio', () => {
    expect(queHacer(alerta('MONTO_DISTINTO', { cobradoCentavos: 50000 }), pago())).toMatch(/^Openpay cobró \$500\.00 y el pago era de \$600\.00\./)
    expect(queHacer(alerta('REEMBOLSADO_FUERA'), pago({ ticket: { id: 'k', folio: 1322, estado: 'vigente' } }))).toBe('Alguien lo devolvió desde Openpay; el ticket 1322 sigue vigente. Revisa si hay que anularlo.')
  })
  it('contracargo con la fecha local de la alerta', () => {
    expect(queHacer(alerta('CONTRACARGO'), pago())).toMatch(/^El banco abrió un contracargo el 18 dic 2026\./)
  })
  it('abierta = sin resolución; la resuelta dice quién y qué se hizo', () => {
    expect(alertaAbierta(alerta('CONTRACARGO'))).toBe(true)
    const r = { en: '2026-12-19T16:12:00.000Z', usuarioId: 'u', usuarioNombre: 'Luis Ejemplo', motivo: 'Se mandó la evidencia' }
    expect(alertaAbierta(alerta('CONTRACARGO', {}, r))).toBe(false)
    expect(textoDeResolucion(r)).toBe('Resuelta por Luis Ejemplo el 19 dic 2026, 10:12: Se mandó la evidencia')
  })
})

describe('variantes de la API develop (8df3b9f)', () => {
  it('REEMBOLSADO_FUERA parcial: título propio, cuánto devolvió y que el sistema no devuelve el resto', () => {
    const a = alerta('REEMBOLSADO_FUERA', { reembolsadoCentavos: 20000 }, null, 'parcial')
    expect(tituloDeAlerta(a)).toBe('Reembolso parcial')
    expect(queHacer(a, pago({ estado: 'por_reembolsar' }))).toBe('Openpay devolvió solo $200.00 de $600.00. El sistema no devuelve el resto por su cuenta: decide en Openpay si se devuelve lo que falta.')
    // Discriminante: sin la variante es el de siempre.
    expect(tituloDeAlerta(alerta('REEMBOLSADO_FUERA'))).toBe('Reembolsado fuera del sistema')
  })
  it('CONTRACARGO: aceptado pide anular el ticket; rechazado dice que el cobro se queda; los demás, la evidencia', () => {
    for (const v of ['chargeback_accepted', 'chargeback.accepted']) expect(queHacer(alerta('CONTRACARGO', {}, null, v), pago()), v).toBe('El banco le dio la razón al tarjetahabiente (18 dic 2026): el dinero regresó a su tarjeta. Pide la anulación del ticket 1340.')
    expect(queHacer(alerta('CONTRACARGO', {}, null, 'chargeback_accepted'), pago({ ticket: null, estado: 'por_reembolsar' }))).toMatch(/no hace falta devolverlo\.$/)
    expect(queHacer(alerta('CONTRACARGO', {}, null, 'chargeback.rejected'), pago())).toBe('El banco rechazó el contracargo (18 dic 2026): el cobro se queda. Confírmalo en Openpay y resuelve la alerta.')
    for (const v of ['chargeback_pending', 'chargeback_adjustment', 'chargeback.created', 'chargeback_otro', 'chargeback.otro', null]) {
      expect(queHacer(alerta('CONTRACARGO', {}, null, v), pago()), String(v)).toMatch(/^El banco abrió un contracargo el 18 dic 2026\. Manda la evidencia/)
    }
  })
})

describe('conciliación (barrido)', () => {
  it('atrasada: «la conciliación no corre desde …» con qué hacer', () => {
    const e = estadoDelBarrido({ ultimaCorridaEn: '2026-12-18T15:00:00.000Z', atrasado: true, umbralMin: 45 })
    expect(e).toMatchObject({ atrasado: true, texto: 'La conciliación no corre desde 18 dic 2026, 09:00.' })
    expect(e?.queHacer).toMatch(/Avisa a soporte técnico/)
    expect(estadoDelBarrido({ ultimaCorridaEn: null, atrasado: true, umbralMin: 45 })?.texto).toBe('La conciliación no ha corrido nunca.')
  })
  it('al día: la última corrida; sin corridas y sin atraso (apagado): nada', () => {
    expect(estadoDelBarrido({ ultimaCorridaEn: '2026-12-18T15:00:00.000Z', atrasado: false, umbralMin: 45 })).toEqual({ atrasado: false, texto: 'Última conciliación con Openpay: 18 dic 2026, 09:00.' })
    expect(estadoDelBarrido({ ultimaCorridaEn: null, atrasado: false, umbralMin: 45 })).toBeNull()
  })
})

describe('interruptor del Pagar', () => {
  it('dice qué ve el residente y pide confirmar lo contrario', () => {
    expect(textoDeActivacion(true, 'Demo Norte')).toBe('Encendido en Demo Norte: los residentes ven «Pagar» en su portal.')
    expect(dialogoDeActivacion(false, 'Demo Norte').accion).toBe('Apagar')
    expect(dialogoDeActivacion(true, 'Demo Norte').texto).toBe('Los residentes verán «Pagar» en su portal y podrán pagar por transferencia SPEI.')
    expect(dialogoDeActivacion(true, 'Demo Norte').titulo).toBe('Encender el pago en línea en Demo Norte')
  })
})

describe('review de #81: los textos no prometen lo que la API no hace (R1 a R3)', () => {
  const anulado = { id: 'k', folio: 1340, estado: 'anulado' as const }
  it('R1: contracargo aceptado o abierto con el ticket ya anulado: no hay devolución del sistema', () => {
    for (const v of ['chargeback_accepted', 'chargeback.accepted', 'chargeback_pending', 'chargeback.created', null]) {
      expect(queHacer(alerta('CONTRACARGO', {}, null, v), pago({ estado: 'por_reembolsar', ticket: anulado })), String(v))
        .toBe('Contracargo del 18 dic 2026: el ticket 1340 ya está anulado; el sistema no manda devolución porque el banco ya la hizo.')
    }
    // Rechazado: el cobro se queda, aunque el ticket esté anulado (lo decide la oficina).
    expect(queHacer(alerta('CONTRACARGO', {}, null, 'chargeback.rejected'), pago({ ticket: anulado }))).toMatch(/^El banco rechazó el contracargo/)
  })
  it('R1: TICKET_ANULADO con un contracargo o una devolución desde Openpay no promete otra devolución', () => {
    for (const otra of ['CONTRACARGO', 'REEMBOLSADO_FUERA'] as const) {
      const p = pago({ estado: 'por_reembolsar', ticket: anulado, alertas: [alerta(otra), alerta('TICKET_ANULADO')] })
      expect(queHacer(alerta('TICKET_ANULADO'), p), otra).toBe('Se anuló el ticket 1340, pero no se devuelve otra vez: ya hubo un contracargo o una devolución desde Openpay. Revisa la otra alerta.')
    }
    const solo = pago({ estado: 'por_reembolsar', ticket: anulado, alertas: [alerta('TICKET_ANULADO')] })
    expect(queHacer(alerta('TICKET_ANULADO'), solo)).toBe('Se anuló el ticket 1340; el sistema devuelve el dinero a la tarjeta solo. Revisa que el pago llegue a «Reembolsado».')
  })
  it('R1: el aviso del detalle dice la excepción y a quién preguntar', () => {
    expect(avisoDeAnulacionEnLinea(true)).toBe('Si pagó por SPEI, la oficina le hace una transferencia y registra la clave de rastreo. Si pagó con tarjeta, el sistema pide la devolución a Openpay, salvo que el banco ya la haya hecho por un contracargo o se haya devuelto desde Openpay. Míralo en Pagos en línea. No sale efectivo de la caja.')
    expect(avisoDeAnulacionEnLinea(false)).toMatch(/ Un supervisor lo ve en Pagos en línea\. No sale efectivo de la caja\.$/)
  })
  it('R2: CARGO_DISTINTO con variante id no toca nada; sin variante no hay ticket y se devuelve solo', () => {
    expect(queHacer(alerta('CARGO_DISTINTO', {}, null, 'id'), pago())).toMatch(/No se tocó nada/)
    const sinVariante = queHacer(alerta('CARGO_DISTINTO'), pago({ ticket: null, estado: 'por_reembolsar' }))
    expect(sinVariante).toBe('Lo que cobró Openpay no corresponde a este pago. No se hizo ticket y el sistema lo devuelve solo; revisa en Openpay que la devolución salga.')
    expect(sinVariante).not.toMatch(/No se tocó nada/)
  })
  it('R3: el reembolso fallido no promete reintentos cada hora', () => {
    expect(queHacer(alerta('REEMBOLSO_FALLIDO', { intentos: 5, error: 'OPENPAY_4001' }), pago())).not.toMatch(/cada hora/)
  })
})

describe('devoluciones por suspensión (T-0 019, frame 06)', () => {
  const dev = (extra: Partial<PagoPanel['devoluciones'][number]> = {}): PagoPanel['devoluciones'][number] => ({
    forma: 'openpay', claveRastreo: null, id: 'd1', solicitudId: 's1', ticketId: 'k1', ticketFolio: 1340, montoCentavos: 30000, estado: 'pendiente', motivo: null, intentos: 0, error: null,
    creadaEn: '2026-12-19T18:00:00.000Z', hechaEn: null, ...extra,
  })
  it('la alerta se liga por `detalle.devolucionId` o por la variante `devolucion:<id>`; las del pago, no', () => {
    const p = pago({ devoluciones: [dev()] })
    expect(devolucionDeAlerta(alerta('REEMBOLSO_FALLIDO', { devolucionId: 'd1' }, null, 'd1'), p)).toEqual({ id: 'd1', montoCentavos: 30000, devolucion: p.devoluciones[0] })
    expect(devolucionDeAlerta(alerta('SIN_CONCILIAR', {}, null, 'devolucion:d1'), p)?.id).toBe('d1')
    expect(devolucionDeAlerta(alerta('REEMBOLSADO_FUERA', { devolucionId: 'dx', montoCentavos: 12300 }), p)).toEqual({ id: 'dx', montoCentavos: 12300, devolucion: null })
    expect(devolucionDeAlerta(alerta('REEMBOLSO_FALLIDO', { intentos: 3 }, null, null), p)).toBeNull()
    expect(devolucionDeAlerta(alerta('REEMBOLSADO_FUERA', {}, null, 'parcial'), p)).toBeNull()
  })
  it('títulos: fallida, retenida y sin conciliar; el contracargo y las del pago no cambian', () => {
    const p = pago({ devoluciones: [dev(), dev({ id: 'd2', estado: 'retenida', motivo: 'REEMBOLSO_FALLIDO' })] })
    expect(tituloDeAlerta(alerta('REEMBOLSO_FALLIDO', { devolucionId: 'd1' }), p)).toBe('Devolución fallida')
    expect(tituloDeAlerta(alerta('REEMBOLSO_FALLIDO', { devolucionId: 'd2' }), p)).toBe('Devolución retenida')
    expect(tituloDeAlerta(alerta('REEMBOLSADO_FUERA', {}, null, 'devolucion:d1'), p)).toBe('Devolución retenida')
    expect(tituloDeAlerta(alerta('SIN_CONCILIAR', {}, null, 'devolucion:d1'), p)).toBe('Devolución sin conciliar')
    expect(tituloDeAlerta(alerta('CONTRACARGO', { devolucionId: 'd1' }, null, 'chargeback_pending'), p)).toBe('Contracargo')
    expect(tituloDeAlerta(alerta('REEMBOLSO_FALLIDO', { intentos: 3 }), p)).toBe('Reembolso fallido')
    expect(tituloDeAlerta(alerta('SIN_CONCILIAR'), p)).toBe('Sin conciliar')
    expect(tituloDeAlerta(alerta('REEMBOLSO_FALLIDO', { devolucionId: 'd1' }))).toBe('Reembolso fallido')
  })
  it('qué hacer con cada una (textos del frame 06)', () => {
    const p = pago({ devoluciones: [dev({ intentos: 3, error: 'OPENPAY_4001', montoCentavos: 60000 }), dev({ id: 'd2', estado: 'retenida', motivo: 'REEMBOLSO_FALLIDO' })] })
    expect(queHacer(alerta('REEMBOLSO_FALLIDO', { devolucionId: 'd1', intentos: 3, error: 'OPENPAY_4001' }), p))
      .toBe('3 intentos de devolver $600.00 por la suspensión: Openpay sin saldo suficiente (4001). Se reintenta sola, cada vez más espaciado; si sigue, revisa el saldo en Openpay.')
    expect(queHacer(alerta('REEMBOLSO_FALLIDO', { devolucionId: 'd1' }), pago({ devoluciones: [dev({ intentos: 1, error: 'OPENPAY_1001' })] })))
      .toBe('1 intento de devolver $300.00 por la suspensión: Openpay no aceptó la devolución. Se reintenta sola, cada vez más espaciado; si sigue, revisa el saldo en Openpay.')
    expect(queHacer(alerta('REEMBOLSO_FALLIDO', { devolucionId: 'd2' }), p))
      .toBe('Openpay no aceptó una segunda devolución parcial sobre este cobro ($300.00 por la suspensión del 19 dic). El sistema ya no la intenta: se resuelve fuera (desde el panel de Openpay o con el residente), nunca en efectivo. Después, resuelve la alerta con lo que se hizo.')
    expect(queHacer(alerta('REEMBOLSADO_FUERA', {}, null, 'devolucion:d2'), p))
      .toBe('Openpay muestra una devolución de este cobro que no hizo el sistema, así que la devolución de $300.00 por la suspensión del 19 dic quedó retenida: se resuelve fuera (desde el panel de Openpay o con el residente), nunca en efectivo. Después, resuelve la alerta con lo que se hizo.')
    expect(queHacer(alerta('SIN_CONCILIAR', {}, null, 'devolucion:d1'), pago({ devoluciones: [dev()] })))
      .toBe('La devolución de $300.00 por suspensión lleva más de 48 h pendiente. Búscala en Openpay con el cargo; si ya salió, el sistema la marca sola en la siguiente revisión.')
    expect(queHacer(alerta('SIN_CONCILIAR', { devolucionId: 'dx' }), pago()))
      .toBe('La devolución por suspensión lleva más de 48 h pendiente. Búscala en Openpay con el cargo; si ya salió, el sistema la marca sola en la siguiente revisión.')
  })
  it('el contracargo dice lo retenido de las devoluciones; sin ellas, el texto de siempre', () => {
    const c = { ...alerta('CONTRACARGO', { devolucionId: 'd1' }, null, 'chargeback_pending'), creadaEn: '2026-12-17T18:00:00.000Z' }
    const p = pago({ devoluciones: [dev({ estado: 'retenida', motivo: 'CONTRACARGO' }), dev({ id: 'd2', estado: 'retenida', motivo: 'REEMBOLSADO_FUERA', montoCentavos: 999 })] })
    expect(queHacer(c, p)).toBe('El banco abrió un contracargo el 17 dic. La devolución por suspensión de $300.00 quedó retenida: el sistema no la manda mientras haya contracargo. Manda la evidencia a Openpay; si el banco da la razón al tarjetahabiente, el dinero ya regresó a su tarjeta.')
    expect(queHacer(c, pago({ devoluciones: [dev()] }))).toBe('El banco abrió un contracargo el 17 dic 2026. Manda la evidencia a Openpay; si el banco da la razón al tarjetahabiente, pide la anulación del ticket.')
  })
})

describe('SPEI en el panel (spec 025, T-8; diseño 025, frames 18 y 19)', () => {
  const spei = (extra: Partial<PagoPanel> = {}) => pago({
    medio: 'spei', referencia: '00001234567890123402', cargoServicioCentavos: 600, cargoId: null, expiraEn: '2026-12-23T00:55:00.000Z', ...extra,
  })
  it('la referencia en grupos de 4, como la dicta el residente; el celular, para marcar', () => {
    expect(referenciaEnGrupos('00001234567890123402')).toBe('0000 1234 5678 9012 3402')
    expect(celularEnGrupos('8100000047')).toBe('81 0000 0047')
  })
  it('la línea bajo el estado: esperando con su vencimiento, cancelada por el titular (Q-1), devolución a mano; la tarjeta no cambia', () => {
    expect(lineaSpei(spei({ estado: 'pendiente' }), 'America/Monterrey')).toBe('Esperando la transferencia · vence 22 dic, 18:55')
    expect(lineaSpei(spei({ estado: 'expirado', motivo: 'CANCELADO', estadoDesde: '2026-12-20T15:40:00.000Z' }), 'America/Monterrey')).toBe('Cancelada por el titular · 20 dic, 09:40')
    expect(lineaSpei(spei({ estado: 'expirado', motivo: null }))).toBe('Venció sin transferencia')
    expect(lineaSpei(spei({ estado: 'por_reembolsar' }))).toBe('Devolución a mano')
    expect(lineaSpei(spei({ estado: 'aplicado' }))).toBeNull()
    expect(lineaSpei(pago({ estado: 'pendiente' }))).toBeNull()
  })
  it('DEVOLUCION_MANUAL: «Devolver a mano», sin «Resolver», con lo que llegó y el monto de la API', () => {
    const p = spei({ estado: 'por_reembolsar', motivo: 'MONTO_DISTINTO', totalCentavos: 50000, recibidoCentavos: 50000, aDevolverCentavos: 50000, titularCelular: '8100000047' })
    const a = alerta('DEVOLUCION_MANUAL')
    expect(esDevolucionManual(a)).toBe(true)
    expect(esDevolucionManual(alerta('MONTO_DISTINTO'))).toBe(false)
    expect(tituloDeAlerta(a, p)).toBe('Devolver a mano')
    expect(aDevolverDe(a, p)).toBe(50000)
    expect(queHacer(a, p)).toBe('Llegaron $500.00 y la referencia era por $506.00. Llama al titular, pide su CLABE (no la anotes) y transfiere $500.00. Luego registra la clave de rastreo.')
  })
  it('las otras alertas de un SPEI no prometen que el sistema devuelve ni mandan a Openpay: remiten a «Devolver a mano»', () => {
    const p = spei({ estado: 'por_reembolsar', motivo: 'MONTO_DISTINTO', totalCentavos: 9000, recibidoCentavos: 9000, ticket: { id: 'k1', folio: 1340, estado: 'anulado' } })
    const aMano = 'No se devuelve por Openpay: sigue la alerta «Devolver a mano» de este pago.'
    // El monto esperado es el de la referencia (con el cargo), no el de las cuotas.
    expect(queHacer(alerta('MONTO_DISTINTO', { cobradoCentavos: 9000 }), p)).toBe(`Llegaron $90.00 y la referencia era por $96.00. No se hizo ticket. ${aMano}`)
    expect(queHacer(alerta('MONTO_DISTINTO'), { ...p, recibidoCentavos: null })).toBe(`Llegó otro monto y la referencia era por $96.00. No se hizo ticket. ${aMano}`)
    expect(queHacer(alerta('CARGO_DISTINTO'), p)).toBe(`Lo que llegó no corresponde a este pago. No se hizo ticket. ${aMano}`)
    expect(queHacer(alerta('TICKET_ANULADO'), p)).toBe(`Se anuló el ticket 1340. ${aMano}`)
    expect(queHacer(alerta('SIN_CONCILIAR'), p)).toBe(`Lleva más de 48 horas sin devolverse. ${aMano}`)
    // Uno que sigue esperando la transferencia sí se busca en Openpay, como la tarjeta.
    expect(queHacer(alerta('SIN_CONCILIAR'), { ...p, estado: 'pendiente' })).toBe('Lleva más de 48 horas sin confirmarse ni devolverse. Búscalo en Openpay y avisa a soporte técnico.')
    for (const t of ['MONTO_DISTINTO', 'CARGO_DISTINTO', 'TICKET_ANULADO'] as const) expect(queHacer(alerta(t), p), t).not.toMatch(/solo|tarjeta/)
  })
  it('DEVOLUCION_MANUAL de una suspensión (`devolucion:<id>`): el monto es el de la devolución', () => {
    const p = spei({ devoluciones: [{ forma: 'manual', claveRastreo: null, id: 'd9', solicitudId: 's1', ticketId: 'k1', ticketFolio: 1340, montoCentavos: 30000, estado: 'pendiente', motivo: null, intentos: 0, error: null, creadaEn: '2026-12-19T18:00:00.000Z', hechaEn: null }] })
    const a = alerta('DEVOLUCION_MANUAL', {}, null, 'devolucion:d9')
    expect(aDevolverDe(a, p)).toBe(30000)
    expect(tituloDeAlerta(a, p)).toBe('Devolver a mano')
    expect(queHacer(a, p)).toMatch(/^Hay que devolver \$300\.00 por la suspensión/)
  })
  it('la clave de rastreo: de 1 a 30 letras o números (la regla de la API)', () => {
    for (const ok of ['A', 'MBAN01002612210012345678', 'a'.repeat(30)]) expect(CLAVE_RASTREO.test(ok), ok).toBe(true)
    for (const no of ['', 'a'.repeat(31), 'ABC-123', 'ABC 123', 'Ñ1']) expect(CLAVE_RASTREO.test(no), no).toBe(false)
  })
})
