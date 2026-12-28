import { describe, expect, it } from 'vitest'
import { conFiltros, filtrosDe, mesesParaElegir, normalizarFolio, vacio } from './filtros'

// Spec 044 (F5): los filtros de «Facturas» en la URL y el folio fiscal.
const p = (x: string) => new URLSearchParams(x)

describe('filtros en la URL', () => {
  it('abre en «Por atender» de todos los meses; lo que no existe se ignora', () => {
    expect(filtrosDe(p('vista=facturas'))).toEqual({ estado: 'por_atender', mes: '' })
    expect(filtrosDe(p('estado=hecha&mes=2026-12'))).toEqual({ estado: 'hecha', mes: '2026-12' })
    expect(filtrosDe(p('estado=otra&mes=2026-13'))).toEqual({ estado: 'por_atender', mes: '' })
  })
  it('cambiar uno conserva lo demás y vuelve a la página 1', () => {
    expect(conFiltros(p('vista=facturas&estado=todas&pagina=3'), { mes: '2026-12' }).toString()).toBe('vista=facturas&estado=todas&mes=2026-12')
    expect(conFiltros(p('vista=facturas&estado=todas'), { estado: 'por_atender' }).toString()).toBe('vista=facturas')
  })
  it('los meses: del actual hacia atrás, y el de la URL aunque sea más viejo', () => {
    const m = mesesParaElegir('2026-02', '')
    expect(m.slice(0, 3)).toEqual(['2026-02', '2026-01', '2025-12'])
    expect(m).toHaveLength(12)
    expect(mesesParaElegir('2026-02', '2024-01')).toContain('2024-01')
  })
  it('el vacío dice lo que se buscó', () => {
    expect(vacio({ estado: 'por_atender', mes: '' })).toBe('No hay facturas pendientes.')
    expect(vacio({ estado: 'hecha', mes: '' })).toBe('No hay facturas con esos filtros.')
  })
})

it('el folio fiscal se pega con o sin guiones', () => {
  const bueno = 'AAAAAAAA-2222-4333-8444-555555555555'
  for (const x of [bueno, ' aaaaaaaa22224333 8444555555555555 ', bueno.toLowerCase()]) expect(normalizarFolio(x)).toBe(bueno)
  for (const x of ['', 'AAAAAAAA-2222', `${bueno}0`, bueno.replace('A', 'Z')]) expect(normalizarFolio(x)).toBeNull()
})
