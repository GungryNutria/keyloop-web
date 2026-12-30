// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { claveDeAlta, guardarAltaEnCurso, leerAltaEnCurso } from '../../lib/altaEnCurso'
import { claveSesion } from '../../sesion/sesion'
import { refDe, regresoAlAlta, useAltaEnCurso } from './altaEnCurso'
import type { BorradorAlta } from './datos'

// Entrada directa por URL (clave 'default'): no hereda el alta de otra carga directa y se queda con una clave propia. Datos ficticios.
const borrador: BorradorAlta = { tipo: 'residente', d: { nombre: 'Rosa Ejemplo' }, unidad: null, vehiculos: [], tags: [{ numero: '10000881', vehiculo: '' }], fiscales: null }
const clave = claveDeAlta('u1', 'p1')
afterEach(() => { cleanup(); sessionStorage.clear() })

function Sonda() {
  const alta = useAltaEnCurso()
  return <><button onClick={() => alta.recordar(borrador)}>Ir al cobro</button><p>{alta.restaurado ? `restaurado ${alta.restaurado.d.nombre}` : 'vacía'}</p><p data-testid="clave">{useLocation().key}</p></>
}
function montar(entrada: string | { pathname: string; key: string }) {
  const clientes = new QueryClient()
  clientes.setQueryData(claveSesion, { usuario: { id: 'u1' }, privadaActiva: { id: 'p1' } })
  render(<QueryClientProvider client={clientes}><MemoryRouter initialEntries={[entrada]}><Sonda /></MemoryRouter></QueryClientProvider>)
}
const claveActual = () => screen.getByTestId('clave').textContent!

describe('useAltaEnCurso', () => {
  it('una carga directa de /alta no restaura el alta de otra carga directa, y guarda con su propia clave', async () => {
    guardarAltaEnCurso(clave, 'default', borrador)
    montar('/alta')
    expect(screen.getByText('vacía')).toBeTruthy()
    await waitFor(() => expect(claveActual()).not.toBe('default'))
    fireEvent.click(screen.getByRole('button', { name: 'Ir al cobro' }))
    expect(leerAltaEnCurso(clave, claveActual())).toEqual(borrador)
    expect(leerAltaEnCurso(clave, 'default')).toBeNull()
  })

  it('su misma entrada (flecha del navegador o recarga) sí la restaura', () => {
    guardarAltaEnCurso(clave, 'k7', borrador)
    montar({ pathname: '/alta', key: 'k7' })
    expect(screen.getByText('restaurado Rosa Ejemplo')).toBeTruthy()
  })
})

it('al historial va solo la referencia, y si es un pre-registro retomado; de otra cosa no se saca una', () => {
  expect(regresoAlAlta('r1', borrador)).toEqual({ restaurar: 'r1' })
  expect(regresoAlAlta('r1', { ...borrador, preRegistro: { id: 'pre-1', venceEn: '' } })).toEqual({ restaurar: 'r1', retomada: 'pre-1' })
  expect([{ restaurar: 'r1' }, { ref: 'r1' }, null, {}, { ref: '' }, { qr: 'pre-1' }, { restaurar: borrador }].map(refDe)).toEqual(['r1', 'r1', null, null, null, null, null])
})
