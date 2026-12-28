// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { tomarCodigo } from './codigo'

describe('el código de la dirección', () => {
  it('se lee una vez y desaparece de la dirección y del historial', () => {
    const antes = history.length
    history.replaceState({ algo: 1 }, '', '/firma#abc_DEF-123')
    expect(tomarCodigo()).toBe('abc_DEF-123')
    expect([location.href.endsWith('/firma'), history.state, history.length]).toEqual([true, null, antes])
    // Al recargar ya no está.
    expect(tomarCodigo()).toBeNull()
  })
  it('sin nada después de #, no hay código', () => {
    history.replaceState(null, '', '/firma?x=1#')
    expect(tomarCodigo()).toBeNull()
    expect(location.search).toBe('')
  })
})
