// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { components } from '../api/tipos'
import { textoDePromo } from '../lib/renglones'
import { PromoDelRenglon } from './PromoDelRenglon'

type Renglon = components['schemas']['RenglonVistaDto']

const anual = (cubiertos: number, cobrados: number): Renglon => ({
  tipo: 'anual', tagId: 'tm1', numero: '00051290', sinNumero: false, desdeMes: '2027-01', hastaMes: '2027-12', mesesCubiertos: cubiertos, mesesCobrados: cobrados,
  mesesRegalo: cubiertos - cobrados, cantidadRegalo: 0, vigenteHasta: null, cantidad: 1, precioUnitarioCentavos: 50000, importeCentavos: cobrados * 50000,
})

afterEach(cleanup)

describe('talón: la línea de la promo (spec 024, D-7)', () => {
  it('con regalo: «Promo: 1 mes de regalo» y «12 meses por 11», con los meses del renglón', () => {
    const { container } = render(<PromoDelRenglon renglon={anual(12, 11)} />)
    expect(container.textContent).toBe('Promo: 1 mes de regalo12 meses por 11')
    expect(textoDePromo(anual(12, 10))).toEqual({ titulo: 'Promo: 2 meses de regalo', detalle: '12 meses por 10' })
  })

  it('sin regalo (promo apagada o fuera de fechas) el talón queda como antes', () => {
    const { container } = render(<PromoDelRenglon renglon={anual(12, 12)} />)
    expect(container.textContent).toBe('')
  })

  it('las mensualidades, aunque cubran 12, no la llevan', () => {
    expect(textoDePromo({ ...anual(12, 11), tipo: 'mensual' })).toBeNull()
  })
})
