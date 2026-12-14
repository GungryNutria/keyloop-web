// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { tema } from '../tema/tema'
import { NotaDelTitular } from './NotaDelTitular'

afterEach(cleanup)

const pintar = (nota: string | null, accion?: string) =>
  render(<ThemeProvider theme={tema}><NotaDelTitular nota={nota} accion={accion && <button type="button">{accion}</button>} /></ThemeProvider>)

// SPEC 004 (R-7): la nota se lee como una nota con nombre; sin nota no hay nada.
describe('NotaDelTitular', () => {
  it('con nota: role=note "Nota del titular" con el texto y la acción', () => {
    pintar('Paga el día 15.', 'Editar nota')
    const nota = screen.getByRole('note', { name: 'Nota del titular' })
    expect(nota.textContent).toContain('Paga el día 15.')
    expect(screen.getByRole('button', { name: 'Editar nota' })).toBeTruthy()
  })

  it('sin nota (null o vacía) no pinta nada', () => {
    const { container } = pintar(null, 'Editar nota')
    expect(container.innerHTML).toBe('')
    cleanup()
    expect(pintar('').container.innerHTML).toBe('')
  })
})
