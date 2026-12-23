// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { components } from '../../api/tipos'
import { tema } from '../../tema/tema'
import { Importacion } from './Importacion'

type Resumen = components['schemas']['ResumenImportacionDto']

let resumen: Resumen

vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const falsa = () => Promise.resolve(new Response(JSON.stringify(resumen), { status: 200, headers: { 'Content-Type': 'application/json' } }))
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})

/** Vista previa sintética: `n` TAGs (uno de cada diez con diferencia) y `advertencias` avisos. */
function vistaPrevia(n: number, advertencias: number): Resumen {
  return {
    id: 'imp-demo',
    conteos: { nuevas: n, actualizadas: 0, sinCambios: 0, conError: 0, conAdvertencia: advertencias, conservados: 0 },
    errores: [],
    noNormalizadas: [],
    unidadesNuevas: [],
    advertencias: Array.from({ length: advertencias }, (_, i) => ({ hoja: 'Titulares', fila: i + 2, columna: 'celular', motivo: 'Se importa sin celular.' })),
    tags: Array.from({ length: n }, (_, i) => ({ numero: String(90000000 + i), accion: 'nuevo', pagadoHasta: '2026-12', estadoAdmin: 'activo', estatusExcel: 'OK', estadoKeyloop: 'OK', diferencia: i % 10 === 0 })),
    diferenciasEstatus: { porTag: Math.ceil(n / 10), totales: { excel: { OK: n }, keyloop: { OK: n } } },
  } as unknown as Resumen
}

async function verVistaPrevia(r: Resumen) {
  resumen = r
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeProvider theme={tema}>
        <Importacion privada="Demo Norte" />
      </ThemeProvider>
    </QueryClientProvider>,
  )
  await userEvent.upload(screen.getByTestId('archivo-importacion'), new File(['x'], 'demo.csv', { type: 'text/csv' }))
  await screen.findByText(/Vista previa: aún no se guardó nada/)
}

afterEach(cleanup)

describe('Importación: listas desplazables de la vista previa', () => {
  it('la tabla de TAGs va en una región con nombre y enfocable; título, filtro y totales quedan fuera', async () => {
    await verVistaPrevia(vistaPrevia(30, 0))
    const region = screen.getByRole('region', { name: 'TAGs de la importación, desplazable' })
    expect(region.tabIndex).toBe(0)
    expect(getComputedStyle(region).overflow).toBe('auto')
    expect(within(region).getByRole('table', { name: 'TAGs de la importación' })).toBeTruthy()
    expect(within(region).queryByRole('heading')).toBeNull()
    expect(within(region).queryByRole('checkbox')).toBeNull()
    expect(within(region).queryByText(/^Total por estado/)).toBeNull()
    for (const th of within(region).getAllByRole('columnheader')) expect(getComputedStyle(th).position).toBe('sticky')
  })

  it('«Solo diferencias» filtra dentro de la misma región', async () => {
    await verVistaPrevia(vistaPrevia(30, 0))
    const region = screen.getByRole('region', { name: 'TAGs de la importación, desplazable' })
    expect(within(region).getAllByRole('row')).toHaveLength(31)
    await userEvent.click(screen.getByRole('checkbox', { name: 'Solo diferencias (3)' }))
    expect(within(region).getAllByRole('row')).toHaveLength(4)
  })

  it('las advertencias van en una región con nombre y enfocable, con el título fuera', async () => {
    await verVistaPrevia(vistaPrevia(1, 40))
    const region = screen.getByRole('region', { name: 'Lista de advertencias, desplazable' })
    expect(region.tabIndex).toBe(0)
    expect(getComputedStyle(region).overflow).toBe('auto')
    expect(within(region).getAllByText('Se importa sin celular.')).toHaveLength(40)
    expect(within(region).queryByRole('heading')).toBeNull()
    expect(screen.getByRole('heading', { name: /^Advertencias \(40\)/ })).toBeTruthy()
  })

  it('sin advertencias no hay región desplazable vacía', async () => {
    await verVistaPrevia(vistaPrevia(1, 0))
    expect(screen.queryByRole('region', { name: 'Lista de advertencias, desplazable' })).toBeNull()
    expect(screen.getByText('Ninguna fila trae advertencias.')).toBeTruthy()
  })
})
