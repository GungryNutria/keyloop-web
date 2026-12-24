import { expect, it } from 'vitest'
import { crearCandado } from './candado'

it('solo uno lo toma hasta que se suelta; cada candado es aparte', () => {
  const [a, b] = [crearCandado(), crearCandado()]
  expect([a.tomar(), a.tomar(), b.tomar()]).toEqual([true, false, true])
  a.soltar()
  expect([a.tomar(), a.tomar(), b.tomar()]).toEqual([true, false, false])
})
