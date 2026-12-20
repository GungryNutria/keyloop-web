import { describe, expect, it } from 'vitest'
import reembolsos from './reembolsos.md?raw'
import { TERMINOS_VIGENTES } from './terminos'
import terminos from './terminos.md?raw'

// Spec 020 F2 (T-2b): el sha256 de `terminos.md ‖ reembolsos.md` es el del manifiesto y el de `TERMINOS_PAGO_VIGENTES` de keyloop-api.
// Si alguien cambia un solo byte de cualquiera de los dos sin publicar una versión nueva, esto se pone en rojo.

async function sha256(texto: string): Promise<string> {
  const digesto = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
  return Array.from(new Uint8Array(digesto), (b) => b.toString(16).padStart(2, '0')).join('')
}

describe('términos y reembolsos del pago en línea: manifiesto (spec 020 F2, T-2b)', () => {
  it('el sha256 de terminos.md seguido de reembolsos.md (sin separador) es el del manifiesto', async () => {
    expect(await sha256(terminos + reembolsos)).toBe(TERMINOS_VIGENTES.sha256)
  })

  it('el orden importa y cambiar un solo byte cambia el hash (la comparación sí lo detecta)', async () => {
    expect(await sha256(reembolsos + terminos)).not.toBe(TERMINOS_VIGENTES.sha256)
    expect(await sha256(`${terminos.slice(0, -1)} ${reembolsos}`)).not.toBe(TERMINOS_VIGENTES.sha256)
  })

  it('los archivos usan LF, terminan con un salto de línea y no traen BOM', () => {
    for (const texto of [terminos, reembolsos]) {
      expect(texto).not.toContain('\r')
      expect(texto.endsWith('\n')).toBe(true)
      expect(texto.charCodeAt(0)).not.toBe(0xfeff)
    }
  })

  it('el manifiesto es válido: versión con el formato de la API y hash hexadecimal', () => {
    expect(TERMINOS_VIGENTES.version).toMatch(/^[0-9]{4}-[0-9]{2}-[0-9]{2}(-[0-9]+)?$/)
    expect(TERMINOS_VIGENTES.sha256).toMatch(/^[0-9a-f]{64}$/)
  })
})
