import { describe, expect, it } from 'vitest'
import { faltaVehiculoNuevo, tagsConVehiculos, VEHICULO_NUEVO } from './datos'

const tag = (numero: string, vehiculo = '', marcaModelo = '', placas = '') => ({ numero, vehiculo, marcaModelo, placas })

describe('tagsConVehiculos', () => {
  it('cada vehículo nuevo va a `vehiculos` y su TAG lo apunta con vehiculoIndice; uno del titular va por vehiculoId', () => {
    expect(tagsConVehiculos([
      tag('10000888', VEHICULO_NUEVO, '  Sentra azul ', ''),
      tag('10000889', 'vm1'),
      tag('10000890'),
      tag('10000891', VEHICULO_NUEVO, '', ' NUE-001 '),
    ])).toEqual({
      vehiculos: [{ marcaModelo: 'Sentra azul' }, { placas: 'NUE-001' }],
      tags: [{ numero: '10000888', vehiculoIndice: 0 }, { numero: '10000889', vehiculoId: 'vm1' }, { numero: '10000890' }, { numero: '10000891', vehiculoIndice: 1 }],
    })
  })

  it('un vehículo nuevo sin marca ni placas no viaja y su TAG queda sin vehículo', () => {
    expect(tagsConVehiculos([tag('10000888', VEHICULO_NUEVO, ' ', '')])).toEqual({ vehiculos: [], tags: [{ numero: '10000888' }] })
  })
})

describe('faltaVehiculoNuevo', () => {
  it('solo cuando se eligió vehículo nuevo y no trae marca ni placas', () => {
    expect(faltaVehiculoNuevo(tag('1', VEHICULO_NUEVO, ' ', ' '))).toBe(true)
    expect(faltaVehiculoNuevo(tag('1', VEHICULO_NUEVO, '', 'X'))).toBe(false)
    expect(faltaVehiculoNuevo(tag('1', ''))).toBe(false)
  })
})
