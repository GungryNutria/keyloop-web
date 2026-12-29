// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import { tema } from '../../tema/tema'
import { AgregarTag, Alta } from '../alta/Alta'
import { AgregarTags } from './AgregarTags'
import { Inventario } from './Inventario'
import { TagDeInventario } from './TagDeInventario'

// Spec 041: lo que no se debe hacer dos veces, lo que decide la API y lo que ve la caja. API simulada; datos ficticios.

type Respuesta = { estado?: number; cuerpo: unknown }
type Llamada = { ruta: string; cuerpo: unknown; llave: string | null }
const api = vi.hoisted(() => ({ rutas: {} as Record<string, (l: Llamada) => Respuesta | Promise<Respuesta>>, llamadas: [] as Llamada[] }))
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const falsa = async (e: Request) => {
    const url = new URL(e.url)
    const ruta = `${e.method} ${url.pathname.replace('/api/v1', '')}`
    const texto = e.method === 'POST' ? await e.text() : ''
    const l: Llamada = { ruta: `${ruta}${url.search}`, cuerpo: texto ? JSON.parse(texto) : null, llave: e.headers.get('Idempotency-Key') }
    api.llamadas.push(l)
    const { estado = 200, cuerpo } = api.rutas[ruta] ? await api.rutas[ruta](l) : { estado: 404, cuerpo: { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' } }
    return new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})
const no = (estado: number, codigo: string, mensaje: string): Respuesta => ({ estado, cuerpo: { codigo, mensaje } })
const caida = () => Promise.reject(new TypeError('red caída'))
const de = (ruta: string) => api.llamadas.filter((x) => x.ruta.startsWith(ruta))

function montar(nodo: ReactNode, ruta = '/', patron = '*') {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } })}>
      <ThemeProvider theme={tema}><AvisosProvider><MemoryRouter initialEntries={[ruta]}><Routes><Route path={patron} element={nodo} /></Routes></MemoryRouter></AvisosProvider></ThemeProvider>
    </QueryClientProvider>,
  )
}
beforeEach(() => {
  vi.stubGlobal('matchMedia', (q: string) => {
    const max = /max-width:\s*([\d.]+)px/.exec(q)
    return { matches: !!max && 1366 <= Number(max[1]), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }
  })
  api.rutas = {}
  api.llamadas = []
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); focusManager.setFocused(undefined) })

// ---------- Bloques ----------

const BLOQUE = { id: 'b1', primero: '10000251', ultimo: '10000300', agregados: 48, en: '2026-12-27T18:00:00.000Z', por: { id: 'u3', nombre: 'super.norte' }, porQuitar: 48, quitados: 0, seQuedan: 0, deshechoEn: null }
const PREVIA = { primero: '10000251', ultimo: '10000300', cantidad: 50, nuevos: 48, enUsoSinRegistrar: 0, yaRegistrados: 2, numerosRegistrados: ['10000260', '10000261'] }
const CREAR = 'POST /inventario/bloques'
const campo = (nombre: RegExp) => screen.getByRole<HTMLInputElement>('textbox', { name: nombre })
const agregar = () => screen.getByRole('button', { name: /^(Agregar|Registrar) \d|^Reintentar$|^Agregando/ })

describe('agregar un bloque', () => {
  let agregados: unknown[]
  beforeEach(() => {
    agregados = []
    api.rutas['GET /inventario/bloques'] = () => ({ cuerpo: { items: agregados, siguienteNumero: agregados.length ? '10000301' : '10000251' } })
    api.rutas['POST /inventario/bloques/vista-previa'] = () => ({ cuerpo: PREVIA })
    api.rutas[CREAR] = () => { agregados = [BLOQUE]; return { estado: 201, cuerpo: BLOQUE } }
  })
  const revisar = async () => {
    montar(<AgregarTags />)
    await screen.findByRole('textbox', { name: /^Primer número/ })
    fireEvent.change(campo(/^Cuántos/), { target: { value: '50' } })
    fireEvent.click(screen.getByRole('button', { name: 'Revisar' }))
    return screen.findByRole('heading', { name: 'Del 10000251 al 10000300' })
  }

  it('propone el que sigue; revisa sin escribir, con el foco en el título, y un doble clic agrega una vez', async () => {
    const titulo = await revisar()
    // El foco llega un instante después de pintarse (`useEnfocar`).
    await waitFor(() => expect(document.activeElement).toBe(titulo))
    expect(de(CREAR).filter((x) => x.ruta === CREAR)).toEqual([])
    expect(screen.getByText('No cambian:', { exact: false }).textContent).toBe('2 ya estaban registrados. No cambian: 10000260, 10000261')
    fireEvent.keyDown(titulo, { key: 'Enter' })
    fireEvent.click(agregar())
    fireEvent.click(agregar())
    const listo = (await screen.findByText('Se agregaron 48 TAGs')).closest('[role=status]')
    await waitFor(() => expect(document.activeElement).toBe(listo))
    const mandadas = de(CREAR).filter((x) => x.ruta === CREAR)
    expect(mandadas.map((x) => x.cuerpo)).toEqual([{ primero: '10000251', cantidad: 50, nuevosEsperados: 48 }])
    expect(mandadas[0]!.llave).toMatch(/^[0-9a-f-]{36}$/)
    // Listo para el siguiente.
    await waitFor(() => expect(campo(/^Primer número/).value).toBe('10000301'))
    expect(campo(/^Cuántos/).value).toBe('')
  })

  it('respuesta perdida: reintentar manda lo mismo con la misma llave; otro bloque lleva otra', async () => {
    await revisar()
    const bien = api.rutas[CREAR]!
    api.rutas[CREAR] = caida
    fireEvent.click(agregar())
    expect((await screen.findByText('No se pudo conectar con el servidor.')).closest('[role=alert]')!.textContent).toContain('No se agregarán dos veces.')
    api.rutas[CREAR] = bien
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    await screen.findByText('Se agregaron 48 TAGs')
    fireEvent.change(campo(/^Primer número/), { target: { value: '10000251' } })
    fireEvent.change(campo(/^Cuántos/), { target: { value: '50' } })
    fireEvent.click(screen.getByRole('button', { name: 'Revisar' }))
    await screen.findByRole('heading', { name: 'Del 10000251 al 10000300' })
    fireEvent.click(agregar())
    await waitFor(() => expect(de(CREAR).filter((x) => x.ruta === CREAR)).toHaveLength(3))
    const [a, b, c] = de(CREAR).filter((x) => x.ruta === CREAR).map((x) => x.llave)
    expect(a).toBe(b)
    expect(c).not.toBe(a)
  })

  it('si el inventario cambió, revisa otra vez, lo dice y no agrega solo', async () => {
    await revisar()
    api.rutas[CREAR] = () => { api.rutas['POST /inventario/bloques/vista-previa'] = () => ({ cuerpo: { ...PREVIA, nuevos: 40, yaRegistrados: 10 } }); return no(409, 'BLOQUE_CAMBIO', 'El inventario cambió.') }
    fireEvent.click(agregar())
    expect((await screen.findByRole('alert')).textContent).toBe('El inventario cambió. Revisa de nuevo.')
    expect(agregar().textContent).toBe('Agregar 40 TAGs')
    expect(de(CREAR).filter((x) => x.ruta === CREAR)).toHaveLength(1)
  })

  it('un bloque de números que ya tiene alguien se registra con 0 nuevos', async () => {
    api.rutas['POST /inventario/bloques/vista-previa'] = () => ({ cuerpo: { ...PREVIA, nuevos: 0, enUsoSinRegistrar: 3, yaRegistrados: 47, numerosRegistrados: ['10000251'] } })
    await revisar()
    expect(screen.getByText('3 ya los tiene alguien.').parentElement!.textContent).toBe('3 ya los tiene alguien. Quedan En uso; no se pueden vender.')
    expect(screen.queryByText(/Confirma que/)).toBeNull()
    api.rutas[CREAR] = () => ({ estado: 201, cuerpo: { ...BLOQUE, agregados: 0, porQuitar: 0 } })
    fireEvent.click(agregar())
    const hecho = (await screen.findByText('Se registraron 3 TAGs en uso')).closest('[role=status]')!
    expect(hecho.textContent).not.toMatch(/vender|Deshacer/)
    expect(de(CREAR).find((x) => x.ruta === CREAR)!.cuerpo).toMatchObject({ nuevosEsperados: 0 })
  })

  it('un número pegado de más no se corta, cambiar un campo cierra la revisión y todos registrados se dice', async () => {
    await revisar()
    fireEvent.change(campo(/^Primer número/), { target: { value: '123456789' } })
    expect(campo(/^Primer número/).value).toBe('10000251')
    fireEvent.change(campo(/^Primer número/), { target: { value: '1000 0001' } })
    expect(campo(/^Primer número/).value).toBe('10000001')
    expect(screen.queryByRole('heading', { name: /^Del / })).toBeNull()
    api.rutas['POST /inventario/bloques/vista-previa'] = () => no(422, 'BLOQUE_SIN_NUEVOS', 'Esos TAGs ya están registrados.')
    fireEvent.click(screen.getByRole('button', { name: 'Revisar' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Esos TAGs ya están registrados.')
  })
})

// ---------- Detalle ----------

const JOSE = { tagId: 'g2', titularId: 'jose', nombre: 'José Muestra', desde: '2026-03-03T18:00:00.000Z', hasta: '2026-12-12T18:00:00.000Z', fin: 'CANCELADO', motivo: 'vendió el auto' }
const TAG = { numero: '10000002', estado: 'no_devuelto', motivoBloqueo: null, persona: { titularId: 'jose', nombre: 'José Muestra' }, desde: '2026-12-12T18:00:00.000Z', cambio: null, acciones: ['devolver', 'bloquear'], asignaciones: [JOSE] }
const LIBRE = { ...TAG, estado: 'libre', persona: null, acciones: ['no_devuelto', 'bloquear'], asignaciones: [{ ...JOSE, fin: 'DEVUELTO' }] }
const ESTADO = 'POST /inventario/tags/10000002/estado'
const boton = (nombre: string) => screen.getByRole<HTMLButtonElement>('button', { name: nombre })

describe('un TAG', () => {
  let tag: unknown
  beforeEach(() => {
    tag = TAG
    api.rutas['GET /inventario/tags/10000002'] = () => ({ cuerpo: tag })
  })
  const abrir = async () => { montar(<TagDeInventario />, '/inventario/10000002', '/inventario/:numero'); await screen.findByRole('heading', { name: 'TAG 10000002' }) }

  it('los botones son los que manda la API, aunque el estado diga otra cosa', async () => {
    tag = { ...TAG, acciones: ['devolver'] }
    await abrir()
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Marcar devuelto'])
  })

  it('marcar devuelto: confirma con el foco en Volver, manda una vez, lo anuncia y el foco va al número', async () => {
    api.rutas[ESTADO] = () => { tag = LIBRE; return { cuerpo: LIBRE } }
    await abrir()
    fireEvent.click(boton('Marcar devuelto'))
    const d = screen.getByRole('dialog', { name: 'Marcar devuelto el TAG 10000002' })
    expect(document.activeElement).toBe(within(d).getByRole('button', { name: 'Volver' }))
    fireEvent.click(within(d).getByRole('button', { name: 'Marcar devuelto' }))
    fireEvent.click(within(d).getByRole('button', { name: /^Marca/ }))
    expect(await screen.findByText('TAG 10000002 devuelto. Queda Libre.')).toBeTruthy()
    expect(de(ESTADO).map((x) => x.cuerpo)).toEqual([{ accion: 'devolver' }])
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'TAG 10000002' })))
  })

  it('«No estaba devuelto» dice a quién regresa', async () => {
    tag = LIBRE
    api.rutas[ESTADO] = () => { tag = TAG; return { cuerpo: TAG } }
    await abrir()
    fireEvent.click(boton('No estaba devuelto'))
    const d = screen.getByRole('dialog', { name: 'El TAG 10000002 no estaba devuelto' })
    expect(d.textContent).toContain('Regresa a José Muestra, como No devuelto.')
    fireEvent.click(within(d).getByRole('button', { name: 'No estaba devuelto' }))
    expect(await screen.findByText('TAG 10000002 corregido. Queda No devuelto, de José Muestra.')).toBeTruthy()
    expect(de(ESTADO).map((x) => x.cuerpo)).toEqual([{ accion: 'no_devuelto' }])
  })

  it('bloquear exige un motivo, sin ninguno marcado', async () => {
    api.rutas[ESTADO] = () => ({ cuerpo: { ...TAG, estado: 'bloqueado', motivoBloqueo: 'robado', acciones: ['desbloquear'] } })
    await abrir()
    fireEvent.click(boton('Bloquear'))
    expect(screen.getAllByRole<HTMLInputElement>('radio').map((r) => r.checked)).toEqual([false, false, false])
    expect(boton('Bloquear TAG').disabled).toBe(true)
    fireEvent.click(screen.getByRole('radio', { name: 'Robado' }))
    fireEvent.click(boton('Bloquear TAG'))
    expect(await screen.findByText('TAG 10000002 bloqueado.')).toBeTruthy()
    expect(de(ESTADO).map((x) => x.cuerpo)).toEqual([{ accion: 'bloquear', motivo: 'robado' }])
  })

  it('respuesta perdida: si ya quedó devuelto lo dice sin mandar otra vez; un rechazo se muestra tal como llega', async () => {
    api.rutas[ESTADO] = () => no(422, 'TAG_EN_USO', 'El TAG 10000002 está en uso: primero cancélalo en la ficha de la persona.')
    await abrir()
    fireEvent.click(boton('Marcar devuelto'))
    const d = screen.getByRole('dialog')
    fireEvent.click(within(d).getByRole('button', { name: 'Marcar devuelto' }))
    expect((await within(d).findByRole('alert')).textContent).toBe('No se marcó devuelto.El TAG 10000002 está en uso: primero cancélalo en la ficha de la persona.')
    api.rutas[ESTADO] = () => { tag = LIBRE; return caida() }
    fireEvent.click(within(d).getByRole('button', { name: 'Marcar devuelto' }))
    expect(await screen.findByText('TAG 10000002 devuelto. Queda Libre.')).toBeTruthy()
    expect(de(ESTADO)).toHaveLength(2)
  })
})

// ---------- Lista ----------

describe('la búsqueda', () => {
  it('tocar «Inventario» en el menú la quita, también del campo', async () => {
    api.rutas['GET /inventario/tags'] = () => ({ cuerpo: { items: [{ ...TAG }], cantidad: 1, pagina: 1, tamano: 50, totales: { todos: 1, libres: 0, enUso: 0, noDevueltos: 1, bloqueados: 0 } } })
    montar(<><Link to="/inventario">Menú</Link><Inventario /></>, '/inventario')
    const buscar = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Buscar por número' })
    fireEvent.change(buscar, { target: { value: '0002' } })
    await waitFor(() => expect(de('GET /inventario/tags?').at(-1)!.ruta).toContain('q=0002'))
    fireEvent.click(screen.getByText('Menú'))
    await waitFor(() => expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Buscar por número' }).value).toBe(''))
    // Lo que no llega a la URL (dígitos de menos, o letras) tampoco se queda.
    for (const v of ['00', '0002']) {
      fireEvent.change(buscar, { target: { value: v } })
      fireEvent.click(screen.getByText('Menú'))
      await waitFor(() => expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Buscar por número' }).value).toBe(''))
    }
  })
})

// ---------- Caja ----------

describe('el número al capturarlo', () => {
  const LEER = 'GET /tags/disponibilidad'
  const NO = 'El TAG 10000002 lo tuvo José Muestra y no está marcado como devuelto. Si ya lo tienes, avisa a un supervisor.'
  let disponible: boolean
  beforeEach(() => {
    disponible = false
    api.rutas['GET /titulares/maria'] = () => ({ cuerpo: { id: 'maria', nombre: 'María Ejemplo', tipo: 'residente', vehiculos: [], tags: [] } })
    api.rutas['GET /tags/libres'] = () => ({ cuerpo: { items: [], total: 0, limite: 20 } })
    api.rutas[LEER] = () => ({ cuerpo: { numero: '10000002', disponible, estado: 'NO_DEVUELTO', persona: null, motivoBloqueo: null, mensaje: disponible ? null : NO } })
  })
  const escribir = async () => {
    montar(<AgregarTag />, '/titular/maria/agregar-tag', '/titular/:id/agregar-tag')
    const c = await screen.findByRole('combobox', { name: /^Número de TAG 1/ })
    fireEvent.change(c, { target: { value: '1000000' } })
    expect(de(LEER)).toEqual([])
    fireEvent.change(c, { target: { value: '10000002' } })
    return c
  }

  it('dice por qué no, con el mensaje de la API, y no deja seguir; al volver a la pestaña se revisa solo', async () => {
    const c = await escribir()
    expect((await screen.findByRole('alert')).textContent).toBe(NO)
    // No se ve encendido lo que no avanza, y se dice por qué.
    expect(screen.getByRole<HTMLButtonElement>('button', { name: /^Cobrar/ }).disabled).toBe(true)
    expect(screen.getByText('Ese TAG no se puede usar: mira el aviso junto a su número.')).toBeTruthy()
    fireEvent.submit(c.closest('form')!)
    await waitFor(() => expect(de(LEER).length).toBeGreaterThanOrEqual(2))
    expect(screen.getByRole('alert').textContent).toBe(NO)
    disponible = true
    act(() => { focusManager.setFocused(false); focusManager.setFocused(true) })
    expect((await screen.findByText('Libre')).getAttribute('role')).toBe('status')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole<HTMLButtonElement>('button', { name: /^Cobrar/ }).disabled).toBe(false)
  })

  it('manda `disponible`, no `estado`; si no se pudo revisar no dice que esté libre', async () => {
    disponible = true
    await escribir()
    expect(await screen.findByText('Libre')).toBeTruthy()
    cleanup()
    api.rutas[LEER] = caida
    api.llamadas = []
    await escribir()
    await waitFor(() => expect(de(LEER)).toHaveLength(1))
    await act(() => new Promise((r) => setTimeout(r, 50)))
    expect(screen.queryByText('Libre')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('alta: «Siguiente» actualiza el campo; si ya se vendió, deja de decir «Libre»', async () => {
    let vendido = false
    api.rutas['GET /sesion'] = () => ({ cuerpo: { usuario: { id: 'u', nombre: 'Demo', rol: 'cajero' }, privadas: [], privadaActiva: { id: 'p1', nombre: 'Demo Norte' } } })
    api.rutas[LEER] = () => ({ cuerpo: { numero: '10000002', disponible: !vendido, estado: vendido ? 'EN_USO' : 'LIBRE', persona: null, motivoBloqueo: null, mensaje: vendido ? 'El TAG 10000002 ya existe y es de José Muestra.' : null } })
    montar(<Alta />)
    fireEvent.click(await screen.findByRole('button', { name: 'Proveedor' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Nombre' }), { target: { value: 'Rosa Ficticia' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'Teléfono (WhatsApp)' }), { target: { value: '5555550102' } })
    const siguiente = () => fireEvent.click(screen.getByRole('button', { name: /^Siguiente/ }))
    siguiente()
    await screen.findByText(/^Paso 2/)
    siguiente()
    await screen.findByText(/^Paso 3/)
    fireEvent.click(screen.getByRole('button', { name: 'Agregar TAG' }))
    fireEvent.change(screen.getByRole('combobox', { name: /^Número de TAG 1/ }), { target: { value: '10000002' } })
    await screen.findByText('Libre')
    vendido = true
    siguiente()
    expect((await screen.findByRole('alert')).textContent).toBe('El TAG 10000002 ya existe y es de José Muestra.')
    await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: /^Siguiente/ }).disabled).toBe(true))
    expect(screen.getByText('Ese TAG no se puede usar: mira el aviso junto a su número.')).toBeTruthy()
    expect(screen.queryByText('Libre')).toBeNull()
    expect(screen.getByText(/^Paso 3/)).toBeTruthy()
  })
})
