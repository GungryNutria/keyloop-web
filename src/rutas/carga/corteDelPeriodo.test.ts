import { describe, expect, it } from 'vitest'
import { avisoDeCorte, fechaEnZona, generaCargas } from './corteDelPeriodo'

// Spec 017, W-4 / D-10: con D = 15 y N = 10 el corte del periodo dic 2026 es el 26 dic 2026.
const ZONA = 'America/Monterrey'
const base = { rol: 'supervisor' as const, hoy: '2026-12-26', corte: '2026-12-26', zona: ZONA }
const carga = (generadaEn: string) => ({ generadaEn })

describe('aviso del día de corte (W-4)', () => {
  it('fecha de un instante en la zona de la privada, no en UTC', () => {
    // 26 dic 01:30 UTC = 25 dic 19:30 en Monterrey (UTC−6).
    expect(fechaEnZona('2026-12-26T01:30:00.000Z', ZONA)).toBe('2026-12-25')
    expect(fechaEnZona('2026-12-26T06:00:00.000Z', ZONA)).toBe('2026-12-26')
  })

  it('instante o zona inválidos: null, sin lanzar, y no hay aviso (UX-W4-2)', () => {
    expect(fechaEnZona('no', ZONA)).toBeNull()
    expect(fechaEnZona('2026-12-26T06:00:00.000Z', 'Zona/Inventada')).toBeNull()
    expect(avisoDeCorte({ ...base, cargas: [carga('no')] })).toBeNull()
    expect(avisoDeCorte({ ...base, cargas: [carga('2026-12-01T15:00:00.000Z'), carga('2026-12-02T15:00:00.000Z')], zona: 'Zona/Inventada' })).toBeNull()
  })

  it('hoy = corte y sin cargas: se avisa', () => {
    expect(avisoDeCorte({ ...base, cargas: [] })).toEqual({ corte: '2026-12-26', ultimaCarga: null })
  })

  it('un día antes del corte: no', () => {
    expect(avisoDeCorte({ ...base, hoy: '2026-12-25', cargas: [] })).toBeNull()
  })

  it('después del corte, con la última carga anterior: sí, con la fecha de la última', () => {
    const cargas = [carga('2026-11-26T15:12:00.000Z'), carga('2026-12-13T00:05:00.000Z')]
    expect(avisoDeCorte({ ...base, hoy: '2027-01-02', cargas })).toEqual({ corte: '2026-12-26', ultimaCarga: '2026-12-12' })
  })

  it('una carga el mismo día del corte (en la zona) lo apaga; una de la víspera por la noche no', () => {
    expect(avisoDeCorte({ ...base, cargas: [carga('2026-12-26T06:00:00.000Z')] })).toBeNull()
    // 26 dic 05:59 UTC todavía es 25 dic en Monterrey.
    expect(avisoDeCorte({ ...base, cargas: [carga('2026-12-26T05:59:00.000Z')] })).toEqual({ corte: '2026-12-26', ultimaCarga: '2026-12-25' })
  })

  it('el orden del historial no importa: cuenta la más reciente', () => {
    expect(avisoDeCorte({ ...base, cargas: [carga('2026-12-27T15:00:00.000Z'), carga('2026-12-01T15:00:00.000Z')] })).toBeNull()
    expect(avisoDeCorte({ ...base, cargas: [carga('2026-12-01T15:00:00.000Z'), carga('2026-12-27T15:00:00.000Z')] })).toBeNull()
  })

  it('GET /cargas falló o no ha llegado: no se avisa', () => {
    expect(avisoDeCorte({ ...base, cargas: undefined })).toBeNull()
  })

  it('solo supervisor y administrador', () => {
    expect(generaCargas('cajero')).toBe(false)
    expect(avisoDeCorte({ ...base, rol: 'cajero', cargas: [] })).toBeNull()
    expect(avisoDeCorte({ ...base, rol: 'administrador', cargas: [] })).not.toBeNull()
  })
})
