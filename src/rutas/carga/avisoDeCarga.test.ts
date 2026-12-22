import { describe, expect, it } from 'vitest'
import type { AccesoPadres } from '../../lib/accesoPadres'
import { avisoDeCarga, type EntradaDelAviso } from './avisoDeCarga'

// Spec 028 (S7, frames 05 a 07): un solo aviso a la vez. Datos ficticios.
const rosa = { id: 'a', nombre: 'Rosa Garza' }
const suspendido: AccesoPadres = { suspendido: true, cambiadoEn: '2026-12-21T15:10:00.000Z', cambiadoPor: rosa, cargaPendiente: true, afecta: null }
const base: EntradaDelAviso = {
  rol: 'supervisor', hoy: '2026-12-21', corte: '2026-12-26', zona: 'America/Monterrey', cargas: [{ generadaEn: '2026-11-28T15:12:00.000Z' }], acceso: suspendido,
}

describe('avisoDeCarga', () => {
  it('suspendido y falta la carga', () => {
    expect(avisoDeCarga(base)).toEqual({
      region: 'Acceso de padres',
      titulo: 'Acceso de padres suspendido: falta generar la carga.',
      detalle: 'Rosa Garza lo suspendió el 21 dic 2026 y la última carga es del 28 nov 2026. Los padres siguen entrando hasta que subas la nueva.',
      pideCarga: true,
    })
  })

  it('reabierto y falta la carga', () => {
    const a = avisoDeCarga({ ...base, hoy: '2027-01-07', corte: '2027-01-26', cargas: [{ generadaEn: '2026-12-28T16:05:00.000Z' }], acceso: { ...suspendido, suspendido: false, cambiadoEn: '2027-01-07T14:40:00.000Z' } })
    expect(a?.titulo).toBe('Acceso de padres reabierto: falta generar la carga.')
    expect(a?.detalle).toBe('Rosa Garza lo reabrió el 7 ene 2027 y la última carga es del 28 dic 2026. Los padres no pueden entrar hasta que subas la nueva.')
  })

  it('con el corte también pendiente gana el de padres y lo agrega', () => {
    expect(avisoDeCarga({ ...base, hoy: '2026-12-27' })?.detalle).toMatch(/hasta que subas la nueva\. También incluye el corte del 26 dic 2026\.$/)
  })

  it('suspendido y ya con carga: gana el corte si está pendiente; si no, «está suspendido» sin pedir carga', () => {
    const acceso = { ...suspendido, cargaPendiente: false }
    expect(avisoDeCarga({ ...base, hoy: '2026-12-27', acceso })).toMatchObject({ region: 'Carga del periodo', titulo: 'Ya puedes descargar la carga del periodo.' })
    expect(avisoDeCarga({ ...base, acceso })).toMatchObject({ region: 'Acceso de padres', titulo: 'El acceso de padres de familia está suspendido.', pideCarga: false })
  })

  it('`cargaPendiente` manda: sin él no hay aviso aunque el cambio sea posterior a la última carga (suspender y reabrir)', () => {
    expect(avisoDeCarga({ ...base, acceso: { ...suspendido, suspendido: false, cargaPendiente: false } })).toBeNull()
  })

  it('el cajero nunca ve que falta la carga', () => {
    expect(avisoDeCarga({ ...base, rol: 'cajero', cargas: undefined })?.titulo).toBe('El acceso de padres de familia está suspendido.')
    expect(avisoDeCarga({ ...base, rol: 'cajero', cargas: undefined, acceso: { ...suspendido, suspendido: false } })).toBeNull()
  })

  it('sin cargas, sin autor o con GET /cargas caído: se avisa con lo que haya', () => {
    expect(avisoDeCarga({ ...base, cargas: [] })?.detalle).toBe('Rosa Garza lo suspendió el 21 dic 2026 y todavía no hay cargas. Los padres siguen entrando hasta que generes la primera y la subas al panel.')
    expect(avisoDeCarga({ ...base, cargas: undefined, acceso: { ...suspendido, cambiadoPor: null } })?.detalle).toBe('Se suspendió el 21 dic 2026. Los padres siguen entrando hasta que subas la nueva.')
  })

  it('sin el dato del acceso queda el aviso del corte', () => {
    expect(avisoDeCarga({ ...base, hoy: '2026-12-27', acceso: undefined })?.titulo).toBe('Ya puedes descargar la carga del periodo.')
    expect(avisoDeCarga({ ...base, acceso: undefined })).toBeNull()
  })
})
