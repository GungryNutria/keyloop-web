// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, createRoutesFromElements, Route, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { components } from '../../api/tipos'
import { AvisosProvider } from '../../componentes/Avisos'
import { DatosSinGuardarProvider } from '../../componentes/DatosSinGuardar'
import { MISMO_IMPULSO_MS } from '../../lib/impulso'
import type { SesionVista } from '../../sesion/sesion'
import { tema } from '../../tema/tema'
import { Cobro } from './Cobro'
import { estadoDelCobro } from './porCobrar.pruebas'

// Spec 042: a personal especial y visita programada el TAG se les entrega con un ticket que puede valer $0.00. API simulada: el total, el
// renglón en $0 y la leyenda los pone ella, como la real. Datos ficticios.
type Cuerpo = components['schemas']['CrearTicketDto']
const inicial = () => ({
  tipo: 'personal_especial', mensualEspecial: 0, rol: 'supervisor', reponible: true,
  vistas: [] as Cuerpo[], tickets: [] as Cuerpo[], atajos: {} as Record<string, () => void>,
  anulado: null as object | null, saldo: 0, malos: {} as Record<string, string>, avisos: [{ tagId: 'te', numero: '10000100', motivo: 'SIN_COBRO' }] as object[], propuestos: [] as object[],
})
const api = inicial()
const NOMBRE: Record<string, string> = { personal_especial: 'Personal especial', visita_programada: 'Visita programada' }

const renglon = (tipo: string, cantidad: number, unitario: number, x: object = {}) => ({
  tipo, tagId: null, numero: null, sinNumero: false, desdeMes: null, hastaMes: null, mesesCubiertos: null, mesesCobrados: null, mesesRegalo: 0, cantidadRegalo: 0, vigenteHasta: null, cantidad,
  precioUnitarioCentavos: unitario, importeCentavos: cantidad * unitario, ...x,
})
function vistaDe(b: Cuerpo) {
  const e = b.extras ?? {}
  const [cobrados, tags] = [e.nuevoTag ?? 0, b.alta?.tags.length ?? 0]
  const renglones = [
    ...b.renglones.map((r) => renglon('mensual', r.meses ?? 1, api.mensualEspecial, { numero: '10000201' })),
    ...(cobrados ? [renglon('nuevo_tag', cobrados, 20000)] : []), ...(tags > cobrados ? [renglon('nuevo_tag', tags - cobrados, 0)] : []),
    ...(e.portaTag ? [renglon('porta_tag', e.portaTag, 3000)] : []),
    ...(e.reposicion ?? []).map((r) => renglon('reposicion', 1, r.cobrar ? 15000 : 0, { numero: r.numeroNuevo, sinNumero: !/^\d{8}$/.test(r.numeroNuevo) })),
  ]
  const total = renglones.reduce((t, r) => t + r.importeCentavos, 0)
  const saldo = b.sustituyeTicketId ? api.saldo : 0
  return {
    renglones, tags: [], subtotalCentavos: total, ajusteCentavos: 0, descuentoCentavos: 0, extrasCentavos: total, totalSinIvaCentavos: total, ivaBp: 0, ivaCentavos: 0, totalCentavos: total, portaTagGratis: false,
    ...(saldo ? { saldoAFavorCentavos: saldo, porCobrarCentavos: Math.max(0, total - saldo), porDevolverCentavos: Math.max(0, saldo - total) } : {}),
    entrega: { tipo: api.tipo, leyenda: `${NOMBRE[api.tipo]}, sin ${total === 0 ? 'cobro' : 'mensualidad'}`, deTag: tags > 0 || !!e.reposicion?.length },
  }
}

vi.mock('../shell/Shell', () => ({ useAtajo: (id: string, f: () => void) => { api.atajos[id] = f } }))
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
  const falsa = async (entrada: Request) => {
    const url = new URL(entrada.url)
    const ruta = url.pathname.replace('/api/v1', '')
    const cuerpo = entrada.method === 'POST' ? ((await entrada.clone().json()) as Cuerpo) : null
    if (ruta === '/configuracion') return json(200, { modalidadCobro: 'por_tag', periodoEnCurso: '2026-12', hoy: '2026-12-27', portaTagGratis: false, metodosPago: { activos: ['efectivo', 'tarjeta'], porOmision: 'efectivo' } })
    if (ruta === '/tarifas/vigente') return json(200, { id: 'tf', mensualResidente: 9000, mensualProveedor: 9000, mensualPersonalEspecial: api.mensualEspecial, cicloEscolar: 90000, nuevoTag: 20000, reposicion: 15000, portaTag: 3000 })
    if (ruta === '/cobro/propuesta') return json(200, { titularId: 'pedro', nombre: 'Pedro Prueba', renglones: api.propuestos, avisos: api.avisos })
    if (ruta === '/titulares/pedro') {
      return json(200, { id: 'pedro', nombre: 'Pedro Prueba', tipo: api.tipo, nota: null, vehiculos: [], tags: [{ id: 'te', numero: '10000100', pagadoHasta: null, estadoCobranza: 'OK', estadoAdmin: 'activo', sinCobro: true, vehiculo: null }] })
    }
    if (ruta === '/tags/disponibilidad') { const numero = url.searchParams.get('numero'); const mensaje = api.malos[numero!] ?? null; return json(200, { numero, disponible: !mensaje, estado: mensaje ? 'NO_REGISTRADO' : 'LIBRE', persona: null, motivoBloqueo: null, mensaje }) }
    if (ruta === '/tickets/t120' && api.anulado) return json(200, api.anulado)
    if (ruta === '/cobro/vista-previa') { api.vistas.push(cuerpo!); return json(200, vistaDe(cuerpo!)) }
    if (ruta === '/tickets') { api.tickets.push(cuerpo!); return json(201, { ...vistaDe(cuerpo!), id: 't1', tagsCreados: [] }) }
    if (ruta === '/tags/libres') return json(200, { items: [], total: 0, limite: 20 })
    return json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})
afterEach(() => { cleanup(); Object.assign(api, inicial()) })

const ALTA = { nombre: 'Pedro Prueba', titular: { tipo: 'personal_especial', nombre: 'Pedro Prueba', dependenciaMotivo: 'Policía municipal' }, tags: [{ numero: '10000201' }] }
function montar(state: object | null, ruta = '/titular/pedro/cobrar') {
  const clientes = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  clientes.setQueryData(['sesion'], { usuario: { id: 'u', nombre: 'Demo', rol: api.rol }, privadas: [], privadaActiva: { id: 'p1', nombre: 'Demo Norte' } } as unknown as SesionVista)
  render(
    <QueryClientProvider client={clientes}>
      <ThemeProvider theme={tema}><AvisosProvider><DatosSinGuardarProvider>
        <RouterProvider router={createMemoryRouter(createRoutesFromElements(<><Route path="/titular/:id/cobrar" element={<Cobro />} /><Route path="/alta/cobrar" element={<Cobro />} /><Route path="/ticket/:id" element={<p>Ticket guardado</p>} /></>), { initialEntries: [{ pathname: ruta, state: estadoDelCobro(state, 'u', 'p1') }] })} />
      </DatosSinGuardarProvider></AvisosProvider></ThemeProvider>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}
const talon = () => screen.getByRole('region', { name: 'Vista previa del cobro' })
const conTotal = async (total: string) => {
  await screen.findByRole('region', { name: 'Vista previa del cobro' })
  await waitFor(() => expect(within(talon()).getByRole('status').textContent).toBe(total))
  await waitFor(() => expect(talon().querySelector('[aria-busy]')!.getAttribute('aria-busy')).toBe('false'))
}
const boton = (nombre: RegExp | string) => screen.getByRole<HTMLButtonElement>('button', { name: nombre })
const metodos = () => screen.queryByRole('group', { name: 'Método (Alt M)' })
const casilla = (nombre: RegExp | string) => screen.getByRole<HTMLInputElement>('checkbox', { name: nombre })
/** jsdom fecha los eventos con el reloj; el navegador, desde que abrió la página, que es con lo que compara el cobro. */
const enter = (x: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...x })
  Object.defineProperty(e, 'timeStamp', { value: performance.now() })
  act(() => { document.body.dispatchEvent(e) })
}
const pausa = () => act(() => new Promise((r) => setTimeout(r, MISMO_IMPULSO_MS + 100)))

describe('un TAG que no se puede usar', () => {
  const NO = 'El TAG 77777777 no está en el inventario. Agrégalo en Inventario.'
  it.each(['nuevo', 'reposición'])('%s: Confirmar está apagado también con el método elegido, y el motivo a la vista', async (cual) => {
    Object.assign(api, { tipo: 'residente', malos: { 77777777: NO }, avisos: [], propuestos: [{ tagId: 'te', numero: '10000100', vehiculo: null, esquema: 'mensual', mesesSugeridos: 1, adeudoMeses: 0, desdeMes: '2026-12', pagadoHasta: '2026-11', estadoActual: 'OK', admiteAnualidad: true, minimoMeses: 0 }] })
    const u = montar(null)
    await u.click(await screen.findByRole('button', { name: cual === 'nuevo' ? /^Agregar TAG nuevo/ : 'Reponer' }))
    const campo = await screen.findByRole('combobox', { name: /Número del TAG nuevo/ })
    await u.clear(campo)
    await u.type(campo, '77777777')
    expect((await screen.findByRole('alert')).textContent).toBe(NO)
    await u.click(within(metodos()!).getByRole('button', { name: 'Efectivo' }))
    expect(boton(/^Confirmar/).disabled).toBe(true)
    expect(screen.getByText('Ese TAG no se puede usar: mira el aviso junto a su número.')).toBeTruthy()
    expect(document.body.textContent).not.toContain('Usa otro TAG')
    // Con el número a medias sí se enciende: lleva al campo.
    await u.clear(campo)
    await u.type(campo, '1000')
    await waitFor(() => expect(boton(/^Confirmar/).disabled).toBe(false))
    await u.click(boton(/^Confirmar/))
    expect(document.activeElement).toBe(campo)
    expect(api.tickets).toEqual([])
  })
  it.each([['cajero', 'primero un supervisor lo reactiva en la ficha.'], ['supervisor', 'primero reactívalo en la ficha.'], ['administrador', 'primero reactívalo en la ficha.']])('un TAG cancelado: al %s le dice «%s»', async (rol, dice) => {
    Object.assign(api, { rol, tipo: 'residente', avisos: [{ tagId: 'tc', numero: '10000300', motivo: 'CANCELADO' }] })
    montar(null)
    expect((await screen.findByText(/^El TAG 10000300 no se cobra/)).textContent).toBe(`El TAG 10000300 no se cobra: está cancelado. Para cobrarlo o reponerlo, ${dice}`)
  })
})

describe('alta de quien no paga mensualidad', () => {
  it('en $0.00: sin meses, sin descuento y sin método; «Registrar entrega» manda un ticket sin cargos', async () => {
    const u = montar({ alta: ALTA }, '/alta/cobrar')
    await conTotal('$0.00')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Entrega de TAG a Pedro Prueba')
    expect(screen.getByText('El ticket deja el registro de quién recibió el TAG.')).toBeTruthy()
    expect(within(screen.getByRole('group', { name: 'TAG 10000201' })).getByText('Personal especial, sin cobro')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/Meses|Anualidad|anualidad|Descuento|Ajuste/)
    expect(metodos()).toBeNull()
    expect(screen.queryByText(/método de pago/i)).toBeNull()
    expect(casilla('Cobrar el TAG $200.00').checked).toBe(false)
    await u.click(boton(/^Registrar entrega/))
    await screen.findByText('Ticket guardado')
    expect(api.tickets).toHaveLength(1)
    expect(api.tickets[0]).toMatchObject({ alta: { titular: { tipo: 'personal_especial' }, tags: [{ numero: '10000201' }] }, renglones: [], totalEsperadoCentavos: 0 })
    expect(api.tickets[0]!.extras?.nuevoTag ?? 0).toBe(0)
  })

  it('si se cobra el TAG o un porta tag, cambia la leyenda, pide método y el botón dice Confirmar', async () => {
    const u = montar({ alta: ALTA }, '/alta/cobrar')
    await conTotal('$0.00')
    await u.click(casilla('Cobrar el TAG $200.00'))
    await conTotal('$200.00')
    expect(screen.getByText('Personal especial, sin mensualidad')).toBeTruthy()
    expect(boton(/^Confirmar/).disabled).toBe(true)
    await u.click(within(metodos()!).getByRole('button', { name: 'Tarjeta' }))
    await waitFor(() => expect(boton(/^Confirmar/).disabled).toBe(false))
    await u.click(casilla('Cobrar el TAG $200.00'))
    await conTotal('$0.00')
    expect(metodos()).toBeNull()
    await u.click(boton('Un porta tag más'))
    await conTotal('$30.00')
    await waitFor(() => expect(boton(/^Confirmar/).disabled).toBe(false))
    await u.click(boton(/^Confirmar/))
    await screen.findByText('Ticket guardado')
    expect(api.tickets).toMatchObject([{ metodo: 'tarjeta', renglones: [], extras: { portaTag: 1 }, totalEsperadoCentavos: 3000 }])
  })

  it('con dos TAGs se elige cuál se cobra: `nuevoTag` es cuántos', async () => {
    const u = montar({ alta: { ...ALTA, tags: [{ numero: '10000201' }, { numero: '10000202' }] } }, '/alta/cobrar')
    await conTotal('$0.00')
    await u.click(casilla('Cobrar el TAG 10000202 $200.00'))
    await conTotal('$200.00')
    expect(api.vistas.at(-1)!.extras).toEqual({ nuevoTag: 1 })
    expect(talon().textContent).toContain('TAG nuevo 10000202$200.00')
    expect(talon().textContent).toContain('TAG nuevo 10000201$0.00')
    expect(within(screen.getByRole('group', { name: 'TAG 10000202' })).getByText('$200.00')).toBeTruthy()
    expect(within(screen.getByRole('group', { name: 'TAG 10000201' })).getByText('$0.00')).toBeTruthy()
  })

  it('el Enter que trajo a la entrega no la registra, ni uno sostenido; uno posterior sí, una sola vez', async () => {
    montar({ alta: ALTA }, '/alta/cobrar')
    await conTotal('$0.00')
    enter()
    await pausa()
    enter({ repeat: true })
    await pausa()
    expect(api.tickets).toHaveLength(0)
    enter()
    enter()
    await screen.findByText('Ticket guardado')
    expect(api.tickets).toHaveLength(1)
  })

  it('si el personal especial sí tiene mensualidad, es un cobro normal', async () => {
    api.mensualEspecial = 5000
    montar({ alta: ALTA }, '/alta/cobrar')
    await conTotal('$250.00')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Alta y cobro de Pedro Prueba')
    expect(api.vistas.at(-1)!.renglones).toMatchObject([{ tagIndiceAlta: 0, meses: 1 }])
  })
})

describe('Cobrar, desde su ficha', () => {
  it('no trae nada: no habla de mensualidad por cobrar y el botón está apagado; al agregar un TAG es una entrega sin meses', async () => {
    const u = montar(null)
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Cobro a Pedro Prueba')
    expect(screen.getByText('No paga mensualidad. Agrega lo que se le vende o entrega.')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/es sin cobro|No hay TAGs por cobrar/)
    expect(boton(/^Confirmar/).disabled).toBe(true)
    await u.click(boton('Agregar TAG nuevo'))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Entrega de TAG a Pedro Prueba')
    await u.type(screen.getByRole('combobox', { name: /^Número del TAG nuevo/ }), '10000201')
    await conTotal('$0.00')
    expect(api.vistas.at(-1)!.renglones).toEqual([])
    await u.click(boton(/^Registrar entrega/))
    await screen.findByText('Ticket guardado')
    expect(api.tickets).toMatchObject([{ titularId: 'pedro', alta: { tags: [{ numero: '10000201' }] }, renglones: [], totalEsperadoCentavos: 0 }])
  })

  it('solo un porta tag: es un cobro, con método', async () => {
    const u = montar(null)
    await screen.findByRole('heading', { level: 1 })
    await u.click(boton('Un porta tag más'))
    await conTotal('$30.00')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Cobro a Pedro Prueba')
    expect(boton(/^Confirmar/).disabled).toBe(true)
    expect(metodos()).toBeTruthy()
  })

  it('«Agregar TAG» llega con el TAG puesto y sin meses (antes le ponía un mes y la API lo rechazaba)', async () => {
    montar({ alta: { nombre: 'Pedro Prueba', titularId: 'pedro', tags: [{ numero: '10000201' }] } })
    await conTotal('$0.00')
    expect(api.vistas.every((v) => v.renglones.length === 0)).toBe(true)
    expect(boton(/^Registrar entrega/).disabled).toBe(false)
  })
})

describe('un TAG de cuando sí pagaba mensualidad, que aún viene en la propuesta con meses', () => {
  const VIEJO = { tagId: 'te', numero: '10000100', estadoActual: 'MOROSO', suspensionActual: null, esquema: 'mensual', desdeMes: '2026-10', meses: 3, vigenteHastaSugerida: null, anualidad: null, reanuda: null }
  const ciclo = { ...VIEJO, esquema: 'ciclo', desdeMes: null, meses: 0, vigenteHastaSugerida: '2027-07-31' }
  it.each([['mensual', VIEJO], ['ciclo', ciclo]])('esos meses no se ven, así que tampoco se mandan (%s)', async (_, viejo) => {
    api.propuestos = [viejo]
    const u = montar(null)
    await u.click(await screen.findByRole('button', { name: 'Agregar TAG nuevo' }))
    await u.type(screen.getByRole('combobox', { name: /^Número del TAG nuevo/ }), '10000201')
    await conTotal('$0.00')
    await u.click(boton(/^Registrar entrega/))
    await screen.findByText('Ticket guardado')
    expect(api.vistas.every((v) => v.renglones.length === 0)).toBe(true)
    expect(api.tickets).toMatchObject([{ renglones: [], totalEsperadoCentavos: 0 }])
  })
  it('y se puede reponer', async () => {
    api.propuestos = [VIEJO]
    const u = montar({ reponer: 'te' })
    await u.type(await screen.findByRole('combobox', { name: /Número del TAG nuevo que repone al 10000100/ }), '10000301')
    await conTotal('$0.00')
    expect(api.vistas.at(-1)).toMatchObject({ renglones: [], extras: { reposicion: [{ tagAnteriorId: 'te', numeroNuevo: '10000301' }] } })
  })
})

describe('reposición de quien no paga mensualidad', () => {
  const reponer = async () => {
    const u = montar({ reponer: 'te' })
    await u.type(await screen.findByRole('combobox', { name: /Número del TAG nuevo que repone al 10000100/ }), '10000301')
    return u
  }
  it('sale en $0.00 y se puede cobrar', async () => {
    const u = await reponer()
    await conTotal('$0.00')
    expect(api.vistas.at(-1)!.extras).toEqual({ reposicion: [{ tagAnteriorId: 'te', numeroNuevo: '10000301' }] })
    expect(boton(/^Registrar entrega/).disabled).toBe(false)
    await u.click(casilla('Cobrar la reposición $150.00'))
    await conTotal('$150.00')
    expect(api.vistas.at(-1)!.extras).toEqual({ reposicion: [{ tagAnteriorId: 'te', numeroNuevo: '10000301', cobrar: true }] })
  })

  it('la de un especial, un cajero solo puede cobrándola; la de una visita, también en $0.00', async () => {
    api.rol = 'cajero'
    await reponer()
    await conTotal('$150.00')
    expect(casilla('Cobrar la reposición $150.00').checked).toBe(true)
    expect(casilla('Cobrar la reposición $150.00').disabled).toBe(true)
    expect(screen.getByText('Sin cobro solo la hace un supervisor o un administrador.')).toBeTruthy()
    expect(api.vistas.every((v) => v.extras?.reposicion?.every((r) => r.cobrar))).toBe(true)
    expect(screen.queryByRole('button', { name: 'Agregar TAG nuevo' })).toBeNull()
    cleanup()
    Object.assign(api, { tipo: 'visita_programada', vistas: [] })
    await reponer()
    await conTotal('$0.00')
    expect(casilla('Cobrar la reposición $150.00').disabled).toBe(false)
    expect(screen.getByText('Visita programada, sin cobro')).toBeTruthy()
  })
})

describe('entregar de nuevo, desde una entrega anulada en $0.00', () => {
  const anulado = (x: object) => ({
    id: 't120', folio: 120, estado: 'anulado', metodo: 'efectivo', totalCentavos: 0, tags: [], renglones: [], sustituidoPor: null, saldoSinDevolver: null, plazoCobrarDeNuevo: { hasta: '2026-12-29T16:52:00.000Z', vencido: false },
    entrega: { tipo: 'personal_especial', leyenda: 'Personal especial, sin cobro', deTag: true }, ...x,
  })
  it('trae el mismo TAG, sin meses y sin hablar de saldo', async () => {
    api.anulado = anulado({ tagsReutilizables: [{ tagId: 'n1', numero: '10000201', origen: 'nuevo', vehiculoId: null, repone: null }], renglones: [renglon('nuevo_tag', 1, 0)] })
    const u = montar({ sustituye: 't120' })
    await conTotal('$0.00')
    expect(screen.getByText('Sustituye al ticket 120')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/a favor|saldo/i)
    expect(screen.getByRole<HTMLInputElement>('combobox', { name: /^Número del TAG nuevo/ }).value).toBe('10000201')
    await pausa()
    await u.click(boton(/^Registrar entrega/))
    await screen.findByText('Ticket guardado')
    expect(api.tickets).toMatchObject([{ sustituyeTicketId: 't120', renglones: [], totalEsperadoCentavos: 0 }])
  })
  it('si la reposición se cobró, abre cobrada: con $0.00 propondría devolver los $150.00', async () => {
    api.saldo = 15000
    api.anulado = anulado({ totalCentavos: 15000, saldoSinDevolver: { centavos: 15000, venceEn: '2026-12-29T16:52:00.000Z', estado: 'disponible' }, tagsReutilizables: [{ tagId: 'r1', numero: '10000301', origen: 'reposicion', vehiculoId: null, repone: { tagId: 'te', numero: '10000100' } }], renglones: [renglon('reposicion', 1, 15000, { numero: '10000301' })] })
    montar({ sustituye: 't120' })
    await conTotal('$0.00')
    expect(api.vistas.length).toBeGreaterThan(0)
    expect(api.vistas.every((v) => v.extras?.reposicion?.[0]?.cobrar === true)).toBe(true)
    expect(within(talon()).getByRole('status').getAttribute('aria-label')).toBe('A cobrar $0.00')
    expect(casilla('Cobrar la reposición $150.00').checked).toBe(true)
    expect(document.body.textContent).not.toMatch(/no viene puesto|Cómo se devuelve|A devolver/)
  })
  it('tampoco manda los meses de un TAG de cuando sí pagaba', async () => {
    api.propuestos = [{ tagId: 'te', numero: '10000100', estadoActual: 'MOROSO', suspensionActual: null, esquema: 'mensual', desdeMes: '2026-10', meses: 3, vigenteHastaSugerida: null, anualidad: null, reanuda: null }]
    api.anulado = anulado({ tagsReutilizables: [{ tagId: 'n1', numero: '10000201', origen: 'nuevo', vehiculoId: null, repone: null }], renglones: [renglon('nuevo_tag', 1, 0)] })
    montar({ sustituye: 't120' })
    await conTotal('$0.00')
    expect(api.vistas.length).toBeGreaterThan(0)
    expect(api.vistas.every((v) => v.renglones.length === 0)).toBe(true)
  })
  it('si salió en $0.00, abre sin cobrarla', async () => {
    api.anulado = anulado({ tagsReutilizables: [{ tagId: 'r1', numero: '10000301', origen: 'reposicion', vehiculoId: null, repone: { tagId: 'te', numero: '10000100' } }], renglones: [renglon('reposicion', 1, 0, { numero: '10000301' })] })
    montar({ sustituye: 't120' })
    await conTotal('$0.00')
    expect(api.vistas.at(-1)!.extras).toEqual({ reposicion: [{ tagAnteriorId: 'te', numeroNuevo: '10000301' }] })
    expect(casilla('Cobrar la reposición $150.00').checked).toBe(false)
  })
})
