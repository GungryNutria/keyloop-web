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

const BLOQUE = { id: 'b1', tipo: 'bloque', rellenados: 0, generados: 0, pasados: 0, primero: '10000251', ultimo: '10000300', agregados: 48, en: '2026-12-27T18:00:00.000Z', por: { id: 'u3', nombre: 'super.norte' }, porQuitar: 48, quitados: 0, seQuedan: 0, deshechoEn: null }
const PREVIA = { primero: '10000251', ultimo: '10000300', cantidad: 50, nuevos: 48, generados: 0, enUsoSinRegistrar: 0, yaRegistrados: 2, numerosRegistrados: ['10000260', '10000261'] }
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

  it('los que ya había generado el inventario base pasan a este paquete, aunque no haya ninguno nuevo', async () => {
    api.rutas['POST /inventario/bloques/vista-previa'] = () => ({ cuerpo: { ...PREVIA, nuevos: 0, generados: 48 } })
    api.rutas[CREAR] = () => ({ estado: 201, cuerpo: { ...BLOQUE, generados: 48 } })
    await revisar()
    expect(screen.getByText('48 ya estaban generados.').parentElement!.textContent).toBe('48 ya estaban generados. Siguen Libres y pasan a este bloque.')
    // Se registran con el paquete en la mano.
    expect(screen.getByText('Confirma que los tienes en la caja')).toBeTruthy()
    expect(agregar().textContent).toBe('Agregar 48 TAGs')
    fireEvent.click(agregar())
    const hecho = (await screen.findByText('Se agregaron 48 TAGs')).closest('[role=status]')!
    expect(hecho.textContent).toContain('48 ya estaban generados.')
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

// ---------- Inventario base (spec 049) ----------

const BASE = { ...BLOQUE, id: 'base1', tipo: 'base', primero: '10000003', ultimo: '10002400', agregados: 2150, rellenados: 150, porQuitar: 2150, por: { id: 'u4', nombre: 'admin.demo' } }
const VISTA = { registrados: 250, ultimoRegistrado: '10000400', desdeSugerido: '10000401', huecos: 3, rellenados: 150, siguientes: 2000, primero: '10000401', ultimo: '10002400', yaRegistrados: 0, enOtraPrivada: 0, nuevos: 2150 }
const PREVIA_BASE = 'POST /inventario/base/vista-previa'
const CREAR_BASE = 'POST /inventario/base'
const creadas = () => de(CREAR_BASE).filter((x) => x.ruta === CREAR_BASE)
const conTags = (todos: number) => ({ items: todos ? [{ ...TAG }] : [], cantidad: todos ? 1 : 0, pagina: 1, tamano: 50, totales: { todos, libres: 0, enUso: 0, noDevueltos: todos, bloqueados: 0 } })
const sesion = (rol: string) => { api.rutas['GET /sesion'] = () => ({ cuerpo: { usuario: { id: 'u4', nombre: 'demo', rol }, privadas: [], privadaActiva: { id: 'p1', nombre: 'Demo Norte' } } }) }

describe('crear inventario base', () => {
  beforeEach(() => {
    sesion('administrador')
    api.rutas['GET /inventario/tags'] = () => ({ cuerpo: conTags(250) })
    api.rutas['GET /inventario/bloques'] = () => ({ cuerpo: { items: [BASE], siguienteNumero: null } })
    api.rutas[PREVIA_BASE] = ({ cuerpo }) => {
      const { siguientes, desde } = cuerpo as { siguientes: number; desde?: string }
      const primero = desde ?? '10000401'
      return { cuerpo: { ...VISTA, siguientes, primero, ultimo: String(Number(primero) + siguientes - 1), nuevos: 150 + siguientes } }
    }
    api.rutas[CREAR_BASE] = () => ({ estado: 201, cuerpo: BASE })
  })
  const abrir = async () => {
    montar(<Inventario />, '/inventario')
    fireEvent.click(await screen.findByRole('button', { name: 'Crear inventario base' }))
    return screen.getByRole('dialog', { name: 'Crear inventario base de Demo Norte' })
  }
  const listo = (n: string) => screen.findByRole('button', { name: `Crear ${n}` })
  const filas = (d: HTMLElement) => [...d.querySelectorAll('dl > div')].map((f) => [...f.children].map((x) => x.textContent))

  it('solo la ve el administrador', async () => {
    sesion('supervisor')
    montar(<Inventario />, '/inventario')
    await screen.findByRole('link', { name: 'Agregar TAGs' })
    await waitFor(() => expect(de('GET /sesion')).toHaveLength(1))
    await act(() => new Promise((r) => setTimeout(r, 50)))
    expect(screen.queryByRole('button', { name: 'Crear inventario base' })).toBeNull()
  })

  it('abre con el foco en el título, propone y enseña qué va a pasar; un doble clic crea una vez', async () => {
    const d = await abrir()
    expect(document.activeElement).toBe(within(d).getByRole('heading', { name: 'Crear inventario base de Demo Norte' }))
    const crear = await listo('2,150 TAGs')
    expect([campo(/^Cuántos/).value, campo(/^Desde qué/).value]).toEqual(['2000', '10000401'])
    expect(filas(d)).toEqual([
      ['Ya registradosNo cambian.', '250'], ['Faltan entre ellosSe rellenan los huecos de hasta 100 números.', '150'],
      ['Se generanDel 10000401 al 10002400.', '2,000'], ['Quedan LibresSe podrán vender.', '2,150'],
    ])
    expect(within(d).getByRole('note').textContent).toBe('Los perdidos o dañados también quedarían Libres.Si sabes cuáles son, bloquéalos en Inventario.')
    // Enter en un campo no crea miles de TAGs.
    fireEvent.keyDown(campo(/^Cuántos/), { key: 'Enter' })
    expect(creadas()).toEqual([])
    fireEvent.click(crear)
    fireEvent.click(crear)
    const hecho = (await screen.findByText('2,150 TAGs quedaron Libres')).closest('[role=status]')!
    expect(hecho.textContent).toContain('150 que faltaban y 2,000 del 10000401 al 10002400.Para deshacerlo después, entra a «Agregar TAGs».')
    await waitFor(() => expect(document.activeElement).toBe(hecho))
    // Va el número que se veía, no «el que siga».
    expect(creadas().map((x) => x.cuerpo)).toEqual([{ siguientes: 2000, desde: '10000401', nuevosEsperados: 2150 }])
    expect(creadas()[0]!.llave).toMatch(/^[0-9a-f-]{36}$/)
    fireEvent.click(within(hecho as HTMLElement).getByRole('button', { name: 'Deshacer' }))
    expect(await screen.findByRole('dialog', { name: 'Deshacer el inventario base' })).toBeTruthy()
  })

  it('respuesta perdida: reintentar manda lo mismo con la misma llave, aunque la red regrese antes', async () => {
    await abrir()
    api.rutas[CREAR_BASE] = caida
    fireEvent.click(await listo('2,150 TAGs'))
    expect((await screen.findByText('No se pudo conectar con el servidor.')).closest('[role=alert]')!.textContent).toContain('No se creará dos veces.')
    const antes = de(PREVIA_BASE).length
    act(() => { window.dispatchEvent(new Event('offline')); window.dispatchEvent(new Event('online')); focusManager.setFocused(false); focusManager.setFocused(true) })
    api.rutas[CREAR_BASE] = () => ({ estado: 201, cuerpo: BASE })
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    await screen.findByText('2,150 TAGs quedaron Libres')
    expect(creadas()).toHaveLength(2)
    expect(creadas()[1]).toEqual(creadas()[0])
    expect(antes).toBe(1)
  })

  it('al escribir espera, apaga el botón y descarta la respuesta vieja', async () => {
    const d = await abrir()
    await listo('2,150 TAGs')
    const lentas: (() => void)[] = []
    const bien = api.rutas[PREVIA_BASE]!
    api.rutas[PREVIA_BASE] = (l) => new Promise((ok) => { lentas.push(() => ok(bien(l) as Respuesta)) })
    fireEvent.change(campo(/^Cuántos/), { target: { value: '5' } })
    fireEvent.change(campo(/^Cuántos/), { target: { value: '50' } })
    expect(d.querySelector('dl')!.getAttribute('aria-busy')).toBe('true')
    expect(d.querySelector('dl')!.textContent).not.toMatch(/2,150|2,000/)
    expect(within(d).getByRole<HTMLButtonElement>('button', { name: 'Crear inventario base' }).disabled).toBe(true)
    await waitFor(() => expect(lentas).toHaveLength(1), { timeout: 2000 })
    expect(de(PREVIA_BASE).at(-1)!.cuerpo).toEqual({ siguientes: 50 })
    fireEvent.change(campo(/^Cuántos/), { target: { value: '7' } })
    await waitFor(() => expect(lentas).toHaveLength(2), { timeout: 2000 })
    lentas[1]!()
    await listo('157 TAGs')
    lentas[0]!()
    await act(() => new Promise((r) => setTimeout(r, 30)))
    expect(within(d).getByRole('button', { name: 'Crear 157 TAGs' })).toBeTruthy()
  })

  it('sin TAGs pide el número, y al pulsar sin él marca el campo', async () => {
    api.rutas['GET /inventario/tags'] = () => ({ cuerpo: conTags(0) })
    const bien = api.rutas[PREVIA_BASE]!
    api.rutas[PREVIA_BASE] = (l) => ((l.cuerpo as { desde?: string }).desde ? { cuerpo: { ...VISTA, registrados: 0, ultimoRegistrado: null, desdeSugerido: null, huecos: 0, rellenados: 0, nuevos: 2000, primero: '20000001', ultimo: '20002000' } } : no(422, 'INVENTARIO_VACIO', 'Todavía no hay TAGs.'))
    const d = await abrir()
    await waitFor(() => expect(filas(d)).toEqual([['Ya registradosTodavía no hay TAGs.', '0'], ['Faltan entre ellosSin TAGs no hay huecos que rellenar.', '0'], ['Se generanFalta escribir desde qué número.', '0'], ['Quedan Libres', '0']]))
    expect(campo(/^Desde qué/).value).toBe('')
    expect(within(d).queryByRole('alert')).toBeNull()
    expect(d.textContent).toContain('Escribe el primer número de tu paquete.')
    fireEvent.click(within(d).getByRole('button', { name: 'Crear inventario base' }))
    expect(within(d).getByRole('alert').textContent).toBe('Escribe el primer número.')
    await waitFor(() => expect(document.activeElement).toBe(campo(/^Desde qué/)))
    fireEvent.change(campo(/^Desde qué/), { target: { value: '20000001' } })
    await listo('2,000 TAGs')
    expect(creadas()).toEqual([])
    api.rutas[PREVIA_BASE] = bien
  })

  it('ya creado: lo dice con las cifras que manda el rechazo, y no deja crear', async () => {
    api.rutas[PREVIA_BASE] = () => ({ estado: 422, cuerpo: { codigo: 'BASE_SIN_NUEVOS', mensaje: 'x', detalles: { ...VISTA, registrados: 2400, rellenados: 0, huecos: 0, yaRegistrados: 2000, nuevos: 0 } } })
    const d = await abrir()
    await waitFor(() => expect(filas(d)).toEqual([['Ya registradosNo cambian.', '2,400'], ['Faltan entre ellosNo hay huecos que rellenar.', '0'], ['Se generanEsos números ya están en el inventario.', '0'], ['Quedan LibresNo hay números nuevos.', '0']]))
    expect(within(d).getByRole<HTMLButtonElement>('button', { name: 'Crear inventario base' }).disabled).toBe(true)
    expect(within(d).queryByRole('note')).toBeNull()
    expect(campo(/^Desde qué/).value).toBe('10000401')
  })

  it('los de otra privada se dicen', async () => {
    api.rutas[PREVIA_BASE] = () => ({ cuerpo: { ...VISTA, enOtraPrivada: 12, nuevos: 2138 } })
    const d = await abrir()
    await listo('2,138 TAGs')
    expect(filas(d)[3]![0]).toBe('Quedan LibresSe podrán vender. 12 ya están en otra privada y no se crean.')
  })

  it.each(['INVENTARIO_CAMBIO', 'BASE_SIN_NUEVOS'])('%s al crear: lo dice, revisa otra vez y no crea solo', async (codigo) => {
    await abrir()
    const crear = await listo('2,150 TAGs')
    api.rutas[CREAR_BASE] = () => { api.rutas[PREVIA_BASE] = () => ({ cuerpo: { ...VISTA, nuevos: 2100, yaRegistrados: 50 } }); return no(409, codigo, 'x') }
    fireEvent.click(crear)
    expect((await screen.findByRole('alert')).textContent).toBe('El inventario cambió. Revisa de nuevo.')
    await listo('2,100 TAGs')
    expect(creadas()).toHaveLength(1)
  })

  it('más de 50,000: el mensaje de la API, sin botón que lo mande', async () => {
    api.rutas[PREVIA_BASE] = () => no(422, 'BASE_DEMASIADO_GRANDE', 'Serían 52,000 números: el tope es 50,000 de una vez.')
    const d = await abrir()
    expect((await within(d).findByRole('alert')).textContent).toContain('Serían 52,000 números: el tope es 50,000 de una vez.')
    expect(within(d).getByRole<HTMLButtonElement>('button', { name: 'Crear inventario base' }).disabled).toBe(true)
  })

  it('un número pegado de más no se corta, y más de 10,000 se dice sin pedir nada', async () => {
    await abrir()
    await listo('2,150 TAGs')
    fireEvent.change(campo(/^Desde qué/), { target: { value: '123456789' } })
    expect(campo(/^Desde qué/).value).toBe('10000401')
    const antes = de(PREVIA_BASE).length
    fireEvent.change(campo(/^Cuántos/), { target: { value: '10001' } })
    expect(screen.getByRole('alert').textContent).toBe('De 0 a 10,000.')
    await act(() => new Promise((r) => setTimeout(r, 650)))
    expect(de(PREVIA_BASE)).toHaveLength(antes)
  })
})

describe('deshacer el inventario base', () => {
  const deshacer = () => screen.queryByRole('button', { name: 'Deshacer el inventario base del 27 dic 2026' })
  beforeEach(() => { api.rutas['GET /inventario/bloques'] = () => ({ cuerpo: { items: [{ ...BASE, porQuitar: 2088, seQuedan: 12, pasados: 50 }, BLOQUE], siguienteNumero: '10000301' } }) })
  it('sale por su nombre, y dice qué se queda y por qué', async () => {
    sesion('administrador')
    montar(<AgregarTags />)
    await waitFor(() => expect(deshacer()).toBeTruthy())
    expect(screen.getByRole('table').textContent).not.toContain('10000003 a 10002400')
    fireEvent.click(deshacer()!)
    const d = screen.getByRole('dialog', { name: 'Deshacer el inventario base' })
    expect(d.textContent).toContain('Se quitan 2,088 TAGs libres. Ya no se podrán vender.')
    expect(d.textContent).toContain('12 se quedan en el inventario: ya se entregaron o están bloqueados.')
    expect(d.textContent).toContain('50 también se quedan: ya son de un paquete que se agregó después.')
    expect(within(d).getByRole('button', { name: 'Deshacer inventario base' })).toBeTruthy()
  })
  it('el supervisor lo ve, pero solo deshace los bloques', async () => {
    sesion('supervisor')
    montar(<AgregarTags />)
    await waitFor(() => expect(de('GET /sesion')).toHaveLength(1))
    expect(await screen.findByText('Inventario base')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Deshacer el bloque 10000251 a 10000300' })).toBeTruthy()
    expect(deshacer()).toBeNull()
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

describe('un TAG generado', () => {
  it.each([1366, 360])('se distingue en la lista a %i', async (ancho) => {
    vi.stubGlobal('matchMedia', (q: string) => { const max = /max-width:\s*([\d.]+)px/.exec(q); return { matches: !!max && ancho <= Number(max[1]), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } })
    api.rutas['GET /inventario/tags'] = () => ({ cuerpo: { ...conTags(2), items: [{ ...LIBRE, numero: '10000003', origen: 'generado', generadoEn: '2026-12-28T18:00:00.000Z' }, { ...LIBRE, numero: '10000004', origen: 'generado', generadoEn: null }] } })
    montar(<Inventario />, '/inventario')
    const fila = (n: string) => screen.getByRole('link', { name: n }).closest(ancho === 360 ? 'li' : 'tr')!.textContent
    await screen.findByRole('link', { name: '10000003' })
    expect(fila('10000003')).toContain(ancho === 360 ? 'OrigenGenerado' : 'LibreGenerado')
    expect(fila('10000004')).not.toContain('Generado')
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
    api.rutas[LEER] = () => ({ cuerpo: { numero: '10000002', disponible, estado: 'NO_DEVUELTO', persona: null, motivoBloqueo: null, mensaje: disponible ? null : NO } })
  })
  const escribir = async () => {
    montar(<AgregarTag />, '/titular/maria/agregar-tag', '/titular/:id/agregar-tag')
    const c = await screen.findByRole('textbox', { name: /^Número de TAG 1/ })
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
    fireEvent.change(screen.getByRole('textbox', { name: /^Número de TAG 1/ }), { target: { value: '10000002' } })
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
