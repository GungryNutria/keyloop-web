// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ErrorDeApi } from '../../api/errores'
import { claveSesion } from '../../sesion/sesion'
import { tema } from '../../tema/tema'
import type { Documento, DocumentosAlta } from '../documentos/textos'
import { Alta } from './Alta'
import type { BorradorAlta } from './datos'
import { estadoDelCobro } from '../titular/porCobrar.pruebas'

// Spec 050 (F1), paso 4 «Documentos» del alta (AC-6), contra una ancla simulada con las reglas de keyloop-api. Personas y archivos inventados.
type Requerido = DocumentosAlta['requeridos'][number]
interface Ancla { tipo: string; tenencia: string | null; documentos: Documento[]; vencida: boolean }
const inicial = () => ({
  anclas: new Map<string, Ancla>(), puts: [] as { altaId: string; cuerpo: Record<string, unknown> }[], gets: [] as string[], subidas: [] as { altaId: string; campos: Record<string, string> }[],
  altas: [] as Record<string, unknown>[], apagada: false, siguienteSubida: null as null | { estado: number; codigo: string }, rechazoAlta: null as null | Requerido[], n: 0,
  /** PUT que responden 404 (unidad o ancla de otra privada), en orden. */ ajenas: 0,
  /** La ancla ya se ligó a este titular: 409 `ALTA_YA_REGISTRADA`. */ registrada: null as string | null,
  /** Leer y preparar la ancla fallan (red o 5xx). */ falla: false,
  /** El alta responde 409 `ALTA_YA_REGISTRADA`. */ altaRegistrada: false,
})
const api = inicial()
const requeridos = (a: Ancla): Requerido[] => (a.tipo !== 'residente' ? [] : ['ine', 'comprobante_domicilio', ...(a.tenencia === 'inquilino' ? ['contrato_arrendamiento' as const] : [])])
const lista = (a: Ancla): DocumentosAlta => {
  const r = requeridos(a)
  const documentos = a.vencida ? [] : a.documentos
  return { habilitado: true, venceEn: '2026-12-30T17:00:00.000Z', vencida: a.vencida, vencidos: a.vencida ? [...new Set(a.documentos.map((d) => d.clase))] : [], acepta: [...r, 'adicional'], requeridos: r,
    faltan: r.filter((c) => !documentos.some((d) => d.clase === c)), documentos, firmas: [], firmasPendientes: [], enlaceFirma: null }
}
const doc = (clase: Documento['clase'], x: Partial<Documento> = {}): Documento => ({ id: `d${++api.n}`, clase, descripcion: null, origen: 'pdf', paginas: null, bytes: 1, subidoEn: '2026-12-29T17:28:00.000Z', subidoPor: { id: 'u1', nombre: 'caja.norte' }, enSuCelular: false, ...x })

vi.mock('../../lib/subirFormulario', () => ({
  subirFormulario: async (ruta: string, cuerpo: FormData) => {
    const altaId = /altas-en-espera\/([^/]+)\/documentos$/.exec(ruta)![1]!
    const campos = Object.fromEntries([...cuerpo].filter(([, v]) => typeof v === 'string')) as Record<string, string>
    api.subidas.push({ altaId, campos })
    const s = api.siguienteSubida
    api.siguienteSubida = null
    if (s) throw new ErrorDeApi(s.estado, { codigo: s.codigo, mensaje: 'De la API.' })
    const a = api.anclas.get(altaId)!
    a.documentos = [...a.documentos.filter((d) => d.id !== campos.reemplaza && (campos.clase === 'adicional' || d.clase !== campos.clase)), doc(campos.clase as Documento['clase'], { descripcion: campos.descripcion ?? null })]
    return lista(a)
  },
}))
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
  const falsa = async (r: Request) => {
    const ruta = new URL(r.url).pathname.replace('/api/v1', '')
    const ancla = /^\/altas-en-espera\/([^/]+)(?:\/documentos\/([^/]+))?$/.exec(ruta)
    if (ancla) {
      const [, altaId, documentoId] = ancla as unknown as [string, string, string | undefined]
      if (api.apagada) return json(409, { codigo: 'DOCUMENTOS_APAGADOS', mensaje: 'Sin almacén.' })
      if (api.registrada && r.method !== 'DELETE') return (r.method === 'PUT' && api.puts.push({ altaId, cuerpo: {} }), json(409, { codigo: 'ALTA_YA_REGISTRADA', mensaje: 'Esta alta ya se guardó.', detalles: { titularId: api.registrada } }))
      const a = api.anclas.get(altaId)
      if (r.method === 'PUT' && api.ajenas > 0) { api.ajenas--; api.puts.push({ altaId, cuerpo: {} }); return json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró lo que buscas.' }) }
      if (r.method !== 'DELETE' && api.falla) return json(500, { codigo: 'ERROR', mensaje: 'Algo salió mal.' })
      if (r.method === 'PUT') {
        const cuerpo = (await r.json()) as Record<string, unknown>
        api.puts.push({ altaId, cuerpo })
        if (a?.vencida) return json(410, { codigo: 'ALTA_VENCIDA', mensaje: 'Venció.' })
        api.anclas.set(altaId, { documentos: [], vencida: false, ...a, tipo: cuerpo.tipo as string, tenencia: (cuerpo.tenencia as string | null) ?? null })
        return json(200, lista(api.anclas.get(altaId)!))
      }
      if (!a) return json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
      if (r.method === 'DELETE') { a.documentos = a.documentos.filter((d) => d.id !== documentoId); return json(200, lista(a)) }
      api.gets.push(altaId)
      return json(200, lista(a))
    }
    if (ruta === '/titulares' && r.method === 'POST') {
      api.altas.push((await r.json()) as Record<string, unknown>)
      if (api.altaRegistrada) return json(409, { codigo: 'ALTA_YA_REGISTRADA', mensaje: 'Esta alta ya se guardó.', detalles: { titularId: 'titular-ejemplo' } })
      if (api.rechazoAlta) return json(422, { codigo: 'DOCUMENTOS_REQUERIDOS', mensaje: 'Faltan documentos del titular.', detalles: { faltan: api.rechazoAlta, requeridos: ['ine'], vencidos: [] } })
      return json(201, { id: 'n1' })
    }
    if (ruta === '/configuracion') return json(200, { zonaHoraria: 'America/Monterrey' })
    return json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})
afterEach(() => { cleanup(); Object.assign(api, inicial()) })

const D = { nombre: 'María Ejemplo', celular: '5555550100', correo: '', tenencia: 'propietario', razonSocial: '', puesto: '', escuela: '', alumno: '', nivel: '', dependenciaMotivo: '', nota: '' }
const RESIDENTE: BorradorAlta = { tipo: 'residente', d: D, unidad: { id: '0b5e2c1a-1111-4222-8333-444455556666', clave: 'UNO-A-102' }, vehiculos: [], tags: [], fiscales: null, altaId: 'a1', aDocumentos: true }
const PROVEEDOR: BorradorAlta = { ...RESIDENTE, tipo: 'proveedor', d: { ...D, nombre: 'Transportes Demo', tenencia: '' }, unidad: null }

function montar(borrador: BorradorAlta) {
  const clientes = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  clientes.setQueryData(claveSesion, { usuario: { id: 'u1', nombre: 'caja.norte', rol: 'cajero' }, privadaActiva: { id: 'p1', nombre: 'Demo Norte' } })
  const enrutador = createMemoryRouter([{ path: '/alta', element: <Alta /> }, { path: '/titular/:id', element: <p>Ficha abierta</p> }, { path: '/titular/:id/documentos', element: <p>Documentos de la ficha</p> }],
    { initialEntries: [{ pathname: '/alta', state: { restaurar: estadoDelCobro({ alta: { nombre: borrador.d.nombre, tags: [], borrador } }, 'u1', 'p1')!.ref } }] })
  render(<QueryClientProvider client={clientes}><ThemeProvider theme={tema}><RouterProvider router={enrutador} /></ThemeProvider></QueryClientProvider>)
}
const boton = (name: RegExp | string, donde: HTMLElement = document.body) => within(donde).getByRole('button', { name })
const siguiente = () => boton(/^Siguiente/) as HTMLButtonElement
const renglon = (nombre: string) => screen.findByRole('group', { name: nombre })
const pdf = () => new File(['%PDF-1.4 inventado'], 'INE de alguien.pdf', { type: 'application/pdf' })
async function subirPdf(donde: HTMLElement, nombre: RegExp | string = /^Subir PDF/) {
  fireEvent.click(boton(nombre, donde))
  const x = screen.getByLabelText('Documento en PDF')
  Object.defineProperty(x, 'files', { value: [pdf()], configurable: true })
  fireEvent.change(x)
}

describe('residente: el paso 4 detiene el alta hasta tener sus documentos (AC-6)', () => {
  it('Siguiente bloqueado con el motivo; al subir INE y comprobante sigue, y el alta manda la ancla', async () => {
    montar({ ...RESIDENTE, aDocumentos: true })
    expect(await screen.findByRole('heading', { level: 2, name: 'Documentos de María Ejemplo' })).toBeTruthy()
    // Esta API no pide firmas (es la de la F1): el paso «Firmas» se deja de contar al leer la lista.
    expect(await screen.findByText('Paso 4 de 5 · Documentos')).toBeTruthy()
    // La ancla se prepara con lo capturado; nada de archivos en el navegador.
    await waitFor(() => expect(api.puts).toEqual([{ altaId: 'a1', cuerpo: { tipo: 'residente', tenencia: 'propietario', nombre: 'María Ejemplo', unidadId: RESIDENTE.unidad!.id } }]))
    expect((await screen.findByText('Faltan 2')).closest('[role=status]')!.textContent).toBe('Residente, propietario · Faltan 2')
    expect(siguiente().disabled).toBe(true)
    expect(document.getElementById(siguiente().getAttribute('aria-describedby')!)!.textContent).toBe('Para seguir, sube la INE y el comprobante.')
    expect(screen.queryByRole('group', { name: 'Contrato de arrendamiento' })).toBeNull()

    await subirPdf(await renglon('INE'))
    await waitFor(() => expect(within(screen.getByRole('group', { name: 'INE' })).getByRole('button', { name: 'Reemplazar la INE' })).toBeTruthy())
    expect(api.subidas).toEqual([{ altaId: 'a1', campos: { clase: 'ine' } }])
    expect(screen.getByText('Para seguir, sube el comprobante.')).toBeTruthy()
    await subirPdf(await renglon('Comprobante de domicilio'))
    await waitFor(() => expect(siguiente().disabled).toBe(false))
    expect(screen.getByText('Completos')).toBeTruthy()

    fireEvent.click(siguiente())
    expect(await screen.findByRole('heading', { name: 'Resumen antes de guardar' })).toBeTruthy()
    // Antes del Resumen se pregunta a la API lo que hay de verdad, con los datos de ahora: el GET diría lo de los que tenga guardados.
    expect(api.puts).toHaveLength(2)
    expect(api.puts[1]).toEqual(api.puts[0])
    expect(api.gets).toEqual([])
    expect(screen.getByText('INE · Comprobante de domicilio')).toBeTruthy()
    fireEvent.click(boton(/^Guardar/))
    await screen.findByText(/^(Ficha abierta|Documentos de la ficha)$/)
    expect(api.altas[0]).toMatchObject({ tipo: 'residente', documentosAlta: 'a1' })
  })

  it('Reemplazar sube con `reemplaza`; Enter en el paso no avanza', async () => {
    const a: Ancla = { tipo: 'residente', tenencia: 'propietario', documentos: [doc('ine'), doc('comprobante_domicilio')], vencida: false }
    api.anclas.set('a1', a)
    montar(RESIDENTE)
    await screen.findByText('Completos')
    const previo = a.documentos[0]!.id
    fireEvent.click(boton('Reemplazar la INE'))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Subir PDF' }))
    const x = screen.getByLabelText('Documento en PDF')
    Object.defineProperty(x, 'files', { value: [pdf()], configurable: true })
    fireEvent.change(x)
    await waitFor(() => expect(api.subidas).toEqual([{ altaId: 'a1', campos: { clase: 'ine', reemplaza: previo } }]))
    fireEvent.submit(document.getElementById('alta-form')!)
    expect(screen.getByText('Paso 4 de 5 · Documentos')).toBeTruthy()
  })

  it('inquilino: también el contrato; el contrato de quien ya es propietario «Ya no se pide» y no cuenta', async () => {
    montar({ ...RESIDENTE, d: { ...D, tenencia: 'inquilino' } })
    expect(await screen.findByText('Faltan 3')).toBeTruthy()
    expect(screen.getByText('Para seguir, sube la INE, el comprobante y el contrato.')).toBeTruthy()
    cleanup()
    api.anclas.set('a2', { tipo: 'residente', tenencia: 'propietario', documentos: [doc('ine'), doc('comprobante_domicilio'), doc('contrato_arrendamiento')], vencida: false })
    montar({ ...RESIDENTE, altaId: 'a2' })
    expect(await screen.findByText('Completos')).toBeTruthy()
    expect((await renglon('Contrato de arrendamiento')).textContent).toBe('Contrato de arrendamiento · Ya no se pideAhora es propietario. No pasa a su ficha y se borra solo.')
    expect(within(screen.getByRole('group', { name: 'Contrato de arrendamiento' })).queryByRole('button')).toBeNull()
    expect(siguiente().disabled).toBe(false)
  })

  it('vencida (24 horas): Siguiente no avanza, empieza otra ancla y marca «Venció» lo que hay que volver a subir', async () => {
    const a: Ancla = { tipo: 'residente', tenencia: 'propietario', documentos: [doc('ine'), doc('comprobante_domicilio')], vencida: false }
    api.anclas.set('a1', a)
    montar(RESIDENTE)
    await screen.findByText('Completos')
    api.anclas.get('a1')!.vencida = true
    fireEvent.click(siguiente())
    expect(await screen.findAllByText('Lo subido se guarda 24 horas y se borró. Súbelo otra vez.')).toHaveLength(2)
    expect(screen.getByText('Paso 4 de 5 · Documentos')).toBeTruthy()
    const nueva = api.puts.at(-1)!.altaId
    expect(nueva).not.toBe('a1')
    expect((await renglon('INE')).textContent).toContain('INE · Venció')
    expect(siguiente().disabled).toBe(true)
    await subirPdf(await renglon('INE'))
    await waitFor(() => expect(api.subidas.at(-1)!.altaId).toBe(nueva))
  })

  it('sin almacén (503 al subir): aviso arriba, todo apagado y Siguiente bloqueado; Reintentar vuelve a leer', async () => {
    montar(RESIDENTE)
    await screen.findByText('Faltan 2')
    api.siguienteSubida = { estado: 503, codigo: 'ALMACEN_NO_DISPONIBLE' }
    await subirPdf(await renglon('INE'))
    expect(await screen.findByText('Los documentos no se pueden guardar ahora.')).toBeTruthy()
    // El renglón no lo repite.
    expect(within(screen.getByRole('group', { name: 'INE' })).queryByRole('alert')).toBeNull()
    expect((boton(/^Subir PDF/, screen.getByRole('group', { name: 'Comprobante de domicilio' })) as HTMLButtonElement).disabled).toBe(true)
    expect(await screen.findByText('No se puede seguir: los documentos no se pueden guardar ahora.')).toBeTruthy()
    const leidas = api.puts.length
    fireEvent.click(boton('Reintentar'))
    await waitFor(() => expect(screen.queryByText('Los documentos no se pueden guardar ahora.')).toBeNull())
    expect(api.puts.length).toBe(leidas + 1)
  })

  it('alta sin TAG con 422 DOCUMENTOS_REQUERIDOS: lo dice y «Volver a Documentos» regresa al paso 4', async () => {
    api.anclas.set('a1', { tipo: 'residente', tenencia: 'propietario', documentos: [doc('ine'), doc('comprobante_domicilio')], vencida: false })
    api.rechazoAlta = ['ine']
    montar({ ...RESIDENTE, aDocumentos: false })
    await screen.findByText('INE · Comprobante de domicilio')
    fireEvent.click(boton(/^Guardar/))
    expect(await screen.findByText('No se guardó el alta.')).toBeTruthy()
    expect(screen.getByText('Falta la INE. Lo subido se guarda 24 horas. Vuelve a Documentos para subirlo.')).toBeTruthy()
    fireEvent.click(boton('Volver a Documentos'))
    expect(await screen.findByText('Paso 4 de 5 · Documentos')).toBeTruthy()
  })
})

describe('los demás tipos: el paso aparece solo con adicionales y no detiene (enmienda A4)', () => {
  it('proveedor: sigue sin subir nada y entonces no manda la ancla', async () => {
    montar(PROVEEDOR)
    expect(await screen.findByRole('heading', { level: 3, name: 'Adicionales (opcional) · 0 de 5' })).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'INE' })).toBeNull()
    expect(screen.queryByText(/^Residente/)).toBeNull()
    expect(siguiente().disabled).toBe(false)
    fireEvent.click(siguiente())
    await screen.findByRole('heading', { name: 'Resumen antes de guardar' })
    expect(screen.queryByText('Documentos')).toBeNull()
    fireEvent.click(boton(/^Guardar/))
    await screen.findByText(/^(Ficha abierta|Documentos de la ficha)$/)
    expect(api.altas[0]).not.toHaveProperty('documentosAlta')
  })

  it('adicional: sin descripción no abre el selector; con ella sube, se ve en el Resumen y el alta manda la ancla; Quitar lo quita', async () => {
    montar(PROVEEDOR)
    const agregar = await screen.findByRole('group', { name: 'Agregar un archivo adicional' })
    fireEvent.click(boton(/^Subir PDF/, agregar))
    expect(await screen.findByText('Escribe qué es antes de subirlo.')).toBeTruthy()
    expect(api.subidas).toEqual([])
    fireEvent.change(screen.getByLabelText('Qué es'), { target: { value: 'Carta poder' } })
    await subirPdf(agregar)
    expect(await renglon('Carta poder')).toBeTruthy()
    expect(api.subidas).toEqual([{ altaId: 'a1', campos: { clase: 'adicional', descripcion: 'Carta poder' } }])
    expect((screen.getByLabelText('Qué es') as HTMLInputElement).value).toBe('')
    expect(screen.getByRole('heading', { level: 3, name: 'Adicionales (opcional) · 1 de 5' })).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Qué es'), { target: { value: 'Acta constitutiva' } })
    await subirPdf(screen.getByRole('group', { name: 'Agregar un archivo adicional' }))
    await renglon('Acta constitutiva')
    fireEvent.click(boton('Quitar Acta constitutiva'))
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Acta constitutiva' })).toBeNull())

    fireEvent.click(siguiente())
    await screen.findByRole('heading', { name: 'Resumen antes de guardar' })
    expect(screen.getByText('Carta poder')).toBeTruthy()
    fireEvent.click(boton(/^Guardar/))
    await screen.findByText(/^(Ficha abierta|Documentos de la ficha)$/)
    expect(api.altas[0]).toMatchObject({ tipo: 'proveedor', documentosAlta: 'a1' })
  })

  it('con 5 adicionales ya no se agrega otro', async () => {
    api.anclas.set('a1', { tipo: 'proveedor', tenencia: null, vencida: false, documentos: ['Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco'].map((x) => doc('adicional', { descripcion: x })) })
    montar(PROVEEDOR)
    expect(await screen.findByText('Ya tiene 5, el máximo. Quita uno para agregar otro.')).toBeTruthy()
    expect(screen.queryByLabelText('Qué es')).toBeNull()
  })
})

describe('sin almacén en la privada (D1): el alta sigue como antes', () => {
  it('el paso se quita y el alta no manda la ancla', async () => {
    api.apagada = true
    montar(RESIDENTE)
    expect(await screen.findByText('Paso 4 de 4 · Resumen')).toBeTruthy()
    fireEvent.click(boton(/^Guardar/))
    await screen.findByText('Ficha abierta')
    expect(api.altas[0]).not.toHaveProperty('documentosAlta')
  })
  it('cuántos pasos son se sabe al abrir el alta: sin almacén 4, con almacén 5', async () => {
    const nueva: BorradorAlta = { ...RESIDENTE, altaId: undefined, aDocumentos: undefined }
    api.apagada = true
    montar(nueva)
    // Restaurado sin `aDocumentos`: abre en el Resumen; en la barra de pasos se ve cuántos hay.
    expect(await screen.findByText('Paso 4 de 4 · Resumen')).toBeTruthy()
    cleanup(); Object.assign(api, inicial())
    montar(nueva)
    expect(await screen.findByText('Paso 5 de 5 · Resumen')).toBeTruthy()
  })
})

describe('review de #174: lo que no quita el paso ni estrena ancla de más', () => {
  it('H1: un 404 al preparar no es «sin almacén»: estrena otra ancla una sola vez y sigue con el paso', async () => {
    api.ajenas = 1
    montar(RESIDENTE)
    expect(await screen.findByText('Faltan 2')).toBeTruthy()
    expect(screen.getByText('Paso 4 de 5 · Documentos')).toBeTruthy()
    expect(api.puts.map((x) => x.altaId)[0]).toBe('a1')
    expect(new Set(api.puts.map((x) => x.altaId)).size).toBe(2)
  })
  it('H1: si el 404 se repite, el error con Reintentar y el paso sigue ahí; no estrena una tercera', async () => {
    api.ajenas = 2
    montar(RESIDENTE)
    expect(await screen.findByText('Los documentos no se pueden guardar ahora.')).toBeTruthy()
    // Sin haber leído la lista no se sabe si se firma: el paso se cuenta.
    expect(screen.getByText('Paso 4 de 6 · Documentos')).toBeTruthy()
    const ids = new Set(api.puts.map((x) => x.altaId))
    expect(ids.size).toBe(2)
    fireEvent.click(boton('Reintentar'))
    expect(await screen.findByText('Faltan 2')).toBeTruthy()
    expect(new Set(api.puts.map((x) => x.altaId))).toEqual(ids)
  })
  it('H2: ancla ya ligada a un alta guardada: no estrena otra, lo dice y lleva a su ficha', async () => {
    api.registrada = 'titular-ejemplo'
    montar(RESIDENTE)
    expect(await screen.findByText('Esta alta ya se guardó.')).toBeTruthy()
    expect(siguiente().disabled).toBe(true)
    await new Promise((listo) => setTimeout(listo, 50))
    expect(new Set(api.puts.map((x) => x.altaId))).toEqual(new Set(['a1']))
    fireEvent.click(boton('Ver al titular'))
    expect(await screen.findByText('Ficha abierta')).toBeTruthy()
  })
  it('H2: en el Resumen tampoco deja guardar', async () => {
    api.registrada = 'titular-ejemplo'
    montar({ ...PROVEEDOR, aDocumentos: false })
    expect(await screen.findByText('Esta alta ya se guardó.')).toBeTruthy()
    expect((boton(/^Guardar/) as HTMLButtonElement).disabled).toBe(true)
  })
  it('H3: a quien no es residente, si no se puede leer la ancla (red o 5xx), Siguiente lo pasa al Resumen', async () => {
    montar(PROVEEDOR)
    await screen.findByRole('heading', { level: 3, name: 'Adicionales (opcional) · 0 de 5' })
    api.falla = true
    fireEvent.click(siguiente())
    expect(await screen.findByRole('heading', { name: 'Resumen antes de guardar' })).toBeTruthy()
  })
  it('H3: al residente no: se queda en el paso', async () => {
    api.anclas.set('a1', { tipo: 'residente', tenencia: 'propietario', documentos: [doc('ine'), doc('comprobante_domicilio')], vencida: false })
    montar(RESIDENTE)
    await screen.findByText('Completos')
    api.falla = true
    fireEvent.click(siguiente())
    await new Promise((listo) => setTimeout(listo, 50))
    expect(screen.getByText('Paso 4 de 5 · Documentos')).toBeTruthy()
  })
  it('H4: borrador de antes (sin `altaId`) en el Resumen: Guardar lleva a Documentos y no da de alta', async () => {
    montar({ ...RESIDENTE, altaId: undefined, aDocumentos: undefined })
    await screen.findByText('Paso 5 de 5 · Resumen')
    await waitFor(() => expect(api.puts.length).toBeGreaterThan(0))
    await waitFor(() => expect((boton(/^Guardar/) as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(boton(/^Guardar/))
    expect(await screen.findByText('Paso 4 de 5 · Documentos')).toBeTruthy()
    expect(api.altas).toEqual([])
  })
  it('H4: «Atrás» tras el 422 del cobro (al Resumen, sin el comprobante): Cobrar lleva a Documentos, no al cobro', async () => {
    api.anclas.set('a1', { tipo: 'residente', tenencia: 'propietario', documentos: [doc('ine')], vencida: false })
    montar({ ...RESIDENTE, tags: [{ numero: '10000881', vehiculo: '' }], aDocumentos: false })
    await screen.findByText('Paso 5 de 5 · Resumen')
    await waitFor(() => expect((boton(/^Cobrar el alta/) as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(boton(/^Cobrar el alta/))
    expect(await screen.findByText('Paso 4 de 5 · Documentos')).toBeTruthy()
    expect(screen.getByText('Para seguir, sube el comprobante.').getAttribute('role')).toBe('status')
  })
  it('adicionales vencidos: lo dice en vez de quedarse en «0 de 5» callado', async () => {
    const a: Ancla = { tipo: 'proveedor', tenencia: null, documentos: [doc('adicional', { descripcion: 'Carta poder' })], vencida: false }
    api.anclas.set('a1', a)
    montar(PROVEEDOR)
    await renglon('Carta poder')
    api.anclas.get('a1')!.vencida = true
    fireEvent.click(siguiente())
    expect(await screen.findByText('Los adicionales que se subieron vencieron a las 24 horas y se borraron. Súbelos otra vez si hacen falta.')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3, name: 'Adicionales (opcional) · 0 de 5' })).toBeTruthy()
  })
})

describe('review de #174: ALTA_YA_REGISTRADA también al Guardar', () => {
  it('lo dice con el texto aprobado y «Ver al titular» abre su ficha', async () => {
    api.anclas.set('a1', { tipo: 'residente', tenencia: 'propietario', documentos: [doc('ine'), doc('comprobante_domicilio')], vencida: false })
    api.altaRegistrada = true
    montar({ ...RESIDENTE, aDocumentos: false })
    await screen.findByText('INE · Comprobante de domicilio')
    await waitFor(() => expect((boton(/^Guardar/) as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(boton(/^Guardar/))
    expect(await screen.findByText('Esta alta ya se guardó.')).toBeTruthy()
    expect((boton(/^Guardar/) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(boton('Ver al titular'))
    expect(await screen.findByText('Ficha abierta')).toBeTruthy()
  })
})
