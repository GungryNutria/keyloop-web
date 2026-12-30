import { describe, expect, it } from 'vitest'
import { textoTerminosVigente } from './texto'
import { TERMINOS_CONDICIONES_VIGENTES, VERSIONES_TERMINOS } from './versiones'

// Spec 025 (T-5/T-8, mecánica de la 023 AC-17): unos términos publicados no se editan. Se recalcula el sha256 de cada archivo de
// versiones/ y se compara con el manifiesto (el mismo hash que guarda keyloop-api).

const ARCHIVOS = import.meta.glob<string>('./versiones/*.md', { query: '?raw', import: 'default', eager: true })

async function sha256(texto: string): Promise<string> {
  const digesto = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
  return Array.from(new Uint8Array(digesto), (b) => b.toString(16).padStart(2, '0')).join('')
}

const versionDe = (ruta: string) => /\/([^/]+)\.md$/.exec(ruta)![1]!

describe('términos y condiciones: manifiesto e inmutabilidad (spec 025)', () => {
  it('cada archivo de versiones/ está en el manifiesto y cada línea del manifiesto tiene su archivo', () => {
    expect(Object.keys(ARCHIVOS).map(versionDe).sort()).toEqual(VERSIONES_TERMINOS.map((v) => v.version).sort())
  })

  it.each(Object.entries(ARCHIVOS))('%s: su sha256 es el del manifiesto', async (ruta, texto) => {
    const v = VERSIONES_TERMINOS.find((x) => x.version === versionDe(ruta))!
    expect(await sha256(texto)).toBe(v.sha256)
  })

  it('la provisional es exactamente «PROVISIONAL» + LF, con el hash de keyloop-api', async () => {
    const provisional = VERSIONES_TERMINOS.find((v) => v.version === '2026-12-21')!
    expect(ARCHIVOS['./versiones/2026-12-21.md']).toBe('PROVISIONAL\n')
    expect(provisional.sha256).toBe('b866e8056fcf1a92cdcf05917ba0c7bda4b8b51bcf51c8295d060311e8e6decb')
    expect(provisional.borrador).toBe(true)
  })

  it('la vigente es el texto definitivo, no un borrador', () => {
    expect(TERMINOS_CONDICIONES_VIGENTES.borrador).toBe(false)
    expect(textoTerminosVigente).toContain(`Versión ${TERMINOS_CONDICIONES_VIGENTES.version} · Última actualización: 29 de diciembre de 2026`)
  })

  it('los archivos usan LF, terminan con un salto de línea y no traen BOM', () => {
    for (const texto of Object.values(ARCHIVOS)) {
      expect(texto).not.toContain('\r')
      expect(texto.endsWith('\n')).toBe(true)
      expect(texto.charCodeAt(0)).not.toBe(0xfeff)
    }
  })

  it('la vigente es la última del manifiesto y su texto empaquetado es el de su archivo', async () => {
    expect(TERMINOS_CONDICIONES_VIGENTES).toBe(VERSIONES_TERMINOS[VERSIONES_TERMINOS.length - 1])
    expect(await sha256(textoTerminosVigente)).toBe(TERMINOS_CONDICIONES_VIGENTES.sha256)
  })

  it('el manifiesto es válido: formato de la API, fechas ISO, hash hexadecimal, versiones en orden y resumen de 2 a 4 líneas', () => {
    for (const v of VERSIONES_TERMINOS) {
      expect(v.version).toMatch(/^[0-9]{4}-[0-9]{2}-[0-9]{2}(-[0-9]+)?$/)
      expect(v.publicadoEl).toMatch(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/)
      expect(v.sha256).toMatch(/^[0-9a-f]{64}$/)
      expect(v.resumen.length).toBeGreaterThanOrEqual(2)
      expect(v.resumen.length).toBeLessThanOrEqual(4)
    }
    const orden = VERSIONES_TERMINOS.map((v) => v.version)
    expect([...orden].sort()).toEqual(orden)
  })
})
