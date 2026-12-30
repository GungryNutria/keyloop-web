// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { claveSesion } from '../../sesion/sesion'
import { tema } from '../../tema/tema'
import { Alta } from './Alta'
import { AVISO_ALTA } from './guardarAlta'

// Spec 038, fix A (A6, A7 y el 409): el Guardar del alta contra una API que respeta la llave como keyloop-api: con una ya usada devuelve la
// ficha guardada sin mirar el cuerpo. Datos ficticios.

type Respuesta = 'normal' | 'se-pierde' | { estado: number; codigo?: string; mensaje?: string }
const envios: { llave: string | null; nombre: string }[] = []
const guardados = new Map<string, string>()
let respuestas: Respuesta[] = []
const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })

vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const falsa = async (entrada: Request) => {
    // Sin almacén de documentos en la privada (spec 050, D1): el alta no lleva el paso.
    if (entrada.url.includes('/altas-en-espera/')) return json(409, { codigo: 'DOCUMENTOS_APAGADOS', mensaje: 'Sin almacén.' })
    const { nombre } = (await entrada.clone().json()) as { nombre: string }
    const llave = entrada.headers.get('Idempotency-Key')
    envios.push({ llave, nombre })
    const r = respuestas.shift() ?? 'normal'
    if (typeof r === 'object') return r.codigo ? json(r.estado, { codigo: r.codigo, mensaje: r.mensaje }) : new Response('x', { status: r.estado })
    const clave = llave ?? `sin-llave-${envios.length}`
    if (!guardados.has(clave)) guardados.set(clave, nombre)
    if (r === 'se-pierde') throw new TypeError('Failed to fetch')
    return json(201, { id: clave, nombre: guardados.get(clave) })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})

afterEach(() => { cleanup(); envios.length = 0; guardados.clear(); respuestas = [] })

const boton = (name: RegExp) => screen.getByRole('button', { name })
const avisos = () => screen.queryAllByRole('alert').map((a) => a.textContent)

async function hastaElResumen() {
  const usuario = userEvent.setup()
  const clientes = new QueryClient()
  clientes.setQueryData(claveSesion, { usuario: { id: 'u1', nombre: 'caja.norte', rol: 'cajero' } })
  render(
    <QueryClientProvider client={clientes}>
      <ThemeProvider theme={tema}>
        <MemoryRouter initialEntries={['/alta']}>
          <Routes><Route path="/alta" element={<Alta />} /><Route path="/titular/:id" element={<p>Ficha abierta</p>} /></Routes>
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  )
  await usuario.click(boton(/^Visita programada$/))
  await usuario.type(screen.getByLabelText('Nombre'), 'Visita Ejemplo')
  await usuario.type(screen.getByLabelText('Teléfono (WhatsApp)'), '5555550102')
  await alResumen(usuario)
  return usuario
}
async function alResumen(usuario: ReturnType<typeof userEvent.setup>) {
  for (const paso of [/^Vehículos de/, /^TAGs de/, /^Resumen/]) {
    await usuario.click(boton(/^Siguiente/))
    await screen.findByRole('heading', { name: paso })
  }
}
async function cambiarNombre(usuario: ReturnType<typeof userEvent.setup>, nombre: string) {
  for (let i = 0; i < 3; i++) await usuario.click(boton(/^(Volver|Atrás)/))
  await usuario.clear(screen.getByLabelText('Nombre'))
  await usuario.type(screen.getByLabelText('Nombre'), nombre)
  await alResumen(usuario)
}

describe('Guardar del alta con Idempotency-Key (spec 038, fix A)', () => {
  it('A6: se guardó y la respuesta se perdió; Guardar otra vez manda la misma llave y no crea a otra persona', async () => {
    respuestas = ['se-pierde']
    const usuario = await hastaElResumen()
    await usuario.click(boton(/^Guardar/))
    await waitFor(() => expect(avisos()).toEqual([AVISO_ALTA.reintentar]))
    await usuario.click(boton(/^Guardar/))
    await screen.findByText('Ficha abierta')
    expect(envios).toHaveLength(2)
    expect(envios[0]!.llave).toMatch(/^.{1,100}$/)
    expect(envios[1]!.llave).toBe(envios[0]!.llave)
    expect(guardados.size).toBe(1)
  })

  it('A7: tras un envío en duda, editar un dato conserva el aviso de buscar y estrena llave', async () => {
    respuestas = ['se-pierde']
    const usuario = await hastaElResumen()
    await usuario.click(boton(/^Guardar/))
    await waitFor(() => expect(avisos()).toEqual([AVISO_ALTA.reintentar]))
    await cambiarNombre(usuario, 'Visita Corregida')
    expect(avisos()).toEqual([AVISO_ALTA.buscar])
    await usuario.click(boton(/^Guardar/))
    await screen.findByText('Ficha abierta')
    expect(envios.map((e) => e.nombre)).toEqual(['Visita Ejemplo', 'Visita Corregida'])
    expect(envios[1]!.llave).not.toBe(envios[0]!.llave)
    expect([...guardados.values()]).toContain('Visita Corregida')
  })

  it('editar y dejar los datos como estaban regresa a la primera llave: tampoco duplica', async () => {
    respuestas = ['se-pierde', { estado: 422, codigo: 'NOMBRE_INVALIDO', mensaje: 'Ese nombre no se acepta.' }]
    const usuario = await hastaElResumen()
    await usuario.click(boton(/^Guardar/))
    await waitFor(() => expect(avisos()).toHaveLength(1))
    await cambiarNombre(usuario, 'Visita Corregida')
    await usuario.click(boton(/^Guardar/))
    // El segundo se rechazó, pero del primero se sigue sin saber.
    await waitFor(() => expect(avisos()).toEqual(['Ese nombre no se acepta.', AVISO_ALTA.buscar]))
    await cambiarNombre(usuario, 'Visita Ejemplo')
    await usuario.click(boton(/^Guardar/))
    await screen.findByText('Ficha abierta')
    expect(envios[2]!.llave).toBe(envios[0]!.llave)
    expect([...guardados.values()]).toEqual(['Visita Ejemplo'])
  })

  it('409 SOLICITUD_EN_CURSO: lo dice con su texto y el reintento lleva la misma llave', async () => {
    respuestas = [{ estado: 409, codigo: 'SOLICITUD_EN_CURSO', mensaje: 'Esa alta ya se está registrando; vuelve a intentar con la misma llave.' }]
    const usuario = await hastaElResumen()
    await usuario.click(boton(/^Guardar/))
    await waitFor(() => expect(avisos()).toEqual([AVISO_ALTA.enCurso]))
    await usuario.click(boton(/^Guardar/))
    await screen.findByText('Ficha abierta')
    expect(envios[1]!.llave).toBe(envios[0]!.llave)
  })

  it('409 ELEGIR_PRIVADA tras un envío en duda: no borra la duda, y el reintento lleva la misma llave', async () => {
    respuestas = ['se-pierde', { estado: 409, codigo: 'ELEGIR_PRIVADA', mensaje: 'Elige una privada para continuar.' }]
    const usuario = await hastaElResumen()
    await usuario.click(boton(/^Guardar/))
    await waitFor(() => expect(avisos()).toEqual([AVISO_ALTA.reintentar]))
    await usuario.click(boton(/^Guardar/))
    await waitFor(() => expect(avisos()).toEqual(['Elige una privada para continuar.', AVISO_ALTA.reintentar]))
    await usuario.click(boton(/^Guardar/))
    await screen.findByText('Ficha abierta')
    expect(new Set(envios.map((e) => e.llave)).size).toBe(1)
    expect(guardados.size).toBe(1)
  })

  it('un rechazo de la API sale con su mensaje, sin aviso de duda; un 503 sí deja la duda', async () => {
    respuestas = [{ estado: 422, codigo: 'NOMBRE_INVALIDO', mensaje: 'Ese nombre no se acepta.' }, { estado: 503 }]
    const usuario = await hastaElResumen()
    await usuario.click(boton(/^Guardar/))
    await waitFor(() => expect(avisos()).toEqual(['Ese nombre no se acepta.']))
    await usuario.click(boton(/^Guardar/))
    await waitFor(() => expect(avisos()).toEqual([AVISO_ALTA.reintentar]))
  })
})
