// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { tema } from '../../tema/tema'
import { AFINAR, CampoNumeroDeTag, SIN_LIBRES } from './CampoNumeroDeTag'
import { deLaRespuesta } from './libres'

// La lupa del número del TAG nuevo (spec 041). API simulada con números ficticios.
const api = { libres: [] as string[], estado: 200, pedidos: [] as URL[] }
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
  const falsa = async (entrada: Request) => {
    const url = new URL(entrada.url)
    if (url.pathname !== '/api/v1/tags/libres') return json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
    api.pedidos.push(url)
    if (api.estado !== 200) return json(api.estado, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
    const q = url.searchParams.get('q') ?? ''
    const limite = Number(url.searchParams.get('limite') ?? 20)
    const todos = api.libres.filter((n) => n.startsWith(q))
    return json(200, { items: todos.slice(0, limite).map((numero) => ({ numero })), total: todos.length, limite })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})

function Prueba({ excluir = [] as string[], onEnter = () => {} }) {
  const [valor, setValor] = useState('')
  return <CampoNumeroDeTag etiqueta="Número del TAG nuevo (8 dígitos)" id="numero-x" valor={valor} onNumero={setValor} excluir={excluir} onKeyDown={(e) => { if (e.key === 'Enter') onEnter() }} />
}
const montar = (props: Parameters<typeof Prueba>[0] = {}) => render(
  <ThemeProvider theme={tema}><QueryClientProvider client={new QueryClient()}><Prueba {...props} /></QueryClientProvider></ThemeProvider>,
)
const campo = () => screen.getByRole('combobox', { name: 'Número del TAG nuevo (8 dígitos)' })

afterEach(() => { cleanup(); Object.assign(api, { libres: [], estado: 200, pedidos: [] }) })

describe('CampoNumeroDeTag', () => {
  it('la lupa abre los libres sin escribir y elegir uno llena el campo', async () => {
    api.libres = ['10000001', '10000002', '20000001']
    const u = userEvent.setup()
    montar()
    await u.click(await screen.findByRole('button', { name: 'Ver TAGs libres' }))
    const opciones = await screen.findAllByRole('option')
    expect(opciones.map((o) => o.textContent)).toEqual(['10000001', '10000002', '20000001'])
    await u.click(opciones[1]!)
    expect(campo()).toHaveProperty('value', '10000002')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('al escribir sugiere los que empiezan así; con teclado se elige y Enter no confirma la pantalla', async () => {
    api.libres = ['10000001', '10000002', '20000001']
    const onEnter = vi.fn()
    const u = userEvent.setup()
    montar({ onEnter })
    await u.type(campo(), '2')
    await waitFor(() => expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['20000001']))
    expect(api.pedidos.at(-1)!.searchParams.get('q')).toBe('2')
    await u.keyboard('{ArrowDown}{Enter}')
    expect(campo()).toHaveProperty('value', '20000001')
    expect(onEnter).not.toHaveBeenCalled()
    // Con la lista cerrada, Enter vuelve a ser de la pantalla.
    await u.keyboard('{Enter}')
    expect(onEnter).toHaveBeenCalledOnce()
  })

  it('se sigue escribiendo a mano: solo dígitos, hasta 8', async () => {
    const u = userEvent.setup()
    montar()
    await u.type(campo(), '12a3456789')
    expect(campo()).toHaveProperty('value', '12345678')
  })

  it('no ofrece los números de otros renglones', async () => {
    api.libres = ['10000001', '10000002']
    const u = userEvent.setup()
    montar({ excluir: ['10000001'] })
    await u.click(await screen.findByRole('button', { name: 'Ver TAGs libres' }))
    await waitFor(() => expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['10000002']))
  })

  it('con más de 20 pide afinar; sin libres dice qué hacer', async () => {
    api.libres = Array.from({ length: 25 }, (_, i) => String(10000000 + i))
    const u = userEvent.setup()
    montar()
    await u.click(await screen.findByRole('button', { name: 'Ver TAGs libres' }))
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(21))
    expect(screen.getAllByRole('option').at(-1)).toHaveProperty('textContent', AFINAR)
    cleanup()
    api.libres = []
    montar()
    await u.click(await screen.findByRole('button', { name: 'Ver TAGs libres' }))
    expect(await screen.findByText(SIN_LIBRES)).toBeTruthy()
  })

  it('con una API sin la lupa (404) se escribe como antes y la lista no abre', async () => {
    api.estado = 404
    api.libres = ['10000001']
    const u = userEvent.setup()
    montar()
    await waitFor(() => expect(api.pedidos).toHaveLength(1))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Ver TAGs libres' })).toBeNull())
    await u.type(campo(), '1000')
    expect(campo()).toHaveProperty('value', '1000')
    expect(screen.queryByRole('listbox')).toBeNull()
  })
})

describe('deLaRespuesta', () => {
  it('quita los excluidos y cuenta si hay más de los que se ven', () => {
    const items = Array.from({ length: 21 }, (_, i) => ({ numero: String(10000000 + i) }))
    expect(deLaRespuesta({ items, total: 21 }, ['10000000'])).toEqual({ numeros: items.slice(1).map((t) => t.numero), hayMas: false })
    expect(deLaRespuesta({ items, total: 30 }, [])).toMatchObject({ hayMas: true })
    expect(deLaRespuesta({ items: [], total: 0 }, [])).toEqual({ numeros: [], hayMas: false })
  })
})
