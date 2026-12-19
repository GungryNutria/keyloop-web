import { describe, expect, it } from 'vitest'
import { cambioQuitaAceptacion, detalleDeAvisos, llevaAvisos, razonSinCelular } from './avisosWhatsapp'

// Spec 021 (T-5, D-4): la fila «Avisos por WhatsApp» de la ficha. Datos ficticios.

const ZONA = 'America/Monterrey'
const base = {
  tipo: 'residente' as const,
  celular: '8187654321',
  telefonoProvisional: false,
  avisosWhatsapp: { acepta: false, actualizadoEn: null, origen: null },
}

describe('avisos por WhatsApp en la ficha (spec 021, D-4)', () => {
  it('visita programada y personal especial no llevan la fila', () => {
    expect(llevaAvisos('residente')).toBe(true)
    expect(llevaAvisos('proveedor')).toBe(true)
    expect(llevaAvisos('escolar')).toBe(true)
    expect(llevaAvisos('visita_programada')).toBe(false)
    expect(llevaAvisos('personal_especial')).toBe(false)
  })

  it('maqueta 08: sin teléfono o con el provisional no se pueden activar, con la razón a la vista', () => {
    expect(razonSinCelular(base)).toBeNull()
    expect(razonSinCelular({ ...base, celular: null })).toBe('Sin teléfono: regístralo con Editar para poder activarlos.')
    expect(razonSinCelular({ ...base, celular: null, telefonoProvisional: true })).toBe('Teléfono provisional: registra el real con Editar para poder activarlos.')
    expect(detalleDeAvisos({ ...base, celular: null }, ZONA)).toBe('Sin teléfono: regístralo con Editar para poder activarlos.')
  })

  it('maquetas 06 y 07: si no acepta, qué preguntarle', () => {
    expect(detalleDeAvisos(base, ZONA)).toBe('Pregúntale si quiere un aviso antes de que venza su pago.')
  })

  it('maqueta 05: dónde y cuándo se marcó, en la hora de la privada', () => {
    const caja = { ...base, avisosWhatsapp: { acepta: true, actualizadoEn: '2026-12-03T01:21:00Z', origen: 'caja' as const } }
    expect(detalleDeAvisos(caja, ZONA)).toBe('Se marcó en la caja · 2 dic 2026, 19:21')
    const portal = { ...base, avisosWhatsapp: { acepta: true, actualizadoEn: '2026-11-28T18:00:00Z', origen: 'portal' as const } }
    expect(detalleDeAvisos(portal, ZONA)).toBe('Lo marcó el residente en el portal · 28 nov 2026')
  })

  it('maqueta 09: el aviso en Editar sale solo si aceptaba y el teléfono escrito es otro', () => {
    expect(cambioQuitaAceptacion(true, '8187654321', '81 5555 0192')).toBe(true)
    expect(cambioQuitaAceptacion(true, '8187654321', '81 8765 4321')).toBe(false)
    expect(cambioQuitaAceptacion(false, '8187654321', '8155550192')).toBe(false)
    expect(cambioQuitaAceptacion(true, null, '8155550192')).toBe(false)
  })
})
