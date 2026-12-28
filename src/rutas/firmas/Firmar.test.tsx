// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import { DatosSinGuardarProvider } from '../../componentes/DatosSinGuardar'
import { tema } from '../../tema/tema'
import { Documentos } from '../documentos/Documentos'
import type { ListaDeDocumentos } from '../documentos/textos'
import { FichaTitular } from '../titular/Ficha'

// Spec 045, la firma en la caja y en papel. API simulada con las reglas de keyloop-api (`firmas.service.ts`); persona, textos y firmas inventados.
type Lista = ListaDeDocumentos
type Firma = Lista['firmas'][number]
type Pendiente = Lista['firmasPendientes'][number]
type Clase = Firma['clase']
type Falla = { estado: number; codigo: string; detalles?: object } | 'sin red' | 'se pierde'

const YO = { id: 'u1', nombre: 'caja.norte' }
const TITULO: Record<Clase, string> = { aviso_privacidad: 'Aviso de privacidad', reglamento: 'Reglamento de residentes' }
const firma = (clase: Clase, x: Partial<Firma> = {}): Firma => ({ id: `f-${clase}`, documentoId: `d-${clase}`, clase, titulo: TITULO[clase], tipoPersona: 'residente', version: 'v1', firmadoEn: '2026-12-27T17:30:00.000Z', medio: 'caja', paginas: 3, atendio: YO, alCorriente: true, ...x })
const inicial = () => ({
  rol: 'cajero', tipo: 'residente', estado: 'activo',
  version: 'v1', borrador: false, faltanDatos: [] as Pendiente['faltanDatos'], impreso: {} as Partial<Record<Clase, Pendiente['impreso']>>, firmas: [] as Firma[], volver: false,
  texto: '# Reglamento de residentes\n\nTexto inventado.\n\n3. Tres\n5. Cinco', textos: 0, firmados: [] as { cuerpo: string }[], impresiones: [] as unknown[], subidas: [] as [string, string][][],
  impresoEn: { nombre: 'María Ejemplo Demo', domicilio: 'Calle Uno, edificio A, int. 101, Demo Norte' as string | null }, huellaImpreso: 'b'.repeat(64), sinTexto: false, sinPendientes: false, conservaFirmas: false,
  falla: null as Falla | null, listaCaida: false, espera: null as Promise<void> | null, abiertos: [] as string[],
})
const api = inicial()
const lista = (): Lista => ({
  habilitado: true, acepta: [], requeridos: [], faltan: [], documentos: [], firmas: api.firmas,
  firmasPendientes: (api.sinPendientes ? [] : ['aviso_privacidad', 'reglamento'] as const).filter((c) => !api.firmas.some((f) => f.titulo === TITULO[c] && f.alCorriente)).map((clase) => ({
    clase, titulo: TITULO[clase], version: api.version, borrador: api.borrador, volverAFirmar: api.volver && clase === 'reglamento', faltanDatos: clase === 'reglamento' ? api.faltanDatos : [], impreso: api.impreso[clase] ?? null,
  })),
})
const imprimir = vi.hoisted(() => vi.fn(() => Promise.resolve()))
vi.mock('../../lib/impresion', () => ({ imprimirPdf: imprimir, imprimirTicket: () => Promise.resolve() }))
vi.mock('../documentos/foto', () => ({ convertirFoto: async (f: Blob) => ({ foto: f, miniatura: f }) }))
vi.mock('../../lib/subirFormulario', async () => {
  const { comoErrorDeApi, errorDeRed } = await import('../../api/errores')
  return {
    subirFormulario: async (ruta: string, cuerpo: FormData) => {
      api.subidas.push([['ruta', ruta], ...[...cuerpo].map(([k, v]): [string, string] => [k, typeof v === 'string' ? v : v.name])])
      const falla = api.falla
      api.falla = null
      if (falla === 'sin red') throw errorDeRed()
      if (falla && typeof falla === 'object') throw comoErrorDeApi(falla.estado, { codigo: falla.codigo, mensaje: 'De la API.', detalles: falla.detalles })
      api.firmas = [firma('reglamento', { id: 'papel', documentoId: `p${api.subidas.length}`, medio: 'papel' }), ...api.firmas.filter((f) => f.clase !== 'reglamento')]
      return lista()
    },
  }
})
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
  const pdf = () => new Response('%PDF-falso', { status: 200, headers: { 'Content-Type': 'application/pdf' } })
  const falsa = async (r: Request) => {
    // Nada contesta en el mismo instante.
    await new Promise((ok) => setTimeout(ok, 5))
    const ruta = new URL(r.url).pathname.replace('/api/v1', '')
    if (ruta === '/sesion') return json(200, { usuario: { ...YO, rol: api.rol }, privadas: [], privadaActiva: { id: 'p1', nombre: 'Demo Norte' } })
    if (ruta === '/configuracion') return json(200, { zonaHoraria: 'America/Monterrey', periodoEnCurso: '2026-12', hoy: '2026-12-27', modalidadCobro: 'por_tag', metodosPago: { activos: ['efectivo'], porOmision: 'efectivo' } })
    if (ruta === '/titulares/maria') return json(200, ficha())
    // Otra persona, con lo mismo por firmar y ya vista antes.
    if (ruta === '/titulares/jose') return json(200, { ...ficha(), id: 'jose', nombre: 'José Muestra' })
    if (ruta === '/titulares/jose/documentos') return json(200, lista())
    if (ruta === '/titulares/maria/documentos') return api.listaCaida ? json(500, { codigo: 'ERROR_INTERNO', mensaje: 'Algo salió mal.' }) : json(200, lista())
    const texto = /^\/titulares\/maria\/firmas\/(\w+)\/texto$/.exec(ruta)
    if (texto) {
      api.textos++
      if (api.sinTexto) return json(500, { codigo: 'ERROR_INTERNO', mensaje: 'Algo salió mal.' })
      if (api.falla && typeof api.falla === 'object') return json(api.falla.estado, { codigo: api.falla.codigo, mensaje: 'De la API.' })
      return json(200, { clase: texto[1], titulo: TITULO[texto[1] as Clase], version: api.version, borrador: api.borrador, texto: api.texto, huella: 'a'.repeat(64), impreso: api.impresoEn, huellaImpreso: api.huellaImpreso })
    }
    if (ruta === '/titulares/maria/firmas') {
      const cuerpo = await r.text()
      api.firmados.push({ cuerpo })
      await api.espera
      const falla = api.falla
      api.falla = null
      if (falla === 'sin red') throw new TypeError('Failed to fetch')
      if (falla && typeof falla === 'object') return json(falla.estado, { codigo: falla.codigo, mensaje: 'De la API.', detalles: falla.detalles })
      const { clase } = JSON.parse(cuerpo) as { clase: Clase }
      api.firmas = api.conservaFirmas ? [...api.firmas, firma(clase)] : [firma(clase), ...api.firmas.filter((f) => f.clase !== clase)]
      if (falla === 'se pierde') throw new TypeError('Failed to fetch')
      return json(200, lista())
    }
    if (ruta === '/titulares/maria/firmas/impresion') {
      const { clase } = (await r.json()) as { clase: Clase }
      api.impresiones.push(clase)
      if (api.falla && typeof api.falla === 'object') return json(api.falla.estado, { codigo: api.falla.codigo, mensaje: 'De la API.' })
      api.impreso[clase] = { id: `i${api.impresiones.length}`, version: api.version, en: '2026-12-27T17:40:00.000Z', por: YO, vale: true }
      return pdf()
    }
    const archivo = /^\/documentos\/([^/]+)\/archivo$/.exec(ruta)
    if (archivo) { api.abiertos.push(archivo[1]!); return pdf() }
    if (ruta === '/solicitudes') return json(200, { items: [] })
    return json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})
const ficha = () => ({
  id: 'maria', tipo: api.tipo, nombre: 'María Ejemplo Demo', celular: '5555550100', telefonoProvisional: false, correo: null, estado: api.estado, motivoBaja: null, tenencia: 'propietario', razonSocial: null, conFactura: false, escuela: null, puesto: null, alumno: null, nivel: null,
  dependenciaMotivo: null, comentarios: null, nota: null, unidad: { id: 'u101', clave: 'UNO-A-101' }, vehiculos: [], ultimosTickets: [], datosFiscales: [], tags: [], avisosWhatsapp: { acepta: false, actualizadoEn: null, origen: null },
})

/** jsdom no mide: el texto mide `alto` y se ven 500. */
const texto = { alto: 1_500 }
beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:prueba'); URL.revokeObjectURL = vi.fn()
  texto.alto = 1_500
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(() => texto.alto)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => 500)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => ({ left: 0, top: 0, width: 900, height: 300, right: 900, bottom: 300, x: 0, y: 0, toJSON: () => null }))
})
afterEach(() => { cleanup(); Object.assign(api, inicial()); vi.restoreAllMocks(); imprimir.mockReset().mockResolvedValue(undefined); vi.unstubAllGlobals() })

function montar(ruta = '/titular/maria/documentos') {
  const enrutador = createMemoryRouter([
    { path: '/', element: <p>La caja</p> }, { path: '/titular/:id', element: <FichaTitular /> }, { path: '/titular/:id/documentos', element: <Documentos /> }, { path: '/configuracion/privadas', element: <p>Privadas</p> },
  ], { initialEntries: ['/', ruta], initialIndex: 1 })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ThemeProvider theme={tema}><AvisosProvider><DatosSinGuardarProvider><RouterProvider router={enrutador} /></DatosSinGuardarProvider></AvisosProvider></ThemeProvider>
    </QueryClientProvider>,
  )
  return enrutador
}
const renglon = (nombre: string) => screen.findByRole('group', { name: nombre })
const boton = (nombre: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name: nombre })
const clic = (nombre: string | RegExp) => fireEvent.click(boton(nombre))
const alFinal = (region: HTMLElement) => { region.scrollTop = texto.alto - 500; fireEvent.scroll(region) }
async function leer(clase: 'el reglamento' | 'el aviso de privacidad' = 'el reglamento') {
  const b = await screen.findByRole<HTMLButtonElement>('button', { name: `Leer y firmar ${clase}` })
  await waitFor(() => expect(b.disabled).toBe(false))
  fireEvent.click(b)
  return screen.findByRole('region', { name: /^Texto de/ })
}
const recuadro = () => screen.getByRole('img', { name: /^Recuadro para firmar/ })
function trazar(...puntos: [number, number][]) {
  const [a, ...resto] = puntos
  fireEvent.pointerDown(recuadro(), { pointerId: 1, button: 0, clientX: a![0], clientY: a![1] })
  for (const [clientX, clientY] of resto) fireEvent.pointerMove(recuadro(), { pointerId: 1, clientX, clientY })
  fireEvent.pointerUp(recuadro(), { pointerId: 1 })
}
async function hastaFirmar(clase?: 'el reglamento' | 'el aviso de privacidad') {
  alFinal(await leer(clase))
  clic('Firmar')
  await waitFor(() => recuadro())
}

describe('Documentos: lo que falta por firmar', () => {
  it('cuenta con lo demás, y antes de firmar enseña lo que va a salir impreso', async () => {
    api.borrador = true
    montar()
    expect((await renglon('Reglamento')).textContent).toContain('Falta')
    expect((await renglon('Aviso de privacidad')).textContent).toContain('Por firmar')
    expect(screen.getByText('Faltan 2')).toBeTruthy()
    const datos = await screen.findByRole('group', { name: 'Datos que salen impresos' })
    await waitFor(() => expect(datos.textContent).toContain('Domicilio: Calle Uno, edificio A, int. 101, Demo Norte'))
    expect(datos.textContent).toContain('Confirma estos datos con la persona')
    expect(datos.textContent).toContain('Nombre completo: María Ejemplo Demo')
    expect(within(datos).getByRole('link', { name: 'Corregir en la ficha' }).getAttribute('href')).toBe('/titular/maria')
    expect((await renglon('Reglamento')).textContent).toContain('Texto de ejemplo')
    // El celular con código llega después: todavía no se promete.
    expect(document.body.textContent).not.toMatch(/celular|código/i)
  })
  it('un proveedor solo firma, y sin casa el domicilio sale vacío', async () => {
    Object.assign(api, { tipo: 'proveedor', impresoEn: { nombre: 'María Ejemplo Demo', domicilio: null } })
    montar()
    await renglon('Reglamento')
    expect(screen.queryByText('Para subir')).toBeNull()
    await waitFor(() => expect(screen.getByRole('group', { name: 'Datos que salen impresos' }).textContent).toContain('Domicilio: sin casa registrada, sale vacío'))
  })
  it('si no se pueden leer los datos impresos, se dice y se reintenta', async () => {
    api.sinTexto = true
    montar()
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudieron leer los datos que salen impresos.')
    api.sinTexto = false
    clic('Reintentar')
    await waitFor(() => expect(screen.getByRole('group', { name: 'Datos que salen impresos' }).textContent).toContain('Domicilio: Calle Uno'))
  })
  it('si a la privada le falta un dato, dice cuál y a quién pedirlo; el aviso no se detiene', async () => {
    api.faltanDatos = ['fraccionamientoNombre']
    montar()
    const r = await renglon('Reglamento')
    await waitFor(() => expect(r.textContent).toContain('A Demo Norte le falta el nombre del fraccionamiento, que va en el texto.Pide a un administrador que lo capture en Configuración, Privadas.'))
    expect(r.textContent).toContain('Todavía no se puede firmar.')
    expect(within(r).queryAllByRole('button')).toEqual([])
    expect(boton('Leer y firmar el aviso de privacidad')).toBeTruthy()
    cleanup()
    // Sin nada que se pueda firmar hoy, no hay datos que confirmar.
    api.firmas = [firma('aviso_privacidad')]
    montar()
    await renglon('Reglamento')
    expect(screen.queryByRole('group', { name: 'Datos que salen impresos' })).toBeNull()
  })
  it('el administrador va directo a capturarlo', async () => {
    Object.assign(api, { rol: 'administrador', faltanDatos: ['fraccionamientoNombre'] })
    montar()
    expect((await screen.findByRole('link', { name: 'Capturarlo ahora' })).getAttribute('href')).toBe('/configuracion/privadas')
    expect(document.body.textContent).not.toContain('Pide a un administrador')
  })
  it.each(['caja', 'administrador'])('con la API de antes, que todavía espera otros datos (%s): no se firma ni se manda a capturar nada', async (rol) => {
    Object.assign(api, { ...(rol === 'administrador' ? { rol } : {}), faltanDatos: ['casetaVisitas', 'asociacionColonos'] })
    montar()
    const r = await renglon('Reglamento')
    await waitFor(() => expect(r.textContent).toContain('Falta actualizar el sistema. No es un dato que se capture aquí.Avisa a soporte.'))
    expect([within(r).queryAllByRole('button'), within(r).queryAllByRole('link')]).toEqual([[], []])
    expect(r.textContent).not.toMatch(/caseta|colonos|Configuración/)
  })
  it('versión nueva', async () => {
    Object.assign(api, { version: 'v2', volver: true, firmas: [firma('reglamento', { alCorriente: false }), firma('aviso_privacidad')] })
    montar()
    expect((await renglon('Reglamento')).textContent).toContain('Firmó la versión v1. Hay una nueva.')
    expect(boton('Firmar versión nueva del reglamento')).toBeTruthy()
    expect((await renglon('Aviso de privacidad')).textContent).toContain('Firmado el 27 dic 2026, 11:30')
  })
})

describe('leer', () => {
  it('Firmar se enciende al llegar al final y se queda; se anuncia', async () => {
    api.borrador = true
    montar()
    const region = await leer()
    expect(screen.getByRole('dialog', { name: 'Reglamento de residentes' }).textContent).toContain('Texto de ejemplo')
    // Los números escritos se respetan.
    expect(within(region).getAllByRole('listitem').map((x) => (x as HTMLLIElement).value)).toEqual([3, 5])
    expect(document.activeElement).toBe(region)
    expect(screen.getByText('Baja hasta el final para poder firmar.')).toBeTruthy()
    expect(boton('Firmar').disabled).toBe(true)
    region.scrollTop = 900
    fireEvent.scroll(region)
    expect(boton('Firmar').disabled).toBe(true)
    alFinal(region)
    expect(boton('Firmar').disabled).toBe(false)
    expect(screen.getByText('Ya puedes firmar.').closest('[role=status]')).toBeTruthy()
    expect(screen.queryByText('Baja hasta el final para poder firmar.')).toBeNull()
    region.scrollTop = 0
    fireEvent.scroll(region)
    expect(boton('Firmar').disabled).toBe(false)
  })
  it('si cabe entero, desde el principio', async () => {
    texto.alto = 400
    montar()
    await leer()
    await waitFor(() => expect(boton('Firmar').disabled).toBe(false))
  })
  it.each([['FALTAN_DATOS_PRIVADA', 409], ['TITULAR_EN_BAJA', 409], ['DOCUMENTO_NO_DISPONIBLE', 409]])('%s al abrirlo: lo dice y se regresa', async (codigo, estado) => {
    montar()
    const b = await screen.findByRole<HTMLButtonElement>('button', { name: 'Leer y firmar el reglamento' })
    await screen.findByText('Calle Uno, edificio A, int. 101, Demo Norte', { exact: false })
    api.falla = { estado, codigo }
    fireEvent.click(b)
    expect((await within(await screen.findByRole('dialog')).findByRole('alert')).textContent).toContain('De la API.')
    expect(screen.queryByRole('button', { name: 'Firmar' })).toBeNull()
    api.falla = null
    clic('Volver a Documentos')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})

describe('firmar en pantalla', () => {
  it('manda lo que se mostró y el trazo; al terminar confirma y ofrece el que falta', async () => {
    montar()
    await hastaFirmar()
    const d = screen.getByRole('dialog', { name: 'Firma del reglamento de residentes' })
    for (const t of ['Leí el reglamento y lo acepto.', 'Nombre completo: María Ejemplo Demo', 'Domicilio: Calle Uno, edificio A, int. 101, Demo Norte', 'Atendió: caja.norte', 'La fecha y la hora se ponen al firmar.']) expect(d.textContent).toContain(t)
    expect(d.textContent).not.toMatch(/aut[óo]grafa/)
    expect(boton('Aceptar y firmar').disabled).toBe(true)
    trazar([10.123, 20], [100, 200.55], [400, 90])
    trazar([500, 50], [600, 60])
    clic('Aceptar y firmar')
    const listo = await screen.findByRole('heading', { name: 'Firmado' })
    expect(listo.closest('[role=dialog]')!.textContent).toContain('María Ejemplo Demo · 27 dic 2026, 11:30')
    expect(api.firmados.map((x) => JSON.parse(x.cuerpo))).toEqual([{ clase: 'reglamento', version: 'v1', huella: 'a'.repeat(64), huellaImpreso: 'b'.repeat(64), leidoCompleto: true, trazo: { ancho: 900, alto: 300, lineas: [[[10.1, 20], [100, 200.6], [400, 90]], [[500, 50], [600, 60]]] } }])
    clic('Seguir con el aviso de privacidad')
    expect(await screen.findByRole('region', { name: /^Texto de/ })).toBeTruthy()
    expect(boton('Firmar').disabled).toBe(true)
    clic('Cancelar')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect((await renglon('Reglamento')).textContent).toContain('Firmado el 27 dic 2026, 11:30')
    expect(screen.getByText('Falta 1')).toBeTruthy()
    expect(within(await renglon('Reglamento')).queryAllByRole('button')).toEqual([])
  })
  it('muy corta: se dice sin mandarla, y «Borrar y repetir» empieza de cero', async () => {
    montar()
    await hastaFirmar()
    trazar([10, 10], [15, 10])
    clic('Aceptar y firmar')
    expect((await screen.findByRole('alert')).textContent).toBe('La firma quedó muy corta. Repítela.')
    expect(api.firmados).toEqual([])
    clic('Borrar y repetir')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(boton('Aceptar y firmar').disabled).toBe(true)
  })
  it('girar el iPad no borra ni deforma: se ve entera y lo que se manda no cambia', async () => {
    montar()
    await hastaFirmar()
    trazar([10, 20], [600, 90])
    const antes = recuadro().querySelector('path')!.getAttribute('d')
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(() => ({ left: 0, top: 0, width: 450, height: 300, right: 450, bottom: 300, x: 0, y: 0, toJSON: () => null }))
    fireEvent(window, new Event('resize'))
    expect(recuadro().querySelector('path')!.getAttribute('d')).toBe(antes)
    expect([recuadro().getAttribute('viewBox'), recuadro().getAttribute('preserveAspectRatio')]).toEqual(['0 0 900 300', 'xMidYMid meet'])
    trazar([225, 150], [300, 150])
    clic('Aceptar y firmar')
    await screen.findByRole('heading', { name: 'Firmado' })
    expect(JSON.parse(api.firmados[0]!.cuerpo).trazo).toEqual({ ancho: 900, alto: 300, lineas: [[[10, 20], [600, 90]], [[450, 150], [600, 150]]] })
  })
  it('dos clics seguidos mandan una sola', async () => {
    let suelta = () => {}
    api.espera = new Promise((ok) => { suelta = ok })
    montar()
    await hastaFirmar()
    trazar([10, 20], [600, 90])
    const b = boton('Aceptar y firmar')
    act(() => { b.click(); b.click() })
    expect(await screen.findByText('Guardando la firma…')).toBeTruthy()
    expect(boton('Borrar y repetir').disabled).toBe(true)
    expect(boton('Volver a leer').disabled).toBe(true)
    await waitFor(() => expect(api.firmados).toHaveLength(1))
    act(() => suelta())
    await screen.findByRole('heading', { name: 'Firmado' })
    expect(api.firmados).toHaveLength(1)
  })
  it('se perdió la respuesta pero sí se guardó: lo averigua y no firma dos veces', async () => {
    montar()
    await hastaFirmar()
    trazar([10, 20], [600, 90])
    api.falla = 'se pierde'
    clic('Aceptar y firmar')
    expect(await screen.findByRole('heading', { name: 'Firmado' })).toBeTruthy()
    expect(api.firmados).toHaveLength(1)
  })
  const NO_SE_SABE = 'No sabemos si se guardó la firma. Reintenta: no se guarda dos veces.'
  // Pudo quedarse a medio generar el PDF: que siga pendiente no prueba que no se guardó.
  it.each([['sin red', 'sin red' as const, NO_SE_SABE], ['almacén caído', { estado: 503, codigo: 'ALMACEN_NO_DISPONIBLE' }, 'No se guardó la firma. Reintenta.']])('%s: el trazo sigue ahí y reintentar manda exactamente lo mismo', async (_, falla, dice) => {
    montar()
    await hastaFirmar()
    trazar([10, 20], [600, 90])
    api.falla = falla
    clic('Aceptar y firmar')
    expect((await screen.findByRole('alert')).textContent).toBe(dice)
    expect(recuadro().querySelector('path')!.getAttribute('d')).toBe('M10 20L600 90')
    clic('Aceptar y firmar')
    await screen.findByRole('heading', { name: 'Firmado' })
    expect(api.firmados[1]!.cuerpo).toBe(api.firmados[0]!.cuerpo)
  })
  it.each([
    ['ya no se le pide', () => { api.sinPendientes = true }],
    ['firmó el de proveedor, con la misma versión', () => { api.firmas = [firma('reglamento', { titulo: 'Reglamento de proveedores', tipoPersona: 'proveedor' })] }],
    ['firmó otra versión', () => { api.firmas = [firma('reglamento', { version: 'v9' })] }],
  ])('se perdió la respuesta y %s: no se da por firmado lo que no consta', async (_, cambia) => {
    montar()
    await hastaFirmar()
    trazar([10, 20], [600, 90])
    api.falla = 'sin red'
    cambia()
    clic('Aceptar y firmar')
    expect((await screen.findByRole('alert')).textContent).toBe(NO_SE_SABE)
    expect(screen.queryByRole('heading', { name: 'Firmado' })).toBeNull()
  })
  it('la hora de «Firmado» es la de esta firma, no la de otro reglamento con la misma versión', async () => {
    api.firmas = [firma('reglamento', { id: 'vieja', titulo: 'Reglamento de proveedores', tipoPersona: 'proveedor', firmadoEn: '2026-12-01T15:00:00.000Z' })]
    api.conservaFirmas = true
    montar()
    await hastaFirmar()
    trazar([10, 20], [600, 90])
    clic('Aceptar y firmar')
    const listo = await screen.findByRole('heading', { name: 'Firmado' })
    expect(listo.closest('[role=dialog]')!.textContent).toContain('27 dic 2026, 11:30')
  })
  it('si tampoco se puede averiguar, no afirma que no se guardó', async () => {
    montar()
    await hastaFirmar()
    trazar([10, 20], [600, 90])
    Object.assign(api, { falla: 'sin red', listaCaida: true })
    clic('Aceptar y firmar')
    expect((await screen.findByRole('alert')).textContent).toBe(NO_SE_SABE)
    expect(recuadro()).toBeTruthy()
  })
  it('YA_FIRMADO: no hay una segunda firma, y se dice', async () => {
    montar()
    await hastaFirmar()
    trazar([10, 20], [600, 90])
    api.falla = { estado: 409, codigo: 'YA_FIRMADO', detalles: { documentoId: 'd' } }
    api.firmas = [firma('reglamento')]
    clic('Aceptar y firmar')
    expect(await screen.findByRole('heading', { name: 'Ya estaba firmado' })).toBeTruthy()
  })
  it.each([['DATOS_CAMBIARON'], ['DOCUMENTO_NO_VIGENTE']])('%s: se vuelve a leer y a firmar lo de ahora', async (codigo) => {
    montar()
    await hastaFirmar()
    trazar([10, 20], [600, 90])
    api.falla = { estado: 409, codigo }
    api.version = 'v2'
    // La ficha puede ir atrasada: junto a la firma va lo que dice la API que se imprime.
    Object.assign(api, { impresoEn: { nombre: 'María Ejemplo Corregida', domicilio: 'Calle Dos, int. 9, Demo Norte' }, huellaImpreso: 'c'.repeat(64) })
    clic('Aceptar y firmar')
    const region = await screen.findByRole('region', { name: /^Texto de/ })
    expect(screen.getByRole('alert').textContent).toBe(codigo === 'DATOS_CAMBIARON' ? 'Los datos cambiaron mientras se leía. Hay que leerlo y firmarlo otra vez.' : 'Hay una versión nueva. Hay que leerla y firmarla.')
    expect(boton('Firmar').disabled).toBe(true)
    alFinal(region)
    clic('Firmar')
    const d = screen.getByRole('dialog').textContent
    expect(d).toContain('Nombre completo: María Ejemplo Corregida')
    expect(d).toContain('Domicilio: Calle Dos, int. 9, Demo Norte')
    expect(boton('Aceptar y firmar').disabled).toBe(true)
    trazar([10, 20], [600, 90])
    clic('Aceptar y firmar')
    await screen.findByRole('heading', { name: 'Firmado' })
    expect(JSON.parse(api.firmados[1]!.cuerpo)).toMatchObject({ version: 'v2', huellaImpreso: 'c'.repeat(64) })
  })
  it('un rechazo que no se arregla reintentando dice por qué', async () => {
    montar()
    await hastaFirmar()
    trazar([10, 20], [600, 90])
    api.falla = { estado: 409, codigo: 'TITULAR_EN_BAJA' }
    clic('Aceptar y firmar')
    expect((await screen.findByRole('alert')).textContent).toBe('No se guardó la firma. De la API.')
  })
  it('con la firma puesta, salir pregunta, también con «Atrás»', async () => {
    const r = montar()
    await hastaFirmar()
    trazar([10, 20], [600, 90])
    act(() => { void r.navigate(-1) })
    const c = await screen.findByRole('dialog', { name: '¿Salir sin firmar?' })
    fireEvent.click(within(c).getByRole('button', { name: 'Seguir aquí' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '¿Salir sin firmar?' })).toBeNull())
    // Volver a leer no la borra.
    clic('Volver a leer')
    clic('Firmar')
    expect(boton('Aceptar y firmar').disabled).toBe(false)
    expect(r.state.location.pathname).toBe('/titular/maria/documentos')
  })
  it('«Atrás» mientras se lee cierra el texto y se queda en Documentos', async () => {
    const r = montar()
    await leer()
    act(() => { void r.navigate(-1) })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(r.state.location.pathname).toBe('/titular/maria/documentos')
  })
})

describe('firmar en papel', () => {
  const abrir = async () => { await leer(); clic('Firmar en papel'); return screen.findByRole('dialog', { name: 'Firmar en papel · Reglamento' }) }
  const elegirPdf = () => {
    const x = screen.getByLabelText('Firmado en PDF')
    Object.defineProperty(x, 'files', { value: [new File(['%PDF-1.4'], 'Reglamento de Maria.pdf', { type: 'application/pdf' })], configurable: true })
    fireEvent.change(x)
  }
  it('primero se imprime; lo que se sube va ligado a esa impresión y sin el nombre del archivo', async () => {
    montar()
    const d = await abrir()
    expect(d.textContent).toContain('Primero imprímelo.')
    for (const n of ['Tomar fotos', 'Subir PDF']) expect(within(d).getByRole<HTMLButtonElement>('button', { name: n }).disabled).toBe(true)
    fireEvent.click(within(d).getByRole('button', { name: 'Imprimir' }))
    await waitFor(() => expect(d.textContent).toContain('Impreso el 27 dic 2026, 11:40'))
    expect([api.impresiones, imprimir.mock.calls.length]).toEqual([['reglamento'], 1])
    expect(within(d).getByRole('button', { name: 'Imprimir otra vez' })).toBeTruthy()
    expect(d.textContent).toContain('Usa la última que imprimiste.')
    fireEvent.click(within(d).getByRole('button', { name: 'Subir PDF' }))
    elegirPdf()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(api.subidas).toEqual([[['ruta', '/api/v1/titulares/maria/firmas/papel'], ['impresionId', 'i1'], ['archivo', 'documento.pdf']]])
    expect((await renglon('Reglamento')).textContent).toContain('Firmado en papel · 3 fotos · 27 dic 2026, 11:30 · caja.norte')
  })
  it('«Terminar después» no pierde nada: el renglón lo dice y abre lo mismo', async () => {
    montar()
    const d = await abrir()
    fireEvent.click(within(d).getByRole('button', { name: 'Imprimir' }))
    await waitFor(() => expect(d.textContent).toContain('Impreso el'))
    clic('Terminar después')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect((await renglon('Reglamento')).textContent).toContain('Impreso el 27 dic 2026. Falta subir el firmado.')
    clic('Subir el firmado del reglamento')
    expect(within(await screen.findByRole('dialog', { name: 'Firmar en papel · Reglamento' })).getByRole<HTMLButtonElement>('button', { name: 'Tomar fotos' }).disabled).toBe(false)
  })
  it('salió otra versión: hay que imprimir de nuevo', async () => {
    api.impreso.reglamento = { id: 'i0', version: 'v0', en: '2026-12-20T17:40:00.000Z', por: YO, vale: false }
    montar()
    const d = await abrir()
    expect(d.textContent).toContain('Hay una versión nueva del reglamento. Imprímela otra vez.')
    expect(within(d).getByRole<HTMLButtonElement>('button', { name: 'Subir PDF' }).disabled).toBe(true)
  })
  it('las fotos llevan su título, y si se pierde la respuesta siguen ahí', async () => {
    api.impreso.reglamento = { id: 'i7', version: 'v1', en: '2026-12-27T17:40:00.000Z', por: YO, vale: true }
    montar()
    fireEvent.click(await screen.findByRole('button', { name: 'Subir el firmado del reglamento' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Tomar fotos' }))
    const x = screen.getByLabelText('Fotos del firmado')
    Object.defineProperty(x, 'files', { value: [new File(['a'], 'hoja de Maria.jpg', { type: 'image/jpeg' })], configurable: true })
    fireEvent.change(x)
    const fotos = await screen.findByRole('dialog', { name: 'Fotos del reglamento firmado' })
    await waitFor(() => expect(within(fotos).getByRole<HTMLButtonElement>('button', { name: 'Subir 1 foto' }).disabled).toBe(false))
    api.falla = 'sin red'
    fireEvent.click(within(fotos).getByRole('button', { name: 'Subir 1 foto' }))
    expect((await within(fotos).findByRole('alert')).textContent).toContain('No sabemos si se subió el reglamento firmado.')
    fireEvent.click(within(fotos).getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(api.subidas[1]).toEqual(api.subidas[0])
    expect(api.subidas[0]).toContainEqual(['impresionId', 'i7'])
  })
  it('si no se pudo imprimir, se dice y se puede repetir', async () => {
    montar()
    const d = await abrir()
    api.falla = { estado: 503, codigo: 'ALMACEN_NO_DISPONIBLE' }
    fireEvent.click(within(d).getByRole('button', { name: 'Imprimir' }))
    expect((await within(d).findByRole('alert')).textContent).toContain('No se pudo imprimir.')
    api.falla = null
    fireEvent.click(within(d).getByRole('button', { name: 'Imprimir' }))
    await waitFor(() => expect(d.textContent).toContain('Impreso el'))
  })
  it('con el cuadro de impresión abierto ya se puede seguir; si la impresora falla, se dice', async () => {
    let falla: (e: Error) => void = () => {}
    imprimir.mockImplementationOnce(() => new Promise((_, mal) => { falla = mal }))
    montar()
    const d = await abrir()
    fireEvent.click(within(d).getByRole('button', { name: 'Imprimir' }))
    await waitFor(() => expect(within(d).getByRole<HTMLButtonElement>('button', { name: 'Subir PDF' }).disabled).toBe(false))
    act(() => falla(new Error('x')))
    expect((await within(d).findByRole('alert')).textContent).toBe('No se pudo imprimir.Revisa la impresora y vuelve a intentar.')
  })
  it('con el dedo el PDF se abre en otra pestaña para imprimirlo', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
    montar()
    const d = await abrir()
    fireEvent.click(within(d).getByRole('button', { name: 'Imprimir' }))
    const enlace = await within(d).findByRole('link', { name: 'Abrir para imprimir' })
    expect([enlace.getAttribute('href'), enlace.getAttribute('target'), imprimir.mock.calls.length]).toEqual(['blob:prueba', '_blank', 0])
    expect(d.textContent).toContain('Se abre en otra pestaña. Ciérrala para volver aquí.')
  })
})

describe('la ficha', () => {
  const papel = () => firma('reglamento', { medio: 'papel', documentoId: 'd-papel' })
  it('el cajero ve qué hay y no lo abre', async () => {
    api.firmas = [papel()]
    montar('/titular/maria')
    const s = await screen.findByRole('region', { name: 'Documentos' })
    expect(within(s).getByRole('group', { name: 'Reglamento' }).textContent).toContain('Firmado en papel · subido el 27 dic 2026')
    expect(within(s).getByRole('group', { name: 'Aviso de privacidad' }).textContent).toContain('Falta')
    expect(within(s).getAllByRole('button').map((b) => b.textContent)).toEqual(['Completar'])
    expect(screen.getByText('Faltan documentos')).toBeTruthy()
  })
  it('lo que se sube y lo que se firma son dos listas distintas para React', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    montar('/titular/maria')
    await renglon('Reglamento')
    expect(error.mock.calls.filter((c) => String(c[0]).includes('same key'))).toEqual([])
  })
  it('lo que le falta a la privada también se dice aquí', async () => {
    api.faltanDatos = ['fraccionamientoNombre']
    montar('/titular/maria')
    await waitFor(async () => expect((await renglon('Reglamento')).textContent).toContain('A Demo Norte le falta el nombre del fraccionamiento'))
  })
  it('supervisor: abre los dos, imprime la copia y solo reemplaza el de papel; ninguno se elimina', async () => {
    Object.assign(api, { rol: 'administrador', firmas: [papel(), firma('aviso_privacidad')] })
    montar('/titular/maria')
    const aviso = await renglon('Aviso de privacidad')
    expect(within(aviso).getAllByRole('button').map((b) => b.textContent)).toEqual(['Abrir'])
    expect(within(await renglon('Reglamento')).getAllByRole('button').map((b) => b.textContent)).toEqual(['Abrir', 'Reemplazar'])
    fireEvent.click(within(aviso).getByRole('button', { name: 'Abrir el aviso de privacidad firmado' }))
    const v = await screen.findByRole('dialog', { name: 'Aviso de privacidad firmado' })
    for (const t of ['Documento: Aviso de privacidad, versión v1', 'Firmó: 27 dic 2026, 11:30', 'Dónde: En la caja', 'Atendió: caja.norte', 'Queda registrado que lo abriste.']) expect(v.textContent).toContain(t)
    fireEvent.click(within(v).getByRole('button', { name: 'Imprimir' }))
    await waitFor(() => expect(imprimir).toHaveBeenCalledTimes(1))
    fireEvent.click(within(v).getByRole('button', { name: 'Cerrar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    clic('Abrir el reglamento firmado')
    const p = await screen.findByRole('dialog', { name: 'Reglamento firmado' })
    expect(p.textContent).toContain('Firmado en papel')
    expect(p.textContent).toContain('Subido: 27 dic 2026, 11:30')
    expect(p.textContent).not.toContain('Firmó:')
    expect(api.abiertos).toEqual(['d-aviso_privacidad', 'd-papel'])
  })
  it('reemplazar el de papel dice cuál corrige', async () => {
    Object.assign(api, { rol: 'supervisor', firmas: [papel(), firma('aviso_privacidad')] })
    montar('/titular/maria')
    fireEvent.click(await screen.findByRole('button', { name: 'Reemplazar el reglamento firmado' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Subir PDF' }))
    const x = screen.getByLabelText('Corrección en PDF')
    Object.defineProperty(x, 'files', { value: [new File(['%PDF-1.4'], 'x.pdf', { type: 'application/pdf' })], configurable: true })
    fireEvent.change(x)
    await waitFor(() => expect(api.subidas).toEqual([[['ruta', '/api/v1/titulares/maria/firmas/papel'], ['reemplaza', 'd-papel'], ['archivo', 'documento.pdf']]]))
    await waitFor(() => expect(document.activeElement?.id).toBe('documento-reglamento'))
  })
  it('al pasar a otra persona no se queda nada abierto de la anterior', async () => {
    api.impreso.reglamento = { id: 'i7', version: 'v1', en: '2026-12-27T17:40:00.000Z', por: YO, vale: true }
    // José ya se vio: su ficha está en memoria y la pantalla no pasa por «cargando».
    const r = montar('/titular/jose/documentos')
    await screen.findByRole('button', { name: 'Subir el firmado del reglamento' })
    act(() => { void r.navigate('/titular/maria/documentos') })
    await screen.findByRole('heading', { level: 1, name: 'Documentos de María Ejemplo Demo' })
    fireEvent.click(await screen.findByRole('button', { name: 'Subir el firmado del reglamento' }))
    await screen.findByRole('dialog', { name: 'Firmar en papel · Reglamento' })
    act(() => { void r.navigate('/titular/jose/documentos') })
    await screen.findByRole('heading', { level: 1, name: 'Documentos de José Muestra' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
  it('lo que firmó antes se puede abrir', async () => {
    Object.assign(api, { rol: 'supervisor', version: 'v2', volver: true, firmas: [firma('aviso_privacidad'), firma('reglamento', { alCorriente: false })] })
    montar('/titular/maria')
    const g = await renglon('Reglamento de residentes, versión v1')
    expect(g.textContent).toContain('Firmado el 27 dic 2026')
    expect(within(g).getAllByRole('button').map((b) => b.textContent)).toEqual(['Abrir'])
  })
})
