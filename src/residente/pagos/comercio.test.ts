import { describe, expect, it } from 'vitest'
import { textoVigente } from '../aviso-privacidad/texto'
import { COMERCIO } from './comercio'

describe('datos del comercio en el Pagar', () => {
  it.each(Object.entries(COMERCIO))('%s aparece tal cual en el aviso de privacidad vigente', (_campo, valor) => {
    expect(textoVigente).toContain(valor)
  })
})
