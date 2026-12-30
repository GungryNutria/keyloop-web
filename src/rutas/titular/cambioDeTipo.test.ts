import { describe, expect, it } from 'vitest'
import { cobraComo, efectosDelCambio, pideTelefono } from './cambioDeTipo'
import type { Ficha, TagVista } from './datos'

const tag = (pagadoHasta: string | null, cambios: Partial<TagVista> = {}) => ({
  id: 't', numero: '10000001', pagadoHasta, estadoCobranza: 'OK', mesesAtraso: 0, estadoAdmin: 'activo', sinCobro: false, vehiculo: null,
  motivoEstado: null, bajaEn: null, reemplazaA: null, reemplazadoPor: null, adeudoPrevio: null, ...cambios,
}) as TagVista

const ficha = (tipo: Ficha['tipo'], tags: TagVista[], cambios: Partial<Ficha> = {}) => ({ tipo, tenencia: null, telefonoProvisional: false, tags, ...cambios })
const HOY = '2026-12'

describe('efectosDelCambio (SPEC 005, "Qué cambia")', () => {
  it('cobrable → sin cobro: deja de cobrarse, adeudo anterior visible, entra en la carga y lo pagado no cambia al final', () => {
    const f = ficha('residente', [tag('2026-08'), tag('2026-11')], { tenencia: 'propietario' })
    expect(efectosDelCambio(f, 'personal_especial', 0, HOY)).toEqual([
      'Sus 2 TAGs dejan de cobrarse desde hoy.',
      'Lo que debía antes de hoy queda visible en su ficha como adeudo anterior. No se cobra mientras sea Personal especial.',
      'Sus TAGs entran en la siguiente carga al panel aunque deban meses, ahora como Personal especial.',
      'Se quita el tipo de residente (Propietario).',
      'Lo pagado y los tickets emitidos no cambian.',
    ])
  })

  it('al corriente (pagado hasta el mes pasado) no menciona adeudo anterior; singular con un TAG', () => {
    expect(efectosDelCambio(ficha('proveedor', [tag('2026-11')]), 'visita_programada', 0, HOY)).toEqual([
      'Su TAG deja de cobrarse desde hoy.',
      'Su TAG entra en la siguiente carga al panel aunque deba meses, ahora como Visita programada.',
      'Lo pagado y los tickets emitidos no cambian.',
    ])
  })

  it('visita sin pagos → residente: empieza a cobrarse y, como nunca ha pagado, sale de la carga', () => {
    expect(efectosDelCambio(ficha('visita_programada', [tag(null, { sinCobro: true })]), 'residente', 0, HOY)).toEqual([
      'Su TAG empieza a cobrarse como Residente desde este mes.',
      'Como nunca ha pagado, sale de la siguiente carga al panel hasta que pague. En la carga pasa al grupo de Residente.',
    ])
  })

  it('personal especial con adeudo previo → residente: se vuelve a cobrar solo lo previo', () => {
    const adeudo = { desde: '2026-09', hasta: '2026-11', meses: 3 }
    const f = ficha('personal_especial', [tag('2026-08', { sinCobro: true, adeudoPrevio: adeudo }), tag('2026-11', { sinCobro: true })], { telefonoProvisional: true })
    expect(efectosDelCambio(f, 'residente', 0, HOY)).toEqual([
      'Sus 2 TAGs se vuelven a cobrar como Residente desde este mes.',
      'Se cobra solo lo que debía antes de ser Personal especial: el adeudo anterior de cada TAG. Los meses como Personal especial no se cobran.',
      'Con atraso, sus TAGs salen de la siguiente carga al panel hasta que pague. En la carga pasan al grupo de Residente.',
    ])
  })

  it('cobra antes y después; ni antes ni después; sin TAGs; los cancelados no cuentan', () => {
    expect(efectosDelCambio(ficha('residente', [tag('2026-12'), tag('2026-12')], { tenencia: 'inquilino' }), 'proveedor', 0, HOY)).toEqual([
      'Sus 2 TAGs se siguen cobrando, ahora como Proveedor. Lo pagado no cambia.',
      'En la carga al panel pasan al grupo de Proveedor.',
      'Se quita el tipo de residente (Inquilino).',
    ])
    expect(efectosDelCambio(ficha('visita_programada', [tag(null, { sinCobro: true })], { telefonoProvisional: true }), 'personal_especial', 0, HOY)).toEqual([
      'Su TAG sigue sin cobro.',
      'En la carga al panel pasa al grupo de Personal especial.',
      'Se quita el teléfono provisional.',
    ])
    expect(efectosDelCambio(ficha('residente', [tag('2026-01', { estadoAdmin: 'cancelado' })]), 'proveedor', 0, HOY)).toEqual(['No tiene TAGs: solo cambia su tipo.'])
  })

  it('personal especial con precio se sigue cobrando; sin tarifa, la primera línea es condicional', () => {
    expect(efectosDelCambio(ficha('residente', [tag('2026-12')]), 'personal_especial', 50000, HOY)[0]).toBe('Su TAG se sigue cobrando, ahora como Personal especial. Lo pagado no cambia.')
    expect(efectosDelCambio(ficha('residente', [tag('2026-12'), tag('2026-12')]), 'personal_especial', null, HOY)[0])
      .toBe('Si la mensualidad de Personal especial está en $0, dejan de cobrarse desde hoy; si no, se cobran a ese precio.')
  })
})

describe('hacia Escolar con el acceso de padres suspendido (spec 028)', () => {
  const linea = (f: ReturnType<typeof ficha>, suspendido = true) => efectosDelCambio(f, 'escolar', 0, HOY, undefined, suspendido)
  const NO_ENTRA = 'Mientras el acceso de padres siga suspendido, su TAG no entra en la carga al panel. Al reabrirlo, entra si está al corriente.'

  it('padre: no promete la carga, venga de un tipo que se cobra o de uno sin cobro', () => {
    const padre = { puesto: 'padre de familia' }
    expect(linea(ficha('proveedor', [tag('2026-12')], padre))).toEqual(['Su TAG se sigue cobrando, ahora como Escolar. Lo pagado no cambia.', NO_ENTRA])
    expect(linea(ficha('visita_programada', [tag(null, { sinCobro: true })], padre))).toEqual(['Su TAG empieza a cobrarse como Escolar desde este mes.', NO_ENTRA])
  })

  it('sin el dato: se trata como padre y lo dice', () => {
    expect(linea(ficha('proveedor', [tag('2026-12'), tag('2026-12')], { puesto: null }))[1])
      .toBe('Falta saber si es padre o personal: se trata como padre. Mientras el acceso de padres siga suspendido, sus TAGs no entran en la carga al panel. Al reabrirlo, entran si están al corriente.')
  })

  it('personal escolar, acceso abierto u otro destino: como siempre', () => {
    const grupo = 'En la carga al panel pasa al grupo de Escolar.'
    expect(linea(ficha('proveedor', [tag('2026-12')], { puesto: 'docente' }))[1]).toBe(grupo)
    expect(linea(ficha('proveedor', [tag('2026-12')], { puesto: null }), false)[1]).toBe(grupo)
    expect(efectosDelCambio(ficha('escolar', [tag('2026-12')], { puesto: null }), 'proveedor', 0, HOY, undefined, true)[1]).toBe('En la carga al panel pasa al grupo de Proveedor.')
  })
})

describe('cobraComo y pideTelefono', () => {
  it('como sinCobroDeTipo de la API', () => {
    expect([cobraComo('residente', 0), cobraComo('visita_programada', 9000), cobraComo('personal_especial', 0), cobraComo('personal_especial', 1), cobraComo('personal_especial', null)])
      .toEqual([true, false, false, true, null])
  })
  it('el teléfono se pide solo si el destino lo exige y no hay uno real', () => {
    expect(pideTelefono({ celular: null, telefonoProvisional: false }, 'residente')).toBe(true)
    expect(pideTelefono({ celular: null, telefonoProvisional: true }, 'escolar')).toBe(true)
    expect(pideTelefono({ celular: '5555550101', telefonoProvisional: false }, 'proveedor')).toBe(false)
    expect(pideTelefono({ celular: null, telefonoProvisional: true }, 'personal_especial')).toBe(false)
  })
})

describe('efectosDelCambio en una privada por casa (spec 008, P-15)', () => {
  const casa = (pagadoHasta: string | null, estado: string) => ({ clave: 'UNO-A-102', pagadoHasta, estado })

  it('a residente, casa con la cuota por pagar (MOROSO del enum): quedan cubiertos con el pagado de la casa y sin adeudo anterior por TAG', () => {
    const f = ficha('visita_programada', [tag('2026-08', { sinCobro: true, adeudoPrevio: { desde: '2026-09', hasta: '2026-10', meses: 2 } }), tag(null, { sinCobro: true })])
    expect(efectosDelCambio(f, 'residente', 0, HOY, { destino: casa('2026-11', 'MOROSO'), actual: null })).toEqual([
      'Sus 2 TAGs quedan cubiertos por la casa UNO-A-102 y toman su pagado hasta: nov 2026.',
      'No se cobra adeudo anterior por TAG: desde hoy se paga solo la cuota de la casa.',
      'La casa tiene la cuota por pagar: sus TAGs quedan igual y siguen en la siguiente carga al panel. En la carga pasan al grupo de Residente.',
    ])
  })

  it('a residente, casa sin pagos y un solo TAG; antes de elegir la unidad, una sola línea', () => {
    const f = ficha('proveedor', [tag('2026-12')])
    expect(efectosDelCambio(f, 'residente', 0, HOY, { destino: casa(null, 'SIN_PAGO'), actual: null })).toEqual([
      'Su TAG queda cubierto por la casa UNO-A-102, que todavía no tiene pagos.',
      'Como nunca ha pagado, sale de la siguiente carga al panel hasta que se pague la cuota de la casa. En la carga pasa al grupo de Residente.',
    ])
    expect(efectosDelCambio(f, 'residente', 0, HOY, { destino: null, actual: null })).toEqual(['Al elegir la unidad verás cómo queda con la cuota de su casa.'])
    expect(efectosDelCambio(f, 'residente', 0, HOY, { destino: casa('2026-12', 'OK'), actual: null })[1])
      .toBe('La casa está al corriente: su TAG entra en la siguiente carga al panel. En la carga pasa al grupo de Residente.')
  })

  it('a residente, casa en SUSPENDER: "en Moroso" con o sin suspension (spec 017, UX-W2-6; decisión del Chief del 2026-12-18)', () => {
    const f = ficha('proveedor', [tag('2026-12')])
    const linea = (suspension?: 'SUSPENDIDO' | 'MOROSO' | null) =>
      efectosDelCambio(f, 'residente', 0, HOY, { destino: { ...casa('2026-08', 'SUSPENDER'), suspension }, actual: null })[1]
    const cola = ': su TAG sale de la siguiente carga al panel hasta que se pague la cuota de la casa. En la carga pasa al grupo de Residente.'
    for (const s of ['SUSPENDIDO', 'MOROSO', null, undefined] as const) expect(linea(s)).toBe(`La casa está en Moroso${cola}`)
  })

  it('residente → proveedor: deja la casa con su pagado y paga por TAG; la casa sigue con los demás', () => {
    const f = ficha('residente', [tag('2026-11'), tag('2026-11')], { tenencia: 'propietario' })
    expect(efectosDelCambio(f, 'proveedor', 0, HOY, { destino: null, actual: { ...casa('2026-11', 'MOROSO'), otrosResidentes: true } })).toEqual([
      'Sus 2 TAGs dejan de estar cubiertos por la casa UNO-A-102 y conservan su pagado hasta: nov 2026.',
      'Desde este mes cada TAG se cobra como Proveedor, con su propia mensualidad.',
      'La cuota de la casa sigue cubriendo a los demás residentes de UNO-A-102.',
      'En la carga al panel pasan al grupo de Proveedor.',
      'Se quita el tipo de residente (Propietario).',
    ])
  })

  it('residente → visita (sin cobro): deja la casa y siguen las líneas de siempre', () => {
    const f = ficha('residente', [tag('2026-11')])
    expect(efectosDelCambio(f, 'visita_programada', 0, HOY, { destino: null, actual: { ...casa('2026-11', 'OK'), otrosResidentes: false } })).toEqual([
      'Su TAG deja de estar cubierto por la casa UNO-A-102 y conserva su pagado hasta: nov 2026.',
      'Su TAG deja de cobrarse desde hoy.',
      'Su TAG entra en la siguiente carga al panel aunque deba meses, ahora como Visita programada.',
      'Lo pagado y los tickets emitidos no cambian.',
    ])
  })
})

describe('SCRUM-84: el residente que usa el portal lo pierde al cambiar de tipo', () => {
  const PIERDE = 'Pierde su acceso al portal. Si vuelve a ser residente, es posible que tenga que crear su contraseña otra vez.'
  const ACTIVADO = { portal: { activadoEn: '2026-12-04T01:21:00.000Z' } }
  it('con TAGs, se suma a lo que ya cambia', () => {
    const lineas = efectosDelCambio(ficha('residente', [tag('2026-11')], ACTIVADO), 'proveedor', 0, HOY)
    expect(lineas).toContain(PIERDE)
    expect(lineas.filter((l) => l !== PIERDE)).toEqual(efectosDelCambio(ficha('residente', [tag('2026-11')]), 'proveedor', 0, HOY))
  })
  it('sin TAGs, no dice que solo cambia su tipo', () => {
    expect(efectosDelCambio(ficha('residente', [], ACTIVADO), 'proveedor', 0, HOY)).toEqual(['No tiene TAGs: nada cambia en el cobro ni en la carga al panel.', PIERDE])
  })
  it('sin el portal activado, no lo dice', () => {
    for (const portal of [undefined, { activadoEn: null }]) expect(efectosDelCambio(ficha('residente', [], { portal }), 'proveedor', 0, HOY)).toEqual(['No tiene TAGs: solo cambia su tipo.'])
  })
})
