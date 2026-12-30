// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { comoErrorDeApi, errorDeRed } from '../../api/errores'
import { AvisosProvider } from '../../componentes/Avisos'
import { DatosSinGuardarProvider } from '../../componentes/DatosSinGuardar'
import { tema } from '../../tema/tema'
import { Confirmacion } from '../titular/Confirmacion'
import { FichaTitular } from '../titular/Ficha'
import { Documentos } from './Documentos'
import type { ListaDeDocumentos } from './textos'

// Spec 045, primera parte: subir documentos. API simulada; personas, fotos y PDF inventados. La conversión de fotos (canvas) se prueba en el e2e.
type Lista = ListaDeDocumentos
type Doc = Lista['documentos'][number]
const doc = (clase: Doc['clase'], x: Partial<Doc> = {}): Doc => ({ id: `d-${clase}`, clase, descripcion: null, origen: 'fotos', paginas: 2, bytes: 100, subidoEn: '2026-12-27T17:28:00.000Z', subidoPor: { id: 'u1', nombre: 'caja.norte' }, enSuCelular: false, ...x })
const lista = (tenencia: string | null, documentos: Doc[] = []): Lista => {
  const requeridos: Lista['requeridos'] = api.tipo !== 'residente' ? [] : ['ine', 'comprobante_domicilio', ...(tenencia === 'inquilino' ? ['contrato_arrendamiento' as const] : [])]
  // Spec 050: una API con adicionales los acepta para todos los tipos.
  return { habilitado: true, acepta: [...requeridos, ...(api.adicionales ? ['adicional' as const] : [])], requeridos, faltan: requeridos.filter((c) => !documentos.some((d) => d.clase === c)), documentos, firmas: api.firmas, firmasPendientes: [] }
}
const APAGADA: Lista = { habilitado: false, acepta: [], requeridos: [], faltan: [], documentos: [], firmas: [], firmasPendientes: [] }
interface Subida { campos: [string, string][]; archivos: { campo: string; nombre: string; bytes: string }[]; onAvance?: (x: number) => void; senal?: AbortSignal }
const inicial = () => ({
  rol: 'cajero', tenencia: 'propietario' as string | null, estado: 'activo', documentos: [] as Doc[], respuesta: null as { estado: number; cuerpo: object } | null, apagada: false,
  listaCaida: false, tipo: 'residente', adicionales: false, firmas: [] as Lista['firmas'], subidas: [] as Subida[], responde: null as ((s: Subida) => Promise<unknown>) | null, abiertos: [] as string[], eliminados: [] as unknown[], malas: [] as string[],
})
const api = inicial()
let clientes: QueryClient
const actual = () => (api.apagada ? APAGADA : lista(api.tenencia, api.documentos))

vi.mock('../../lib/impresion', () => ({ imprimirTicket: () => Promise.resolve() }))
vi.mock('./foto', () => ({ convertirFoto: async (f: Blob) => { const t = await f.text(); return api.malas.includes(t) ? null : { foto: new Blob([`jpeg:${t}`], { type: 'image/jpeg' }), miniatura: new Blob(['mini'], { type: 'image/jpeg' }) } } }))
vi.mock('../../lib/subirFormulario', () => ({
  subirFormulario: async (_: string, cuerpo: FormData, x: { onAvance?: (n: number) => void; senal?: AbortSignal }) => {
    const s: Subida = { campos: [], archivos: [], ...x }
    for (const [k, v] of cuerpo) { if (typeof v === 'string') s.campos.push([k, v]); else s.archivos.push({ campo: k, nombre: v.name, bytes: await v.text() }) }
    api.subidas.push(s)
    if (api.responde) return api.responde(s)
    const campo = (k: string) => s.campos.find(([c]) => c === k)?.[1]
    const clase = campo('clase') as Doc['clase']
    if (clase === 'adicional') api.documentos = [...api.documentos.filter((d) => d.id !== campo('reemplaza')), doc(clase, { id: `n${api.subidas.length}`, descripcion: campo('descripcion') ?? null })]
    else api.documentos = [...api.documentos.filter((d) => d.clase !== clase), doc(clase, { id: `n${api.subidas.length}` })]
    return actual()
  },
}))
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
  const falsa = async (r: Request) => {
    const ruta = new URL(r.url).pathname.replace('/api/v1', '')
    if (ruta === '/sesion') return json(200, { usuario: { id: 'u1', nombre: 'caja.norte', rol: api.rol }, privadas: [], privadaActiva: { id: 'p1', nombre: 'Demo Norte' } })
    if (ruta === '/configuracion') return json(200, { zonaHoraria: 'America/Monterrey', periodoEnCurso: '2026-12', hoy: '2026-12-27', modalidadCobro: 'por_tag', metodosPago: { activos: ['efectivo'], porOmision: 'efectivo' } })
    if (ruta === '/titulares/maria/completar') { api.tenencia = ((await r.json()) as { tenencia: string }).tenencia; return json(200, ficha()) }
    if (ruta === '/titulares/maria') return json(200, ficha())
    if (ruta === '/titulares/maria/documentos' && api.listaCaida) return json(500, { codigo: 'ERROR_INTERNO', mensaje: 'Algo salió mal.' })
    if (ruta === '/titulares/maria/documentos') return api.respuesta ? json(api.respuesta.estado, api.respuesta.cuerpo) : json(200, actual())
    const archivo = /^\/documentos\/([^/]+)\/archivo$/.exec(ruta)
    if (archivo) { api.abiertos.push(archivo[1]!); return new Response('%PDF-falso', { status: 200, headers: { 'Content-Type': 'application/pdf' } }) }
    if (r.method === 'DELETE') { api.eliminados.push([ruta, await r.json()]); api.documentos = api.documentos.filter((d) => !ruta.endsWith(d.id)); return json(200, actual()) }
    if (ruta === '/tickets/t1') return json(200, { id: 't1', folio: 126, estado: 'vigente', metodo: 'efectivo', fecha: '2026-12-27T17:25:00.000Z', titular: { id: 'maria', nombre: 'María Ejemplo' }, tags: [], renglones: [], totalCentavos: 9000, descuentoCentavos: 0, ivaCentavos: 0, plazoAnular: { hasta: '2026-12-29T17:25:00.000Z', vencido: false }, tagsReutilizables: [] })
    if (ruta === '/solicitudes') return json(200, { items: [] })
    return json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})
const ficha = () => ({
  id: 'maria', tipo: api.tipo, nombre: 'María Ejemplo', celular: '5555550100', telefonoProvisional: false, correo: null, estado: api.estado, motivoBaja: null, tenencia: api.tenencia, razonSocial: null, conFactura: false, escuela: null, puesto: null, alumno: null, nivel: null,
  dependenciaMotivo: null, comentarios: null, nota: null, unidad: { id: 'u101', clave: 'UNO-A-101' }, vehiculos: [], ultimosTickets: [], datosFiscales: [], tags: [], avisosWhatsapp: { acepta: false, actualizadoEn: null, origen: null },
})
beforeEach(() => { URL.createObjectURL = vi.fn(() => 'blob:prueba'); URL.revokeObjectURL = vi.fn() })
afterEach(() => { cleanup(); Object.assign(api, inicial()); vi.restoreAllMocks(); vi.unstubAllGlobals() })

function montar(ruta: string, state: unknown = null) {
  const [pathname, search = ''] = ruta.split('?')
  const enrutador = createMemoryRouter([
    { path: '/', element: <p>La caja</p> }, { path: '/titular/:id', element: <FichaTitular /> }, { path: '/titular/:id/documentos', element: <Documentos /> }, { path: '/ticket/:id', element: <Confirmacion /> },
  ], { initialEntries: [{ pathname, search, state }] })
  clientes = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={clientes}>
      <ThemeProvider theme={tema}><AvisosProvider><DatosSinGuardarProvider><RouterProvider router={enrutador} /></DatosSinGuardarProvider></AvisosProvider></ThemeProvider>
    </QueryClientProvider>,
  )
  return enrutador
}
const PAGINA = '/titular/maria/documentos'
const renglon = (nombre: string) => screen.findByRole('group', { name: nombre })
const clic = (donde: HTMLElement, nombre: string | RegExp) => fireEvent.click(within(donde).getByRole('button', { name: nombre }))
const elegir = (campo: string, archivos: File[]) => { const x = screen.getByLabelText(campo); Object.defineProperty(x, 'files', { value: archivos, configurable: true }); fireEvent.change(x) }
const foto = (texto: string) => new File([texto], `INE de Maria ${texto}.jpg`, { type: 'image/jpeg' })
const heic = (texto: string) => new File([texto], `INE de Maria ${texto}.HEIC`)
const pdf = (texto = '%PDF-1.4 inventado') => new File([texto], 'INE Maria Ejemplo.pdf', { type: 'application/pdf' })
async function conFotos(clase: string, ...textos: string[]) {
  clic(await renglon(clase), 'Tomar fotos')
  elegir('Fotos del documento', textos.map(foto))
  const d = await screen.findByRole('dialog')
  await waitFor(() => expect(within(d).getAllByRole('listitem')).toHaveLength(textos.length))
  await waitFor(() => expect(within(d).queryByText('Preparando…')).toBeNull())
  return d
}

describe('Documentos: qué se pide', () => {
  it('propietario: INE y comprobante; «Terminar después» regresa a la ficha', async () => {
    const r = montar(PAGINA)
    expect(await screen.findByRole('heading', { level: 1, name: 'Documentos de María Ejemplo' })).toBeTruthy()
    expect((await renglon('INE')).textContent).toContain('Por los dos lados')
    expect((await renglon('Comprobante de domicilio')).textContent).toContain('Agua, luz, predial o escritura')
    expect(screen.queryByRole('group', { name: 'Contrato de arrendamiento' })).toBeNull()
    expect(screen.getByText('Faltan 2')).toBeTruthy()
    // La firma todavía no existe: no se promete.
    expect(document.body.textContent).not.toMatch(/firma/i)
    // Desde la ficha no hay pasos del alta.
    expect(screen.queryByRole('list', { name: 'Pasos del alta' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Terminar después' }))
    expect(r.state.location.pathname).toBe('/titular/maria')
  })
  it('inquilino: también el contrato', async () => {
    api.tenencia = 'inquilino'
    montar(PAGINA)
    expect((await renglon('Contrato de arrendamiento')).textContent).toContain('Completo y firmado')
  })
  it('sin saber si es propietario o inquilino, se pregunta y la lista cambia sola', async () => {
    api.tenencia = null
    montar(PAGINA)
    expect(await screen.findByText('Falta saber si es propietario o inquilino.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Completar/ }))
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'inquilino' } })
    fireEvent.click(screen.getByRole('button', { name: /^Guardar/ }))
    expect(await renglon('Contrato de arrendamiento')).toBeTruthy()
    expect(screen.queryByText('Falta saber si es propietario o inquilino.')).toBeNull()
  })
  it.each([['apagada', () => { api.apagada = true }], ['de una API anterior', () => { api.respuesta = { estado: 404, cuerpo: { codigo: 'NO_ENCONTRADO', mensaje: 'x' } } }]])('función %s: la pantalla regresa a la ficha y ahí no se dice nada', async (_, preparar) => {
    preparar()
    const r = montar(PAGINA)
    await waitFor(() => expect(r.state.location.pathname).toBe('/titular/maria'))
    await screen.findByRole('heading', { level: 1 })
    expect(document.body.textContent).not.toMatch(/documentos/i)
  })
})

describe('subir un PDF', () => {
  it('va con su clase y sin el nombre del archivo; el renglón queda listo', async () => {
    montar(PAGINA)
    clic(await renglon('INE'), 'Subir PDF')
    elegir('Documento en PDF', [pdf()])
    await waitFor(async () => expect((await renglon('INE')).textContent).toContain('2 fotos · 27 dic 2026, 11:28 · caja.norte'))
    expect(api.subidas.map((s) => [s.campos, s.archivos])).toEqual([[[['clase', 'ine']], [{ campo: 'archivo', nombre: 'documento.pdf', bytes: '%PDF-1.4 inventado' }]]])
    expect(screen.getByText('Falta 1')).toBeTruthy()
    // El cajero ya no lo abre ni lo cambia.
    expect(within(await renglon('INE')).queryAllByRole('button')).toEqual([])
  })
  it('más de 10 MB o que no es un PDF: se dice sin mandarlo', async () => {
    montar(PAGINA)
    const grande = pdf()
    Object.defineProperty(grande, 'size', { value: 10 * 1024 * 1024 + 1 })
    for (const [archivo, texto] of [[grande, 'El archivo pesa más de 10 MB. Prueba con «Tomar fotos».'], [pdf('no soy'), 'El archivo no se puede leer. Prueba con «Tomar fotos».']] as const) {
      clic(await renglon('INE'), 'Subir PDF')
      elegir('Documento en PDF', [archivo])
      await waitFor(async () => expect(within(await renglon('INE')).getByRole('alert').textContent).toBe(`No se subió la INE.${texto}`))
    }
    expect(api.subidas).toEqual([])
  })
  it('se ve el avance y se puede cancelar', async () => {
    api.responde = (s) => new Promise((_, mal) => { s.senal!.addEventListener('abort', () => mal(new DOMException('x', 'AbortError'))) })
    montar(PAGINA)
    clic(await renglon('INE'), 'Subir PDF')
    elegir('Documento en PDF', [pdf()])
    const barra = await screen.findByRole('progressbar', { name: 'Subiendo la INE' })
    act(() => api.subidas[0]!.onAvance!(0.4))
    expect(barra.getAttribute('aria-valuenow')).toBe('40')
    // Uno a la vez.
    expect(within(await renglon('Comprobante de domicilio')).getByRole<HTMLButtonElement>('button', { name: 'Subir PDF' }).disabled).toBe(true)
    clic(await renglon('INE'), 'Cancelar')
    await waitFor(() => expect(screen.queryByRole('progressbar')).toBeNull())
    expect(screen.queryByRole('alert')).toBeNull()
  })
  it('se perdió la respuesta: «Reintentar» manda exactamente lo mismo', async () => {
    api.responde = () => Promise.reject(errorDeRed())
    montar(PAGINA)
    clic(await renglon('INE'), 'Subir PDF')
    elegir('Documento en PDF', [pdf()])
    expect((await screen.findByRole('alert')).textContent).toBe('No sabemos si se subió la INE.Reintenta: no se sube dos veces.')
    api.responde = null
    clic(await renglon('INE'), 'Reintentar')
    await waitFor(() => expect(api.documentos).toHaveLength(1))
    expect([api.subidas[1]!.campos, api.subidas[1]!.archivos]).toEqual([api.subidas[0]!.campos, api.subidas[0]!.archivos])
  })
})

describe('fotos', () => {
  it('se ordenan, se repiten y se quitan; suben ya convertidas, en ese orden y sin su nombre', async () => {
    montar(PAGINA)
    const d = await conFotos('INE', 'a', 'b', 'c')
    expect(within(d).getByText('3 fotos. Quedan en un solo PDF, en este orden.')).toBeTruthy()
    expect(within(d).getByRole<HTMLButtonElement>('button', { name: 'Mover la foto 1 antes' }).disabled).toBe(true)
    clic(d, 'Mover la foto 3 antes')
    clic(d, 'Quitar la foto 1')
    clic(d, 'Repetir la foto 2')
    elegir('Repetir la foto', [foto('b2')])
    await waitFor(() => expect(within(d).getByRole<HTMLButtonElement>('button', { name: 'Subir 2 fotos' }).disabled).toBe(false))
    clic(d, 'Subir 2 fotos')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(api.subidas[0]!.archivos).toEqual([{ campo: 'fotos', nombre: 'foto-1.jpg', bytes: 'jpeg:c' }, { campo: 'fotos', nombre: 'foto-2.jpg', bytes: 'jpeg:b2' }])
  })
  it('una que no se puede leer dice cuál y no deja subir hasta repetirla o quitarla', async () => {
    api.malas = ['b']
    montar(PAGINA)
    const d = await conFotos('INE', 'a', 'b')
    expect(within(d).getByRole('alert').textContent).toBe('La foto 2 no se puede leer. Repítela para poder subir.')
    expect(within(d).getByRole<HTMLButtonElement>('button', { name: 'Subir 2 fotos' }).disabled).toBe(true)
    clic(d, 'Quitar la foto 2')
    expect(within(d).getByRole<HTMLButtonElement>('button', { name: 'Subir 1 foto' }).disabled).toBe(false)
  })
  it('también si es la API la que no puede leerla', async () => {
    api.responde = () => Promise.reject(comoErrorDeApi(422, { codigo: 'FOTO_INVALIDA', mensaje: 'x', detalles: { foto: 2 } }))
    montar(PAGINA)
    const d = await conFotos('INE', 'a', 'b')
    clic(d, 'Subir 2 fotos')
    await waitFor(() => expect(within(d).getByRole('alert').textContent).toContain('La foto 2 no se puede leer.'))
    expect(within(d).getByRole<HTMLButtonElement>('button', { name: 'Subir 2 fotos' }).disabled).toBe(true)
  })
  it('más de 20 no suben', async () => {
    montar(PAGINA)
    const d = await conFotos('INE', ...Array.from({ length: 21 }, (_, i) => `f${i}`))
    expect(within(d).getByRole('alert').textContent).toBe('Son más de 20 fotos. Quita algunas o sube un PDF.')
    expect(within(d).getByRole<HTMLButtonElement>('button', { name: 'Subir 21 fotos' }).disabled).toBe(true)
  })
  it('sin conexión las fotos siguen ahí; reintentar no las convierte otra vez', async () => {
    api.responde = () => Promise.reject(errorDeRed())
    montar(PAGINA)
    const d = await conFotos('INE', 'a', 'b')
    clic(d, 'Subir 2 fotos')
    await waitFor(() => expect(within(d).getByRole('alert').textContent).toBe('No sabemos si se subió la INE.Tus fotos siguen aquí. Reintenta: no se sube dos veces.'))
    expect(within(d).getAllByRole('listitem')).toHaveLength(2)
    api.responde = null
    clic(d, 'Reintentar')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(api.subidas[1]!.archivos).toEqual(api.subidas[0]!.archivos)
  })
  it('sin red tampoco se puede releer la lista: las fotos siguen ahí', async () => {
    montar(PAGINA)
    const d = await conFotos('INE', 'a', 'b')
    api.responde = () => Promise.reject(errorDeRed())
    api.listaCaida = true
    clic(d, 'Subir 2 fotos')
    await waitFor(() => expect(within(d).getByRole('alert').textContent).toContain('Tus fotos siguen aquí.'))
    await waitFor(() => expect(clientes.isFetching()).toBe(0))
    expect(within(screen.getByRole('dialog')).getAllByRole('listitem')).toHaveLength(2)
    Object.assign(api, { responde: null, listaCaida: false })
    clic(screen.getByRole('dialog'), 'Reintentar')
    await waitFor(() => expect(api.documentos).toHaveLength(1))
  })
  it('un HEIC que el navegador no lee: repetirla no sirve, se sugiere JPG o PDF', async () => {
    api.malas = ['b']
    montar(PAGINA)
    clic(await renglon('INE'), 'Tomar fotos')
    elegir('Fotos del documento', [foto('a'), heic('b')])
    expect((await screen.findByRole('alert')).textContent).toBe('La foto 2 es HEIC y este navegador no la lee. Usa un JPG o sube un PDF.')
  })
  it('salir sin subirlas pide confirmar, también con «Atrás»', async () => {
    const r = montar(PAGINA)
    await conFotos('INE', 'a')
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    const c = await screen.findByRole('dialog', { name: '¿Salir sin subir?' })
    expect(c.textContent).toContain('Se pierde la foto que tomaste.')
    clic(c, 'Seguir aquí')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '¿Salir sin subir?' })).toBeNull())
    act(() => { void r.navigate('/') })
    clic(await screen.findByRole('dialog', { name: '¿Salir sin subir?' }), 'Salir sin subir')
    expect(await screen.findByText('La caja')).toBeTruthy()
    expect(api.subidas).toEqual([])
  })
})

describe('la ficha', () => {
  it('cajero: «Faltan documentos», qué hay y «Completar»; no abre ni reemplaza', async () => {
    api.documentos = [doc('ine')]
    const r = montar('/titular/maria')
    const s = await screen.findByRole('region', { name: 'Documentos' })
    expect(screen.getByText('Faltan documentos')).toBeTruthy()
    expect(within(s).getByRole('group', { name: 'INE' }).textContent).toContain('Subido el 27 dic 2026 · caja.norte')
    expect(within(s).getByRole('group', { name: 'Comprobante de domicilio' }).textContent).toContain('Falta')
    expect(within(s).getAllByRole('button').map((b) => b.textContent)).toEqual(['Completar'])
    clic(s, /^Completar/)
    expect(r.state.location.pathname).toBe(PAGINA)
  })
  it('supervisor: abre una sola vez y reemplaza diciendo cuál', async () => {
    Object.assign(api, { rol: 'supervisor', documentos: [doc('ine'), doc('comprobante_domicilio')] })
    montar('/titular/maria')
    const s = await screen.findByRole('region', { name: 'Documentos' })
    expect(within(s).getByText('Completos')).toBeTruthy()
    expect(screen.queryByText('Faltan documentos')).toBeNull()
    const ine = within(s).getByRole('group', { name: 'INE' })
    expect(within(ine).queryByRole('button', { name: /^Más acciones/ })).toBeNull()
    clic(ine, 'Abrir la INE')
    const visor = await screen.findByRole('dialog', { name: 'INE' })
    expect(visor.textContent).toContain('Queda registrado que lo abriste.')
    expect(api.abiertos).toEqual(['d-ine'])
    clic(visor, 'Cerrar')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    clic(ine, 'Reemplazar la INE')
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Subir PDF' }))
    elegir('Documento en PDF', [pdf()])
    await waitFor(() => expect(api.subidas).toHaveLength(1))
    expect(api.subidas[0]!.campos).toEqual([['clase', 'ine'], ['reemplaza', 'd-ine']])
  })
  it('no se pudo saber qué documentos tiene: se dice y se reintenta, no calla como si estuviera apagada', async () => {
    api.listaCaida = true
    montar('/titular/maria')
    expect((await screen.findByText('No se pudieron abrir los documentos')).closest('[role=alert]')).toBeTruthy()
    api.listaCaida = false
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('region', { name: 'Documentos' })).toBeTruthy()
    expect(screen.queryByText('No se pudieron abrir los documentos')).toBeNull()
  })
  it('doble clic en «Abrir»: una sola apertura registrada; al cerrar, el archivo no queda en memoria', async () => {
    Object.assign(api, { rol: 'supervisor', documentos: [doc('ine')] })
    montar('/titular/maria')
    const abrir = await screen.findByRole('button', { name: 'Abrir la INE' })
    act(() => { abrir.click(); abrir.click() })
    const visor = await screen.findByRole('dialog', { name: 'INE' })
    expect(api.abiertos).toEqual(['d-ine'])
    clic(visor, 'Cerrar')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(clientes.getMutationCache().getAll()).toEqual([]))
    clic(await screen.findByRole('group', { name: 'INE' }), 'Abrir la INE')
    await screen.findByRole('dialog', { name: 'INE' })
    expect(api.abiertos).toHaveLength(2)
  })
  it('con el dedo avisa que se abre en otra pestaña', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
    Object.assign(api, { rol: 'supervisor', documentos: [doc('ine')] })
    montar('/titular/maria')
    fireEvent.click(await screen.findByRole('button', { name: 'Abrir la INE' }))
    const visor = await screen.findByRole('dialog', { name: 'INE' })
    expect(within(visor).getByRole('link', { name: 'Ver el PDF' })).toBeTruthy()
    expect(visor.textContent).toContain('Se abre en otra pestaña. Ciérrala para volver aquí.')
  })
  it('administrador: elimina con motivo', async () => {
    Object.assign(api, { rol: 'administrador', documentos: [doc('ine')] })
    montar('/titular/maria')
    const ine = within(await screen.findByRole('region', { name: 'Documentos' })).getByRole('group', { name: 'INE' })
    clic(ine, 'Más acciones de la INE')
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Eliminar' }))
    const d = await screen.findByRole('dialog', { name: 'Eliminar la INE' })
    expect(within(d).getByRole<HTMLButtonElement>('button', { name: 'Eliminar' }).disabled).toBe(true)
    fireEvent.change(within(d).getByRole('textbox', { name: 'Motivo (obligatorio)' }), { target: { value: ' Es de otra persona ' } })
    clic(d, 'Eliminar')
    await waitFor(() => expect(api.eliminados).toEqual([['/documentos/d-ine', { motivo: 'Es de otra persona' }]]))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect((await screen.findByRole('group', { name: 'INE' })).textContent).toContain('Falta')
  })
  it('dado de baja: lo que hay se puede abrir, pero no falta nada ni se cambia', async () => {
    Object.assign(api, { rol: 'supervisor', estado: 'baja', documentos: [doc('ine')] })
    montar('/titular/maria')
    const s = await screen.findByRole('region', { name: 'Documentos' })
    expect(screen.queryByText('Faltan documentos')).toBeNull()
    expect(within(s).getAllByRole('button').map((b) => b.textContent)).toEqual(['Abrir'])
  })
})

describe('el ticket de un alta', () => {
  it('faltan documentos: «Seguir con documentos» con el foco, y de ahí a la caja', async () => {
    const r = montar('/ticket/t1', { tagsCreados: [], alta: 'Cobro' })
    const seguir = await screen.findByRole('button', { name: /^Seguir con documentos/ })
    expect(screen.getByText('Faltan 2 documentos de María Ejemplo')).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(seguir))
    expect(screen.queryByRole('button', { name: /^Siguiente/ })).toBeNull()
    fireEvent.click(seguir)
    expect(r.state.location.pathname).toBe(PAGINA)
    const pasos = await screen.findByRole('list', { name: 'Pasos del alta' })
    expect(within(pasos).getAllByRole('listitem').map((x) => x.textContent)).toEqual(['Titular, listo', 'Vehículos, listo', 'TAGs, listo', 'Cobro, listo', 'Documentos'])
    fireEvent.click(screen.getByRole('button', { name: 'Terminar después' }))
    expect(r.state.location.pathname).toBe('/')
  })
  it('«Terminar después» hace lo de Siguiente', async () => {
    const r = montar('/ticket/t1', { tagsCreados: [], alta: 'Cobro' })
    fireEvent.click(await screen.findByRole('button', { name: 'Terminar después' }))
    expect(r.state.location.pathname).toBe('/')
  })
  it('un ticket que no es de un alta, o con la función apagada, no cambia', async () => {
    montar('/ticket/t1', { tagsCreados: [] })
    expect(await screen.findByRole('button', { name: /^Siguiente/ })).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/documentos/)
    cleanup()
    api.apagada = true
    montar('/ticket/t1', { tagsCreados: [], alta: 'Cobro' })
    expect(await screen.findByRole('button', { name: /^Siguiente/ })).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/documentos/)
  })
})

describe('spec 050, frame 23: adicionales en la pantalla Documentos', () => {
  const carta = doc('adicional', { id: 'ad1', descripcion: 'Carta poder', origen: 'pdf', paginas: null })
  const adicionales = () => screen.findByRole('region', { name: /^Adicionales \(opcional\)/ })
  it('una API sin adicionales no muestra la tarjeta', async () => {
    montar(PAGINA)
    await renglon('INE')
    expect(screen.queryByRole('region', { name: /^Adicionales/ })).toBeNull()
  })
  it('la caja agrega con «Qué es» (sin él no abre el selector); no abre ni reemplaza; no cuenta en «Faltan»', async () => {
    api.adicionales = true
    api.documentos = [carta]
    montar(PAGINA)
    const tarjeta = await adicionales()
    expect(within(tarjeta).getByRole('heading', { level: 2 }).textContent).toBe('Adicionales (opcional) · 1 de 5')
    expect(screen.getByText('Faltan 2')).toBeTruthy()
    const fila = within(tarjeta).getByRole('group', { name: 'Carta poder' })
    expect(fila.textContent).toContain('PDF · 27 dic 2026, 11:28 · caja.norte')
    expect(within(fila).queryByRole('button')).toBeNull()
    const agregar = within(tarjeta).getByRole('group', { name: 'Agregar un archivo adicional' })
    clic(agregar, 'Subir PDF del archivo adicional')
    expect(await screen.findByText('Escribe qué es antes de subirlo.')).toBeTruthy()
    expect(api.subidas).toEqual([])
    fireEvent.change(within(agregar).getByLabelText('Qué es'), { target: { value: 'Acta constitutiva' } })
    clic(agregar, 'Subir PDF del archivo adicional')
    elegir('Archivo adicional en PDF', [pdf()])
    expect(await within(tarjeta).findByRole('group', { name: 'Acta constitutiva' })).toBeTruthy()
    expect(api.subidas[0]!.campos).toEqual([['clase', 'adicional'], ['descripcion', 'Acta constitutiva']])
    expect(api.subidas[0]!.archivos.map((a) => a.nombre)).toEqual(['documento.pdf'])
    expect(within(tarjeta).getByRole('heading', { level: 2 }).textContent).toBe('Adicionales (opcional) · 2 de 5')
    expect(screen.getByText('Faltan 2')).toBeTruthy()
  })
  it('supervisor: abre y reemplaza (conserva la descripción); no elimina', async () => {
    api.adicionales = true
    api.rol = 'supervisor'
    api.documentos = [carta]
    montar(PAGINA)
    const fila = within(await adicionales()).getByRole('group', { name: 'Carta poder' })
    expect(within(fila).queryByRole('button', { name: 'Más acciones de Carta poder' })).toBeNull()
    clic(fila, 'Reemplazar Carta poder')
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Subir PDF' }))
    elegir('Archivo adicional en PDF', [pdf()])
    await waitFor(() => expect(api.subidas).toHaveLength(1))
    expect(api.subidas[0]!.campos).toEqual([['clase', 'adicional'], ['reemplaza', 'ad1'], ['descripcion', 'Carta poder']])
    const nueva = within(await adicionales()).getByRole('group', { name: 'Carta poder' })
    clic(nueva, 'Abrir Carta poder')
    await waitFor(() => expect(api.abiertos).toEqual(['n1']))
  })
  it('administrador: elimina con motivo', async () => {
    api.adicionales = true
    api.rol = 'administrador'
    api.documentos = [carta]
    montar(PAGINA)
    const fila = within(await adicionales()).getByRole('group', { name: 'Carta poder' })
    clic(fila, 'Más acciones de Carta poder')
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Eliminar' }))
    const d = await screen.findByRole('dialog', { name: 'Eliminar Carta poder' })
    expect(within(d).getByText('Ya no se podrá abrir.')).toBeTruthy()
    fireEvent.change(within(d).getByLabelText('Motivo (obligatorio)'), { target: { value: 'Se subió por error' } })
    clic(d, 'Eliminar')
    await waitFor(() => expect(api.eliminados).toEqual([['/documentos/ad1', { motivo: 'Se subió por error' }]]))
    expect(within(await adicionales()).queryByRole('group', { name: 'Carta poder' })).toBeNull()
  })
  it('con 5 ya no se agrega: lo dice', async () => {
    api.adicionales = true
    api.documentos = ['Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco'].map((x, i) => doc('adicional', { id: `ad${i}`, descripcion: x }))
    montar(PAGINA)
    expect(within(await adicionales()).getByText('Ya tiene 5, el máximo. Un administrador puede eliminar uno para agregar otro.')).toBeTruthy()
    expect(screen.queryByLabelText('Qué es')).toBeNull()
  })
  it('a un proveedor sin nada pedido la pantalla ya no lo regresa a la ficha: solo la tarjeta de adicionales', async () => {
    api.adicionales = true
    api.tipo = 'proveedor'
    montar(PAGINA)
    expect(await adicionales()).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Para subir' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Terminar' })).toBeTruthy()
  })
  it('en la ficha, un proveedor sin nada pedido ni subido: tarjeta «Documentos» con «Agregar archivo», sin decir que falta algo', async () => {
    api.adicionales = true
    api.tipo = 'proveedor'
    montar('/titular/maria')
    const boton = await screen.findByRole('button', { name: 'Agregar un archivo adicional' })
    const tarjeta = screen.getByRole('region', { name: 'Documentos' })
    expect(tarjeta.contains(boton)).toBe(true)
    expect(within(tarjeta).queryByText(/Falta|Completar|Completos/)).toBeNull()
    expect(screen.queryByText('Faltan documentos')).toBeNull()
    fireEvent.click(boton)
    expect(await screen.findByRole('region', { name: /^Adicionales \(opcional\) · 0 de 5/ })).toBeTruthy()
  })
  it('en la ficha, sin almacén el proveedor sigue como hoy: sin tarjeta', async () => {
    api.adicionales = true
    api.tipo = 'proveedor'
    api.apagada = true
    montar('/titular/maria')
    await screen.findByRole('heading', { level: 1, name: /María Ejemplo/ })
    await new Promise((listo) => setTimeout(listo, 50))
    expect(screen.queryByRole('region', { name: 'Documentos' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Agregar un archivo adicional' })).toBeNull()
  })
  it('en la ficha, el residente que le faltan sigue con «Completar» y «Faltan documentos»', async () => {
    api.adicionales = true
    montar('/titular/maria')
    expect(await screen.findByRole('button', { name: 'Completar los documentos' })).toBeTruthy()
    expect(screen.getByText('Faltan documentos')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Agregar un archivo adicional' })).toBeNull()
  })
  it('en la ficha, con 5 adicionales y todo completo queda «Ver archivos» hacia la pantalla', async () => {
    api.adicionales = true
    api.documentos = [doc('ine'), doc('comprobante_domicilio'), ...['Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco'].map((x, i) => doc('adicional', { id: `ad${i}`, descripcion: x }))]
    montar('/titular/maria')
    const tarjeta = await screen.findByRole('region', { name: 'Documentos' })
    expect(within(tarjeta).getByText('Completos')).toBeTruthy()
    expect(within(tarjeta).queryByRole('button', { name: 'Agregar un archivo adicional' })).toBeNull()
    fireEvent.click(within(tarjeta).getByRole('button', { name: 'Ver los archivos adicionales' }))
    expect(await screen.findByRole('region', { name: /^Adicionales \(opcional\) · 5 de 5/ })).toBeTruthy()
  })
  it('en la ficha, un proveedor que solo firma (aviso y reglamento al día) sigue viendo «Completos»', async () => {
    api.adicionales = true
    api.tipo = 'proveedor'
    const firma = (clase: 'aviso_privacidad' | 'reglamento') => ({ id: `f-${clase}`, documentoId: `df-${clase}`, clase, titulo: clase === 'reglamento' ? 'Reglamento de proveedores' : 'Aviso de privacidad', tipoPersona: 'proveedor' as const, version: '2026-12-27', firmadoEn: '2026-12-27T17:30:00.000Z', medio: 'caja' as const, paginas: null, atendio: { id: 'u1', nombre: 'caja.norte' }, alCorriente: true })
    api.firmas = [firma('aviso_privacidad'), firma('reglamento')]
    montar('/titular/maria')
    const tarjeta = await screen.findByRole('region', { name: 'Documentos' })
    expect(within(tarjeta).getByText('Completos')).toBeTruthy()
    expect(within(tarjeta).getByRole('button', { name: 'Agregar un archivo adicional' })).toBeTruthy()
  })
  it('en la ficha: el adicional en su tarjeta y «Agregar archivo» lleva a la pantalla', async () => {
    api.adicionales = true
    api.documentos = [doc('ine'), doc('comprobante_domicilio'), carta]
    montar('/titular/maria')
    const fila = await renglon('Carta poder')
    expect(fila.textContent).toContain('Subido el 27 dic 2026 · caja.norte')
    fireEvent.click(screen.getByRole('button', { name: 'Agregar un archivo adicional' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Documentos de María Ejemplo' })).toBeTruthy()
  })
})
