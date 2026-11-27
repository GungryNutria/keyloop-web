// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import { DatosSinGuardarProvider, useDeclararSinGuardar } from '../../componentes/DatosSinGuardar'
import type { SesionVista } from '../../sesion/sesion'
import { tema } from '../../tema/tema'
import { SelectorPrivada } from './SelectorPrivada'

const elegirPrivada = vi.fn()
vi.mock('../../sesion/sesion', async (original) => ({
  ...(await original<typeof import('../../sesion/sesion')>()),
  elegirPrivada: (id: string) => elegirPrivada(id),
}))

const NORTE = { id: 'n', nombre: 'Demo Norte' }
const SUR = { id: 's', nombre: 'Demo Sur' }

const sesion = (privadas = [NORTE, SUR]): SesionVista => ({
  usuario: { id: 'u', nombre: 'admin.demo', rol: 'administrador' },
  empresa: { id: 'e', nombre: 'Accesos Demo' },
  privadas,
  privadaActiva: { ...NORTE, tieneLogo: false },
  requiereElegirPrivada: false,
})

// Una "pantalla" con trabajo sin guardar, como lo será el cobro (T-24).
function CobroEnCurso() {
  useDeclararSinGuardar('El cobro en curso se descarta: María Ejemplo, 2 TAGs, $360.00 sin confirmar.')
  return null
}

function montar(opciones: { sinGuardar: boolean; privadas?: typeof NORTE[] }) {
  cleanup()
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeProvider theme={tema}>
        <MemoryRouter>
          <AvisosProvider>
            <DatosSinGuardarProvider>
              {opciones.sinGuardar && <CobroEnCurso />}
              <SelectorPrivada sesion={sesion(opciones.privadas)} abierto onAbrir={() => undefined} onCerrar={() => undefined} />
            </DatosSinGuardarProvider>
          </AvisosProvider>
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  )
}

afterEach(() => {
  elegirPrivada.mockReset()
  cleanup()
})

describe('SelectorPrivada: cambio con trabajo sin guardar (AC-UX-70)', () => {
  it('con un cobro en curso pide confirmar y dice qué se descarta; el foco inicial es "Seguir"', async () => {
    montar({ sinGuardar: true })
    await userEvent.click(screen.getByRole('menuitem', { name: /Demo Sur/ }))

    const dialogo = await screen.findByRole('dialog', { name: 'Cambiar a Demo Sur' })
    expect(dialogo.textContent).toContain('El cobro en curso se descarta: María Ejemplo, 2 TAGs, $360.00 sin confirmar.')
    expect(dialogo.textContent).toContain('Los tickets en espera de Demo Norte no se pierden')
    expect(elegirPrivada).not.toHaveBeenCalled()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Seguir en Demo Norte' })))
  })

  it('"Seguir en Demo Norte" deja todo intacto', async () => {
    montar({ sinGuardar: true })
    await userEvent.click(screen.getByRole('menuitem', { name: /Demo Sur/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Seguir en Demo Norte' }))
    expect(elegirPrivada).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('"Cambiar y descartar" cambia de privada y avisa', async () => {
    elegirPrivada.mockResolvedValue({ ...sesion(), privadaActiva: { ...SUR, tieneLogo: false } })
    montar({ sinGuardar: true })
    await userEvent.click(screen.getByRole('menuitem', { name: /Demo Sur/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Cambiar y descartar' }))
    expect(elegirPrivada).toHaveBeenCalledWith('s')
    expect(await screen.findByText('Ahora trabajas en Demo Sur')).toBeTruthy()
  })

  it('sin trabajo sin guardar cambia directo, sin confirmación', async () => {
    elegirPrivada.mockResolvedValue({ ...sesion(), privadaActiva: { ...SUR, tieneLogo: false } })
    montar({ sinGuardar: false })
    await userEvent.click(screen.getByRole('menuitem', { name: /Demo Sur/ }))
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(elegirPrivada).toHaveBeenCalledWith('s'))
  })

  it('con una sola privada el bloque no es interactivo: sin botón, sin menú', () => {
    montar({ sinGuardar: false, privadas: [NORTE] })
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('menu')).toBeNull()
    expect(screen.getByTestId('privada-activa').textContent).toContain('Demo Norte')
  })
})
