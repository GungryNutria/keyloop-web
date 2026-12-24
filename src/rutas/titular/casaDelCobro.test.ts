import { describe, expect, it } from 'vitest'
import type { components } from '../../api/tipos'
import { casaDePropuesta, casaDeUnidad } from './casaDelCobro'

type UnidadFicha = components['schemas']['UnidadFichaDto']
type Casa = components['schemas']['CasaVistaDto']

const HOY = '2026-12'
const unidad = (casa: Partial<Casa> | null): UnidadFicha => ({
  id: 'u1', clave: 'UNO-A-101', calle: 'Uno', edificio: 'A', interior: '101',
  titulares: [{
    id: 'maria', nombre: 'María Ejemplo', tipo: 'propietario', estado: 'activo',
    tags: [
      { id: 'tm1', numero: '10000001', vehiculo: 'Versa gris', cubiertoPorCasa: true },
      { id: 'tm2', numero: '10000002', vehiculo: 'Aveo', cubiertoPorCasa: false },
    ],
  }],
  casa: casa === null ? undefined : { unidadId: 'u1', clave: 'UNO-A-101', pagadoHasta: '2026-11', estadoCobranza: 'OK', suspension: null, mesesAtraso: 0, ...casa },
} as unknown as UnidadFicha)

// Spec 008, review F-3: la casa del alta de un residente nuevo sale de su unidad, en los 5 estados de cobranza.
describe('casaDeUnidad', () => {
  it('sin casa (privada por TAG) no hay cuota', () => {
    expect(casaDeUnidad(unidad(null), HOY, 60000)).toBeUndefined()
  })

  it('OK: no propone meses; empieza el mes siguiente a lo pagado', () => {
    const c = casaDeUnidad(unidad({ pagadoHasta: '2026-12', estadoCobranza: 'OK' }), HOY, 60000)
    expect(c).toMatchObject({ estadoActual: 'OK', desdeMes: '2027-01', meses: 0, precioUnitarioCentavos: 60000 })
  })

  it('AVISAR: tampoco propone meses (no debe)', () => {
    expect(casaDeUnidad(unidad({ pagadoHasta: '2026-11', estadoCobranza: 'AVISAR', mesesAtraso: 1 }), HOY, 60000)).toMatchObject({ desdeMes: '2026-12', meses: 0 })
  })

  it('MOROSO: propone los meses de atraso', () => {
    expect(casaDeUnidad(unidad({ pagadoHasta: '2026-10', estadoCobranza: 'MOROSO', mesesAtraso: 2 }), HOY, 60000)).toMatchObject({ desdeMes: '2026-11', meses: 2 })
  })

  it('SUSPENDER: propone los meses de atraso', () => {
    expect(casaDeUnidad(unidad({ pagadoHasta: '2026-08', estadoCobranza: 'SUSPENDER', suspension: 'MOROSO', mesesAtraso: 4 }), HOY, 60000))
      .toMatchObject({ desdeMes: '2026-09', meses: 4, estadoActual: 'SUSPENDER', suspensionActual: 'MOROSO' })
  })

  it('SIN_PAGO: al menos 1 mes (P-6), desde el mes en curso', () => {
    expect(casaDeUnidad(unidad({ pagadoHasta: null, estadoCobranza: 'SIN_PAGO', mesesAtraso: 0 }), HOY, 60000)).toMatchObject({ pagadoHasta: null, desdeMes: HOY, meses: 1 })
  })

  it('solo lista los TAGs cubiertos por la casa', () => {
    expect(casaDeUnidad(unidad({}), HOY, 60000)?.tagsCubiertos).toEqual([
      { tagId: 'tm1', numero: '10000001', titularId: 'maria', titular: 'María Ejemplo', vehiculo: 'Versa gris' },
    ])
  })
})

describe('casaDePropuesta', () => {
  const cuota = { unidadId: 'u1', clave: 'UNO-A-101', pagadoHasta: '2026-12', estadoActual: 'OK' as const, suspensionActual: null, desdeMes: '2027-01', meses: 1, precioUnitarioCentavos: 60000, tagsCubiertos: [], reanuda: null }
  it('para vender o reponer un TAG, una casa al corriente no lleva cuota por omisión (D-9)', () => {
    expect(casaDePropuesta(cuota, true).meses).toBe(0)
    expect(casaDePropuesta(cuota, false).meses).toBe(1)
    expect(casaDePropuesta({ ...cuota, estadoActual: 'MOROSO', meses: 2 }, true).meses).toBe(2)
  })

  it('conserva la suspension de la casa para su etiqueta (spec 017)', () => {
    expect(casaDePropuesta({ ...cuota, estadoActual: 'SUSPENDER', suspensionActual: 'SUSPENDIDO', meses: 2 }, true).suspensionActual).toBe('SUSPENDIDO')
  })
})
