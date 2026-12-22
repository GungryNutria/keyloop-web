import { describe, expect, it } from 'vitest'
import {
  avisoDeResolucion, ayudaDeMetodo, cobrosQueReciben, cobrosRetenidos, cuerpoDeAprobar, decisionDeReembolso, decisionInicial, errorDeParte, erroresDeDecision, hayErrores, mesesNoUsados,
  metodoPorOmision, montosDeDecision, MOTIVO_RETENIDO, razonNoSuspende, rangoSinConteo, resumenDeReembolso, textoDeAprobacion, textoDeAprobar, textoDeReembolsosDelDia, textoReanudar,
  textoDeReactivacion, textoNacenSuspendidos, textoSolicitar, tituloDeRetenido, topeExacto, ultimoMesEnLinea, type MetodoDePago, type RenglonSugerido, type SugeridoPartido, type Trozo,
} from './suspension'

// Spec 019 (diseño rev. 2, UX-2, UX-4, UX-6 y UX-7). Hoy, 20 dic 2026; periodo en curso dic 2026.
const H = '2026-12'

describe('razonNoSuspende (como `tieneAdeudo` de keyloop-api)', () => {
  it.each([
    ['al corriente', { pagadoHasta: '2027-04', estadoCobranza: 'OK' }, null],
    ['debe solo el periodo en curso antes del corte', { pagadoHasta: '2026-11', estadoCobranza: 'MOROSO' }, null],
    ['pasado el corte sin pagar el mes (SUSPENDER)', { pagadoHasta: '2026-11', estadoCobranza: 'SUSPENDER' }, 'TIENE_ADEUDO'],
    ['debe meses anteriores', { pagadoHasta: '2026-09', estadoCobranza: 'SUSPENDER' }, 'TIENE_ADEUDO'],
    ['meses anteriores aunque el enum no lo diga', { pagadoHasta: '2026-10', estadoCobranza: 'MOROSO' }, 'TIENE_ADEUDO'],
    ['nunca pagó', { pagadoHasta: null, estadoCobranza: 'SIN_PAGO' }, 'TIENE_ADEUDO'],
  ] as const)('%s → %s', (_, x, r) => expect(razonNoSuspende(x, H, false)).toBe(r))

  it('con una solicitud pendiente manda "PENDIENTE", deba o no', () => {
    expect(razonNoSuspende({ pagadoHasta: '2027-04', estadoCobranza: 'OK' }, H, true)).toBe('PENDIENTE')
    expect(razonNoSuspende({ pagadoHasta: '2026-09', estadoCobranza: 'SUSPENDER' }, H, true)).toBe('PENDIENTE')
  })
})

describe('mesesNoUsados: (H, P], el periodo en curso cuenta como usado', () => {
  it('pagado hasta abr 2027 → ene–abr 2027 (4)', () => expect(mesesNoUsados('2027-04', H)).toEqual({ desde: '2027-01', hasta: '2027-04', n: 4 }))
  it('pagado hasta el periodo en curso o antes, o sin pagos → ninguno', () => {
    expect(mesesNoUsados(H, H)).toBeNull()
    expect(mesesNoUsados('2026-11', H)).toBeNull()
    expect(mesesNoUsados(null, H)).toBeNull()
  })
  it('rango sin conteo, con o sin cambio de año', () => {
    expect(rangoSinConteo('2027-01', '2027-04')).toBe('ene–abr 2027')
    expect(rangoSinConteo('2026-11', '2027-01')).toBe('nov 2026–ene 2027')
    expect(rangoSinConteo('2027-01', '2027-01')).toBe('ene 2027')
  })
})

describe('textos de los diálogos (UX-4)', () => {
  it('Solicitar un TAG pagado por adelantado: nota con los meses no usados', () => {
    const t = textoSolicitar({ tipo: 'tag', numero: '0005 1290' }, '2027-04', H)
    expect(t.titulo).toBe('Solicitar la suspensión del TAG 0005 1290')
    expect(t.parrafo).toBe('La revisa un supervisor o un administrador en Solicitudes. Si la aprueba, el TAG se suspende ese mismo día, desde el periodo en curso (dic 2026), y deja de generar cobro.')
    expect(t.nota).toEqual({ fuerte: 'Está pagado hasta abr 2027.', resto: 'Quien aprueba decide si se le reembolsan los meses no usados (ene–abr 2027). Si no hay reembolso, esos meses se pierden.' })
  })
  it('Solicitar una casa sin adelanto', () => {
    const t = textoSolicitar({ tipo: 'casa', clave: 'SM-12', tags: 2 }, H, H)
    expect(t.titulo).toBe('Solicitar la suspensión de la casa SM-12')
    expect(t.parrafo).toMatch(/la casa se suspende ese mismo día, desde el periodo en curso \(dic 2026\), y sus 2 TAGs salen de la siguiente carga al panel\.$/)
    expect(t.nota.fuerte).toBe('Mientras esté suspendido no genera cobro.')
  })
  it('Reanudar: borrón y cuenta nueva y se cobra el periodo en curso', () => {
    const t = textoReanudar({ tipo: 'tag', numero: '0003 1102' }, '2026-10', H)
    expect(t.titulo).toBe('Reanudar el TAG 0003 1102')
    expect(`${t.desde}borrón y cuenta nueva${t.resto}`).toBe('Está suspendido desde oct 2026. Al reanudar es borrón y cuenta nueva: no debe los meses suspendidos ni lo que pagó antes cuenta a su favor.')
    expect(t.nota.fuerte).toBe('Se le cobra dic 2026, el periodo en curso, al reanudar.')
    expect(textoReanudar({ tipo: 'casa', clave: 'SM-12', tags: 2 }, '2026-12', H).desde).toBe('Está suspendida desde dic 2026. Al reanudar es ')
  })
})

// T-0 019 (diseño 019-devoluciones, frames 01 a 03): el sugerido partido en caja y a la tarjeta.
const renglon = (ticketId: string, folio: number | null, metodo: MetodoDePago, hasta: string, subtotalCentavos: number, retenido: RenglonSugerido['motivoRetenido'] = null): RenglonSugerido =>
  ({ ticketId, folio, metodo, hasta, subtotalCentavos, retenido: retenido !== null, motivoRetenido: retenido })
const partido = (desglose: RenglonSugerido[]): SugeridoPartido => {
  const caja = desglose.filter((d) => d.metodo !== 'en_linea').reduce((t, d) => t + d.subtotalCentavos, 0)
  const enLinea = desglose.filter((d) => d.metodo === 'en_linea' && !d.retenido).reduce((t, d) => t + d.subtotalCentavos, 0)
  return { centavos: caja + enLinea, cajaCentavos: caja, enLineaCentavos: enLinea, desglose }
}
/** Frame 01: 1301 en efectivo (ene), 1342 en línea (feb–mar) y 1351 en línea (abr). */
const A = partido([renglon('t1301', 1301, 'efectivo', '2027-01', 30000), renglon('t1342', 1342, 'en_linea', '2027-03', 60000), renglon('t1351', 1351, 'en_linea', '2027-04', 30000)])
/** Frame 02: 1290 por transferencia (ene–mar) y 1360 en línea retenido por contracargo (abr). */
const B = partido([renglon('t1290', 1290, 'transferencia', '2027-03', 90000), renglon('t1360', 1360, 'en_linea', '2027-04', 30000, 'contracargo')])
const texto = (t: Trozo[] | null) => t?.map((x) => (typeof x === 'string' ? x : `<b>${x.fuerte}</b>`)).join('') ?? null

describe('método por omisión según cómo se pagó en la caja (corrección 1)', () => {
  const m = (...metodos: MetodoDePago[]) => metodoPorOmision(metodos.map((metodo) => ({ metodo })))
  it.each([
    [['efectivo'], 'efectivo'],
    [['efectivo', 'efectivo', 'en_linea'], 'efectivo'],
    [['transferencia'], 'transferencia'],
    [['tarjeta'], 'transferencia'],
    [['tarjeta', 'transferencia', 'en_linea'], 'transferencia'],
    [['efectivo', 'transferencia'], null],
    [['efectivo', 'tarjeta'], null],
    [['en_linea', 'en_linea'], null],
    [[], null],
  ] as [MetodoDePago[], string | null][])('%j → %s', (metodos, r) => expect(m(...metodos)).toBe(r))
})

describe('decisión inicial', () => {
  it('Reembolsar con cada parte en su tope y el método de la caja', () => {
    expect(decisionInicial(A)).toEqual({ reembolsar: true, caja: 30000, metodo: 'efectivo', enLinea: 90000 })
    expect(decisionInicial(B)).toEqual({ reembolsar: true, caja: 90000, metodo: 'transferencia', enLinea: 0 })
  })
  it('sin parte en caja no hay método; con mezcla, ninguno', () => {
    expect(decisionInicial(partido([renglon('a', 1, 'en_linea', '2027-02', 10000)])).metodo).toBeNull()
    expect(decisionInicial(partido([renglon('a', 1, 'efectivo', '2027-01', 10000), renglon('b', 2, 'tarjeta', '2027-02', 10000)]))).toEqual({ reembolsar: true, caja: 20000, metodo: null, enLinea: 0 })
  })
  it('sin parte en caja no hay método, aunque el desglose traiga un renglón de caja en $0.00', () => {
    expect(decisionInicial({ ...partido([renglon('a', 1, 'efectivo', '2027-01', 0), renglon('b', 2, 'en_linea', '2027-02', 10000)]) }).metodo).toBeNull()
  })
  it('sugerido 0 o sin sugerido: Sin reembolso', () => {
    expect(decisionInicial(partido([])).reembolsar).toBe(false)
    expect(decisionInicial(null)).toEqual({ reembolsar: false, caja: 0, metodo: null, enLinea: 0 })
  })
})

describe('cada parte, de $0.00 a su tope', () => {
  it('errorDeParte: 0 y el tope valen; uno más o vacío no', () => {
    expect(errorDeParte(0, 30000)).toBeNull()
    expect(errorDeParte(30000, 30000)).toBeNull()
    expect(errorDeParte(30001, 30000)).toBe('No puede pasar de $300.00.')
    expect(errorDeParte(null, 30000)).toBe('Escribe el monto; $0.00 si no se devuelve nada aquí.')
    expect(errorDeParte(-1, 30000)).toBe('Escribe el monto; $0.00 si no se devuelve nada aquí.')
  })
  it('erroresDeDecision: cada parte contra su tope, no contra el total', () => {
    const d = decisionInicial(A)
    expect(erroresDeDecision(d, A)).toEqual({ caja: null, metodo: null, enLinea: null })
    expect(erroresDeDecision({ ...d, caja: 30001 }, A).caja).toBe('No puede pasar de $300.00.')
    expect(erroresDeDecision({ ...d, enLinea: 90001 }, A).enLinea).toBe('No puede pasar de $900.00.')
    expect(erroresDeDecision({ ...d, enLinea: null }, A).enLinea).toMatch(/^Escribe el monto/)
    expect(hayErrores(erroresDeDecision({ ...d, enLinea: 90001 }, A))).toBe(true)
    expect(hayErrores(erroresDeDecision(d, A))).toBe(false)
  })
  it('un monto en caja mayor que 0 exige método; en 0, no', () => {
    const d = { reembolsar: true, caja: 30000, metodo: null, enLinea: 90000 }
    expect(erroresDeDecision(d, A).metodo).toBe('Elige cómo se devuelve: efectivo o transferencia.')
    expect(erroresDeDecision({ ...d, caja: 0 }, A).metodo).toBeNull()
    expect(hayErrores(erroresDeDecision(d, A))).toBe(true)
  })
  it('una parte sin sugerido no se valida; «Sin reembolso» nunca tiene errores', () => {
    expect(erroresDeDecision({ reembolsar: true, caja: 90000, metodo: 'efectivo', enLinea: null }, B)).toEqual({ caja: null, metodo: null, enLinea: null })
    expect(erroresDeDecision({ reembolsar: false, caja: 999999, metodo: null, enLinea: 999999 }, A)).toEqual({ caja: null, metodo: null, enLinea: null })
  })
})

describe('reparto de montos y cuerpo de aprobar', () => {
  it('montos: «Sin reembolso» manda las dos partes en 0; una parte sin sugerido va en 0', () => {
    expect(montosDeDecision({ reembolsar: true, caja: 20000, metodo: 'efectivo', enLinea: 50000 }, A)).toEqual({ caja: 20000, enLinea: 50000, total: 70000 })
    expect(montosDeDecision({ reembolsar: false, caja: 20000, metodo: 'efectivo', enLinea: 50000 }, A)).toEqual({ caja: 0, enLinea: 0, total: 0 })
    expect(montosDeDecision({ reembolsar: true, caja: 90000, metodo: 'transferencia', enLinea: 30000 }, B)).toEqual({ caja: 90000, enLinea: 0, total: 90000 })
    expect(montosDeDecision({ reembolsar: true, caja: null, metodo: 'efectivo', enLinea: null }, A)).toEqual({ caja: 0, enLinea: 0, total: 0 })
    // M16: sin parte en caja (todo se pagó en línea), un monto en caja que haya quedado en la decisión no se manda.
    const soloEnLinea = partido([renglon('a', 1, 'en_linea', '2027-02', 30000)])
    expect(montosDeDecision({ reembolsar: true, caja: 50000, metodo: 'efectivo', enLinea: 30000 }, soloEnLinea)).toEqual({ caja: 0, enLinea: 30000, total: 30000 })
  })
  it('el cuerpo: caja + método, en línea y el total que se vio', () => {
    expect(decisionDeReembolso(decisionInicial(A), A)).toEqual({ montoCentavos: 30000, metodo: 'efectivo', sugeridoCentavos: 120000, enLineaCentavos: 90000 })
    expect(decisionDeReembolso({ reembolsar: true, caja: 0, metodo: 'efectivo', enLinea: 40000 }, A)).toEqual({ montoCentavos: 0, sugeridoCentavos: 120000, enLineaCentavos: 40000 })
    expect(decisionDeReembolso({ reembolsar: false, caja: 30000, metodo: 'efectivo', enLinea: 90000 }, A)).toEqual({ montoCentavos: 0, sugeridoCentavos: 120000, enLineaCentavos: 0 })
    expect(decisionDeReembolso(decisionInicial(B), B)).toEqual({ montoCentavos: 90000, metodo: 'transferencia', sugeridoCentavos: 90000, enLineaCentavos: 0 })
    expect(decisionDeReembolso(decisionInicial(null), null)).toEqual({ montoCentavos: 0, sugeridoCentavos: 0, enLineaCentavos: 0 })
  })
  it('una suspensión siempre lleva `reembolso`; los demás tipos van vacíos', () => {
    expect(cuerpoDeAprobar('suspension', decisionInicial(A), A)).toEqual({ reembolso: { montoCentavos: 30000, metodo: 'efectivo', sugeridoCentavos: 120000, enLineaCentavos: 90000 } })
    for (const tipo of ['anulacion', 'descuento_libre', 'gasto_cancelacion', 'cierre_ajuste']) expect(cuerpoDeAprobar(tipo, decisionInicial(A), A)).toEqual({})
  })
  it('cobros que reciben: LIFO por mes, los retenidos no cuentan', () => {
    expect(cobrosQueReciben(A.desglose, 90000)).toBe(2)
    expect(cobrosQueReciben(A.desglose, 30000)).toBe(1) // solo abr 2027 (1351)
    expect(cobrosQueReciben(A.desglose, 30001)).toBe(2)
    expect(cobrosQueReciben(A.desglose, 0)).toBe(0)
    // Sin ordenar, mar ($100.00) iría primero y $300.00 alcanzaría a los dos; con LIFO, abr ($300.00) lo toma todo.
    expect(cobrosQueReciben([renglon('a', 1, 'en_linea', '2027-03', 10000), renglon('b', 2, 'en_linea', '2027-04', 30000)], 30000)).toBe(1)
    expect(cobrosQueReciben(B.desglose, 30000)).toBe(0)
  })
  it('último mes en línea (por ahí empieza al bajar el monto), sin los retenidos', () => {
    expect(ultimoMesEnLinea(A.desglose)).toBe('2027-04')
    expect(ultimoMesEnLinea([renglon('a', 1, 'en_linea', '2027-02', 1), renglon('b', 2, 'en_linea', '2027-05', 1, 'contracargo'), renglon('c', 3, 'efectivo', '2027-06', 1)])).toBe('2027-02')
    expect(ultimoMesEnLinea(B.desglose)).toBeNull()
  })
})

describe('cobro retenido (corrección 2)', () => {
  it('uno por ticket con su subtotal y su motivo; sin motivo cuenta como pago no aplicado', () => {
    const d = [renglon('k', 1360, 'en_linea', '2027-03', 30000, 'reembolsado_fuera'), renglon('k', 1360, 'en_linea', '2027-04', 30000, 'reembolsado_fuera'), renglon('j', null, 'en_linea', '2027-04', 100, null)]
    d[2] = { ...d[2]!, retenido: true }
    expect(cobrosRetenidos(d)).toEqual([{ ticketId: 'k', folio: 1360, centavos: 60000, motivo: 'reembolsado_fuera' }, { ticketId: 'j', folio: null, centavos: 100, motivo: 'pago_no_aplicado' }])
    expect(cobrosRetenidos(A.desglose)).toEqual([])
    // Solo los cobros en línea se retienen: un renglón de caja nunca entra, aunque viniera marcado.
    expect(cobrosRetenidos([{ ...renglon('c', 9, 'efectivo', '2027-01', 100), retenido: true }])).toEqual([])
  })
  it('título y motivos exactos', () => {
    expect(tituloDeRetenido({ folio: 1360, centavos: 30000 })).toBe('El cobro en línea del ticket 1360 ($300.00) está retenido')
    expect(tituloDeRetenido({ folio: null, centavos: 30000 })).toBe('El cobro en línea del ticket — ($300.00) está retenido')
    expect(MOTIVO_RETENIDO).toEqual({
      contracargo: 'Tiene un contracargo del banco',
      reembolsado_fuera: 'Openpay muestra una devolución que no hizo el sistema',
      devolucion_retenida: 'Una devolución anterior de este cobro quedó retenida',
      pago_no_aplicado: 'El pago no está aplicado',
    })
  })
})

describe('textos de «Al aprobar»', () => {
  it('ayuda del método', () => {
    expect(ayudaDeMetodo('efectivo', 'efectivo')).toBe('El efectivo sale hoy de la caja: aparece en el corte como «Reembolsos en efectivo».')
    expect(ayudaDeMetodo('transferencia', 'transferencia')).toBe('Se pagó en la caja por transferencia o con tarjeta de terminal. No sale efectivo de la caja; se registra como reembolso por transferencia.')
    expect(ayudaDeMetodo('transferencia', 'efectivo')).toBe('No sale de la caja; se registra como reembolso por transferencia.')
    expect(ayudaDeMetodo(null, null)).toBe('Elige cómo se devuelve: se pagó en la caja de varias formas.')
  })
  it('resumen gris del frame 01 y del 02', () => {
    expect(texto(resumenDeReembolso(decisionInicial(A), A))).toBe('<b>$300.00</b> sale hoy de la caja en efectivo · <b>$900.00</b> vuelve a la tarjeta (2 cobros en línea; el sistema la pide a Openpay en los siguientes minutos).')
    expect(texto(resumenDeReembolso(decisionInicial(B), B))).toBe('<b>$900.00</b> se devuelve por transferencia. A la tarjeta: <b>$0.00</b> (retenido, se resuelve fuera).')
  })
  it('resumen con una parte en 0, sin método, todo en 0 y «Sin reembolso»', () => {
    expect(texto(resumenDeReembolso({ reembolsar: true, caja: 0, metodo: 'efectivo', enLinea: 30000 }, A))).toBe('<b>$300.00</b> vuelve a la tarjeta (1 cobro en línea; el sistema la pide a Openpay en los siguientes minutos).')
    expect(texto(resumenDeReembolso({ reembolsar: true, caja: 30000, metodo: null, enLinea: 0 }, A))).toBe('<b>$300.00</b> se devuelve desde la caja.')
    expect(texto(resumenDeReembolso({ reembolsar: true, caja: 0, metodo: null, enLinea: 0 }, A))).toBe('No se devuelve nada.')
    expect(texto(resumenDeReembolso({ reembolsar: true, caja: 0, metodo: null, enLinea: 0 }, B))).toBe('A la tarjeta: <b>$0.00</b> (retenido, se resuelve fuera).')
    expect(resumenDeReembolso({ ...decisionInicial(A), reembolsar: false }, A)).toBeNull()
    // Un cobro retenido y otro que sí vuelve a la tarjeta: el resumen no dice «$0.00 (retenido…)».
    const mixto = partido([...A.desglose, renglon('t1360', 1360, 'en_linea', '2027-05', 30000, 'contracargo')])
    expect(texto(resumenDeReembolso(decisionInicial(mixto), mixto))).toBe('<b>$300.00</b> sale hoy de la caja en efectivo · <b>$900.00</b> vuelve a la tarjeta (2 cobros en línea; el sistema la pide a Openpay en los siguientes minutos).')
  })
  it('N1: con un cargo topado (ya se le devolvió algo), el resumen no promete cuántos cobros', () => {
    expect(topeExacto(A)).toBe(true)
    expect(topeExacto(B)).toBe(true)
    // 1342 ya tenía $200.00 devueltos: la API sugiere $700.00 en línea, no los $900.00 de los renglones.
    const topado = { ...A, enLineaCentavos: 70000, centavos: 100000 }
    expect(topeExacto(topado)).toBe(false)
    expect(texto(resumenDeReembolso(decisionInicial(topado), topado))).toBe('<b>$300.00</b> sale hoy de la caja en efectivo · <b>$700.00</b> vuelve a la tarjeta (de los cobros en línea; el sistema la pide a Openpay en los siguientes minutos).')
  })
  it('el botón dice el total', () => {
    expect(textoDeAprobar(120000)).toBe('Aprobar y reembolsar $1,200.00')
    expect(textoDeAprobar(0)).toBe('Aprobar sin reembolso')
  })
  it('avisos al resolver', () => {
    expect(avisoDeResolucion({ aprobada: true, montoCentavos: 120000, metodo: 'efectivo' })).toBe('Suspensión aprobada · reembolso $1,200.00 en efectivo.')
    expect(avisoDeResolucion({ aprobada: true, montoCentavos: 30000, metodo: 'efectivo', enLineaCentavos: 90000 })).toBe('Suspensión aprobada · reembolso $300.00 en efectivo y $900.00 a la tarjeta.')
    expect(avisoDeResolucion({ aprobada: true, montoCentavos: 0, metodo: 'efectivo', enLineaCentavos: 90000 })).toBe('Suspensión aprobada · $900.00 a la tarjeta por Openpay.')
    expect(avisoDeResolucion({ aprobada: true, montoCentavos: 0 })).toBe('Suspensión aprobada sin reembolso.')
    expect(avisoDeResolucion({ aprobada: true, montoCentavos: 5000, metodo: null })).toBe('Suspensión aprobada sin reembolso.')
    expect(avisoDeResolucion({ aprobada: false, montoCentavos: 0 })).toBe('Solicitud rechazada.')
  })
})

describe('sublínea de "Reembolsos en efectivo" (UX-7)', () => {
  it('uno lleva su concepto; varios, solo el conteo', () => {
    expect(textoDeReembolsosDelDia([])).toBe('Sin reembolsos')
    expect(textoDeReembolsosDelDia(['Suspensión del TAG 0005 1290'])).toBe('1 reembolso · suspensión del TAG 0005 1290')
    expect(textoDeReembolsosDelDia(['a', 'b'])).toBe('2 reembolsos')
  })
})

describe('textoDeAprobacion (Reembolsos del día)', () => {
  it('con uno, dos o tres folios, o sin folios', () => {
    expect(textoDeAprobacion('Luis Medina', [1290])).toBe('Aprobó Luis Medina · ticket 1290')
    expect(textoDeAprobacion('Luis Medina', [1301, 1342])).toBe('Aprobó Luis Medina · tickets 1301 y 1342')
    expect(textoDeAprobacion('Luis Medina', [1, 2, 3])).toBe('Aprobó Luis Medina · tickets 1, 2 y 3')
    expect(textoDeAprobacion('Luis Medina', [])).toBe('Aprobó Luis Medina')
  })
})

// Spec 027: la suspensión automática (sin pagos registrados).
describe('textoNacenSuspendidos (vista previa, `tagsNacenSuspendidos`)', () => {
  it.each([
    [[], null],
    [undefined, null],
    [null, null],
    [['10000005'], 'El TAG 10000005 queda suspendido hasta que se le cobre el mes en curso.'],
    [[''], 'El TAG nuevo queda suspendido hasta que se le cobre el mes en curso.'],
    [['10000005', '10000006'], 'Los TAGs 10000005 y 10000006 quedan suspendidos hasta que se les cobre el mes en curso.'],
    [['10000005', '10000006', '10000007'], 'Los TAGs 10000005, 10000006 y 10000007 quedan suspendidos hasta que se les cobre el mes en curso.'],
    [['10000005', ''], 'Los 2 TAGs nuevos quedan suspendidos hasta que se les cobre el mes en curso.'],
  ])('%j → %s', (numeros, texto) => expect(textoNacenSuspendidos(numeros)).toBe(texto))

  it('nunca dice el literal prohibido por VERIFICAR_ESTADOS', () => {
    for (const n of [['1'], [''], ['1', '2']]) expect(textoNacenSuspendidos(n)).not.toMatch(/Nace suspendido/)
  })
})

describe('textoDeReactivacion (422 con `detalles.automatica`, P1)', () => {
  const numeroDe = (id: string) => ({ tm1: '10000001' } as Record<string, string>)[id]
  it('TAG (no llega a H o se lo salta): el cobro debe incluir el mes en curso', () => {
    expect(textoDeReactivacion({ codigo: 'TAG_SUSPENDIDO', detalles: { tagId: 'tm1', automatica: true, periodo: H } }, numeroDe))
      .toBe('El TAG 10000001 sigue suspendido por no tener pagos. Para reactivarlo, el cobro debe incluir dic 2026.')
  })
  it('casa: la cuota debe incluir el mes en curso', () => {
    expect(textoDeReactivacion({ codigo: 'CASA_SUSPENDIDA', detalles: { unidadId: 'u1', automatica: true, periodo: H } }, numeroDe))
      .toBe('La casa sigue suspendida por no tener pagos. Para reactivarla, la cuota debe incluir dic 2026.')
  })
  it('sin el número del TAG, igual se entiende', () => {
    expect(textoDeReactivacion({ codigo: 'TAG_SUSPENDIDO', detalles: { tagId: 'otro', automatica: true, periodo: H } }, numeroDe))
      .toBe('El TAG sigue suspendido por no tener pagos. Para reactivarlo, el cobro debe incluir dic 2026.')
  })
  it.each([
    // Reponer un TAG automático (09de170): `automatica` sin `periodo`; su mensaje de la API ya dice «cóbralo primero».
    [{ codigo: 'TAG_SUSPENDIDO', detalles: { tagId: 'tm1', automatica: true } }],
    [{ codigo: 'TAG_SUSPENDIDO', detalles: { tagId: 'tm1' } }],
    [{ codigo: 'CASA_SUSPENDIDA' }],
    [{ codigo: 'TOTAL_CAMBIO', detalles: { automatica: true } }],
  ])('la suspensión manual y los demás errores salen con el mensaje de la API: %j', (e) => expect(textoDeReactivacion(e, numeroDe)).toBeNull())
})
