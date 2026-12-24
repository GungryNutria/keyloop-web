import { describe, expect, it } from 'vitest'
import type { Propuesta } from './datos'
import { renglonesVencidos } from './vencidosDelCobro'

const HOY = '2026-12'
const r = (tagId: string, estadoActual: string, desdeMes: string | null) => ({ tagId, estadoActual, desdeMes, esquema: desdeMes ? 'mensual' : 'ciclo' }) as unknown as Propuesta['renglones'][number]
const trae = (renglones: Propuesta['renglones'], tags: { id: string; pagadoHasta: string | null }[] = []) => renglonesVencidos(renglones, tags, HOY).map((x) => x.tagId)

describe('renglonesVencidos (spec 026)', () => {
  it('trae los que deben meses anteriores al periodo en curso o ya pasaron su corte', () => {
    expect(trae([r('a', 'SUSPENDER', '2026-10'), r('b', 'MOROSO', '2026-11'), r('c', 'SUSPENDER', '2026-12')])).toEqual(['a', 'b', 'c'])
  })
  it('no trae al corriente, dentro de su plazo ni al que nunca ha pagado', () => {
    expect(trae([r('a', 'OK', '2027-02'), r('b', 'AVISAR', '2027-01'), r('c', 'MOROSO', '2026-12'), r('d', 'SIN_PAGO', '2026-12')])).toEqual([])
  })
  it('un ciclo escolar se mide con el pagado hasta de la ficha', () => {
    const tags = [{ id: 'a', pagadoHasta: '2026-07' }, { id: 'b', pagadoHasta: '2027-07' }, { id: 'c', pagadoHasta: null }]
    expect(trae([r('a', 'SUSPENDER', null), r('b', 'OK', null), r('c', 'SIN_PAGO', null)], tags)).toEqual(['a'])
  })
})
