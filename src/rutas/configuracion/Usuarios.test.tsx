// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import type { SesionVista } from '../../sesion/sesion'
import { tema } from '../../tema/tema'
import type { Usuario } from './datos'
import { Usuarios } from './Usuarios'

const cambios: { ruta: string; cuerpo: unknown }[] = []
let responder: () => Response | Promise<Response>
const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })

const PRIVADA = { id: 'p-norte', nombre: 'Demo Norte' }
const ADMIN: Usuario = { id: 'u-admin', usuario: 'admin.demo', nombre: 'Admin Demo', rol: 'administrador', activo: true, privadaIds: [] }
const CAJERA: Usuario = { id: 'u-caja', usuario: 'caja.norte', nombre: 'Caja Norte', rol: 'cajero', activo: true, privadaIds: [PRIVADA.id] }
const SESION = { usuario: ADMIN, empresa: { nombre: 'Demo' }, privadas: [PRIVADA], privadaActiva: PRIVADA, requiereElegirPrivada: false } as unknown as SesionVista
const NUEVA = 'clave-de-prueba-1'

vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const falsa = async (entrada: Request) => {
    if (entrada.method === 'GET') return json(200, [ADMIN, CAJERA])
    cambios.push({ ruta: `${entrada.method} ${new URL(entrada.url).pathname}`, cuerpo: await entrada.clone().json() })
    return responder()
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})

async function montar() {
  const clientes = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={clientes}>
      <ThemeProvider theme={tema}>
        <AvisosProvider>
          <Usuarios sesion={SESION} />
        </AvisosProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  )
  const restablecer = await screen.findByRole('button', { name: 'Restablecer contraseña de caja.norte' })
  return { clientes, restablecer }
}

async function abrir() {
  const { clientes, restablecer } = await montar()
  await userEvent.click(restablecer)
  return { clientes, dialogo: within(screen.getByRole('dialog', { name: 'Restablecer contraseña' })) }
}
type Dialogo = Awaited<ReturnType<typeof abrir>>['dialogo']

function llenar(d: Dialogo, nueva: string, confirmar = nueva) {
  fireEvent.change(d.getByLabelText('Contraseña nueva'), { target: { value: nueva } })
  fireEvent.change(d.getByLabelText('Confirmar contraseña nueva'), { target: { value: confirmar } })
}
const guardar = (d: Dialogo) => userEvent.click(d.getByRole('button', { name: 'Guardar contraseña' }))
const cerrado = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

afterEach(() => {
  cleanup()
  onlineManager.setOnline(true)
  cambios.length = 0
})

describe('Restablecer contraseña de otro usuario', () => {
  it('no se ofrece en la fila propia', async () => {
    await abrir()
    expect(screen.queryByRole('button', { name: 'Restablecer contraseña de admin.demo', hidden: true })).toBeNull()
    expect(screen.getByRole('button', { name: 'Desactivar admin.demo', hidden: true })).toBeTruthy()
  })

  it('dice a quién se le cambia, avisa del cierre de sesiones y oculta los campos', async () => {
    const { dialogo } = await abrir()
    expect(dialogo.getByText('Caja Norte').parentElement?.textContent).toBe('Vas a cambiar la contraseña de Caja Norte (caja.norte).')
    expect(dialogo.getByText(/se cierran sus sesiones abiertas/)).toBeTruthy()
    for (const n of ['Contraseña nueva', 'Confirmar contraseña nueva']) {
      expect(dialogo.getByLabelText(n).getAttribute('type')).toBe('password')
      expect(dialogo.getByLabelText(n).getAttribute('autocomplete')).toBe('new-password')
    }
  })

  it('manda solo la contraseña, cierra, avisa y no la deja en la caché', async () => {
    responder = () => json(200, CAJERA)
    const { clientes, dialogo } = await abrir()
    llenar(dialogo, NUEVA)
    await guardar(dialogo)
    expect(await screen.findByText('Contraseña de caja.norte cambiada. Se cerraron sus sesiones.')).toBeTruthy()
    await cerrado()
    expect(cambios).toEqual([{ ruta: 'PATCH /api/v1/usuarios/u-caja', cuerpo: { contrasena: NUEVA } }])
    await waitFor(() => expect(clientes.getMutationCache().getAll()).toEqual([]))
    expect(JSON.stringify(clientes.getQueryCache().getAll().map((q) => [q.queryKey, q.state.data]))).not.toContain(NUEVA)

    await userEvent.click(screen.getByRole('button', { name: 'Restablecer contraseña de caja.norte' }))
    expect(screen.getByLabelText<HTMLInputElement>('Contraseña nueva').value).toBe('')
  })

  it('el error de la API se ve en el diálogo y se puede reintentar', async () => {
    responder = () => json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró lo que buscas.' })
    const { dialogo } = await abrir()
    llenar(dialogo, NUEVA)
    await guardar(dialogo)
    expect((await dialogo.findByRole('alert')).textContent).toBe('No se encontró lo que buscas.')
    responder = () => json(200, CAJERA)
    await guardar(dialogo)
    await cerrado()
    expect(cambios).toHaveLength(2)
  })

  it.each([
    ['11 caracteres', '12345678901', '12345678901', 'Faltan caracteres: mínimo 12.', 'Contraseña nueva'],
    ['más de 200', 'a'.repeat(201), 'a'.repeat(201), 'Usa 200 caracteres o menos.', 'Contraseña nueva'],
    ['no coinciden', NUEVA, `${NUEVA}x`, 'Las contraseñas no coinciden.', 'Confirmar contraseña nueva'],
  ])('%s: no llama a la API y enfoca el campo', async (_, nueva, confirmar, mensaje, campo) => {
    const { dialogo } = await abrir()
    llenar(dialogo, nueva, confirmar)
    await guardar(dialogo)
    expect(dialogo.getByRole('alert').textContent).toBe(mensaje)
    expect(document.activeElement).toBe(dialogo.getByLabelText(campo))
    expect(cambios).toEqual([])
  })

  it('acepta justo 12 caracteres', async () => {
    responder = () => json(200, CAJERA)
    const { dialogo } = await abrir()
    llenar(dialogo, '123456789012')
    await guardar(dialogo)
    await cerrado()
    expect(cambios).toHaveLength(1)
  })

  it('un doble envío manda una sola petición y no se cierra mientras guarda', async () => {
    let terminar: (r: Response) => void = () => undefined
    responder = () => new Promise<Response>((r) => { terminar = r })
    const { dialogo } = await abrir()
    llenar(dialogo, NUEVA)
    const formulario = dialogo.getByRole('button', { name: 'Guardar contraseña' }).closest('form')!
    // Dos eventos en el mismo lote, antes de que React deshabilite el botón.
    const envio = () => formulario.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    envio()
    envio()
    expect((await dialogo.findByRole<HTMLButtonElement>('button', { name: 'Guardando…' })).disabled).toBe(true)
    expect(dialogo.getByRole<HTMLButtonElement>('button', { name: 'Cancelar' }).disabled).toBe(true)
    // Lo que se está mandando no se puede editar.
    await userEvent.type(dialogo.getByLabelText('Contraseña nueva'), 'x')
    expect(dialogo.getByLabelText<HTMLInputElement>('Contraseña nueva').value).toBe(NUEVA)
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('dialog')).toBeTruthy()
    await waitFor(() => expect(cambios).toHaveLength(1))
    terminar(json(200, CAJERA))
    await cerrado()
    expect(cambios).toHaveLength(1)
  })

  it('al volver a enviar quita el error anterior de la API, aunque falle la validación', async () => {
    responder = () => json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró lo que buscas.' })
    const { dialogo } = await abrir()
    llenar(dialogo, NUEVA)
    await guardar(dialogo)
    await dialogo.findByText('No se encontró lo que buscas.')
    llenar(dialogo, 'corta')
    await guardar(dialogo)
    await waitFor(() => expect(dialogo.queryByText('No se encontró lo que buscas.')).toBeNull())
    expect(dialogo.getByText('Faltan caracteres: mínimo 12.')).toBeTruthy()
    expect(cambios).toHaveLength(1)
  })

  it('sin red muestra el error, se puede cerrar y no manda nada al volver la conexión', async () => {
    responder = () => Promise.reject(new TypeError('Failed to fetch'))
    const { clientes, dialogo } = await abrir()
    onlineManager.setOnline(false)
    llenar(dialogo, NUEVA)
    await guardar(dialogo)
    expect((await dialogo.findByRole('alert')).textContent).toMatch(/conexión/i)
    expect(cambios).toHaveLength(1)
    await userEvent.click(dialogo.getByRole('button', { name: 'Cancelar' }))
    await cerrado()
    onlineManager.setOnline(true)
    await clientes.resumePausedMutations()
    expect(cambios).toHaveLength(1)
  })

  it('Cancelar cierra sin llamar a la API', async () => {
    const { dialogo } = await abrir()
    llenar(dialogo, NUEVA)
    await userEvent.click(dialogo.getByRole('button', { name: 'Cancelar' }))
    await cerrado()
    expect(cambios).toEqual([])
  })
})

describe('Alta de usuario', () => {
  it('la contraseña inicial lleva 12 caracteres: con 11 avisa y no deja crear; con 12 la manda', async () => {
    responder = () => json(201, CAJERA)
    await montar()
    fireEvent.change(screen.getByLabelText('Usuario'), { target: { value: 'caja.nueva' } })
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Caja Nueva' } })
    await userEvent.click(screen.getByRole('checkbox', { name: 'Demo Norte' }))
    const campo = screen.getByLabelText('Contraseña inicial (mínimo 12 caracteres)')
    const crear = screen.getByRole<HTMLButtonElement>('button', { name: 'Crear usuario' })

    fireEvent.change(campo, { target: { value: 'x'.repeat(11) } })
    expect(screen.getByText('Faltan caracteres: mínimo 12.')).toBeTruthy()
    expect(crear.disabled).toBe(true)

    fireEvent.change(campo, { target: { value: 'x'.repeat(12) } })
    expect(screen.queryByText('Faltan caracteres: mínimo 12.')).toBeNull()
    await userEvent.click(crear)
    await waitFor(() => expect(cambios).toEqual([{ ruta: 'POST /api/v1/usuarios', cuerpo: { usuario: 'caja.nueva', nombre: 'Caja Nueva', rol: 'cajero', contrasena: 'x'.repeat(12), privadaIds: [PRIVADA.id] } }]))
  })
})
