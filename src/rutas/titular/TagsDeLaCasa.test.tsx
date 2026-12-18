// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import type { components } from '../../api/tipos'
import { tema } from '../../tema/tema'
import { TagsDeLaCasa } from './Confirmacion'

// Spec 017, solo Moroso (review del architect, B1): la Confirmación compara la casa antes y después por etiqueta, no por el dato
// crudo. SUSPENDER/MOROSO → SUSPENDER/SUSPENDIDO es "Moroso" en los dos: una sola píldora y sin flecha. Datos ficticios.

type Casa = components['schemas']['CasaResultadoDto']

const casa = (cambios: Partial<Casa>): Casa => ({
  unidadId: 'u101', clave: 'UNO-A-101', estadoActual: 'SUSPENDER', estadoNuevo: 'SUSPENDER', suspensionActual: 'MOROSO', suspensionNueva: 'SUSPENDIDO',
  pagadoHastaAnterior: '2026-06', pagadoHastaNuevo: '2026-07',
  tagsCubiertos: [{ tagId: 't1', numero: '10000001', titularId: 'maria', titular: 'María Ejemplo', vehiculo: null }],
  ...cambios,
})

const pintar = (c: Casa) => render(<ThemeProvider theme={tema}><TagsDeLaCasa casa={c} titularId="maria" creados={[]} /></ThemeProvider>)
const fila = () => screen.getByText('10000001').parentElement!

afterEach(cleanup)

it('de MOROSO a SUSPENDIDO, ambos en SUSPENDER: una sola píldora "Moroso" y sin flecha', () => {
  pintar(casa({}))
  expect([...fila().querySelectorAll('.MuiChip-label')].map((e) => e.textContent)).toEqual(['Moroso'])
  expect(fila().textContent).not.toContain('›')
})

it('si la etiqueta cambia (Moroso › Al corriente; spec 019: AVISAR se dice Al corriente) sí muestra antes › después', () => {
  pintar(casa({ estadoNuevo: 'AVISAR', suspensionNueva: null }))
  expect([...fila().querySelectorAll('.MuiChip-label')].map((e) => e.textContent)).toEqual(['Moroso', 'Al corriente'])
  expect(fila().textContent).toContain('›')
})
