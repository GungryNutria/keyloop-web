import { describe, expect, it } from 'vitest'
import { textoVigente } from './texto'
import { AVISO_VIGENTE, VERSIONES } from './versiones'

// Spec 023 (AC-17): un aviso publicado no se edita. Se recalcula el sha256 de cada archivo de versiones/ y se compara con el manifiesto
// (el mismo hash que guarda keyloop-api): si alguien cambia un solo byte, esto se pone en rojo.

const ARCHIVOS = import.meta.glob<string>('./versiones/*.md', { query: '?raw', import: 'default', eager: true })

async function sha256(texto: string): Promise<string> {
  const digesto = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
  return Array.from(new Uint8Array(digesto), (b) => b.toString(16).padStart(2, '0')).join('')
}

const versionDe = (ruta: string) => /\/([^/]+)\.md$/.exec(ruta)![1]!

describe('aviso de privacidad: manifiesto e inmutabilidad (spec 023, AC-17)', () => {
  it('cada archivo de versiones/ está en el manifiesto y cada línea del manifiesto tiene su archivo', () => {
    expect(Object.keys(ARCHIVOS).map(versionDe).sort()).toEqual(VERSIONES.map((v) => v.version).sort())
  })

  it.each(Object.entries(ARCHIVOS))('%s: su sha256 es el del manifiesto', async (ruta, texto) => {
    const v = VERSIONES.find((x) => x.version === versionDe(ruta))!
    expect(await sha256(texto)).toBe(v.sha256)
  })

  it('los archivos usan LF, terminan con un salto de línea y no traen BOM', () => {
    for (const texto of Object.values(ARCHIVOS)) {
      expect(texto).not.toContain('\r')
      expect(texto.endsWith('\n')).toBe(true)
      expect(texto.charCodeAt(0)).not.toBe(0xfeff)
    }
  })

  it('la vigente es la última del manifiesto y su texto empaquetado es el de su archivo', async () => {
    expect(AVISO_VIGENTE).toBe(VERSIONES[VERSIONES.length - 1])
    expect(await sha256(textoVigente)).toBe(AVISO_VIGENTE.sha256)
  })

  it('el manifiesto es válido: versión con el formato de la API, fechas ISO, hash hexadecimal y versiones en orden', () => {
    for (const v of VERSIONES) {
      expect(v.version).toMatch(/^[0-9]{4}-[0-9]{2}-[0-9]{2}(-[0-9]+)?$/)
      expect(v.publicadoEl).toMatch(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/)
      expect(v.sha256).toMatch(/^[0-9a-f]{64}$/)
    }
    const orden = VERSIONES.map((v) => v.version)
    expect([...orden].sort()).toEqual(orden)
  })

  it('cambiar un solo byte cambia el hash (la comparación de arriba sí lo detecta)', async () => {
    expect(await sha256(`${textoVigente.slice(0, -1)} `)).not.toBe(AVISO_VIGENTE.sha256)
  })
})
