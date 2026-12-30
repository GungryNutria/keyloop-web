import { describe, expect, it } from 'vitest'
import { piezasDe } from '../corte/denominaciones'
import { avisoDeCambio, cuerpoDeCaja, esMiConteo, lineasDeLaCuenta, type CajaInicial } from './cajaInicial'

const HOY = '2026-12-29'
const visto = { version: 0, fecha: HOY, netoCentavos: 36000 }
const caja = (x: Partial<CajaInicial> = {}): CajaInicial => ({ estado: 'sinConfigurar', fecha: HOY, montoCentavos: null, desglose: null, saldoInicialCentavos: null, netoCentavos: 36000, version: 0, guardadoPor: null, guardadoEn: null, ...x })
const DESGLOSE = [{ denominacionCentavos: 50000 as const, cantidad: 2 }]
const enviado = cuerpoDeCaja(piezasDe(DESGLOSE), visto)
const guardada = caja({ estado: 'configurada', version: 1, montoCentavos: 100000, desglose: DESGLOSE, saldoInicialCentavos: 64000, guardadoPor: { id: 'u4', nombre: 'admin.demo' } })

describe('Configuración › Caja (SCRUM-82)', () => {
  it('manda lo contado con lo que se vio al empezar', () => {
    expect(enviado).toEqual({ desglose: DESGLOSE, totalCentavos: 100000, versionVista: 0, fechaVista: HOY, netoVistoCentavos: 36000 })
  })
  it('sin movimientos no hay cuenta que mostrar', () => { expect(lineasDeLaCuenta(300000, 0, HOY, HOY)).toBeNull() })
  it('entró, salió y otro día', () => {
    expect(lineasDeLaCuenta(300000, 36000, HOY, HOY)).toMatchObject({ op: '−', movido: 'Hoy ya entró', montoCentavos: 36000, empezo: 'La caja empezó hoy con', explicacion: null })
    expect(lineasDeLaCuenta(300000, -5000, HOY, HOY)).toMatchObject({ op: '+', movido: 'Hoy ya salió', montoCentavos: 5000 })
    expect(lineasDeLaCuenta(300000, 36000, '2026-12-27', HOY)).toMatchObject({ movido: 'Desde el 27 dic 2026 ya entró', empezo: 'La caja empezó el 27 dic 2026 con' })
  })
  it('negativo: lo explica, y en pasado cuando ya se guardó', () => {
    expect(lineasDeLaCuenta(50000, 80000, HOY, HOY)?.explicacion).toBe('No es un error: sale con signo menos porque hoy entró más dinero del que hay ahora. Puedes guardar. La caja queda con lo que contaste: $500.00.')
    expect(lineasDeLaCuenta(50000, 80000, HOY, HOY, true)?.explicacion).toBe('No es un error: sale con signo menos porque hoy entró más dinero del que había al contar. La caja quedó con lo que se contó: $500.00.')
  })
  it('qué cambió mientras contaba', () => {
    expect(avisoDeCambio(visto, caja(), 'u4', HOY)).toBeNull()
    expect(avisoDeCambio(visto, caja({ netoCentavos: 45000 }), 'u4', HOY)?.detalle).toContain('Hoy ya habían entrado $360.00; ahora son $450.00.')
    expect(avisoDeCambio(visto, caja({ netoCentavos: -1000 }), 'u4', HOY)?.detalle).toContain('Hoy ya habían entrado $360.00; ahora han salido $10.00.')
    expect(avisoDeCambio(visto, caja({ netoCentavos: 45000 }), 'u4', '2026-12-30')?.detalle).toContain('Desde el 29 dic 2026 ya habían entrado')
    expect(avisoDeCambio(visto, caja({ fecha: '2026-12-30', netoCentavos: 0 }), 'u4', HOY)?.titulo).toContain('cambió el día')
    expect(avisoDeCambio(visto, guardada, 'u9', HOY)?.titulo).toBe('No se guardó: otro administrador guardó un conteo mientras contabas.')
    expect(avisoDeCambio(visto, guardada, 'u4', HOY)?.titulo).toContain('un conteo tuyo')
  })
  it('se perdió la respuesta: es el mío solo con la versión siguiente, la misma persona y las mismas piezas', () => {
    expect(esMiConteo(guardada, enviado, 'u4')).toBe(true)
    expect(esMiConteo(guardada, enviado, 'u9')).toBe(false)
    expect(esMiConteo({ ...guardada, version: 2 }, enviado, 'u4')).toBe(false)
    expect(esMiConteo({ ...guardada, desglose: [] }, enviado, 'u4')).toBe(false)
  })
})
