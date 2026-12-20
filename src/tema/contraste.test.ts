import { describe, expect, it } from 'vitest'
import { administrativo, cobranza, colores, pagoEnLinea } from './tokens'

// UX-T1 / RNF-6 / AC-UX-20: todos los pares de la paleta, medidos con la fórmula de luminancia relativa de WCAG 2.2.
// 7:1 en texto de trabajo (lo que el cajero lee con prisa), 4.5:1 en el resto del texto, 3:1 en bordes y foco.

const canal = (v: number) => {
  const c = v / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
const luz = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return 0.2126 * canal((n >> 16) & 255) + 0.7152 * canal((n >> 8) & 255) + 0.0722 * canal(n & 255)
}
const contraste = (a: string, b: string) => {
  const [la, lb] = [luz(a), luz(b)]
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

const c = colores
type Par = [nombre: string, texto: string, fondo: string]

const trabajo: Par[] = [
  ['ink sobre paper', c.ink, c.paper],
  ['ink sobre surface', c.ink, c.surface],
  ['ink-muted sobre paper', c.inkMuted, c.paper],
  ['ink-muted sobre surface', c.inkMuted, c.surface],
  ['primary-hover (texto) sobre paper', c.primaryHover, c.paper],
  ['primary-hover (texto) sobre surface', c.primaryHover, c.surface],
  ['primary (texto) sobre surface', c.primary, c.surface],
  ['on-primary sobre primary (botones)', c.onPrimary, c.primary],
  ['on-primary sobre primary-hover', c.onPrimary, c.primaryHover],
  ['grupo Método: opción elegida (on-primary sobre primary)', c.onPrimary, c.primary],
  ['grupo Método: opción no elegida (ink sobre surface)', c.ink, c.surface],
  ['placeholder (ink-muted sobre surface)', c.inkMuted, c.surface],
  ['rail-text sobre rail', c.railText, c.rail],
  ['rail-text sobre rail-active (fila activa)', c.railText, c.railActive],
  ['rail-text sobre rail-block', c.railText, c.railBlock],
]

const texto: Par[] = [
  ['rail-text-muted sobre rail', c.railTextMuted, c.rail],
  ['rail-text-muted sobre rail-active', c.railTextMuted, c.railActive],
  ['rail-text-muted sobre rail-block', c.railTextMuted, c.railBlock],
  ['error sobre paper', c.error, c.paper],
  ['error sobre surface', c.error, c.surface],
  ['falta-dato sobre paper', c.faltaDato, c.paper],
  ['falta-dato sobre surface', c.faltaDato, c.surface],
  ['brand-bright sobre surface (logo)', c.brandBright, c.surface],
  ...Object.entries(cobranza).map(([k, v]): Par => [`cobranza ${k}`, v.ink, v.bg]),
  ...Object.entries(administrativo).map(([k, v]): Par => [`administrativo ${k}`, v.ink, v.bg]),
  ...Object.entries(pagoEnLinea).map(([k, v]): Par => [`pago en línea ${k}`, v.ink, v.bg]),
]

const bordes: Par[] = [
  ['borde de control sobre surface', c.inputBorder, c.surface],
  ['borde de la opción de Método sobre surface', c.inputBorder, c.surface],
  ['borde de control sobre paper', c.inputBorder, c.paper],
  ['foco sobre surface', c.focus, c.surface],
  ['foco sobre paper', c.focus, c.paper],
  ['foco del riel (rail-text) sobre rail', c.railText, c.rail],
  ['foco del riel (rail-text) sobre rail-active', c.railText, c.railActive],
  ['barra de fila activa (rail-text) sobre rail-active', c.railText, c.railActive],
  ['borde del bloque de privada sobre rail', c.railBlockBorder, c.rail],
]

describe('contraste de la paleta InnovAccess (RNF-6, AC-UX-20)', () => {
  it.each(trabajo)('texto de trabajo %s: 7:1', (_n, t, f) => expect(contraste(t, f)).toBeGreaterThanOrEqual(7))
  it.each(texto)('texto %s: 4.5:1', (_n, t, f) => expect(contraste(t, f)).toBeGreaterThanOrEqual(4.5))
  it.each(bordes)('no texto %s: 3:1', (_n, t, f) => expect(contraste(t, f)).toBeGreaterThanOrEqual(3))
  it('Moroso (spec 017, P-C): blanco sobre #8C1D18 pasa de 9:1 y es la única píldora oscura', () => {
    expect(contraste(cobranza.suspenderMoroso.ink, cobranza.suspenderMoroso.bg)).toBeGreaterThanOrEqual(9)
    const oscuras = Object.entries(cobranza).filter(([, v]) => luz(v.bg) < luz(v.ink)).map(([k]) => k)
    expect(oscuras).toEqual(['suspenderMoroso'])
  })
  it('SIN PAGO es gris neutro (R = G = B) con 4.5:1', () => {
    for (const hex of [cobranza.sinPago.bg, cobranza.sinPago.ink]) {
      expect(hex.slice(1, 3)).toBe(hex.slice(3, 5))
      expect(hex.slice(3, 5)).toBe(hex.slice(5, 7))
    }
  })
})
