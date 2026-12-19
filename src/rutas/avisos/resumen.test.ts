import { describe, expect, it } from 'vitest'
import { celularDelPendiente, estadoDelResumen, quePaso, textoAviso, textoReintento, veResumen, type Pendiente, type Resumen } from './resumen'

// Spec 021 (T-5, D-6): resumen diario de avisos en Caja. Datos ficticios de la maqueta 11.

const ZONA = 'America/Monterrey'
const vacio: Resumen = { fecha: '2026-12-12', corrida: null, enviados: 0, fallidos: 0, inciertos: 0, sinCelular: 0, noAceptan: 0, pendientes: [] }
const pendiente = (c: Partial<Pendiente> = {}): Pendiente => ({ titularId: 't1', nombre: 'Jorge Treviño Salas', celular: '••• ••• 4410', tipo: 'vence', estado: 'fallido', error: '400 (meta 131026)', intentos: 3, seReintenta: false, casa: null, ...c })

describe('resumen diario de avisos (spec 021, D-6)', () => {
  it('solo supervisor y administrador, con los avisos encendidos y WhatsApp en el servidor', () => {
    const si = { recordatoriosActivos: true, recordatoriosDisponibles: true }
    expect(veResumen('supervisor', si)).toBe(true)
    expect(veResumen('administrador', si)).toBe(true)
    expect(veResumen('cajero', si)).toBe(false)
    expect(veResumen('supervisor', { ...si, recordatoriosActivos: false })).toBe(false)
    expect(veResumen('supervisor', { ...si, recordatoriosDisponibles: false })).toBe(false)
  })

  it('maqueta 12: sin corrida todavía y corrida sin nadie a quien avisar', () => {
    expect(estadoDelResumen(vacio, 9, ZONA)).toEqual({ tipo: 'pendiente', texto: 'Hoy salen a las 9:00.' })
    const sinNadie = { ...vacio, corrida: { iniciadaEn: '2026-12-12T15:00:00Z', terminadaEn: '2026-12-12T15:01:00Z', actualizadaEn: '2026-12-12T15:01:00Z' } }
    expect(estadoDelResumen(sinNadie, 9, ZONA)).toEqual({ tipo: 'nada', texto: 'Hoy no tocaba avisar a nadie.' })
  })

  it('maqueta 11: el encabezado con las horas de la privada', () => {
    const r = { ...vacio, enviados: 24, corrida: { iniciadaEn: '2026-12-12T15:00:00Z', terminadaEn: null, actualizadaEn: '2026-12-12T16:05:00Z' } }
    expect(estadoDelResumen(r, 9, ZONA)).toEqual({ tipo: 'corrida', encabezado: 'Empezaron a salir a las 9:00 · actualizado 10:05' })
    expect(estadoDelResumen({ ...r, corrida: { ...r.corrida, terminadaEn: '2026-12-12T16:05:00Z' } }, 9, ZONA)).toMatchObject({ encabezado: 'Salieron a las 9:00 · actualizado 10:05' })
  })

  it('qué pasó y el reintento de cada pendiente', () => {
    expect(quePaso(pendiente())).toBe('El número no tiene WhatsApp.')
    expect(textoReintento(pendiente())).toBe('3 de 3: ya no se reintenta. Revisa el teléfono.')
    expect(quePaso(pendiente({ error: '400', intentos: 2, seReintenta: true }))).toBe('Meta rechazó el envío.')
    expect(textoReintento(pendiente({ intentos: 2, seReintenta: true }))).toBe('2 de 3: se reintenta en la siguiente hora.')
    expect(quePaso(pendiente({ error: '429' }))).toBe('Meta pidió esperar.')
    expect(quePaso(pendiente({ error: 'celular' }))).toBe('El celular no es válido.')
    const incierto = pendiente({ estado: 'incierto', error: 'timeout', intentos: 1 })
    expect(quePaso(incierto)).toBe('Meta no respondió a tiempo.')
    expect(textoReintento(incierto)).toBe('No se reintenta, para no mandarlo dos veces.')
    expect(textoAviso('vence')).toBe('Vencimiento')
    expect(textoAviso('plazo')).toBe('Último día')
    expect(celularDelPendiente('••• ••• 4410')).toBe('•••• 4410')
  })
})
