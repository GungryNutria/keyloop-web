// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import { tema } from '../../tema/tema'
import { DatosReglamentos } from './DatosReglamentos'

// Spec 045 (frame 28): lo que llevan los reglamentos de la privada activa. Nombres inventados.
const DATOS = { fraccionamientoNombre: 'Fraccionamiento Demo Norte', casetaResidentes: 'Caseta Norte', casetaVisitas: null as string | null, asociacionColonos: 'Asociación de Colonos Demo Norte' }
const api = vi.hoisted(() => ({ config: {} as Record<string, unknown>, parches: [] as unknown[], falla: null as object | null }))
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const json = (estado: number, c: unknown) => new Response(JSON.stringify(c), { status: estado, headers: { 'Content-Type': 'application/json' } })
  const falsa = async (r: Request) => {
    const ruta = new URL(r.url).pathname
    if (ruta.endsWith('/sesion')) return json(200, { usuario: { id: 'u', nombre: 'admin.demo', rol: 'administrador' }, privadas: [], privadaActiva: { id: 'p1', nombre: 'Demo Norte' } })
    if (r.method === 'PATCH') {
      const b = (await r.json()) as Record<string, string>
      api.parches.push(b)
      if (api.falla) return json(400, api.falla)
      for (const [k, v] of Object.entries(b)) api.config[k] = v.trim() || null
    }
    return json(200, api.config)
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})
afterEach(() => { cleanup(); Object.assign(api, { config: {}, parches: [], falla: null }) })
const montar = (config: object = DATOS) => {
  api.config = { zonaHoraria: 'America/Monterrey', ...config }
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ThemeProvider theme={tema}><AvisosProvider><DatosReglamentos /></AvisosProvider></ThemeProvider></QueryClientProvider>)
}
const campo = (n: string) => screen.findByRole<HTMLInputElement>('textbox', { name: n })
const guardar = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Guardar' })

describe('Datos para los reglamentos', () => {
  it('dice de qué privada son, qué falta y qué detiene; guarda solo lo que cambió', async () => {
    montar()
    const visitas = await campo('Caseta de visitas')
    expect(await screen.findByRole('heading', { name: 'Datos para los reglamentos · Demo Norte' })).toBeTruthy()
    expect((await campo('Nombre del fraccionamiento')).value).toBe('Fraccionamiento Demo Norte')
    expect(screen.getByText('Falta la caseta de visitas. Sin ella no se firma el reglamento de residentes.')).toBeTruthy()
    expect(guardar().disabled).toBe(true)
    fireEvent.change(visitas, { target: { value: ' Caseta Sur ' } })
    expect(screen.getByText('Vale para lo que se firme desde ahora.')).toBeTruthy()
    fireEvent.click(guardar())
    expect(await screen.findByText('Datos guardados.')).toBeTruthy()
    expect(api.parches).toEqual([{ casetaVisitas: 'Caseta Sur' }])
    await waitFor(() => expect(screen.queryByText(/^Falta/)).toBeNull())
    expect((await campo('Caseta de visitas')).value).toBe('Caseta Sur')
  })
  it('varios', async () => {
    montar({ ...DATOS, asociacionColonos: null })
    expect(await screen.findByText('Faltan la caseta de visitas y la asociación de colonos. Sin ellas no se firma el reglamento de residentes.')).toBeTruthy()
    cleanup()
    montar({ ...DATOS, fraccionamientoNombre: null, casetaVisitas: 'Caseta Sur' })
    expect(await screen.findByText('Falta el nombre del fraccionamiento. Sin él no se firma el reglamento de residentes.')).toBeTruthy()
  })
  it('se puede vaciar uno', async () => {
    montar()
    fireEvent.change(await campo('Caseta de residentes'), { target: { value: '' } })
    fireEvent.click(guardar())
    await waitFor(() => expect(api.parches).toEqual([{ casetaResidentes: '' }]))
  })
  it('lo que podría cambiar el formato del documento se dice en su campo, sin mandarlo', async () => {
    montar()
    const c = await campo('Caseta de visitas')
    for (const v of ['1. Caseta', '**Caseta**', 'Caseta <b>', `C${'a'.repeat(120)}`]) {
      fireEvent.change(c, { target: { value: v } })
      expect([v, screen.getByRole('alert').textContent, guardar().disabled]).toEqual([v, 'Empieza con una letra y usa solo letras del español, números y signos comunes, hasta 120.', true])
    }
    expect(api.parches).toEqual([])
  })
  it('un acento escrito suelto (así lo pega una Mac) vale, y se guarda unido', async () => {
    montar()
    fireEvent.change(await campo('Caseta de visitas'), { target: { value: 'Caseta Jose\u0301' } })
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.click(guardar())
    await waitFor(() => expect(api.parches).toEqual([{ casetaVisitas: 'Caseta Jos\u00e9' }]))
  })
  it('si la API lo rechaza, se dice y no se pierde lo escrito', async () => {
    montar()
    api.falla = { codigo: 'VALIDACION', mensaje: 'x', campos: [{ campo: 'casetaVisitas', codigo: 'datoPrivada', mensaje: 'No es válido.' }] }
    fireEvent.change(await campo('Caseta de visitas'), { target: { value: 'Caseta Sur' } })
    fireEvent.click(guardar())
    expect((await screen.findByRole('alert')).textContent).toBe('No es válido.')
    expect((await campo('Caseta de visitas')).value).toBe('Caseta Sur')
  })
  it('una API que todavía no los tiene: no aparece', async () => {
    montar({ fraccionamientoNombre: undefined, casetaResidentes: undefined, casetaVisitas: undefined, asociacionColonos: undefined })
    await new Promise((ok) => setTimeout(ok, 50))
    expect(document.body.textContent).not.toContain('reglamentos')
  })
})
