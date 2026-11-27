import { describe, expect, it } from 'vitest'
import { celularValido, limpiarCelular, normalizarCorreo } from './validar'

describe('celular', () => {
  it('acepta 10 dígitos, con o sin espacios', () => {
    expect(celularValido('8710000060')).toBe(true)
    expect(celularValido('871 000 0060')).toBe(true)
    expect(limpiarCelular('871 000 0060')).toBe('8710000060')
  })
  it('rechaza 9 y 11 dígitos y letras', () => {
    expect(celularValido('871000006')).toBe(false)
    expect(celularValido('87100000600')).toBe(false)
    expect(celularValido('87100000ab')).toBe(false)
  })
})

describe('correo', () => {
  it('se recorta y pasa a minúsculas', () => {
    expect(normalizarCorreo('  Rosa.P@Correo.Example ')).toBe('rosa.p@correo.example')
  })
  it.each(['rosa', 'rosa@', '@correo.example', 'rosa@correo', 'rosa@correo.m', 'a@@b.com', 'ro sa@correo.example'])('rechaza %s', (c) => {
    expect(normalizarCorreo(c)).toBeNull()
  })
})
