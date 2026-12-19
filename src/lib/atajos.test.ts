// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { ATAJOS, atajoDe, estaEscribiendo } from './atajos'

const tecla = (init: KeyboardEventInit, destino?: Element) => {
  const e = new KeyboardEvent('keydown', { bubbles: true, ...init })
  if (destino) Object.defineProperty(e, 'target', { value: destino })
  return e
}

describe('atajos de teclado (mapa de T-19)', () => {
  it('Ctrl K busca, también dentro de un campo', () => {
    const campo = document.createElement('input')
    expect(atajoDe(tecla({ code: 'KeyK', key: 'k', ctrlKey: true }))).toBe('buscar')
    expect(atajoDe(tecla({ code: 'KeyK', key: 'k', ctrlKey: true }, campo))).toBe('buscar')
  })

  it('"/" y "?" actúan fuera de un campo y no mientras se escribe', () => {
    const campo = document.createElement('input')
    const area = document.createElement('textarea')
    const fuera = document.createElement('div')
    expect(atajoDe(tecla({ key: '/', code: 'Slash' }, fuera))).toBe('buscar')
    expect(atajoDe(tecla({ key: '?', code: 'Slash', shiftKey: true }, fuera))).toBe('atajos')
    expect(atajoDe(tecla({ key: '/', code: 'Slash' }, campo))).toBeNull()
    expect(atajoDe(tecla({ key: '?', code: 'Slash', shiftKey: true }, area))).toBeNull()
  })

  it('las F-teclas y Alt + letra valen incluso dentro de un campo', () => {
    const campo = document.createElement('input')
    expect(atajoDe(tecla({ code: 'F4', key: 'F4' }, campo))).toBeNull() // F4 era Cobranza; la sección se quitó
    expect(atajoDe(tecla({ code: 'F8', key: 'F8' }, campo))).toBe('solicitudes')
    expect(atajoDe(tecla({ code: 'KeyT', key: 't', altKey: true }, campo))).toBe('corte')
    expect(atajoDe(tecla({ code: 'KeyP', key: 'p', altKey: true }, campo))).toBe('privada')
    expect(atajoDe(tecla({ code: 'F2', key: 'F2' }, campo))).toBe('cobrar')
  })

  it('Alt + letra se reconoce por la posición de la tecla, aunque el teclado en español dé otro carácter', () => {
    expect(atajoDe(tecla({ code: 'KeyN', key: 'ñ', altKey: true }))).toBe('alta')
  })

  it('AltGr (Ctrl + Alt) no dispara atajos: escribe caracteres', () => {
    expect(atajoDe(tecla({ code: 'KeyT', key: 't', altKey: true, ctrlKey: true }))).toBeNull()
  })

  it('una letra sola o con Shift no es atajo', () => {
    expect(atajoDe(tecla({ code: 'KeyT', key: 't' }))).toBeNull()
    expect(atajoDe(tecla({ code: 'KeyT', key: 'T', altKey: true, shiftKey: true }))).toBeNull()
  })

  it('el mapa no repite ids ni teclas de una letra con Alt dentro del mismo grupo de pantalla', () => {
    const ids = ATAJOS.map((a) => a.id)
    expect(new Set(ids).size).toBe(ids.length)
    const globales = ATAJOS.filter((a) => a.grupo === 'global').flatMap((a) => a.teclas)
    expect(new Set(globales).size).toBe(globales.length)
  })

  it('estaEscribiendo distingue campos de texto de casillas y botones', () => {
    const el = (html: string) => {
      const d = document.createElement('div')
      d.innerHTML = html
      return d.firstElementChild!
    }
    expect(estaEscribiendo(el('<input type="text">'))).toBe(true)
    expect(estaEscribiendo(el('<input type="password">'))).toBe(true)
    expect(estaEscribiendo(el('<textarea></textarea>'))).toBe(true)
    expect(estaEscribiendo(el('<input type="checkbox">'))).toBe(false)
    expect(estaEscribiendo(el('<button>x</button>'))).toBe(false)
    expect(estaEscribiendo(null)).toBe(false)
  })
})
