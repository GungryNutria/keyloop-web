import { describe, expect, it } from 'vitest'
import { ayudaPlazo, cambiosDeAvisos, ejemploDeAvisos, HORAS, plazoDiasValido, venceDiasValido, type ValoresAvisos } from './textosAvisos'

// Spec 021 (T-5, D-2): datos ficticios de las maquetas (Demo Norte, día 15, 9 días para pagar, periodo dic 2026).

const GUARDADO: ValoresAvisos = { recordatoriosActivos: true, recordatoriosHora: 9, avisoVenceDias: 3, avisoPlazoActivo: false, avisoPlazoDias: 2 }
const CONTEXTO = { periodoEnCurso: '2026-12', diaInicioPeriodo: 15, diasParaPagar: 9 }

describe('tarjeta Avisos por WhatsApp (spec 021, D-2)', () => {
  it('horas de 6:00 a 20:00', () => {
    expect(HORAS[0]).toBe(6)
    expect(HORAS.at(-1)).toBe(20)
    expect(HORAS).toHaveLength(15)
  })

  it('sin cambios no hay nada que revisar', () => {
    expect(cambiosDeAvisos(GUARDADO, { ...GUARDADO })).toEqual([])
  })

  it('maqueta 02: encender el segundo aviso y subir sus días son 2 cambios, en el orden de la tarjeta', () => {
    const c = cambiosDeAvisos(GUARDADO, { ...GUARDADO, avisoPlazoActivo: true, avisoPlazoDias: 3 })
    expect(c.map((x) => [x.etiqueta, `de ${x.antes} a ${x.despues}`])).toEqual([
      ['Segundo aviso', 'de apagado a encendido'],
      ['Días antes del último día para pagar', 'de 2 a 3'],
    ])
    expect(c.map((x) => [x.clave, x.valor])).toEqual([['avisoPlazoActivo', true], ['avisoPlazoDias', 3]])
  })

  it('la hora se escribe como 9:00', () => {
    expect(cambiosDeAvisos(GUARDADO, { ...GUARDADO, recordatoriosHora: 18 })[0]).toMatchObject({ antes: '9:00', despues: '18:00', valor: 18 })
  })

  it('valida los días: 1 a 10 antes del vencimiento y 1 a N antes del último día', () => {
    expect(venceDiasValido('3')).toEqual({ valor: 3 })
    expect(venceDiasValido('0')).toEqual({ error: 'Escribe de 1 a 10 días.' })
    expect(venceDiasValido('11')).toEqual({ error: 'Escribe de 1 a 10 días.' })
    expect(venceDiasValido('')).toEqual({ error: 'Escribe de 1 a 10 días.' })
    expect(plazoDiasValido('9', 9)).toEqual({ valor: 9 })
    expect(plazoDiasValido('10', 9)).toEqual({ error: 'Escribe de 1 a 9 días.' })
    expect(plazoDiasValido('1', 1)).toEqual({ valor: 1 })
    expect(plazoDiasValido('2', 1)).toEqual({ error: 'Escribe de 1 a 1 día.' })
    expect(plazoDiasValido('1', 0)).toEqual({ error: 'Sin días para pagar no hay segundo aviso.' })
    expect(ayudaPlazo(9)).toBe('De 1 a 9 días (tus días para pagar).')
  })

  it('maqueta 01: ejemplo sin segundo aviso', () => {
    const e = ejemploDeAvisos(GUARDADO, CONTEXTO)
    expect(`${e.antesPrimero} ${e.primero}${e.despuesPrimero}`).toBe(
      'Ejemplo con dic 2026, que vence el mar 15 dic: el primer aviso sale el sáb 12 dic a las 9:00, 3 días antes, a quien tenga un TAG o la casa que vence ese periodo.',
    )
    expect(e.antesSegundo).toBe('Con 9 días para pagar, su último día es el jue 24 dic. Sin segundo aviso: después del primero ya no se le escribe.')
    expect(e.segundo).toBeNull()
  })

  it('maquetas 02 y 04: ejemplo con segundo aviso (3 y 2 días antes del último día)', () => {
    const tres = ejemploDeAvisos({ ...GUARDADO, avisoPlazoActivo: true, avisoPlazoDias: 3 }, CONTEXTO)
    expect(`${tres.antesSegundo} ${tres.segundo}${tres.despuesSegundo}`).toBe(
      'Con 9 días para pagar, su último día es el jue 24 dic. Quien siga sin pagar recibe el segundo aviso el lun 21 dic a las 9:00, 3 días antes.',
    )
    expect(ejemploDeAvisos({ ...GUARDADO, avisoPlazoActivo: true }, CONTEXTO).segundo).toBe('mar 22 dic a las 9:00')
  })

  it('el ejemplo cruza de mes sin correrse por zona horaria (día 1, aviso 3 días antes)', () => {
    const e = ejemploDeAvisos(GUARDADO, { periodoEnCurso: '2027-01', diaInicioPeriodo: 1, diasParaPagar: 1 })
    expect(e.antesPrimero).toBe('Ejemplo con ene 2027, que vence el vie 1 ene: el primer aviso sale el')
    expect(e.primero).toBe('mar 29 dic a las 9:00')
    expect(e.antesSegundo).toMatch(/^Con 1 día para pagar, su último día es el sáb 2 ene\./)
  })
})
