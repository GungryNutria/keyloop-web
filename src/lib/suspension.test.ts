import { describe, expect, it } from 'vitest'
import {
  avisoDeResolucion, cuerpoDeAprobar, decisionDeReembolso, errorDeMonto, mesesNoUsados, razonNoSuspende, rangoSinConteo, textoDeAprobacion, textoDeReembolsosDelDia, textoReanudar, textoSolicitar,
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

describe('reembolso al aprobar (UX-6)', () => {
  it('monto: mayor que 0 y hasta el sugerido', () => {
    expect(errorDeMonto(120000, 120000)).toBeNull()
    expect(errorDeMonto(50000, 120000)).toBeNull()
    expect(errorDeMonto(120001, 120000)).toBe('No puede pasar de $1,200.00.')
    expect(errorDeMonto(0, 120000)).toBe('Escribe un monto mayor que $0.00.')
    expect(errorDeMonto(null, 120000)).toBe('Escribe un monto mayor que $0.00.')
  })
  it('aprobar siempre manda la decisión: monto 0 = sin reembolso, con el sugerido que se vio', () => {
    expect(decisionDeReembolso({ reembolsar: true, monto: 90000, metodo: 'transferencia', sugerido: 120000 })).toEqual({ montoCentavos: 90000, metodo: 'transferencia', sugeridoCentavos: 120000 })
    expect(decisionDeReembolso({ reembolsar: false, monto: 90000, metodo: 'efectivo', sugerido: 120000 })).toEqual({ montoCentavos: 0, sugeridoCentavos: 120000 })
    expect(decisionDeReembolso({ reembolsar: false, monto: null, metodo: 'efectivo', sugerido: 0 })).toEqual({ montoCentavos: 0, sugeridoCentavos: 0 })
  })
  it('avisos', () => {
    expect(avisoDeResolucion({ aprobada: true, montoCentavos: 120000, metodo: 'efectivo' })).toBe('Suspensión aprobada · reembolso $1,200.00 en efectivo.')
    expect(avisoDeResolucion({ aprobada: true, montoCentavos: 0 })).toBe('Suspensión aprobada sin reembolso.')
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

describe('cuerpo de aprobar (review W2)', () => {
  const d = { metodo: 'efectivo' as const, sugerido: 27000 }
  it('una suspensión siempre lleva `reembolso`, también sin reembolso (monto 0)', () => {
    expect(cuerpoDeAprobar('suspension', { ...d, reembolsar: true, monto: 18000 })).toEqual({ reembolso: { montoCentavos: 18000, metodo: 'efectivo', sugeridoCentavos: 27000 } })
    expect(cuerpoDeAprobar('suspension', { ...d, reembolsar: false, monto: 18000 })).toEqual({ reembolso: { montoCentavos: 0, sugeridoCentavos: 27000 } })
    expect(cuerpoDeAprobar('suspension', { ...d, reembolsar: true, monto: null })).toEqual({ reembolso: { montoCentavos: 0, sugeridoCentavos: 27000 } })
    expect(cuerpoDeAprobar('suspension', { metodo: 'efectivo', sugerido: 0, reembolsar: false, monto: null })).toEqual({ reembolso: { montoCentavos: 0, sugeridoCentavos: 0 } })
  })
  it('los demás tipos van vacíos', () => {
    for (const tipo of ['anulacion', 'descuento_libre', 'gasto_cancelacion', 'cierre_ajuste']) expect(cuerpoDeAprobar(tipo, { ...d, reembolsar: true, monto: 100 })).toEqual({})
  })
})
