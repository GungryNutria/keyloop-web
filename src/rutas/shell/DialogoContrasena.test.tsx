// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ErrorDeApi } from '../../api/errores'
import { AvisosProvider } from '../../componentes/Avisos'
import { tema } from '../../tema/tema'
import { DialogoContrasena, errorDeContrasena, validar } from './DialogoContrasena'

const cambiar = vi.fn()
vi.mock('../../sesion/sesion', async (original) => ({
  ...(await original<typeof import('../../sesion/sesion')>()),
  cambiarContrasena: (a: string, n: string) => cambiar(a, n),
}))

const NUEVA = 'otra-clave-larga-1'

function montar() {
  const onCerrar = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeProvider theme={tema}>
        <AvisosProvider>
          <DialogoContrasena onCerrar={onCerrar} />
        </AvisosProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  )
  return onCerrar
}

async function llenar(actual: string, nueva: string, confirmar: string) {
  if (actual) await userEvent.type(screen.getByLabelText('Contraseña actual'), actual)
  if (nueva) await userEvent.type(screen.getByLabelText('Contraseña nueva'), nueva)
  if (confirmar) await userEvent.type(screen.getByLabelText('Confirmar contraseña nueva'), confirmar)
}

const guardar = () => userEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }))
const api = (estado: number, codigo: string, mensaje = 'x', campos?: { campo: string; codigo: string; mensaje: string }[]) =>
  new ErrorDeApi(estado, { codigo, mensaje, campos })

afterEach(() => {
  cambiar.mockReset()
  cleanup()
})

describe('validar', () => {
  it('exige actual, 12 o más caracteres, distinta de la actual y que coincida', () => {
    expect(validar('', 'corta', 'otra')).toEqual({
      actual: 'Escribe tu contraseña actual.',
      nueva: 'Usa 12 caracteres o más.',
      confirmar: 'Las contraseñas no coinciden.',
    })
    expect(validar('a'.repeat(12), 'a'.repeat(12), 'a'.repeat(12)).nueva).toMatch(/distinta/)
    expect(validar('vieja', NUEVA, NUEVA)).toEqual({})
    expect(validar('vieja', '12345678901', '12345678901').nueva).toBe('Usa 12 caracteres o más.')
    expect(validar('vieja', '123456789012', '123456789012')).toEqual({})
  })
})

describe('errorDeContrasena', () => {
  it('traduce 422, 429, 400 en nueva y lo demás', () => {
    expect(errorDeContrasena(api(422, 'CONTRASENA_INCORRECTA'))).toEqual({ campo: 'actual', texto: 'La contraseña actual no es correcta.' })
    expect(errorDeContrasena(api(429, 'DEMASIADOS_INTENTOS')).campo).toBeNull()
    expect(errorDeContrasena(api(429, 'DEMASIADOS_INTENTOS')).texto).toMatch(/15 minutos/)
    expect(errorDeContrasena(api(400, 'VALIDACION', 'x', [{ campo: 'nueva', codigo: 'igual', mensaje: 'Debe ser distinta.' }]))).toEqual({ campo: 'nueva', texto: 'Debe ser distinta.' })
    expect(errorDeContrasena(api(0, 'SIN_CONEXION', 'Sin conexión.'))).toEqual({ campo: null, texto: 'Sin conexión.' })
    expect(errorDeContrasena(new Error('x')).texto).toBe('Algo salió mal. Reintenta.')
  })
})

describe('DialogoContrasena', () => {
  it('el foco inicial es la contraseña actual y los campos están ocultos', async () => {
    montar()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Contraseña actual')))
    for (const n of ['Contraseña actual', 'Contraseña nueva', 'Confirmar contraseña nueva']) {
      expect(screen.getByLabelText(n).getAttribute('type')).toBe('password')
    }
  })

  it('el botón de ojo muestra y oculta solo su campo', async () => {
    montar()
    const ojo = screen.getByRole('button', { name: 'Mostrar contraseña nueva' })
    await userEvent.click(ojo)
    expect(screen.getByLabelText('Contraseña nueva').getAttribute('type')).toBe('text')
    expect(screen.getByLabelText('Contraseña actual').getAttribute('type')).toBe('password')
    expect(screen.getByRole('button', { name: 'Ocultar contraseña nueva' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('con menos de 12 caracteres no llama a la API y deja el foco en el campo', async () => {
    montar()
    await llenar('vieja-clave', 'corta', 'corta')
    await guardar()
    expect(cambiar).not.toHaveBeenCalled()
    expect(screen.getByText('Usa 12 caracteres o más.')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByLabelText('Contraseña nueva'))
  })

  it('si no coinciden no llama a la API', async () => {
    montar()
    await llenar('vieja-clave', NUEVA, NUEVA + 'x')
    await guardar()
    expect(cambiar).not.toHaveBeenCalled()
    expect(screen.getByText('Las contraseñas no coinciden.')).toBeTruthy()
  })

  it('guarda, cierra y avisa cuántas sesiones se cerraron', async () => {
    cambiar.mockResolvedValue({ sesionesCerradas: 2 })
    const onCerrar = montar()
    await llenar('vieja-clave', NUEVA, NUEVA)
    await guardar()
    expect(cambiar).toHaveBeenCalledWith('vieja-clave', NUEVA)
    await waitFor(() => expect(onCerrar).toHaveBeenCalled())
    expect(await screen.findByText('Contraseña cambiada. Se cerraron 2 sesiones más.')).toBeTruthy()
  })

  it('422: error en la contraseña actual, con el foco ahí y el diálogo abierto', async () => {
    cambiar.mockRejectedValue(api(422, 'CONTRASENA_INCORRECTA'))
    const onCerrar = montar()
    await llenar('mal', NUEVA, NUEVA)
    await guardar()
    expect((await screen.findByRole('alert')).textContent).toBe('La contraseña actual no es correcta.')
    expect(document.activeElement).toBe(screen.getByLabelText('Contraseña actual'))
    expect(onCerrar).not.toHaveBeenCalled()
  })

  it('429: mensaje general de espera', async () => {
    cambiar.mockRejectedValue(api(429, 'DEMASIADOS_INTENTOS'))
    montar()
    await llenar('mal', NUEVA, NUEVA)
    await guardar()
    expect((await screen.findByRole('alert')).textContent).toMatch(/Demasiados intentos fallidos.*15 minutos/)
  })
})
