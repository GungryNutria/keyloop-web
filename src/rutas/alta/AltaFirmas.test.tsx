// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { claveSesion } from '../../sesion/sesion'
import { tema } from '../../tema/tema'
import type { DocumentosAlta } from '../documentos/textos'
import type { ClaseFirma } from '../firmas/textos'
import { CADA_MS } from '../firmas/useSondeo'
import { estadoDelCobro } from '../titular/porCobrar.pruebas'
import { Alta } from './Alta'
import type { BorradorAlta } from './datos'
import { PasoFirmas } from './PasoFirmas'

// Spec 050 (F2), paso 5 «Firmas» del alta (R-7, R-8 y R-10), contra una ancla simulada con las reglas de keyloop-api: una firma cuenta solo con el
// nombre, la unidad y el tipo con que se hizo. Personas y firmas inventadas. Leer, firmar e imprimir se prueba en `rutas/firmas` y en el e2e.
interface Datos { tipo: string; tenencia?: string | null; nombre?: string | null; unidadId?: string | null }
interface Hecha { clase: ClaseFirma; datos: Datos; medio: 'caja' | 'celular' | 'papel'; corregida?: boolean }
interface Ancla { datos: Datos; hechas: Hecha[]; vencida: boolean; qr: string | null }
const inicial = () => ({
  anclas: new Map<string, Ancla>(), puts: [] as { altaId: string; cuerpo: Datos }[], altas: [] as (Datos & { documentosAlta?: string })[], gets: 0,
  /** Una API de antes de la F2: la lista no trae firmas. */ sinFirmas: false, /** `FIRMAS_ALTA_EXIGIR`. */ exige: true, getFalla: false, /** `una`: solo la siguiente. */ putFalla: false as boolean | 'una', /** El GET contesta hasta que se suelte. */ espera: null as Promise<void> | null, demoraPut: 0, adicional: false, correcciones: [] as string[],
})
const api = inicial()
const TITULO: Record<string, string> = { residente: 'Reglamento de residentes', proveedor: 'Reglamento de proveedores', escolar: 'Reglamento escolar' }
const mismos = (h: Hecha, d: Datos) => h.datos.nombre === d.nombre && (h.datos.unidadId ?? null) === (d.unidadId ?? null)
const delTipo = (h: Hecha, clase: ClaseFirma, d: Datos) => h.clase === clase && (clase === 'aviso_privacidad' || h.datos.tipo === d.tipo)
const CLASES: ClaseFirma[] = ['aviso_privacidad', 'reglamento']
const pendientes = (a: Ancla | undefined, d: Datos): DocumentosAlta['firmasPendientes'] => (api.sinFirmas || !(d.tipo in TITULO) ? [] : CLASES.flatMap((clase) => {
  const suyas = a && !a.vencida ? a.hechas.filter((h) => delTipo(h, clase, d)) : []
  if (suyas.some((h) => mismos(h, d))) return []
  const motivo = suyas.length > 0 ? 'DATOS_CAMBIARON' as const : 'SIN_FIRMAR' as const
  return [{ clase, titulo: clase === 'reglamento' ? TITULO[d.tipo]! : 'Aviso de privacidad', version: 'v1', borrador: false, volverAFirmar: motivo !== 'SIN_FIRMAR', motivo, faltanDatos: [], impreso: null }]
}))
const lista = (a: Ancla): DocumentosAlta => {
  const residente = a.datos.tipo === 'residente'
  const requeridos: DocumentosAlta['requeridos'] = residente ? ['ine', 'comprobante_domicilio'] : []
  return {
    habilitado: true, venceEn: '2026-12-30T17:00:00.000Z', vencida: a.vencida, vencidos: a.vencida ? (residente ? ['ine', 'comprobante_domicilio'] : api.adicional ? ['adicional'] : []) : [], acepta: [...requeridos, 'adicional'], requeridos, faltan: a.vencida ? requeridos : [],
    documentos: a.vencida ? [] : requeridos.map((clase) => ({ id: `d-${clase}`, clase, descripcion: null, origen: 'pdf', paginas: null, bytes: 1, subidoEn: '2026-12-29T17:28:00.000Z', subidoPor: { id: 'u1', nombre: 'caja.norte' }, enSuCelular: false })),
    firmas: a.vencida || api.sinFirmas ? [] : CLASES.flatMap((clase) => a.hechas.filter((h) => delTipo(h, clase, a.datos) && mismos(h, a.datos)).map((h) => ({
      id: `f-${clase}`, documentoId: `df-${clase}`, clase, titulo: clase === 'reglamento' ? TITULO[a.datos.tipo]! : 'Aviso de privacidad', tipoPersona: a.datos.tipo as 'residente', version: 'v1', firmadoEn: '2026-12-29T17:34:00.000Z', medio: h.medio, paginas: 2, atendio: { id: 'u1', nombre: 'caja.norte' }, alCorriente: true,
    }))),
    firmasPendientes: pendientes(a, a.datos),
    enlaceFirma: a.qr && !a.vencida ? { id: a.qr, venceEn: '2026-12-29T18:10:00.000Z', abiertoEn: null, por: { id: 'u1', nombre: 'caja.norte' } } : null,
  }
}
// Corregir lo de papel: la API guarda la hoja nueva y contesta la lista.
vi.mock('../../lib/subirFormulario', () => ({
  subirFormulario: async (ruta: string) => {
    const altaId = /altas-en-espera\/([^/]+)\/firmas\/papel$/.exec(ruta)![1]!
    api.correcciones.push(altaId)
    const a = api.anclas.get(altaId)!
    a.hechas = a.hechas.map((h) => ({ ...h, corregida: true }))
    return lista(a)
  },
}))
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
  const falsa = async (r: Request) => {
    const ruta = new URL(r.url).pathname.replace('/api/v1', '')
    const [, altaId, resto = ''] = /^\/altas-en-espera\/([^/]+)(\/.*)?$/.exec(ruta) ?? []
    if (altaId) {
      const a = api.anclas.get(altaId)
      if (r.method === 'PUT') {
        const datos = (await r.json()) as Datos
        api.puts.push({ altaId, cuerpo: datos })
        if (api.demoraPut) await new Promise((ok) => setTimeout(ok, api.demoraPut))
        if (api.putFalla === 'una') { api.putFalla = false; return json(500, { codigo: 'ERROR', mensaje: 'Algo salió mal.' }) }
        if (api.putFalla) return json(500, { codigo: 'ERROR', mensaje: 'Algo salió mal.' })
        if (a?.vencida) return json(410, { codigo: 'ALTA_VENCIDA', mensaje: 'Venció.' })
        api.anclas.set(altaId, { hechas: [], vencida: false, qr: null, ...a, datos })
        return json(200, lista(api.anclas.get(altaId)!))
      }
      if (!a) return json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
      if (resto.endsWith('/texto')) return json(200, { clase: 'reglamento', titulo: 'x', version: 'v1', borrador: false, texto: 'x', huella: 'a', impreso: { nombre: a.datos.nombre, domicilio: a.datos.unidadId ? 'Calle Uno, int. 102, Demo Norte' : null }, huellaImpreso: 'b' })
      api.gets++
      if (api.espera) { const antes = lista(a); await api.espera; return json(200, antes) }
      if (api.getFalla) return json(500, { codigo: 'ERROR', mensaje: 'Algo salió mal.' })
      return json(200, lista(a))
    }
    if (ruta === '/titulares' && r.method === 'POST') {
      const cuerpo = (await r.json()) as Datos & { documentosAlta?: string }
      api.altas.push(cuerpo)
      const faltan = pendientes(cuerpo.documentosAlta ? api.anclas.get(cuerpo.documentosAlta) : undefined, cuerpo)
      if (api.exige && faltan.length > 0) return json(422, { codigo: 'DOCUMENTOS_REQUERIDOS', mensaje: 'Falta firmar.', detalles: { faltan: [], requeridos: [], vencidos: [], firmas: faltan.map(({ clase, titulo, version, motivo }) => ({ clase, titulo, version, motivo })) } })
      return json(201, { id: 'n1' })
    }
    if (ruta === '/configuracion') return json(200, { zonaHoraria: 'America/Monterrey' })
    return json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})
afterEach(() => { cleanup(); vi.useRealTimers(); Object.assign(api, inicial()) })

const D = { nombre: 'María Ejemplo', celular: '5555550100', correo: '', tenencia: 'propietario', razonSocial: '', puesto: '', escuela: '', alumno: '', nivel: '', dependenciaMotivo: '', nota: '' }
const RESIDENTE: BorradorAlta = { tipo: 'residente', d: D, unidad: { id: '0b5e2c1a-1111-4222-8333-444455556666', clave: 'UNO-A-102' }, vehiculos: [], tags: [], fiscales: null, altaId: 'a1', aFirmas: true }
const PROVEEDOR: BorradorAlta = { ...RESIDENTE, tipo: 'proveedor', d: { ...D, nombre: 'Transportes Demo', tenencia: '' }, unidad: null }
const ESCOLAR: BorradorAlta = { ...RESIDENTE, tipo: 'escolar', d: { ...D, nombre: 'Laura Ejemplo', puesto: 'docente', escuela: 'Escuela Demo', tenencia: '' }, unidad: null }

function montar(borrador: BorradorAlta, rol = 'cajero') {
  const clientes = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  clientes.setQueryData(claveSesion, { usuario: { id: 'u1', nombre: 'caja.norte', rol }, privadaActiva: { id: 'p1', nombre: 'Demo Norte' } })
  const enrutador = createMemoryRouter([{ path: '/alta', element: <Alta /> }, { path: '/titular/:id', element: <p>Ficha abierta</p> }], { initialEntries: [{ pathname: '/alta', state: { restaurar: estadoDelCobro({ alta: { nombre: borrador.d.nombre, tags: [], borrador } }, 'u1', 'p1')!.ref } }] })
  render(<QueryClientProvider client={clientes}><ThemeProvider theme={tema}><RouterProvider router={enrutador} /></ThemeProvider></QueryClientProvider>)
}
const boton = (name: RegExp | string) => screen.getByRole('button', { name })
const siguiente = () => boton(/^Siguiente/) as HTMLButtonElement
const renglon = (nombre: string) => screen.getByRole('group', { name: nombre })
/** Elige un PDF para corregir el reglamento firmado en papel. */
const corregir = () => {
  fireEvent.click(within(renglon('Reglamento')).getByRole('button', { name: 'Reemplazar el reglamento firmado' }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Subir PDF' }))
  const x = screen.getByLabelText('Corrección en PDF')
  Object.defineProperty(x, 'files', { value: [new File(['%PDF-1.4 inventado'], 'hoja.pdf', { type: 'application/pdf' })], configurable: true })
  fireEvent.change(x)
}
/** Se firmó con lo que la ancla sabe en ese momento. */
const firmar = (altaId: string, medio: Hecha['medio'] = 'caja', clases = CLASES) => { const a = api.anclas.get(altaId)!; a.hechas = [...clases.map((clase) => ({ clase, medio, datos: { ...a.datos } })), ...a.hechas] }
const conFirmas = (altaId: string, datos: Datos, x: Partial<Ancla> = {}) => { api.anclas.set(altaId, { datos, hechas: [], vencida: false, qr: null, ...x }); firmar(altaId) }
const DE_RESIDENTE: Datos = { tipo: 'residente', tenencia: 'propietario', nombre: 'María Ejemplo', unidadId: RESIDENTE.unidad!.id }

describe('Siguiente bloqueado hasta firmar (R-7)', () => {
  it.each([['residente', RESIDENTE, 'Residente, propietario · Faltan 2'], ['proveedor', PROVEEDOR, 'Proveedor · Faltan 2'], ['escolar', ESCOLAR, 'Escolar · Faltan 2']])('%s: lo que falta, y con la bandera de la API apagada también', async (_, borrador, estado) => {
    api.exige = false
    montar(borrador)
    expect((await screen.findByText('Faltan 2')).closest('[role=status]')!.textContent).toBe(estado)
    expect(screen.getByText('Paso 5 de 6 · Firmas')).toBeTruthy()
    expect(siguiente().disabled).toBe(true)
    expect(document.getElementById(siguiente().getAttribute('aria-describedby')!)!.textContent).toBe('Para seguir, falta firmar el aviso de privacidad y el reglamento.')
    fireEvent.submit(document.getElementById('alta-form')!)
    expect(screen.getByText('Paso 5 de 6 · Firmas')).toBeTruthy()
  })
  it('un borrador en el Resumen sin firmar: Guardar lleva a «Firmas» y no da de alta', async () => {
    montar({ ...PROVEEDOR, aFirmas: false })
    await screen.findByText('Paso 6 de 6 · Resumen')
    await waitFor(() => expect((boton(/^Guardar/) as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(boton(/^Guardar/))
    expect(await screen.findByText('Paso 5 de 6 · Firmas')).toBeTruthy()
    expect(api.altas).toEqual([])
  })
  it('firmado: Siguiente lee la ancla; si algo cambió, se queda', async () => {
    conFirmas('a1', DE_RESIDENTE)
    montar(RESIDENTE)
    await screen.findByText('Completas')
    expect(screen.queryByText('Confirma estos datos con la persona: salen impresos.')).toBeNull()
    api.anclas.get('a1')!.hechas = api.anclas.get('a1')!.hechas.filter((h) => h.clase !== 'reglamento')
    fireEvent.click(siguiente())
    expect(await screen.findByText('Para seguir, falta firmar el reglamento.')).toBeTruthy()
    firmar('a1', 'caja', ['reglamento'])
    fireEvent.click(boton(/^Volver/))
    expect(await screen.findByText('Paso 4 de 6 · Documentos')).toBeTruthy()
    fireEvent.click(siguiente())
    await screen.findByText('Completas')
    fireEvent.click(siguiente())
    expect(await screen.findByText('Aviso de privacidad · Reglamento')).toBeTruthy()
  })
  it('visita programada y personal especial no firman: no hay paso', async () => {
    montar({ ...PROVEEDOR, tipo: 'visita_programada', aFirmas: false, aDocumentos: true })
    expect(await screen.findByText('Paso 4 de 5 · Documentos')).toBeTruthy()
    await waitFor(() => expect(siguiente().disabled).toBe(false))
    fireEvent.click(siguiente())
    expect(await screen.findByText('Paso 5 de 5 · Resumen')).toBeTruthy()
  })
})

describe('el alta manda los mismos datos que la ancla, en todos los tipos (R-8)', () => {
  // Con `unidadId` en uno solo, la API respondería DATOS_CAMBIARON y firmar otra vez no lo arreglaría. Los que no son residentes traen aquí una
  // unidad elegida antes de cambiar de tipo: no va en ninguno de los dos.
  const conUnidad = (b: BorradorAlta): BorradorAlta => ({ ...b, unidad: RESIDENTE.unidad, d: { ...b.d, nombre: `  ${b.d.nombre} ` } })
  it.each([['residente', conUnidad(RESIDENTE)], ['proveedor', conUnidad(PROVEEDOR)], ['escolar', conUnidad(ESCOLAR)]])('%s: firma y se da de alta sin DATOS_CAMBIARON', async (tipo, borrador) => {
    montar(borrador)
    await screen.findByText('Faltan 2')
    firmar('a1')
    fireEvent.click(boton(/^Volver/))
    await screen.findByText('Paso 4 de 6 · Documentos')
    await waitFor(() => expect(siguiente().disabled).toBe(false))
    fireEvent.click(siguiente())
    await screen.findByText('Completas')
    fireEvent.click(siguiente())
    await screen.findByText('Paso 6 de 6 · Resumen')
    if (tipo !== 'residente') expect(screen.queryByText(/UNO-A-102/)).toBeNull()
    fireEvent.click(boton(/^Guardar/))
    expect(await screen.findByText('Ficha abierta')).toBeTruthy()
    const [alta] = api.altas
    const ancla = api.puts.at(-1)!.cuerpo
    expect(alta).toMatchObject({ tipo, documentosAlta: 'a1' })
    expect([alta!.nombre, alta!.unidadId ?? null]).toEqual([ancla.nombre, ancla.unidadId ?? null])
    expect(ancla).toMatchObject({ nombre: borrador.d.nombre!.trim(), unidadId: tipo === 'residente' ? RESIDENTE.unidad!.id : null })
  })
  it('cambiar el nombre después de firmar: hay que firmar otra vez; al regresar al de antes, se le vuelve a mandar a la API', async () => {
    conFirmas('a1', DE_RESIDENTE)
    montar(RESIDENTE)
    await screen.findByText('Completas')
    const renombrar = async (nombre: string) => {
      while (!screen.queryByText(/Paso 1 de/)) fireEvent.click(boton(/^Volver/))
      fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: nombre } })
      for (const p of ['Vehículos', 'TAGs', 'Documentos']) { await waitFor(() => expect(siguiente().disabled).toBe(false)); fireEvent.click(siguiente()); await screen.findByText(new RegExp(` · ${p}$`)) }
      await waitFor(() => expect(siguiente().disabled).toBe(false))
      fireEvent.click(siguiente())
      await screen.findByText('Paso 5 de 6 · Firmas')
    }
    await renombrar('María Ejemplo Demo')
    expect(renglon('Reglamento').textContent).toContain('Reglamento · Volver a firmarCambió el nombre o la unidad después de firmar. Esa firma ya no sirve.')
    expect(within(renglon('Reglamento')).getByRole('button', { name: 'Leer y firmar el reglamento' })).toBeTruthy()
    expect(await screen.findByText('María Ejemplo Demo', { selector: 'div' })).toBeTruthy()
    api.demoraPut = 30
    await renombrar('María Ejemplo')
    expect(await screen.findByText('Completas')).toBeTruthy()
    expect(api.puts.at(-1)!.cuerpo.nombre).toBe('María Ejemplo')
    expect(api.anclas.get('a1')!.datos.nombre).toBe('María Ejemplo')
  })
})

describe('la firma en su celular con el diálogo cerrado (frame 14)', () => {
  it('sigue preguntando mientras haya un código vivo, y Siguiente se enciende solo', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    api.anclas.set('a1', { datos: DE_RESIDENTE, hechas: [], vencida: false, qr: 'q1' })
    montar(RESIDENTE)
    expect(await screen.findByText('Hay un código que sirve hasta las 12:10. Lo que firme en su celular aparece aquí.')).toBeTruthy()
    firmar('a1', 'celular')
    await act(() => vi.advanceTimersByTimeAsync(CADA_MS + 50))
    expect(await screen.findByText('Completas')).toBeTruthy()
    expect(siguiente().disabled).toBe(false)
    expect(renglon('Reglamento').textContent).toContain('Firmado en su celular el 29 dic 2026, 11:34')
    // Sin código, ya no pregunta.
    api.anclas.get('a1')!.qr = null
    await act(() => vi.advanceTimersByTimeAsync(CADA_MS + 50))
    const hasta = api.gets
    await act(() => vi.advanceTimersByTimeAsync(CADA_MS * 3))
    expect(api.gets).toBe(hasta)
  })
})

describe('venció la ancla (24 horas)', () => {
  it('proveedor sin adicionales: se queda en «Firmas», en otra ancla, con lo que había firmado marcado «Venció»', async () => {
    conFirmas('a1', { tipo: 'proveedor', nombre: 'Transportes Demo', unidadId: null })
    montar(PROVEEDOR)
    await screen.findByText('Completas')
    api.anclas.get('a1')!.vencida = true
    fireEvent.click(siguiente())
    expect(await screen.findByText('Faltan 2')).toBeTruthy()
    expect(screen.getByText('Paso 5 de 6 · Firmas')).toBeTruthy()
    expect(renglon('Reglamento').textContent).toContain('Reglamento · VencióLas firmas se guardan 24 horas y se borraron. Hay que firmar otra vez.')
    expect(api.puts.at(-1)!.altaId).not.toBe('a1')
  })
  it('residente: regresa a «Documentos», que también se borraron', async () => {
    conFirmas('a1', DE_RESIDENTE)
    montar(RESIDENTE)
    await screen.findByText('Completas')
    api.anclas.get('a1')!.vencida = true
    fireEvent.click(siguiente())
    expect(await screen.findByText('Paso 4 de 6 · Documentos')).toBeTruthy()
  })
  it('proveedor con un adicional que venció: también a «Documentos», que lo dice', async () => {
    api.adicional = true
    conFirmas('a1', { tipo: 'proveedor', nombre: 'Transportes Demo', unidadId: null })
    montar(PROVEEDOR)
    await screen.findByText('Completas')
    api.anclas.get('a1')!.vencida = true
    fireEvent.click(siguiente())
    expect(await screen.findByText(/^Los adicionales que se subieron vencieron/)).toBeTruthy()
  })
})

describe('sin poder leer o guardar (frame 18)', () => {
  it('proveedor: los documentos no lo detienen, las firmas sí; Reintentar vuelve a leer', async () => {
    api.putFalla = true
    montar({ ...PROVEEDOR, aFirmas: false, aDocumentos: true })
    await screen.findByText('Los documentos no se pueden guardar ahora.')
    api.getFalla = true
    fireEvent.click(siguiente())
    expect(await screen.findByText('Las firmas no se pueden guardar ahora.')).toBeTruthy()
    expect(siguiente().disabled).toBe(true)
    expect(screen.getByText('No se puede seguir: las firmas no se pueden guardar ahora.')).toBeTruthy()
    Object.assign(api, { putFalla: false, getFalla: false })
    fireEvent.click(boton('Reintentar'))
    expect(await screen.findByText('Faltan 2')).toBeTruthy()
  })
})

// El GET contesta con los datos que la ancla tiene. Si el PUT del nombre corregido no llegó, diría «Completas» por las firmas del de antes, y con la
// bandera apagada el alta se guardaría sin ninguna que valga.
describe('el PUT del nombre corregido falla una vez', () => {
  it.each([['apagada', false], ['encendida', true]])('con la bandera %s: Siguiente lo manda otra vez y pide volver a firmar', async (_, exige) => {
    api.exige = exige
    conFirmas('a1', { tipo: 'proveedor', nombre: 'Transportes Demo', unidadId: null })
    montar(PROVEEDOR)
    await screen.findByText('Completas')
    while (!screen.queryByText(/Paso 1 de/)) fireEvent.click(boton(/^Volver/))
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Transportes Ejemplo' } })
    api.putFalla = 'una'
    for (const p of ['Vehículos', 'TAGs', 'Documentos']) { await waitFor(() => expect(siguiente().disabled).toBe(false)); fireEvent.click(siguiente()); await screen.findByText(new RegExp(` · ${p}$`)) }
    await screen.findByText('Los documentos no se pueden guardar ahora.')
    fireEvent.click(siguiente())
    expect(await screen.findByText('Faltan 2')).toBeTruthy()
    expect(renglon('Reglamento').textContent).toContain('Volver a firmar')
    expect(siguiente().disabled).toBe(true)
    expect(api.anclas.get('a1')!.datos.nombre).toBe('Transportes Ejemplo')
    // Firmadas con el nombre bueno, se da de alta y valen.
    firmar('a1')
    fireEvent.click(boton(/^Volver/))
    await screen.findByText('Paso 4 de 6 · Documentos')
    fireEvent.click(siguiente())
    await screen.findByText('Completas')
    fireEvent.click(siguiente())
    await screen.findByText('Paso 6 de 6 · Resumen')
    fireEvent.click(boton(/^Guardar/))
    expect(await screen.findByText('Ficha abierta')).toBeTruthy()
    expect(api.altas).toHaveLength(1)
    expect(pendientes(api.anclas.get('a1'), api.altas[0]!)).toEqual([])
  })
})

describe('en «Firmas», sin poder comprobar, nadie pasa (R-7)', () => {
  it.each([['proveedor', PROVEEDOR], ['escolar', ESCOLAR]])('%s: se queda en el paso y lo dice', async (tipo, borrador) => {
    conFirmas('a1', { tipo, nombre: borrador.d.nombre, unidadId: null })
    montar(borrador)
    await screen.findByText('Completas')
    api.putFalla = true
    fireEvent.click(siguiente())
    expect(await screen.findByText('Las firmas no se pueden guardar ahora.')).toBeTruthy()
    expect(screen.getByText('Paso 5 de 6 · Firmas')).toBeTruthy()
    expect(siguiente().disabled).toBe(true)
  })
})

describe('lo firmado en el alta: quién hace qué', () => {
  const enPapel = () => { api.anclas.set('a1', { datos: DE_RESIDENTE, hechas: [], vencida: false, qr: null }); firmar('a1', 'papel', ['reglamento']); firmar('a1', 'caja', ['aviso_privacidad']) }
  it('el cajero reemplaza lo de papel, y lo firmado en pantalla no se cambia', async () => {
    enPapel()
    montar(RESIDENTE)
    await screen.findByText('Completas')
    expect(within(renglon('Aviso de privacidad')).queryAllByRole('button')).toEqual([])
    corregir()
    await waitFor(() => expect(api.correcciones).toEqual(['a1']))
  })
  it.each(['supervisor', 'administrador'])('%s: tampoco lo abre; lo de papel lo reemplaza', async (rol) => {
    enPapel()
    montar(RESIDENTE, rol)
    await screen.findByText('Completas')
    expect(screen.queryByRole('button', { name: /^Abrir/ })).toBeNull()
    expect(within(renglon('Reglamento')).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Reemplazar el reglamento firmado'])
  })
})

describe('el paso «Firmas», solo', () => {
  const datos: Datos = { tipo: 'proveedor', nombre: 'Transportes Demo', unidadId: null }
  const pintar = (caido: boolean) => {
    const onLista = vi.fn<(d: DocumentosAlta) => void>()
    const nada = () => {}
    const d = lista(api.anclas.get('a1')!)
    render(<QueryClientProvider client={new QueryClient()}><ThemeProvider theme={tema}>
      <PasoFirmas horas={24} altaId="a1" tipo="proveedor" quien="Proveedor" nombre="Transportes Demo" atendio="caja.norte" rol="cajero" d={d} vencidas={[]} caido={caido} zona="America/Monterrey"
        onLista={onLista} onReleer={nada} onReintentar={nada} onCaido={nada} onGuardado={nada} onCorregir={nada} />
    </ThemeProvider></QueryClientProvider>)
    return onLista
  }
  it.each([[true], [false]])('sin poder guardar (%s): «Leer y firmar» se apaga', (caido) => {
    api.anclas.set('a1', { datos, hechas: [], vencida: false, qr: null })
    pintar(caido)
    for (const x of ['el aviso de privacidad', 'el reglamento']) expect((boton(`Leer y firmar ${x}`) as HTMLButtonElement).disabled).toBe(caido)
    expect(!!screen.queryByRole('button', { name: 'Firmar en su celular' })).toBe(!caido)
  })
  it('al guardar algo aquí, la respuesta del sondeo que venía en camino es de antes y se tira', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    api.anclas.set('a1', { datos, hechas: [], vencida: false, qr: 'q1' })
    firmar('a1', 'papel', ['reglamento'])
    let soltar = () => {}
    api.espera = new Promise((ok) => { soltar = ok })
    const onLista = pintar(false)
    await act(() => vi.advanceTimersByTimeAsync(CADA_MS + 50))
    expect(api.gets).toBe(1)
    corregir()
    await waitFor(() => expect(onLista).toHaveBeenCalledTimes(1))
    soltar()
    await act(() => vi.advanceTimersByTimeAsync(100))
    expect(onLista).toHaveBeenCalledTimes(1)
  })
})

describe('422 al dar de alta sin TAG (frame 25)', () => {
  it('la ancla se quedó con otro nombre: «Volver a Firmas» le manda el del alta y dice que hay que volver a firmar', async () => {
    conFirmas('a1', { tipo: 'proveedor', nombre: 'Transportes Demo', unidadId: null })
    montar({ ...PROVEEDOR, aFirmas: false })
    await screen.findByText('Aviso de privacidad · Reglamento')
    await waitFor(() => expect((boton(/^Guardar/) as HTMLButtonElement).disabled).toBe(false))
    Object.assign(api.anclas.get('a1')!, { datos: { tipo: 'proveedor', nombre: 'Otro Demo', unidadId: null }, hechas: [] })
    firmar('a1')
    fireEvent.click(boton(/^Guardar/))
    fireEvent.click(await screen.findByRole('button', { name: 'Volver a Firmas' }))
    expect(await screen.findByText('Faltan 2')).toBeTruthy()
    expect(renglon('Reglamento').textContent).toContain('Volver a firmar')
    expect(api.anclas.get('a1')!.datos.nombre).toBe('Transportes Demo')
  })
  it('lo que falta firmar y «Volver a Firmas» abre el paso', async () => {
    conFirmas('a1', { tipo: 'proveedor', nombre: 'Transportes Demo', unidadId: null })
    montar({ ...PROVEEDOR, aFirmas: false })
    await screen.findByText('Aviso de privacidad · Reglamento')
    await waitFor(() => expect((boton(/^Guardar/) as HTMLButtonElement).disabled).toBe(false))
    api.anclas.get('a1')!.hechas = []
    fireEvent.click(boton(/^Guardar/))
    expect(await screen.findByText('No se guardó el alta.')).toBeTruthy()
    expect(screen.getByText('Falta firmar el aviso de privacidad y el reglamento. Vuelve a Firmas.')).toBeTruthy()
    fireEvent.click(boton('Volver a Firmas'))
    expect(await screen.findByText('Faltan 2')).toBeTruthy()
    expect(screen.queryByText('No se guardó el alta.')).toBeNull()
  })
})

describe('con la API de hoy, sin las firmas del alta', () => {
  it.each([['residente', RESIDENTE, 'a1'], ['proveedor', PROVEEDOR, undefined]])('%s: el alta sigue como antes, sin el paso', async (_, borrador, ancla) => {
    api.sinFirmas = true
    api.exige = false
    montar({ ...borrador, aFirmas: false, aDocumentos: true })
    expect(await screen.findByText('Paso 4 de 5 · Documentos')).toBeTruthy()
    fireEvent.click(siguiente())
    expect(await screen.findByText('Paso 5 de 5 · Resumen')).toBeTruthy()
    expect(screen.queryByText('Firmas')).toBeNull()
    fireEvent.click(boton(/^Guardar/))
    expect(await screen.findByText('Ficha abierta')).toBeTruthy()
    expect(api.altas[0]!.documentosAlta).toBe(ancla)
  })
})
