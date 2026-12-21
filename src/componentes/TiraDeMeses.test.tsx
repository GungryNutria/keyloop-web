// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { tema } from '../tema/tema'
import { TiraDeMeses } from './TiraDeMeses'

afterEach(cleanup)

const celdas = () => screen.getByRole('img').querySelectorAll(':scope > div').length
const montar = (crecer?: boolean) =>
  render(
    <ThemeProvider theme={tema}>
      <TiraDeMeses pagadoHasta="2026-08" hoy="2026-12" estado="SUSPENDER" porCobrar={{ desde: '2026-09', hasta: '2027-10' }} crecer={crecer} />
    </ThemeProvider>,
  )

describe('TiraDeMeses: crecer hacia atrás (spec 024, D-9)', () => {
  it('vencidos + anualidad (`crecer`): pinta los 14 meses que cobra el ticket', () => {
    montar(true)
    expect(celdas()).toBe(14)
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Pagado hasta ago 2026, de sep 2026 a oct 2027')
  })

  it('un cobro mensual de 14 meses (o la cuota de la casa) sigue con 12 celdas, como antes', () => {
    montar()
    expect(celdas()).toBe(12)
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Pagado hasta ago 2026, de nov 2026 a oct 2027')
  })
})
