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

// Los mismos casos que keyloop-api (src/core/contacto.spec.ts): el cliente y la API deben coincidir.
describe('correo (P-OPC-8)', () => {
  it('recorta, pasa a minúsculas y acepta correos bien formados', () => {
    expect(normalizarCorreo('  Ana.Perez+caja@Demo.Test ')).toBe('ana.perez+caja@demo.test')
    expect(normalizarCorreo('a@b.co')).toBe('a@b.co')
    expect(normalizarCorreo('a@sub.dominio.com.mx')).toBe('a@sub.dominio.com.mx')
  })

  it.each([
    'sin-arroba', 'a@@b.co', 'a@b@c.co', '@demo.test', 'a@', 'a@demo', 'a@demo.', 'a@.demo.co', 'a@demo..co', 'a@demo.c', 'a@demo.c0m',
    'a b@demo.test', 'a@de mo.test', 'a..b@demo.test', '.a@demo.test', 'a.@demo.test', 'a@-demo.test', 'a@demo-.test', 'á@demo.test', '', '   ',
  ])('rechaza %j', (malo) => {
    expect(normalizarCorreo(malo)).toBeNull()
  })
})
