// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ErrorDeApi } from '../../api/errores'
import { AvisosProvider } from '../../componentes/Avisos'
import { tema } from '../../tema/tema'
import { ValorCompletable } from './Completar'

afterEach(cleanup)

// Dos datos vacíos y una acción principal: lo que la ficha le da al foco cuando se guarda.
function Ficha({ guardar, conflicto }: { guardar: (c: string, v: string) => Promise<unknown>; conflicto?: () => void }) {
  const [clientes] = useState(() => new QueryClient())
  const [celular, setCelular] = useState<string | null>(null)
  const [tenencia, setTenencia] = useState<string | null>(null)
  return (
    <ThemeProvider theme={tema}>
      <QueryClientProvider client={clientes}><AvisosProvider>
        <dl>
          <dt>Teléfono</dt>
          <dd>
            <ValorCompletable campo="celular" clave="celular" valor={celular} marcar puedeCompletar onConflicto={conflicto ?? (() => undefined)}
              onGuardar={async (v) => { await guardar('celular', v); setCelular(v) }} />
          </dd>
          <dt>Residente</dt>
          <dd>
            <ValorCompletable campo="tenencia" clave="tenencia" valor={tenencia} marcar puedeCompletar onConflicto={() => undefined}
              onGuardar={async (v) => { await guardar('tenencia', v); setTenencia(v) }} />
          </dd>
        </dl>
        <button data-accion-principal>Agregar TAG</button>
      </AvisosProvider></QueryClientProvider>
    </ThemeProvider>
  )
}

describe('Completar en línea', () => {
  it('muestra "Falta dato" con Completar nombrado por el campo', () => {
    render(<Ficha guardar={vi.fn()} />)
    expect(screen.getAllByText('Falta dato')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Completar teléfono' })).toBeTruthy()
  })

  it('Enter guarda solo ese campo y el foco pasa al siguiente Completar', async () => {
    const guardar = vi.fn().mockResolvedValue(undefined)
    render(<Ficha guardar={guardar} />)
    await userEvent.click(screen.getByRole('button', { name: 'Completar teléfono' }))
    await userEvent.keyboard('871 000 0060{Enter}')
    await waitFor(() => expect(guardar).toHaveBeenCalledWith('celular', '8710000060'))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Completar tipo de residente' })).toBe(document.activeElement))
    expect(screen.queryByRole('button', { name: 'Completar teléfono' })).toBeNull()
  })

  it('al guardar el último dato, el foco va a la acción principal', async () => {
    render(<Ficha guardar={vi.fn().mockResolvedValue(undefined)} />)
    await userEvent.click(screen.getByRole('button', { name: 'Completar tipo de residente' }))
    await userEvent.selectOptions(screen.getByLabelText('tipo de residente'), 'inquilino')
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(screen.getByText('Inquilino')).toBeTruthy())
    await userEvent.click(screen.getByRole('button', { name: 'Completar teléfono' }))
    await userEvent.keyboard('8710000060{Enter}')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Agregar TAG' })).toBe(document.activeElement))
  })

  it('Esc cancela sin guardar y devuelve el foco a Completar', async () => {
    const guardar = vi.fn()
    render(<Ficha guardar={guardar} />)
    await userEvent.click(screen.getByRole('button', { name: 'Completar teléfono' }))
    await userEvent.keyboard('8710000060{Escape}')
    expect(guardar).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Completar teléfono' })).toBe(document.activeElement))
  })

  it('un celular de 9 dígitos se rechaza junto al campo, sin llamar a la API', async () => {
    const guardar = vi.fn()
    render(<Ficha guardar={guardar} />)
    await userEvent.click(screen.getByRole('button', { name: 'Completar teléfono' }))
    await userEvent.keyboard('871000006{Enter}')
    expect((await screen.findByRole('alert')).textContent).toBe('Escriba un teléfono de 10 dígitos')
    expect(guardar).not.toHaveBeenCalled()
  })

  it('409: dice que ya estaba capturado y pide releer la ficha', async () => {
    const conflicto = vi.fn()
    const guardar = vi.fn().mockRejectedValue(new ErrorDeApi(409, { codigo: 'DATO_YA_CAPTURADO', mensaje: 'Ese dato ya está capturado: cambiarlo lo hace un supervisor.' }))
    render(<Ficha guardar={guardar} conflicto={conflicto} />)
    await userEvent.click(screen.getByRole('button', { name: 'Completar teléfono' }))
    await userEvent.keyboard('8710000060{Enter}')
    await waitFor(() => expect(conflicto).toHaveBeenCalled())
    expect(screen.getByRole('alert').textContent).toContain('ya está capturado')
  })
  it('409 de un número en uso: se queda en el campo con lo escrito, el foco y de quién es', async () => {
    const conflicto = vi.fn()
    const guardar = vi.fn().mockRejectedValue(new ErrorDeApi(409, { codigo: 'CELULAR_EN_USO', mensaje: 'Ese número ya está en uso.', detalles: { titularId: 'rosa', titular: 'Rosa Prueba' } }))
    render(<Ficha guardar={guardar} conflicto={conflicto} />)
    await userEvent.click(screen.getByRole('button', { name: 'Completar teléfono' }))
    await userEvent.keyboard('8710000060{Enter}')
    expect((await screen.findByRole('link', { name: 'Ver ficha de Rosa Prueba' })).getAttribute('href')).toBe('/titular/rosa')
    expect(screen.getByRole('alert').textContent).toContain('Ese número ya está en uso.')
    const campo = screen.getByRole('textbox') as HTMLInputElement
    expect(campo.value).toBe('8710000060')
    expect(document.activeElement).toBe(campo)
    expect(conflicto).not.toHaveBeenCalled()
  })
})
