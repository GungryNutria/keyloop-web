// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import type { Rol, SesionVista } from '../../sesion/sesion'
import { tema } from '../../tema/tema'
import { InicioReportes, ReporteMudado, Reportes } from './Reportes'

// SCRUM-46: las pestañas de Reportes por rol y sus dos redirecciones. El recorrido completo, en e2e/reportes-secciones.spec.ts.
const Direccion = () => { const { pathname, search } = useLocation(); return <p data-testid="direccion">{pathname + search}</p> }
function abrir(url: string, rol: Rol) {
  const sesion = { usuario: { id: 'u', nombre: 'Demo', rol }, privadas: [], privadaActiva: { id: 'p1', nombre: 'Demo Norte' } } as unknown as SesionVista
  render(
    <ThemeProvider theme={tema}>
      <MemoryRouter initialEntries={[url]}>
        <Direccion />
        <Routes>
          <Route path="/corte/reporte" element={<ReporteMudado />} />
          <Route path="/reportes" element={<InicioReportes sesion={sesion} />} />
          <Route path="/reportes/dia" element={<Reportes sesion={sesion} id="dia"><p>pantalla</p></Reportes>} />
          <Route path="/reportes/tickets" element={<Reportes sesion={sesion} id="tickets"><p>pantalla</p></Reportes>} />
        </Routes>
      </MemoryRouter>
    </ThemeProvider>,
  )
  expect(screen.getByText('pantalla')).toBeTruthy()
  return { direccion: screen.getByTestId('direccion').textContent, pestanas: screen.queryAllByRole('tab').map((t) => t.textContent), ruta: screen.queryByRole('navigation', { name: 'Ruta' })?.textContent }
}
afterEach(cleanup)

describe('secciones de Reportes', () => {
  it.each(['supervisor', 'administrador'] as const)('%s: abre en Día, con sus cuatro pestañas (sin Mes ni Año)', (rol) => {
    expect(abrir('/reportes', rol)).toEqual({ direccion: '/reportes/dia', pestanas: ['Día', 'Proyección', 'Tickets', 'Titulares sin teléfono'], ruta: 'Reportes / Día' })
  })
  it('cajero: abre en Tickets, sin barra', () => {
    expect(abrir('/reportes', 'cajero')).toEqual({ direccion: '/reportes/tickets', pestanas: [], ruta: 'Reportes / Tickets' })
  })
  it('cajero en Día: solo la pantalla (que dice «Sin permiso»), sin ruta ni barra', () => {
    expect(abrir('/reportes/dia', 'cajero')).toEqual({ direccion: '/reportes/dia', pestanas: [], ruta: undefined })
  })
  it.each([['/corte/reporte?fecha=2026-12-13', '/reportes/dia?fecha=2026-12-13'], ['/corte/reporte', '/reportes/dia']])('%s lleva a %s', (vieja, nueva) => {
    expect(abrir(vieja, 'supervisor').direccion).toBe(nueva)
  })
})
