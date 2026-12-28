// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, configure, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import { MISMO_IMPULSO_MS } from '../../lib/impulso'
import type { SesionVista } from '../../sesion/sesion'
import { tema } from '../../tema/tema'
import { Solicitudes } from './Solicitudes'

// La bandeja cambia sola lo que muestra (se resolvió la anterior, cambió el sugerido, acaba de abrir): la pulsación que iba para lo de
// antes no aprueba lo nuevo. API simulada y datos ficticios.

// Con la suite completa en paralelo, repintar puede pasar del segundo por omisión.
configure({ asyncUtilTimeout: 4_000 })

type Respuesta = { estado?: number; cuerpo: unknown }
const api = vi.hoisted(() => ({ pendientes: [] as unknown[], aprobar: (() => ({ cuerpo: {} })) as () => { estado?: number; cuerpo: unknown }, aprobadas: [] as string[], lecturas: 0, espera: null as Promise<void> | null, ticket: ((id) => ({ cuerpo: { id } })) as (id: string) => { estado?: number; cuerpo: unknown } }))

vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const falsa = async (entrada: Request) => {
    const { pathname } = new URL(entrada.url)
    const id = /\/solicitudes\/([^/]+)\/(?:aprobar|rechazar)$/.exec(pathname)?.[1]
    let r: Respuesta = { estado: 404, cuerpo: { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' } }
    if (id) { api.aprobadas.push(id); r = api.aprobar() }
    else if (/\/tickets\/t\d+$/.test(pathname)) { await api.espera; r = api.ticket(pathname.split('/').at(-1)!) }
    else if (pathname.endsWith('/solicitudes')) { api.lecturas++; r = { cuerpo: { items: api.pendientes, pendientes: api.pendientes.length } } }
    return new Response(JSON.stringify(r.cuerpo), { status: r.estado ?? 200, headers: { 'Content-Type': 'application/json' } })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})

const base = {
  estado: 'pendiente', ticketId: null, ticketFolio: 100, ticketEstado: null, tagId: null, tagNumero: null, montoCentavos: null, descuento: null, gasto: null, cierreAjuste: null, reembolso: null, devolucionesEnLinea: [],
  motivo: 'Prueba', solicitadaPor: { id: 'u1', nombre: 'Ana Prueba' }, resueltaPor: null, resueltaEn: null, motivoRechazo: null, creadaEn: '2026-12-23T16:00:00.000Z', regresos: [], autorizable: true, autoaprobada: false, suspension: null,
}
const anulacion = (id: string, folio: number) => ({ ...base, id, tipo: 'anulacion', ticketId: `t${folio}`, ticketFolio: folio, ticketTotalCentavos: 54000, devolucionPedida: { montoCentavos: 4000, metodo: 'efectivo' } })
const suspension = (centavos: number) => ({
  ...base, id: 'x1', tipo: 'suspension',
  suspension: {
    objetivo: 'tag', tagId: 'g7', tagNumero: '00051147', unidadId: null, unidadClave: null, titularId: null, titularNombre: 'Jorge Ejemplo', pagadoHasta: '2027-03', periodoEnCurso: '2026-12',
    sugerido: {
      desde: '2027-01', hasta: '2027-03', meses: 3, mesesSinTicket: 0, centavos, cajaCentavos: centavos, enLineaCentavos: 0,
      desglose: [{ ticketId: 't9', folio: 1342, en: '2026-11-14T18:00:00.000Z', tipo: 'mensual', desde: '2027-01', hasta: '2027-03', meses: 3, porMesCentavos: centavos / 3, subtotalCentavos: centavos, metodo: 'efectivo', retenido: false, motivoRetenido: null }],
    },
  },
})
const sesion = { usuario: { id: 'u4', nombre: 'Elena Prueba', rol: 'supervisor' }, privadas: [], privadaActiva: { id: 'p1', nombre: 'Demo Norte' } } as unknown as SesionVista

async function abrir() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ThemeProvider theme={tema}><AvisosProvider><MemoryRouter><Solicitudes sesion={sesion} /></MemoryRouter></AvisosProvider></ThemeProvider>
    </QueryClientProvider>,
  )
  const lista = await screen.findByRole('listbox', { name: 'Solicitudes pendientes' })
  // Una anulación no se aprueba sin ver el ticket: se espera a que abra.
  await waitFor(() => expect(screen.queryByText(/^Abriendo el ticket/)).toBeNull())
  return lista
}
// El doble: la pulsación que no contó pudo fijarse un poco adelante de la hora real (`pulsar`) y la espera corre desde ella.
const pasar = () => act(() => new Promise((ok) => setTimeout(ok, 2 * MISMO_IMPULSO_MS)))
/** La hora de los eventos. La de antes de una acción nunca es posterior al cambio que esa acción provoca: con la máquina cargada, tampoco. */
const ahora = () => new Event('ahora').timeStamp
/** Dos cuadros: lo nuevo ya se pintó y la espera empezó a contar. */
const pintado = () => act(() => new Promise<void>((ok) => { requestAnimationFrame(() => requestAnimationFrame(() => ok())) }))
/** Un clic o una tecla que se pulsó a la hora `en`, sin depender de cuánto tarde la prueba en llegar aquí. */
function pulsar(tipo: 'click' | 'keyDown', el: Element, en: number, datos?: object) {
  const e = createEvent[tipo](el, datos)
  Object.defineProperty(e, 'timeStamp', { value: en })
  fireEvent(el, e)
}
/** Con el ticket ya leído: justo cuando aparece, un clic todavía no cuenta. */
const abrirYLeer = async () => { await abrir(); await pasar() }
const rechazar = () => fireEvent.click(screen.getByRole('button', { name: /^Rechazar/ }))
const aprobar = () => screen.getByRole('button', { name: /^Aprobar/ })
const bandeja = () => screen.getByRole('group', { name: 'Por autorizar' })

beforeEach(() => {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
  api.pendientes = [anulacion('s2', 102), anulacion('s1', 101)]
  api.aprobar = () => ({ cuerpo: {} })
  api.aprobadas = []
  api.lecturas = 0
  api.espera = null
  api.ticket = (id) => ({ cuerpo: { id, folio: Number(id.slice(1)), estado: 'vigente', metodo: 'efectivo', totalCentavos: 54000, fecha: '2026-12-23T16:00:00.000Z', titular: { id: 'maria', nombre: 'María Ejemplo' }, tags: [] } })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('Por autorizar: una anulación sin su ticket', () => {
  it('lo dice, no deja aprobar ni con Enter, y al reintentar aparece el desglose', async () => {
    const bien = api.ticket
    api.ticket = () => ({ estado: 500, cuerpo: { codigo: 'ERROR_INTERNO', mensaje: 'Algo salió mal.' } })
    const lista = await abrir()
    expect((await screen.findByRole('alert')).textContent).toBe('No se pudo abrir el ticket 101.Sin ver qué se cobró no se puede aprobar.Reintentar')
    expect((aprobar() as HTMLButtonElement).disabled).toBe(true)
    await pasar()
    fireEvent.keyDown(lista, { key: 'Enter' })
    expect(api.aprobadas).toEqual([])
    api.ticket = bien
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('textbox', { name: 'Cuánto se devuelve' })).toBeTruthy()
    expect(screen.getByText('Cobrado en efectivo').parentElement!.textContent).toBe('Cobrado en efectivo$540.00')
    expect(screen.queryByText(/No se pudo abrir/)).toBeNull()
    // Lo que se aprueba acaba de aparecer: un clic apresurado no cuenta.
    await pasar()
    fireEvent.click(aprobar())
    await waitFor(() => expect(api.aprobadas).toEqual(['s1']))
  })
})

describe('Por autorizar: el ticket llega después que la solicitud', () => {
  const motivo = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Rechazar siempre pide motivo' })
  const montar = () => render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ThemeProvider theme={tema}><AvisosProvider><MemoryRouter><Solicitudes sesion={sesion} /></MemoryRouter></AvisosProvider></ThemeProvider>
    </QueryClientProvider>,
  )
  /** Escribe el motivo con el ticket todavía en camino. */
  async function escribir() {
    await screen.findByRole('region', { name: 'Detalle de la solicitud' })
    rechazar()
    const campo = motivo()
    act(() => campo.focus())
    fireEvent.change(campo, { target: { value: 'No es de esta persona' } })
    return campo
  }
  /** Lo que se pidió, ya con lo cobrado: $40.00 en efectivo. */
  const propuesta = async () => {
    expect((await screen.findByRole<HTMLInputElement>('radio', { name: 'Sí' })).checked).toBe(true)
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Cuánto se devuelve' }).value).toContain('40')
    expect(screen.getByRole('button', { name: /^Aprobar y devolver \$40\.00/ })).toBeTruthy()
  }

  it('lo que ya se escribió para rechazar no se borra, y el foco se queda ahí', async () => {
    let llega = () => {}
    api.espera = new Promise((ok) => { llega = ok })
    api.pendientes = [anulacion('a1', 120)]
    montar()
    const campo = await escribir()
    expect(screen.getByText('Abriendo el ticket 120…')).toBeTruthy()
    act(() => llega())
    await propuesta()
    expect(motivo()).toBe(campo)
    expect(campo.value).toBe('No es de esta persona')
    expect(document.activeElement).toBe(campo)
  })
  it('tampoco si el ticket no abrió y se reintenta', async () => {
    const bien = api.ticket
    api.ticket = () => ({ estado: 500, cuerpo: { codigo: 'ERROR_INTERNO', mensaje: 'x' } })
    api.pendientes = [anulacion('a1', 120)]
    montar()
    const campo = await escribir()
    await screen.findByText('No se pudo abrir el ticket 120.')
    api.ticket = bien
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    await propuesta()
    expect([motivo() === campo, campo.value]).toEqual([true, 'No es de esta persona'])
  })
  it('un Enter o un clic que iba para antes no aprueba lo que acaba de aparecer', async () => {
    let llega = () => {}
    api.espera = new Promise((ok) => { llega = ok })
    api.pendientes = [anulacion('a1', 120)]
    montar()
    const lista = await screen.findByRole('listbox', { name: 'Solicitudes pendientes' })
    await pasar()
    const t = ahora()
    act(() => llega())
    await propuesta()
    // El foco no se mueve: solo se espera.
    expect(document.activeElement).toBe(lista)
    await pintado()
    pulsar('keyDown', lista, t + 250, { key: 'Enter' })
    pulsar('click', aprobar(), t + 300)
    await pasar()
    expect(api.aprobadas).toEqual([])
    fireEvent.keyDown(lista, { key: 'Enter' })
    await waitFor(() => expect(api.aprobadas).toEqual(['a1']))
  })
  it('«Cancelar» cierra el motivo, lo borra y regresa el foco a «Rechazar»', async () => {
    api.pendientes = [anulacion('a1', 120)]
    montar()
    await escribir()
    await propuesta()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('textbox', { name: 'Rechazar siempre pide motivo' })).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Rechazar/ }))
    rechazar()
    expect(motivo().value).toBe('')
    expect(api.aprobadas).toEqual([])
  })
  it('al pasar a otra solicitud, sí empieza de cero', async () => {
    api.pendientes = [anulacion('a2', 121), anulacion('a1', 120)]
    montar()
    await escribir()
    await propuesta()
    fireEvent.click(screen.getByRole('radio', { name: 'No' }))
    fireEvent.keyDown(screen.getByRole('listbox', { name: 'Solicitudes pendientes' }), { key: 'ArrowDown' })
    await screen.findByRole('heading', { level: 2, name: /121/ })
    // El motivo quedó cerrado: se abre a propósito, vacío y con el foco.
    expect(screen.queryByRole('textbox', { name: 'Rechazar siempre pide motivo' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Confirmar rechazo' })).toBeNull()
    expect(screen.getByRole('button', { name: /^Rechazar/ }).getAttribute('aria-expanded')).toBe('false')
    fireEvent.keyDown(screen.getByRole('listbox', { name: 'Solicitudes pendientes' }), { key: 'r' })
    expect(motivo().value).toBe('')
    expect(document.activeElement).toBe(motivo())
    expect(screen.getByRole('button', { name: /^Rechazar/ }).getAttribute('aria-expanded')).toBe('true')
    await propuesta()
  })
})

describe('Por autorizar: una pulsación, una solicitud', () => {
  it('al abrir, el mismo Enter que trajo a la pantalla no aprueba; después sí, si no viene oprimido', async () => {
    const t = ahora()
    const lista = await abrir()
    expect(document.activeElement).toBe(lista)
    pulsar('keyDown', lista, t + 250, { key: 'Enter' })
    await pasar()
    fireEvent.keyDown(lista, { key: 'Enter', repeat: true })
    expect(api.aprobadas).toEqual([])
    fireEvent.keyDown(lista, { key: 'Enter' })
    await waitFor(() => expect(api.aprobadas).toEqual(['s1']))
  })

  it.each([['la primera', 0, 's1'], ['otra', 1, 's2']])('recién abierta, elegir %s con un clic y dar Enter la aprueba sin esperar', async (_, i, id) => {
    const lista = await abrir()
    fireEvent.click(screen.getAllByRole('option')[i]!)
    fireEvent.keyDown(lista, { key: 'Enter' })
    await waitFor(() => expect(api.aprobadas).toEqual([id]))
  })

  it.each(['aprobar', 'rechazar'])('409 SOLICITUD_RESUELTA al %s: se relee ya, se conserva el aviso y la siguiente queda protegida', async (accion) => {
    await abrirYLeer()
    const relecturas = api.lecturas
    const t = ahora()
    api.aprobar = () => { api.pendientes = [anulacion('s2', 102)]; return { estado: 409, cuerpo: { codigo: 'SOLICITUD_RESUELTA', mensaje: 'La solicitud ya se resolvió.' } } }
    if (accion === 'aprobar') fireEvent.click(aprobar())
    else {
      rechazar()
      fireEvent.change(screen.getByRole('textbox', { name: 'Rechazar siempre pide motivo' }), { target: { value: 'No procede' } })
      fireEvent.click(screen.getByRole('button', { name: 'Confirmar rechazo' }))
    }
    expect((await screen.findByRole('alert')).textContent).toBe('Anulación del ticket 101 · $540.00: La solicitud ya se resolvió.')
    expect(screen.getAllByRole('option').map((o) => o.id)).toEqual(['sol-s2'])
    expect(document.activeElement).toBe(bandeja())
    await waitFor(() => expect(api.lecturas).toBeGreaterThan(relecturas))
    pulsar('click', aprobar(), t + 250)
    await pasar()
    expect(api.aprobadas).toEqual(['s1'])
    // El siguiente intento quita el aviso de la anterior.
    api.aprobar = () => ({ cuerpo: {} })
    fireEvent.click(aprobar())
    await waitFor(() => expect(api.aprobadas).toEqual(['s1', 's2']))
    expect(screen.queryByText(/ya se resolvió/)).toBeNull()
  })

  it('al aprobar, sale de la lista en ese momento, se anuncia, y el clic seguido no aprueba la siguiente; uno posterior sí', async () => {
    await abrirYLeer()
    const t = ahora()
    fireEvent.click(aprobar())
    await waitFor(() => expect(document.activeElement).toBe(bandeja()))
    // La API todavía la devuelve: no se vuelve a ofrecer.
    expect(screen.getAllByRole('option').map((o) => o.id)).toEqual(['sol-s2'])
    expect(screen.getByText('Ticket 101 anulado. Ya se pueden entregar $40.00 en efectivo.').getAttribute('role')).toBe('status')
    pulsar('click', aprobar(), t + 250)
    await pasar()
    expect(api.aprobadas).toEqual(['s1'])
    fireEvent.click(aprobar())
    await waitFor(() => expect(screen.getByText(/^No hay solicitudes por autorizar/)).toBeTruthy())
    expect(api.aprobadas).toEqual(['s1', 's2'])
    expect(document.activeElement).toBe(bandeja())
  })

  it('elegir otra con la flecha es a propósito: se puede aprobar sin esperar', async () => {
    api.pendientes = [anulacion('s3', 103), ...api.pendientes]
    await abrirYLeer()
    fireEvent.click(aprobar())
    await waitFor(() => expect(document.activeElement).toBe(bandeja()))
    // Desde el grupo, la flecha solo regresa a la lista: no se salta la que se muestra.
    fireEvent.keyDown(bandeja(), { key: 'ArrowDown' })
    const lista = screen.getByRole('listbox')
    expect(document.activeElement).toBe(lista)
    expect(lista.getAttribute('aria-activedescendant')).toBe('sol-s2')
    fireEvent.keyDown(lista, { key: 'ArrowDown' })
    fireEvent.click(aprobar())
    await waitFor(() => expect(api.aprobadas).toEqual(['s1', 's3']))
  })

  it('elegir con un clic la que ya se mostraba también es a propósito', async () => {
    await abrirYLeer()
    fireEvent.click(aprobar())
    await waitFor(() => expect(document.activeElement).toBe(bandeja()))
    fireEvent.click(screen.getByRole('option'))
    fireEvent.click(aprobar())
    await waitFor(() => expect(api.aprobadas).toEqual(['s1', 's2']))
  })

  it('una ráfaga no atraviesa la espera: cada clic que no cuenta la reinicia', async () => {
    await abrirYLeer()
    const t = ahora()
    fireEvent.click(aprobar())
    await waitFor(() => expect(document.activeElement).toBe(bandeja()))
    for (let i = 1; i <= 7; i++) pulsar('click', aprobar(), t + 300 * i)
    await pintado()
    expect(api.aprobadas).toEqual(['s1'])
    pulsar('click', aprobar(), Math.max(ahora(), t + 300 * 7) + MISMO_IMPULSO_MS)
    await waitFor(() => expect(api.aprobadas).toEqual(['s1', 's2']))
  })

  it('la espera cuenta desde que la siguiente se pintó: lo que se pulsó antes no la aprueba, por mucho que haya tardado', async () => {
    await abrirYLeer()
    await pintado()
    // La página no pinta hasta que se le diga.
    const cuadros: FrameRequestCallback[] = []
    const pintar = () => act(() => { for (const c of cuadros.splice(0)) c(0) })
    vi.stubGlobal('requestAnimationFrame', (c: FrameRequestCallback) => cuadros.push(c))
    fireEvent.click(aprobar())
    await waitFor(() => expect(document.activeElement).toBe(bandeja()))
    pulsar('click', aprobar(), ahora() + 60_000)
    pintar()
    pulsar('click', aprobar(), ahora() + 60_000)
    const antes = ahora()
    pintar()
    // Se pulsó antes de pintarse y se atendió después, como en una página trabada.
    pulsar('click', aprobar(), antes)
    pulsar('click', aprobar(), antes + MISMO_IMPULSO_MS - 1)
    await act(() => Promise.resolve())
    expect(api.aprobadas).toEqual(['s1'])
    pulsar('click', aprobar(), ahora() + 3 * MISMO_IMPULSO_MS)
    await waitFor(() => expect(api.aprobadas).toEqual(['s1', 's2']))
  })

  it('R en el grupo no lleva al motivo de la siguiente, y Confirmar rechazo también espera', async () => {
    await abrirYLeer()
    const t = ahora()
    fireEvent.click(aprobar())
    await waitFor(() => expect(document.activeElement).toBe(bandeja()))
    fireEvent.keyDown(bandeja(), { key: 'r' })
    expect(document.activeElement).toBe(bandeja())
    rechazar()
    fireEvent.change(screen.getByRole('textbox', { name: 'Rechazar siempre pide motivo' }), { target: { value: 'No procede' } })
    const confirmar = screen.getByRole('button', { name: 'Confirmar rechazo' })
    pulsar('click', confirmar, t + 250)
    await pasar()
    expect(api.aprobadas).toEqual(['s1'])
    fireEvent.click(confirmar)
    await waitFor(() => expect(api.aprobadas).toEqual(['s1', 's2']))
  })

  it('rechazar también se anuncia y deja el foco en la bandeja', async () => {
    await abrirYLeer()
    rechazar()
    fireEvent.change(screen.getByRole('textbox', { name: 'Rechazar siempre pide motivo' }), { target: { value: 'No procede' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar rechazo' }))
    expect((await screen.findByText('Solicitud rechazada.')).getAttribute('role')).toBe('status')
    expect(document.activeElement).toBe(bandeja())
  })

  it('SUGERIDO_CAMBIO: el segundo clic no aprueba el monto nuevo sin que se lea', async () => {
    api.pendientes = [suspension(27000)]
    await abrir()
    api.aprobar = () => { api.pendientes = [suspension(18000)]; return { estado: 409, cuerpo: { codigo: 'SUGERIDO_CAMBIO', mensaje: 'El reembolso sugerido cambió.' } } }
    const t = ahora()
    fireEvent.click(aprobar())
    pulsar('click', await screen.findByRole('button', { name: /^Aprobar y reembolsar \$180\.00/ }), t + 250)
    await pasar()
    expect(api.aprobadas).toEqual(['x1'])
  })
})
