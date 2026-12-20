// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { tema } from '../../tema/tema'
import { VersionDelAviso } from './PaginaAvisoPrivacidad'
import { AVISO_VIGENTE, VERSIONES } from './versiones'

afterEach(cleanup)

const pintar = (aviso: (typeof VERSIONES)[number]) => render(<ThemeProvider theme={tema}><VersionDelAviso aviso={aviso} /></ThemeProvider>)

// Spec 023 (AC-13, T-4): la marca «Borrador» sale solo con una versión en borrador; la vigente ya es el texto definitivo.
describe('VersionDelAviso', () => {
  it('la vigente no es borrador y no muestra la marca', () => {
    expect(AVISO_VIGENTE.borrador).toBe(false)
    pintar(AVISO_VIGENTE)
    expect(screen.queryByText('Borrador')).toBeNull()
  })

  it('una versión en borrador sí muestra la marca', () => {
    pintar({ ...AVISO_VIGENTE, borrador: true })
    expect(screen.getByText('Borrador')).toBeTruthy()
  })
})
