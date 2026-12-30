// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tema } from '../tema/tema'
import { PaginaDeFirma } from './PaginaDeFirma'

// Spec 045, frames 15 a 18: la firma en el celular del cliente. API simulada con las reglas de keyloop-api (`enlaces.service.ts`); todo inventado.
type Clase = 'aviso_privacidad' | 'reglamento'
type Falla = { estado: number; codigo?: string; detalles?: object } | 'sin red' | 'se pierde'
const CODIGO = 'c'.repeat(43)
const TITULO: Record<Clase, string> = { aviso_privacidad: 'Aviso de privacidad', reglamento: 'Reglamento de residentes' }
const inicial = () => ({ faltan: ['aviso_privacidad', 'reglamento'] as Clase[], version: 'v1', pedidas: [] as { ruta: string; cuerpo: Record<string, unknown>; opciones: RequestInit }[], fallas: {} as Partial<Record<'abrir' | 'texto' | 'firmar', Falla[]>>, borrador: false })
const api = inicial()
const vista = () => ({ nombre: 'María E.', privada: 'Demo Norte', venceEn: '2026-12-27T18:00:00.000Z', documentos: api.faltan.map((clase) => ({ clase, titulo: TITULO[clase], borrador: api.borrador })) })
const de = (ruta: string) => api.pedidas.filter((p) => p.ruta === ruta).map((p) => p.cuerpo)

beforeEach(() => {
  vi.stubGlobal('fetch', async (url: string, opciones: RequestInit) => {
    await new Promise((ok) => setTimeout(ok, 3))
    const ruta = url.replace('/api/v1/firma/', '') as 'abrir' | 'texto' | 'firmar'
    const cuerpo = JSON.parse(opciones.body as string) as Record<string, unknown>
    api.pedidas.push({ ruta, cuerpo, opciones })
    const json = (estado: number, c: unknown) => new Response(JSON.stringify(c), { status: estado, headers: { 'Content-Type': 'application/json' } })
    const falla = api.fallas[ruta]?.shift()
    if (falla === 'sin red') throw new TypeError('Failed to fetch')
    if (falla && typeof falla === 'object') return falla.codigo ? json(falla.estado, { codigo: falla.codigo, mensaje: 'De la API.', detalles: falla.detalles }) : new Response('<html>', { status: falla.estado })
    if (ruta === 'texto') return json(200, { clase: cuerpo.clase, titulo: TITULO[cuerpo.clase as Clase], version: api.version, borrador: api.borrador, texto: `# ${TITULO[cuerpo.clase as Clase]}\n\nTexto inventado.`, huella: 'a'.repeat(64) })
    if (ruta === 'firmar') { api.faltan = api.faltan.filter((c) => c !== cuerpo.clase); if (falla === 'se pierde') throw new TypeError('Failed to fetch') }
    return json(200, vista())
  })
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(1_500)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(500)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 300, height: 200, right: 300, bottom: 200, x: 0, y: 0, toJSON: () => null })
})
afterEach(() => { cleanup(); Object.assign(api, inicial()); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers() })

const montar = (codigo: string | null = CODIGO) => render(<ThemeProvider theme={tema}><PaginaDeFirma codigo={codigo} /></ThemeProvider>)
const boton = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
const recuadro = () => screen.getByRole('img', { name: /^Recuadro para firmar/ })
async function hastaFirmar(titulo = TITULO.aviso_privacidad) {
  const r = await screen.findByRole('region', { name: `Texto de «${titulo}»` })
  r.scrollTop = 1_000
  fireEvent.scroll(r)
  fireEvent.click(boton('Firmar'))
}
function firmar() {
  fireEvent.pointerDown(recuadro(), { pointerId: 1, button: 0, clientX: 10, clientY: 20 })
  fireEvent.pointerMove(recuadro(), { pointerId: 1, clientX: 200, clientY: 90 })
  fireEvent.pointerUp(recuadro(), { pointerId: 1 })
  fireEvent.click(boton('Aceptar y firmar'))
}
const REVISARLOS = 'El documento llevará tu nombre completo, la fecha y tu domicilio, como están registrados en la caja. Si quieres revisarlos, pídelos ahí.'

describe('la firma en el celular', () => {
  it('lee y firma uno tras otro; el código solo va en el cuerpo, y al final dice qué sigue', async () => {
    api.borrador = true
    montar()
    expect(await screen.findByText('Para María E. · Documento 1 de 2')).toBeTruthy()
    expect(screen.getByRole('banner').textContent).toBe('Demo Norte')
    await screen.findByRole('region', { name: 'Texto de «Aviso de privacidad»' })
    expect(boton('Firmar').disabled).toBe(true)
    expect(screen.getByText('Baja hasta el final para poder firmar.')).toBeTruthy()
    // En su celular no hay papel ni datos de la caja.
    expect(document.body.textContent).not.toMatch(/papel|caja\.norte|Atendió/)
    await hastaFirmar()
    expect(document.body.textContent).toContain('Leí el aviso de privacidad.')
    expect(document.body.textContent).toContain(REVISARLOS)
    firmar()
    expect(await screen.findByText('Para María E. · Documento 2 de 2')).toBeTruthy()
    await hastaFirmar(TITULO.reglamento)
    expect(boton('Aceptar y firmar').disabled).toBe(true)
    firmar()
    expect((await screen.findByRole('heading', { level: 1, name: 'Listo, ya firmaste' }))).toBeTruthy()
    for (const t of ['Aviso de privacidad y reglamento.', 'Avísale a la persona de la caja.', 'Si quieres una copia, pídela ahí.', 'Ya puedes cerrar esta página.']) expect(document.body.textContent).toContain(t)
    expect(de('abrir')).toEqual([{ token: CODIGO }])
    expect(de('texto')).toEqual([{ token: CODIGO, clase: 'aviso_privacidad' }, { token: CODIGO, clase: 'reglamento' }])
    expect(de('firmar')[0]).toEqual({ token: CODIGO, clase: 'aviso_privacidad', version: 'v1', huella: 'a'.repeat(64), leidoCompleto: true, trazo: { ancho: 300, alto: 200, lineas: [[[10, 20], [200, 90]]] }, mostrado: { nombre: 'María E.' } })
    for (const p of api.pedidas) expect(p.opciones).toMatchObject({ method: 'POST', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'application/json' } })
    expect(document.body.innerHTML).not.toContain(CODIGO)
  })
  it('junto a «Firmar», al llegar al final, también dice qué datos lleva', async () => {
    montar()
    const r = await screen.findByRole('region', { name: /^Texto de/ })
    r.scrollTop = 1_000
    fireEvent.scroll(r)
    expect(boton('Firmar').parentElement!.textContent).toContain(REVISARLOS)
  })
  it.each([null, '', 'corto', `${CODIGO}?x=1`])('sin código, o si se recargó (%s): pide escanear otra vez y no pregunta nada a la API', async (codigo) => {
    montar(codigo)
    expect(screen.getByRole('heading', { level: 1, name: 'Vuelve a escanear el código' })).toBeTruthy()
    await new Promise((ok) => setTimeout(ok, 20))
    expect(api.pedidas).toEqual([])
  })
  it.each(['abrir', 'texto', 'firmar'] as const)('410 al %s: el código ya no sirve', async (ruta) => {
    api.fallas[ruta] = [{ estado: 410, codigo: 'ENLACE_NO_VIGENTE' }]
    montar()
    if (ruta === 'firmar') { await hastaFirmar(); firmar() }
    expect(await screen.findByRole('heading', { level: 1, name: 'Este código ya venció o ya se usó' })).toBeTruthy()
    expect(document.body.textContent).toContain('Pregunta en la caja.')
    expect(document.body.textContent).not.toMatch(/Pide uno nuevo|alcanzó a guardarse/)
  })
  it('429 al abrir: dice cuánto esperar y no deja insistir antes', async () => {
    api.fallas.abrir = [{ estado: 429, codigo: 'DEMASIADOS_INTENTOS', detalles: { reintentarEn: 1 } }]
    montar()
    expect(await screen.findByRole('heading', { level: 1, name: 'Demasiados intentos' })).toBeTruthy()
    expect(document.body.textContent).toContain('Espera 1 minuto y vuelve a intentar, o firma en la caja.')
    expect(boton('Volver a intentar').disabled).toBe(true)
    await waitFor(() => expect(boton('Volver a intentar').disabled).toBe(false), { timeout: 3_000 })
    fireEvent.click(boton('Volver a intentar'))
    expect(await screen.findByText('Para María E. · Documento 1 de 2')).toBeTruthy()
  })
  it('429 al firmar: la firma sigue ahí', async () => {
    api.fallas.firmar = [{ estado: 429, codigo: 'DEMASIADOS_INTENTOS', detalles: { reintentarEn: 130 } }]
    montar()
    await hastaFirmar()
    firmar()
    expect((await screen.findByRole('alert')).textContent).toBe('Demasiados intentos. Espera 3 minutos y vuelve a intentar, o firma en la caja.')
    expect(recuadro().querySelector('path')).toBeTruthy()
  })
  it.each([['abrir'], ['texto']] as const)('sin conexión al %s: se reintenta', async (ruta) => {
    api.fallas[ruta] = ['sin red']
    montar()
    expect((await screen.findByRole('alert')).textContent).toContain('No hay conexión.')
    fireEvent.click(boton('Reintentar'))
    expect(await screen.findByRole('region', { name: /^Texto de/ })).toBeTruthy()
  })
  it('se pierde la respuesta: no afirma nada, y reintentar manda lo mismo', async () => {
    api.fallas.firmar = ['se pierde']
    montar()
    await hastaFirmar()
    firmar()
    expect((await screen.findByRole('alert')).textContent).toBe('No sabemos si se guardó tu firma. Reintenta: no se guarda dos veces.')
    fireEvent.click(boton('Aceptar y firmar'))
    expect(await screen.findByText('Para María E. · Documento 2 de 2')).toBeTruthy()
    expect(JSON.stringify(de('firmar')[1])).toBe(JSON.stringify(de('firmar')[0]))
  })
  it('en duda y al reintentar ya venció: que lo pregunte en la caja', async () => {
    api.fallas.firmar = ['sin red', { estado: 410, codigo: 'ENLACE_NO_VIGENTE' }]
    montar()
    await hastaFirmar()
    firmar()
    await screen.findByRole('alert')
    fireEvent.click(boton('Aceptar y firmar'))
    await screen.findByRole('heading', { level: 1, name: 'Este código ya venció o ya se usó' })
    expect(document.body.textContent).toContain('Pregunta en la caja si tu firma alcanzó a guardarse.')
  })
  it('almacén caído: consta que no se guardó', async () => {
    api.fallas.firmar = [{ estado: 503, codigo: 'ALMACEN_NO_DISPONIBLE' }]
    montar()
    await hastaFirmar()
    firmar()
    expect((await screen.findByRole('alert')).textContent).toBe('No se guardó tu firma. Reintenta.')
  })
  it.each(['DATOS_CAMBIARON', 'DOCUMENTO_NO_VIGENTE', 'DOCUMENTO_NO_DISPONIBLE', 'YA_FIRMADO'])('409 %s al firmar: se vuelve a abrir y a leer, y la firma empieza de cero', async (codigo) => {
    api.fallas.firmar = [{ estado: 409, codigo }]
    montar()
    await hastaFirmar()
    firmar()
    await waitFor(() => expect(de('abrir')).toHaveLength(2))
    expect(await screen.findByText('Algo cambió mientras leías. Léelo y fírmalo otra vez.')).toBeTruthy()
    await screen.findByRole('region', { name: /^Texto de/ })
    expect(boton('Firmar').disabled).toBe(true)
    await hastaFirmar()
    expect(boton('Aceptar y firmar').disabled).toBe(true)
  })
  it('sí se había guardado y repitió con otra firma: sigue con el que falta, sin pedirle leer de nuevo el que ya firmó', async () => {
    api.fallas.firmar = ['se pierde', { estado: 409, codigo: 'YA_FIRMADO' }]
    montar()
    await hastaFirmar()
    firmar()
    await screen.findByRole('alert')
    fireEvent.click(boton('Borrar y repetir'))
    firmar()
    expect(await screen.findByText('Para María E. · Documento 2 de 2')).toBeTruthy()
    expect(document.body.textContent).not.toContain('Algo cambió')
    await hastaFirmar(TITULO.reglamento)
    firmar()
    expect(await screen.findByRole('heading', { level: 1, name: 'Listo, ya firmaste' })).toBeTruthy()
    expect(document.body.textContent).toContain('Aviso de privacidad y reglamento.')
  })
  it('409 al pedir el texto: no se queda pidiéndolo sola', async () => {
    api.fallas.texto = [{ estado: 409, codigo: 'DOCUMENTO_NO_DISPONIBLE' }]
    montar()
    expect((await screen.findByRole('alert')).textContent).toBe('Este documento no se puede firmar ahora.Avísale a la persona de la caja.')
    await new Promise((ok) => setTimeout(ok, 40))
    expect(api.pedidas).toHaveLength(2)
    fireEvent.click(boton('Reintentar'))
    expect(await screen.findByRole('region', { name: /^Texto de/ })).toBeTruthy()
    expect(de('abrir')).toHaveLength(2)
  })
  it.each([[422, 'TRAZO_INVALIDO', 'La firma quedó muy corta. Repítela.'], [415, 'FORMATO_NO_ADMITIDO', 'No se guardó tu firma. Firma en la caja.'], [413, undefined, 'No se guardó tu firma. Firma en la caja.'], [400, 'VALIDACION', 'No se guardó tu firma. Firma en la caja.']])('%i %s', async (estado, codigo, dice) => {
    api.fallas.firmar = [{ estado, codigo }]
    montar()
    await hastaFirmar()
    firmar()
    expect((await screen.findByRole('alert')).textContent).toBe(dice)
  })
  it('422 LECTURA_INCOMPLETA: regresa a leer', async () => {
    api.fallas.firmar = [{ estado: 422, codigo: 'LECTURA_INCOMPLETA' }]
    montar()
    await hastaFirmar()
    firmar()
    expect((await screen.findByRole('alert')).textContent).toBe('Falta texto por leer. Baja hasta el final para poder firmar.')
    expect(boton('Firmar').disabled).toBe(true)
  })
  it('dos toques seguidos mandan una sola', async () => {
    montar()
    await hastaFirmar()
    fireEvent.pointerDown(recuadro(), { pointerId: 1, button: 0, clientX: 10, clientY: 20 })
    fireEvent.pointerMove(recuadro(), { pointerId: 1, clientX: 200, clientY: 90 })
    const b = boton('Aceptar y firmar')
    act(() => { b.click(); b.click() })
    await screen.findByText('Para María E. · Documento 2 de 2')
    expect(de('firmar')).toHaveLength(1)
  })
  it('nada en la consola ni en el almacenamiento', async () => {
    const consola = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m))
    api.fallas.firmar = ['sin red']
    montar()
    await hastaFirmar()
    firmar()
    await screen.findByRole('alert')
    fireEvent.click(boton('Aceptar y firmar'))
    await screen.findByText('Para María E. · Documento 2 de 2')
    for (const c of consola) expect(c).not.toHaveBeenCalled()
    expect([localStorage.length, sessionStorage.length, document.cookie]).toEqual([0, 0, ''])
  })
})
