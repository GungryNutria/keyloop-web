// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { tema } from '../../tema/tema'
import { AccionesDelTagEnTabla, AccionesDelTagEnTarjeta, type Manejadores } from './AccionesDelTag'
import { AccionEstadoCasa } from './AccionEstadoCasa'
import type { CasaVista } from './CuotaDeLaCasa'
import type { TagVista } from './datos'

// Spec 027 (P1): la suspensión automática (sin pagos) no se reanuda; para todos los roles la acción es «Cobrar para reactivar», que
// lleva al cobro. La manual (019) sigue con «Reanudar» (supervisor) o «Lo reanuda un supervisor» (cajero). Datos ficticios.

const H = '2026-12'
const tag = (automatica: boolean): TagVista => ({
  id: 't1', numero: '10000001', pagadoHasta: automatica ? null : '2026-11', estadoCobranza: 'SIN_PAGO', suspension: null, mesesAtraso: 0, estadoAdmin: 'activo',
  noReactivable: null, sinCobro: false, vehiculo: null, motivoEstado: null, bajaEn: null, reemplazaA: null, reemplazadoPor: null, adeudoPrevio: null,
  cubiertoPorCasa: false, suspendido: { desde: H, vigente: true, adeudoPrevio: null, automatica },
} as unknown as TagVista)

const casa = (automatica: boolean): CasaVista => ({
  unidadId: 'u101', clave: 'UNO-A-101', pagadoHasta: automatica ? null : '2026-11', estadoCobranza: 'SIN_PAGO', suspension: null, mesesAtraso: 0,
  suspendido: { desde: H, vigente: true, adeudoPrevio: null, automatica },
} as unknown as CasaVista)

const manejadores = (): Manejadores => ({ onReponer: vi.fn(), onSolicitar: vi.fn(), onReanudar: vi.fn(), onCobrarParaReactivar: vi.fn(), onCancelar: vi.fn() })

const montar = (ui: React.ReactNode) => render(
  <ThemeProvider theme={tema}>
    <MemoryRouter initialEntries={['/titular/maria']}>
      <Routes>
        <Route path="/titular/maria" element={ui} />
        <Route path="/titular/maria/cobrar" element={<p>Pantalla de cobro</p>} />
      </Routes>
    </MemoryRouter>
  </ThemeProvider>,
)

afterEach(cleanup)

it.each([true, false])('TAG automático (supervisa: %s): «Cobrar para reactivar» en la tabla y en la tarjeta, sin «Reanudar»', (supervisa) => {
  const m = manejadores()
  montar(<><AccionesDelTagEnTabla t={tag(true)} supervisa={supervisa} pendiente={false} periodoEnCurso={H} m={m} /><AccionesDelTagEnTarjeta t={tag(true)} supervisa={supervisa} pendiente={false} periodoEnCurso={H} m={m} /></>)
  const botones = screen.getAllByRole('button', { name: 'Cobrar para reactivar el TAG 10000001' })
  expect(botones).toHaveLength(2)
  expect(screen.queryByRole('button', { name: /Reanudar/ })).toBeNull()
  expect(screen.queryByText('Lo reanuda un supervisor')).toBeNull()
  botones.forEach((b) => fireEvent.click(b))
  expect(m.onCobrarParaReactivar).toHaveBeenCalledTimes(2)
  expect(m.onReanudar).not.toHaveBeenCalled()
})

it('TAG con suspensión manual: sigue «Reanudar» (supervisor) y «Lo reanuda un supervisor» (cajero)', () => {
  const m = manejadores()
  montar(<><AccionesDelTagEnTabla t={tag(false)} supervisa pendiente={false} periodoEnCurso={H} m={m} /><AccionesDelTagEnTabla t={tag(false)} supervisa={false} pendiente={false} periodoEnCurso={H} m={m} /></>)
  expect(screen.getByRole('button', { name: 'Reanudar el TAG 10000001' })).toBeTruthy()
  expect(screen.getByText('Lo reanuda un supervisor')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Cobrar para reactivar/ })).toBeNull()
})

it.each([true, false])('casa automática (supervisa: %s): «Cobrar para reactivar» lleva al cobro del titular', (supervisa) => {
  montar(<AccionEstadoCasa casa={casa(true)} supervisa={supervisa} pendiente={false} periodoEnCurso={H} tags={2} titularId="maria" />)
  expect(screen.queryByRole('button', { name: /Reanudar/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Cobrar para reactivar la casa UNO-A-101' }))
  expect(screen.getByText('Pantalla de cobro')).toBeTruthy()
})

it('casa automática sin titular que cobre (ficha de la unidad): lo dice en texto', () => {
  montar(<AccionEstadoCasa casa={casa(true)} supervisa pendiente={false} periodoEnCurso={H} tags={0} titularId={null} />)
  expect(screen.getByText('Se reactiva cobrando la cuota')).toBeTruthy()
  expect(screen.queryByRole('button')).toBeNull()
})

it('casa con suspensión manual: sigue «Reanudar casa» para el supervisor', () => {
  montar(<AccionEstadoCasa casa={casa(false)} supervisa pendiente={false} periodoEnCurso={H} tags={2} titularId="maria" />)
  expect(screen.getByRole('button', { name: 'Reanudar casa UNO-A-101' })).toBeTruthy()
})
