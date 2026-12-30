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
import { CADA_MS } from './useSondeo'

// Spec 045, frame 14: el QR en la caja. API simulada; persona y códigos inventados. Que el QR se pueda escanear se prueba en el e2e.
type Clase = ListaDeDocumentos['firmas'][number]['clase']
const YO = { id: 'u1', nombre: 'caja.norte' }
const AHORA = Date.parse('2026-12-27T17:30:00.000Z')
const TITULO = { aviso_privacidad: 'Aviso de privacidad', reglamento: 'Reglamento de residentes' }
const inicial = () => ({ deAntes: false, conCelular: true, firmadas: [] as Clase[], enlace: null as ListaDeDocumentos['enlaceFirma'], creados: 0, cancelados: 0, lecturas: 0, sondeo: null as string | null, falla: null as { estado: number; codigo: string } | null, faltan: [] as 'fraccionamientoNombre'[], impreso: { nombre: 'María Ejemplo Demo', domicilio: 'Calle Uno, int. 101, Demo Norte' as string | null }, sinTexto: false, retiene: null as Promise<void> | null, retenidas: 0, sinResponder: null as Promise<void> | null })
const api = inicial()
const lista = (): ListaDeDocumentos => ({
  habilitado: true, acepta: [], requeridos: [], faltan: [], documentos: [],
  firmas: [...(api.deAntes ? [{ id: 'vieja', documentoId: 'd-vieja', clase: 'reglamento' as const, titulo: 'Reglamento de proveedores', tipoPersona: 'proveedor' as const, version: 'v1', firmadoEn: '2026-12-01T17:40:00.000Z', medio: 'caja' as const, paginas: 2, atendio: YO, alCorriente: true }] : []),
    ...api.firmadas.map((clase) => ({ id: clase, documentoId: `d-${clase}`, clase, titulo: TITULO[clase], tipoPersona: 'residente' as const, version: 'v1', firmadoEn: '2026-12-27T17:40:00.000Z', medio: 'celular' as const, paginas: 2, atendio: YO, alCorriente: true }))],
  firmasPendientes: (['aviso_privacidad', 'reglamento'] as const).filter((c) => !api.firmadas.includes(c)).map((clase) => ({ clase, titulo: clase === 'reglamento' ? 'Reglamento de residentes' : 'Aviso de privacidad', version: 'v1', borrador: false, volverAFirmar: false, faltanDatos: clase === 'reglamento' ? api.faltan : [], impreso: null })),
  ...(api.conCelular ? { enlaceFirma: api.enlace } : {}),
})
vi.mock('../../lib/impresion', () => ({ imprimirPdf: () => Promise.resolve(), imprimirTicket: () => Promise.resolve() }))
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  // El reloj del servidor, que no es el de la computadora.
  const json = (estado: number, c: unknown) => new Response(estado === 204 ? null : JSON.stringify(c), { status: estado, headers: { 'Content-Type': 'application/json', Date: new Date(AHORA).toUTCString() } })
  const falsa = async (r: Request) => {
    const ruta = new URL(r.url).pathname.replace('/api/v1', '')
    if (ruta === '/sesion') return json(200, { usuario: { ...YO, rol: 'cajero' }, privadas: [], privadaActiva: { id: 'p1', nombre: 'Demo Norte' } })
    if (ruta === '/configuracion') return json(200, { zonaHoraria: 'America/Monterrey' })
    if (ruta === '/titulares/maria') return json(200, { id: 'maria', tipo: 'residente', nombre: 'María Ejemplo', estado: 'activo', tenencia: 'propietario', unidad: null, vehiculos: [], tags: [], datosFiscales: [], ultimosTickets: [] })
    if (ruta === '/titulares/maria/documentos') { api.lecturas++; api.sondeo = r.headers.get('X-Sondeo'); const d = lista(); if (api.retiene) { api.retenidas++; await api.retiene } return json(200, d) }
    if (ruta.endsWith('/texto')) return api.sinTexto ? json(500, { codigo: 'ERROR_INTERNO', mensaje: 'x' }) : json(200, { clase: 'reglamento', titulo: 'x', version: 'v1', borrador: false, texto: 'x', huella: 'a', impreso: api.impreso })
    if (ruta === '/titulares/maria/enlaces-firma') {
      const { falla } = api
      api.falla = null
      if (falla) return json(falla.estado, { codigo: falla.codigo, mensaje: 'De la API.' })
      if (r.method === 'DELETE') { api.cancelados++; api.enlace = null; return json(204, null) }
      api.creados++
      const venceEn = new Date(AHORA + 27 * 60_000 + 20_000).toISOString()
      api.enlace = { id: `e${api.creados}`, venceEn, abiertoEn: null, por: YO }
      const n = api.creados
      await api.sinResponder
      return json(201, { id: `e${n}`, token: `codigo-inventado-${n}`.padEnd(43, 'x'), venceEn, documentos: lista().firmasPendientes.filter((p) => p.faltanDatos.length === 0).map(({ clase, titulo }) => ({ clase, titulo })) })
    }
    return json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'x' })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})
beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'], shouldAdvanceTime: true }) })
afterEach(() => { cleanup(); Object.assign(api, inicial()); vi.useRealTimers(); vi.restoreAllMocks() })

function montar() {
  const enrutador = createMemoryRouter([{ path: '/titular/:id', element: <p>La ficha</p> }, { path: '/titular/:id/documentos', element: <Documentos /> }], { initialEntries: ['/titular/maria/documentos'] })
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ThemeProvider theme={tema}><AvisosProvider><DatosSinGuardarProvider><RouterProvider router={enrutador} /></DatosSinGuardarProvider></AvisosProvider></ThemeProvider></QueryClientProvider>)
}
const boton = (n: string) => screen.getByRole<HTMLButtonElement>('button', { name: n })
const clic = (n: string) => fireEvent.click(boton(n))
const abrir = async () => { fireEvent.click(await screen.findByRole('button', { name: 'Firmar en su celular' })); return screen.findByRole('dialog', { name: 'Firmar en su celular' }) }
const conQr = async () => { const d = await abrir(); await waitFor(() => expect(boton('Están bien, crear código').disabled).toBe(false)); clic('Están bien, crear código'); await within(d).findByRole('img', { name: 'Código para firmar en el celular' }); return d }
const pasar = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

describe('firmar en su celular, desde la caja', () => {
  it('antes de crear el código, confirma con la persona su nombre completo y su domicilio', async () => {
    montar()
    const d = await abrir()
    await waitFor(() => expect(d.textContent).toContain('Nombre completo: María Ejemplo Demo'))
    expect(d.textContent).toContain('Domicilio: Calle Uno, int. 101, Demo Norte')
    expect(d.textContent).toContain('Confirma estos datos con la persona')
    expect(within(d).getByRole('link', { name: 'Corregir en la ficha' }).getAttribute('href')).toBe('/titular/maria')
    expect(within(d).queryByRole('img')).toBeNull()
    expect(api.creados).toBe(0)
  })
  it('sin poder leer esos datos no se crea', async () => {
    api.sinTexto = true
    montar()
    const d = await abrir()
    expect((await within(d).findByRole('alert')).textContent).toContain('No se pudieron leer los datos que salen impresos.')
    expect(boton('Están bien, crear código').disabled).toBe(true)
  })
  it('si se leyeron antes pero la relectura falla, no se crea con datos viejos', async () => {
    montar()
    await waitFor(() => expect(screen.getByRole('group', { name: 'Datos que salen impresos' }).textContent).toContain('María Ejemplo Demo'))
    api.sinTexto = true
    const d = await abrir()
    expect((await within(d).findByRole('alert')).textContent).toContain('No se pudieron leer los datos que salen impresos.')
    expect(boton('Están bien, crear código').disabled).toBe(true)
    api.sinTexto = false
    fireEvent.click(within(d).getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(boton('Están bien, crear código').disabled).toBe(false))
  })
  it('el QR, lo que falta y cuánto dura, con el reloj del servidor; el código no queda en ningún lado', async () => {
    const consola = vi.spyOn(console, 'log')
    montar()
    const d = await conQr()
    expect(within(d).getAllByRole('listitem').map((x) => x.textContent)).toEqual(['Pídele que abra la cámara de su celular y apunte aquí.', 'En su celular lee y firma el aviso y el reglamento.', 'Aquí aparece en cuanto termine.'])
    expect(d.textContent).toContain('Aviso de privacidad, esperando la firma…')
    expect(d.textContent).toContain('Vence en 28 min.')
    expect(d.textContent).not.toContain('Ya lo abrió')
    await pasar(26 * 60_000)
    expect(d.textContent).toContain('Vence en 2 min.')
    expect(document.body.innerHTML).not.toContain('codigo-inventado')
    expect([localStorage.length, sessionStorage.length, consola.mock.calls.length]).toEqual([0, 0, 0])
  })
  it('consulta cada pocos segundos: avisa que lo abrió y marca cada documento; al terminar deja de consultar', async () => {
    expect(CADA_MS).toBeGreaterThanOrEqual(3_000)
    expect(CADA_MS).toBeLessThanOrEqual(5_000)
    montar()
    const d = await conQr()
    const antes = api.lecturas
    await pasar(CADA_MS * 3)
    expect(api.lecturas - antes).toBeGreaterThanOrEqual(2)
    expect(api.lecturas - antes).toBeLessThanOrEqual(4)
    // Lo del reloj no renueva la sesión.
    expect(api.sondeo).toBe('1')
    api.enlace = { ...api.enlace!, abiertoEn: '2026-12-27T17:35:00.000Z' }
    await pasar(CADA_MS + 50)
    expect(d.textContent).toContain('Ya lo abrió en su celular.')
    api.firmadas = ['aviso_privacidad']
    await pasar(CADA_MS + 50)
    expect(d.textContent).toContain('Aviso de privacidad, firmado')
    expect(d.textContent).toContain('Reglamento, esperando la firma…')
    Object.assign(api, { firmadas: ['aviso_privacidad', 'reglamento'], enlace: null })
    await pasar(CADA_MS + 50)
    expect(d.textContent).toContain('Listo: ya firmó todo.')
    expect(within(d).queryByRole('img', { name: 'Código para firmar en el celular' })).toBeNull()
    const fin = api.lecturas
    await pasar(CADA_MS * 4)
    expect(api.lecturas).toBe(fin)
  })
  it('el reglamento que firmó cuando era proveedor no cuenta como el de hoy', async () => {
    api.deAntes = true
    montar()
    const d = await conQr()
    await pasar(CADA_MS + 50)
    expect(d.textContent).toContain('Reglamento, esperando la firma…')
    api.firmadas = ['aviso_privacidad']
    await pasar(CADA_MS + 50)
    expect(d.textContent).not.toContain('Listo: ya firmó todo.')
  })
  it('no consulta con la pestaña escondida ni con el diálogo cerrado; al volver, en el momento', async () => {
    montar()
    await conQr()
    const estado = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    await pasar(50)
    const antes = api.lecturas
    await pasar(CADA_MS * 4)
    expect(api.lecturas).toBe(antes)
    estado.mockReturnValue('visible')
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    await pasar(50)
    expect(api.lecturas).toBe(antes + 1)
    expect(api.sondeo).toBeNull()
    clic('Cerrar')
    await pasar(500)
    const cerrado = api.lecturas
    await pasar(CADA_MS * 4)
    expect(api.lecturas).toBe(cerrado)
  })
  it('al aparecer el QR ningún botón cambia de función: el «Cerrar» de antes no se vuelve «Código nuevo»', async () => {
    montar()
    await abrir()
    await waitFor(() => expect(boton('Están bien, crear código').disabled).toBe(false))
    const [cerrar, crear] = [boton('Cerrar'), boton('Están bien, crear código')]
    fireEvent.click(crear)
    await screen.findByRole('img', { name: 'Código para firmar en el celular' })
    // Un toque que iba a cualquiera de los dos ya no hace nada.
    fireEvent.click(cerrar)
    fireEvent.click(crear)
    await pasar(50)
    expect([cerrar.isConnected, crear.isConnected]).toEqual([false, false])
    expect(api.creados).toBe(1)
    expect(screen.getByRole('img', { name: 'Código para firmar en el celular' })).toBeTruthy()
  })
  it('«Código nuevo» cambia el QR; si alguien pidió otro, o lo cancelaron, este ya no se enseña', async () => {
    montar()
    const d = await conQr()
    const qr = () => within(d).getByRole('img', { name: 'Código para firmar en el celular' }).innerHTML
    const primero = qr()
    clic('Código nuevo')
    await waitFor(() => expect(qr()).not.toBe(primero))
    expect(api.creados).toBe(2)
    api.enlace = { ...api.enlace!, id: 'de-otra-caja' }
    await pasar(CADA_MS + 50)
    expect(d.textContent).toContain('Este código ya no sirve. Pide uno nuevo.')
    expect(within(d).queryByRole('img', { name: 'Código para firmar en el celular' })).toBeNull()
  })
  it('una consulta que ya iba en camino al pedir otro código no lo da por muerto', async () => {
    montar()
    const d = await conQr()
    let llega = () => {}
    api.retiene = new Promise((ok) => { llega = ok })
    await pasar(CADA_MS + 50)
    expect(api.retenidas).toBe(1)
    clic('Código nuevo')
    await waitFor(() => expect(api.creados).toBe(2))
    await waitFor(() => expect(boton('Código nuevo').disabled).toBe(false))
    // Trae el código anterior.
    api.retiene = null
    await act(async () => { llega(); await vi.advanceTimersByTimeAsync(50) })
    expect(d.textContent).not.toContain('Este código ya no sirve')
    expect(within(d).getByRole('img', { name: 'Código para firmar en el celular' })).toBeTruthy()
    await pasar(CADA_MS + 50)
    expect(d.textContent).not.toContain('Este código ya no sirve')
  })
  it('mientras se crea el nuevo tampoco: la lista ya puede traerlo antes que la respuesta', async () => {
    montar()
    const d = await conQr()
    let responde = () => {}
    api.sinResponder = new Promise((ok) => { responde = ok })
    clic('Código nuevo')
    await waitFor(() => expect(api.creados).toBe(2))
    await pasar(CADA_MS * 2)
    expect(d.textContent).not.toContain('Este código ya no sirve')
    await act(async () => { responde(); await vi.advanceTimersByTimeAsync(50) })
    await pasar(CADA_MS + 50)
    expect(d.textContent).not.toContain('Este código ya no sirve')
    expect(within(d).getByRole('img', { name: 'Código para firmar en el celular' })).toBeTruthy()
  })
  it('al vencer ya no se enseña, aunque no se pueda consultar', async () => {
    montar()
    const d = await conQr()
    await pasar(28 * 60_000)
    expect(d.textContent).toContain('Este código ya venció. Pide uno nuevo.')
    expect(within(d).queryByRole('img', { name: 'Código para firmar en el celular' })).toBeNull()
  })
  it('«Cancelar código» lo cancela y se cierra; si falla, se dice', async () => {
    montar()
    const d = await conQr()
    api.falla = { estado: 500, codigo: 'ERROR_INTERNO' }
    clic('Cancelar código')
    expect((await within(d).findByRole('alert')).textContent).toContain('No se pudo cancelar.El código todavía sirve.')
    clic('Cancelar código')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(api.cancelados).toBe(1)
  })
  it('cerrar no lo cancela: en la pantalla queda dicho, y se puede cancelar desde ahí', async () => {
    montar()
    await conQr()
    clic('Cerrar')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect((await screen.findByText(/^Hay un código que sirve hasta las/)).textContent).toBe('Hay un código que sirve hasta las 11:57.')
    const d = await abrir()
    expect(d.textContent).toContain('Ya hay un código. Al crear otro, ese deja de servir.')
    clic('Cancelar código')
    await waitFor(() => expect(screen.queryByText(/^Hay un código/)).toBeNull())
    expect([api.cancelados, api.creados]).toEqual([1, 1])
  })
  it.each([['NADA_POR_FIRMAR', 409], ['TITULAR_EN_BAJA', 409], ['DOCUMENTO_NO_APLICA', 422], ['DOCUMENTOS_APAGADOS', 409]])('%s al crear: dice por qué y relee', async (codigo, estado) => {
    montar()
    const d = await abrir()
    await waitFor(() => expect(boton('Están bien, crear código').disabled).toBe(false))
    api.falla = { estado, codigo }
    const antes = api.lecturas
    clic('Están bien, crear código')
    expect((await within(d).findByRole('alert')).textContent).toBe('No se pudo crear el código.De la API.')
    await waitFor(() => expect(api.lecturas).toBeGreaterThan(antes))
  })
  it('solo lleva lo que sí se puede firmar', async () => {
    api.faltan = ['fraccionamientoNombre']
    montar()
    const d = await conQr()
    expect(d.textContent).toContain('En su celular lee y firma el aviso.')
    expect(d.textContent).not.toContain('Reglamento, esperando')
  })
  it('no se ofrece con una API anterior, ni si no hay nada que se pueda firmar', async () => {
    api.conCelular = false
    montar()
    await screen.findByRole('button', { name: 'Leer y firmar el reglamento' })
    expect(document.body.textContent).not.toMatch(/celular/i)
    cleanup()
    Object.assign(api, { conCelular: true, firmadas: ['aviso_privacidad'], faltan: ['fraccionamientoNombre'] })
    montar()
    await screen.findByText('Todavía no se puede firmar.')
    expect(screen.queryByRole('button', { name: 'Firmar en su celular' })).toBeNull()
  })
})
