// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { claveSesion } from '../../sesion/sesion'
import { tema } from '../../tema/tema'
import { Alta } from './Alta'

// Spec 040 (A1, A4 a A8 y A10): lo obligatorio del alta y lo que se manda. API simulada y datos ficticios.
const altas: Record<string, unknown>[] = []
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const falsa = async (entrada: Request) => {
    // Facturación apagada (404): sin esto el catálogo falla tras los reintentos y su aviso se suma a los alerts.
    if (entrada.url.includes('/catalogos/fiscales')) return new Response(JSON.stringify({ mensaje: 'No existe' }), { status: 404, headers: { 'Content-Type': 'application/json' } })
    // Sin almacén de documentos en la privada (spec 050, D1): el alta no lleva el paso; el paso se prueba en `AltaDocumentos.test.tsx`.
    if (entrada.url.includes('/altas-en-espera/')) return new Response(JSON.stringify({ codigo: 'DOCUMENTOS_APAGADOS', mensaje: 'Sin almacén.' }), { status: 409, headers: { 'Content-Type': 'application/json' } })
    altas.push((await entrada.clone().json()) as Record<string, unknown>)
    return new Response(JSON.stringify({ id: 'n1' }), { status: 201, headers: { 'Content-Type': 'application/json' } })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})
afterEach(() => { cleanup(); altas.length = 0 })

type Usuario = ReturnType<typeof userEvent.setup>
function montar(tipo: string): Promise<Usuario> {
  const clientes = new QueryClient()
  clientes.setQueryData(claveSesion, { usuario: { id: 'u1', nombre: 'super.norte', rol: 'supervisor' } })
  render(
    <QueryClientProvider client={clientes}>
      <ThemeProvider theme={tema}>
        <MemoryRouter initialEntries={['/alta']}>
          <Routes><Route path="/alta" element={<Alta />} /><Route path="/titular/:id" element={<p>Ficha abierta</p>} /></Routes>
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  )
  const u = userEvent.setup({ pointerEventsCheck: 0 })
  return u.click(screen.getByRole('button', { name: tipo })).then(() => u)
}
const boton = (name: RegExp | string) => screen.getByRole('button', { name })
const campo = (etiqueta: string) => screen.getByLabelText<HTMLInputElement>(etiqueta)
const TELEFONO = 'Teléfono (WhatsApp)'
const errores = () => screen.queryAllByRole('alert').map((a) => a.textContent)
const siguiente = (u: Usuario) => u.click(boton(/^Siguiente/))
async function guardar(u: Usuario) {
  for (const paso of [/^Vehículos de/, /^TAGs de/, /^Resumen/]) {
    await siguiente(u)
    await screen.findByRole('heading', { name: paso })
  }
}

describe('teléfono obligatorio en todos los tipos (A4, A6)', () => {
  it.each(['Residente', 'Proveedor', 'Escolar', 'Visita programada', 'Personal especial'])('%s', async (tipo) => {
    const u = await montar(tipo)
    await u.type(campo('Nombre'), 'Persona Ejemplo')
    await siguiente(u)
    expect(errores()).toContain('Escriba un teléfono de 10 dígitos')
    await waitFor(() => expect(document.activeElement).toBe(campo(TELEFONO)))
  })
})

describe('residente: tipo de residente obligatorio en el alta', () => {
  it('sin elegirlo no avanza; no hay «Sin indicar» y al elegirlo el error se va', async () => {
    const u = await montar('Residente')
    expect(screen.queryByLabelText('Tipo de residente (opcional)')).toBeNull()
    expect(campo('Tipo de residente').textContent).toBe('Elige…')
    await u.type(campo('Nombre'), 'Lucía Ejemplo')
    await u.type(campo(TELEFONO), '5555550102')
    await siguiente(u)
    // Sin toEqual: el aviso de facturación de la API simulada puede sumarse a los alerts.
    expect(errores()).toContain('Elige el tipo de residente.')
    expect(errores()).toContain('Elige la unidad o crea una.')
    expect(campo('Tipo de residente').getAttribute('aria-invalid')).toBe('true')
    await waitFor(() => expect(document.activeElement).toBe(campo('Tipo de residente')))
    await u.click(campo('Tipo de residente'))
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Propietario', 'Inquilino'])
    await u.click(screen.getByRole('option', { name: 'Inquilino' }))
    expect(campo('Tipo de residente').textContent).toBe('Inquilino')
    await siguiente(u)
    expect(errores()).not.toContain('Elige el tipo de residente.')
    expect(errores()).toContain('Elige la unidad o crea una.')
    expect(screen.getByRole('status').textContent).toContain('Paso 1')
  })
})

describe('escolar (A7 y A8)', () => {
  const elegir = (u: Usuario, quien: string) => u.click(within(screen.getByRole('group', { name: 'Relación con la escuela' })).getByRole('button', { name: quien }))

  it('sin elegir la relación no pide nada más; el padre lleva alumno y nivel, y el personal escolar, la escuela', async () => {
    const u = await montar('Escolar')
    for (const c of ['Alumno', 'Nivel', 'Escuela']) expect(screen.queryByLabelText(c)).toBeNull()
    await elegir(u, 'Padre de familia')
    expect(document.activeElement).toBe(boton('Padre de familia'))
    expect(campo('Alumno')).toBeTruthy()
    expect(campo('Nivel').textContent).toBe('Elige…')
    expect(screen.queryByLabelText('Escuela')).toBeNull()
    await elegir(u, 'Personal escolar')
    expect(campo('Escuela')).toBeTruthy()
    for (const c of ['Alumno', 'Nivel']) expect(screen.queryByLabelText(c)).toBeNull()
  })

  it('padre: sin alumno ni nivel no avanza; lo escrito como personal se conserva pero no se manda', async () => {
    const u = await montar('Escolar')
    await u.type(campo('Nombre'), 'Sofía Ejemplo')
    await u.type(campo(TELEFONO), '5555550102')
    await elegir(u, 'Personal escolar')
    await u.type(campo('Escuela'), 'Colegio Demo')
    await elegir(u, 'Padre de familia')
    await siguiente(u)
    expect(errores()).toEqual(['Falta el nombre del alumno.', 'Elige el nivel.'])
    await waitFor(() => expect(document.activeElement).toBe(campo('Alumno')))
    await u.type(campo('Alumno'), 'Mateo Ejemplo')
    await u.click(campo('Nivel'))
    await u.click(screen.getByRole('option', { name: 'Primaria' }))
    await elegir(u, 'Personal escolar')
    expect(campo('Escuela').value).toBe('Colegio Demo')
    await elegir(u, 'Padre de familia')
    await guardar(u)
    expect(screen.queryByText('Escuela')).toBeNull()
    await u.click(boton(/^Guardar/))
    await screen.findByText('Ficha abierta')
    expect(altas).toEqual([{ tipo: 'escolar', nombre: 'Sofía Ejemplo', celular: '5555550102', puesto: 'padre de familia', alumno: 'Mateo Ejemplo', nivel: 'primaria' }])
  })

  it('personal escolar: solo la escuela, obligatoria', async () => {
    const u = await montar('Escolar')
    await u.type(campo('Nombre'), 'Docente Ejemplo')
    await u.type(campo(TELEFONO), '5555550102')
    await elegir(u, 'Padre de familia')
    await u.type(campo('Alumno'), 'Mateo Ejemplo')
    await elegir(u, 'Personal escolar')
    await siguiente(u)
    expect(errores()).toEqual(['Falta la escuela.'])
    await u.type(campo('Escuela'), 'Colegio Demo')
    await guardar(u)
    await u.click(boton(/^Guardar/))
    await screen.findByText('Ficha abierta')
    expect(altas).toEqual([{ tipo: 'escolar', nombre: 'Docente Ejemplo', celular: '5555550102', puesto: 'docente', escuela: 'Colegio Demo' }])
  })
})

describe('dependencia o motivo (A10)', () => {
  it('personal especial: obligatorio', async () => {
    const u = await montar('Personal especial')
    await u.type(campo('Nombre'), 'Oficial Ejemplo')
    await u.type(campo(TELEFONO), '5555550102')
    await siguiente(u)
    expect(errores()).toEqual(['Falta la dependencia o el motivo.'])
    await waitFor(() => expect(document.activeElement).toBe(campo('Dependencia o motivo')))
    await u.type(campo('Dependencia o motivo'), 'Bomberos')
    await guardar(u)
    await u.click(boton(/^Guardar/))
    await screen.findByText('Ficha abierta')
    expect(altas).toEqual([{ tipo: 'personal_especial', nombre: 'Oficial Ejemplo', celular: '5555550102', dependenciaMotivo: 'Bomberos' }])
  })

  it('visita programada: sigue opcional', async () => {
    const u = await montar('Visita programada')
    await u.type(campo('Nombre'), 'Visita Ejemplo')
    await u.type(campo(TELEFONO), '5555550102')
    expect(campo('Dependencia o motivo (opcional)')).toBeTruthy()
    await guardar(u)
  })
})

describe('captura del teléfono y de las placas (A1 y A5)', () => {
  it('las letras no se escriben, se detiene en 10 y lo pegado con lada deja los 10 correctos', async () => {
    const u = await montar('Visita programada')
    const t = campo(TELEFONO)
    expect(t.hasAttribute('maxlength')).toBe(false)
    await u.type(t, '81a1b00c000012345')
    expect(t.value).toBe('8110000001')
    await u.clear(t)
    await u.click(t)
    await u.paste('+52 81 1000-0002')
    expect(t.value).toBe('8110000002')
    await u.clear(t)
    await u.paste('81 1000 0002 34')
    expect(t.value).toBe('')
    expect(errores()).toEqual(['Lo pegado no es un teléfono de 10 dígitos.'])
    await u.type(t, '+528110000003')
    expect(t.value).toBe('8110000003')
    expect(errores()).toEqual([])
  })

  it('tecleado con lada y sin «+» llega a los 10 correctos', async () => {
    const u = await montar('Visita programada')
    await u.type(campo(TELEFONO), '52 81 1234 5678')
    expect(campo(TELEFONO).value).toBe('8112345678')
  })

  it('al corregir a la mitad, el cursor no brinca al final', async () => {
    const u = await montar('Visita programada')
    const t = campo(TELEFONO)
    const en = async (valor: string, cursor: number, teclas: string) => {
      await u.clear(t)
      await u.type(t, valor)
      await u.type(t, teclas, { initialSelectionStart: cursor, initialSelectionEnd: cursor })
      return [t.value, t.selectionStart]
    }
    expect(await en('811234567', 3, 'x')).toEqual(['811234567', 3])
    expect(await en('8112345678', 3, '9')).toEqual(['8112345678', 3])
    // La lada se quita y el cursor sigue detrás de lo que se acaba de escribir.
    expect(await en('5281123456', 4, '7')).toEqual(['817123456', 3])
  })

  it('placas: 8 letras o números; guiones y espacios no cuentan; lo pegado que no cabe no se corta', async () => {
    const u = await montar('Visita programada')
    await u.type(campo('Nombre'), 'Visita Ejemplo')
    await u.type(campo(TELEFONO), '5555550102')
    await siguiente(u)
    await u.click(await screen.findByRole('button', { name: 'Agregar vehículo' }))
    const p = campo('Placas del vehículo 1 (opcional)')
    expect(p.hasAttribute('maxlength')).toBe(false)
    expect(screen.getByText('Máximo 8 letras o números')).toBeTruthy()
    await u.type(p, 'ABC-12-3456')
    expect(p.value).toBe('ABC-12-345')
    await u.clear(p)
    await u.paste('ABC-123-4567')
    expect(p.value).toBe('')
    expect(errores()).toEqual(['Lo pegado tiene más de 8 letras o números.'])
  })
})

describe('nota del titular desde el alta (SPEC 004)', () => {
  it('se ve en el Resumen, se conserva al volver y viaja recortada; vacía no viaja', async () => {
    const u = await montar('Visita programada')
    await u.type(campo('Nombre'), 'Visita Ejemplo')
    await u.type(campo(TELEFONO), '5555550102')
    const nota = campo('Nota (opcional)')
    expect(nota.getAttribute('maxlength')).toBe('300')
    await u.type(nota, '  Paga el día 15.  ')
    expect(screen.getByText('19 de 300')).toBeTruthy()
    await guardar(u)
    expect(screen.getByText('Paga el día 15.')).toBeTruthy()
    for (let i = 0; i < 3; i++) await u.click(boton(/^Volver/))
    expect(campo('Nota (opcional)').value).toBe('  Paga el día 15.  ')
    await guardar(u)
    await u.click(boton(/^Guardar/))
    await screen.findByText('Ficha abierta')
    expect(altas).toEqual([{ tipo: 'visita_programada', nombre: 'Visita Ejemplo', celular: '5555550102', nota: 'Paga el día 15.' }])
  })

  it('solo espacios: no viaja ni sale en el Resumen', async () => {
    const u = await montar('Visita programada')
    await u.type(campo('Nombre'), 'Visita Ejemplo')
    await u.type(campo(TELEFONO), '5555550102')
    await u.type(campo('Nota (opcional)'), '   ')
    await guardar(u)
    expect(screen.queryByText('Nota')).toBeNull()
    await u.click(boton(/^Guardar/))
    await screen.findByText('Ficha abierta')
    expect(altas).toEqual([{ tipo: 'visita_programada', nombre: 'Visita Ejemplo', celular: '5555550102' }])
  })
})
