// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useEffect, type ReactElement } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import { DatosSinGuardarProvider } from '../../componentes/DatosSinGuardar'
import { tema } from '../../tema/tema'
import { AgregarTag, Alta } from '../alta/Alta'
import { Confirmacion } from './Confirmacion'
import { FichaTitular } from './Ficha'
import { loPorCobrar } from './porCobrar.pruebas'

// Spec 042: el ticket que sale de una entrega, y los caminos que llevan a ella (el alta, «Agregar TAG» y la ficha). API simulada; datos ficticios.
const ENTREGA = { tipo: 'personal_especial', leyenda: 'Personal especial, sin cobro', deTag: true }
const TICKET = {
  id: 't120', folio: 120, estado: 'vigente', metodo: 'efectivo', fecha: '2026-12-27T16:52:00.000Z', titular: { id: 'pedro', nombre: 'Pedro Prueba' }, totalCentavos: 0, descuentoCentavos: 0, tags: [], casa: null, ajusteCentavos: 0,
  renglones: [{ tipo: 'nuevo_tag', tagId: null, numero: null, sinNumero: false, desdeMes: null, hastaMes: null, mesesCubiertos: null, mesesCobrados: null, mesesRegalo: 0, cantidadRegalo: 0, vigenteHasta: null, cantidad: 1, precioUnitarioCentavos: 0, importeCentavos: 0 }],
  plazoAnular: { hasta: '2026-12-29T16:52:00.000Z', vencido: false }, plazoCobrarDeNuevo: null, saldoSinDevolver: null, sustituidoPor: null, sustituyeA: null, devolucion: null, anulacionPendiente: null, entrega: ENTREGA, tagsReutilizables: [],
}
const ANULADO = {
  ...TICKET, estado: 'anulado', anuladoPor: { id: 'a', nombre: 'Admin Demo' }, anuladoAutorizoPor: { id: 'a', nombre: 'Admin Demo' }, anuladoEn: '2026-12-27T17:00:00.000Z', anuladoMotivo: 'Prueba', plazoAnular: null,
  plazoCobrarDeNuevo: { hasta: '2026-12-29T17:00:00.000Z', vencido: false }, tagsReutilizables: [{ tagId: 'n1', numero: '10000201', origen: 'nuevo', vehiculoId: null, repone: null }],
}
const FICHA = {
  id: 'pedro', tipo: 'personal_especial', nombre: 'Pedro Prueba', celular: '5555550101', telefonoProvisional: false, correo: null, estado: 'activo', motivoBaja: null, tenencia: null, razonSocial: null, conFactura: false, escuela: null, puesto: null,
  alumno: null, nivel: null, dependenciaMotivo: 'Policía municipal', comentarios: null, nota: null, unidad: null, vehiculos: [], ultimosTickets: [], datosFiscales: [], avisosWhatsapp: { acepta: false, actualizadoEn: null, origen: null },
  tags: [{ id: 'te', numero: '10000100', pagadoHasta: null, estadoCobranza: 'OK', suspension: null, mesesAtraso: 0, estadoAdmin: 'activo', noReactivable: null, sinCobro: true, vehiculo: null, motivoEstado: null, bajaEn: null, reemplazaA: null, reemplazadoPor: null, adeudoPrevio: null }],
}
const inicial = () => ({ rol: 'supervisor', mensual: 0, ticket: TICKET as object, ficha: FICHA as object, cuerpos: [] as unknown[], posts: [] as string[], donde: () => ({ pathname: '', state: null as unknown }) })
const api = inicial()

vi.mock('../../lib/impresion', () => ({ imprimirTicket: () => Promise.resolve() }))
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
  const falsa = async (entrada: Request) => {
    const url = new URL(entrada.url)
    const ruta = url.pathname.replace('/api/v1', '')
    if (entrada.method === 'POST') { api.posts.push(ruta); api.cuerpos.push(await entrada.clone().json()) }
    if (ruta === '/sesion') return json(200, { usuario: { id: 'u', nombre: 'Demo', rol: api.rol }, empresa: { id: 'e1', nombre: 'Demo' }, privadas: [], privadaActiva: { id: 'p1', nombre: 'Demo Norte' }, requiereElegirPrivada: false })
    if (ruta === '/configuracion') return json(200, { modalidadCobro: 'por_tag', zonaHoraria: 'America/Monterrey', periodoEnCurso: '2026-12', hoy: '2026-12-27', portaTagGratis: false, metodosPago: { activos: ['efectivo'], porOmision: 'efectivo' } })
    if (ruta === '/tarifas/vigente') return json(200, { id: 'tf', mensualResidente: 9000, mensualProveedor: 9000, mensualPersonalEspecial: api.mensual, cicloEscolar: 90000, nuevoTag: 20000, reposicion: 15000, portaTag: 3000 })
    if (ruta === '/titulares/pedro') return json(200, api.ficha)
    if (ruta === '/tickets/t120') return json(200, api.ticket)
    if (ruta === '/tickets/t120/regresos') return json(200, { regresos: [], regresoCasa: null })
    if (ruta === '/tickets/t120/solicitar-anulacion') return json(201, { id: 's1', estado: 'pendiente' })
    if (ruta === '/tags/disponibilidad') return json(200, { numero: url.searchParams.get('numero'), disponible: true, estado: 'LIBRE', persona: null, motivoBloqueo: null, mensaje: null })
    if (ruta === '/solicitudes') return json(200, { items: [] })
    if (ruta.startsWith('/altas-en-espera/')) return json(409, { codigo: 'DOCUMENTOS_APAGADOS', mensaje: 'Sin almacén.' })
    return json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})
afterEach(() => { cleanup(); Object.assign(api, inicial()) })

function Aqui() {
  const l = useLocation()
  useEffect(() => { api.donde = () => ({ pathname: l.pathname, state: l.state as unknown }) }, [l])
  return null
}
function montar(nodo: ReactElement, ruta: string, patron: string, state: object | null = null) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ThemeProvider theme={tema}><AvisosProvider><DatosSinGuardarProvider>
        <MemoryRouter initialEntries={[{ pathname: ruta, state }]}><Aqui /><Routes><Route path={patron} element={nodo} /><Route path="*" element={null} /></Routes></MemoryRouter>
      </DatosSinGuardarProvider></AvisosProvider></ThemeProvider>
    </QueryClientProvider>,
  )
}
const ticket = (t: object, state: object | null = null) => { api.ticket = t; montar(<Confirmacion />, '/ticket/t120', '/ticket/:id', state) }
const clic = (nombre: string | RegExp) => fireEvent.click(screen.getByRole('button', { name: nombre }))
const escribir = (nombre: string | RegExp, valor: string) => fireEvent.change(screen.getByRole('textbox', { name: nombre }), { target: { value: valor } })
// El número del TAG nuevo es un combobox: se escribe o se elige de los libres (spec 041, lupa).
const escribirTag = (valor: string) => fireEvent.change(screen.getByRole('combobox', { name: /^Número de TAG 1/ }), { target: { value: valor } })

describe('el ticket', () => {
  it('en $0.00: la leyenda en negritas, «Entrega sin cobro» en lugar del método y nada de lo pagado', async () => {
    ticket(TICKET, { tagsCreados: [{ tagId: 'n1', numero: '10000201', origen: 'nuevo', pagadoHasta: null, reemplazaA: null }] })
    const hoja = await screen.findByRole('region', { name: 'Ticket 120' })
    expect(Number(getComputedStyle(within(hoja).getByText('Personal especial, sin cobro')).fontWeight)).toBeGreaterThanOrEqual(600)
    expect(within(hoja).getByText('Entrega sin cobro')).toBeTruthy()
    expect(hoja.textContent).toContain('TAG nuevo 10000201$0.00')
    expect(within(within(hoja).getByRole('region', { name: 'Qué pasó con cada TAG' })).getByText('Entra en la siguiente carga')).toBeTruthy()
    expect(hoja.textContent).not.toMatch(/Efectivo|Pagado hasta|Sin pago|sin factura/)
  })
  it('con algo cobrado dice «sin mensualidad» y el método', async () => {
    ticket({ ...TICKET, totalCentavos: 20000, entrega: { ...ENTREGA, leyenda: 'Personal especial, sin mensualidad' } })
    const hoja = await screen.findByRole('region', { name: 'Ticket 120' })
    expect(within(hoja).getByText('Personal especial, sin mensualidad')).toBeTruthy()
    expect(within(hoja).getByText('Efectivo · sin factura')).toBeTruthy()
  })
  it('un ticket normal no cambia', async () => {
    ticket({ ...TICKET, totalCentavos: 20000, entrega: undefined })
    const hoja = await screen.findByRole('region', { name: 'Ticket 120' })
    expect(hoja.textContent).not.toMatch(/sin cobro|sin mensualidad/)
  })

  it('anular en $0.00 no pregunta por la devolución ni la manda', async () => {
    api.rol = 'cajero'
    ticket(TICKET)
    fireEvent.click(await screen.findByRole('button', { name: 'Solicitar anulación' }))
    expect(screen.queryByText('¿Se devuelve dinero?')).toBeNull()
    expect(screen.getByText('Mientras no se autorice, el ticket sigue vigente.')).toBeTruthy()
    escribir('Motivo (obligatorio)', 'TAG equivocado')
    clic('Solicitar anulación')
    await waitFor(() => expect(api.cuerpos).toEqual([{ motivo: 'TAG equivocado' }]))
  })

  it('anulado en $0.00: «Entregar de nuevo», sin hablar de cobrar ni de saldo', async () => {
    ticket(ANULADO)
    fireEvent.click(await screen.findByRole('button', { name: 'Entregar de nuevo' }))
    expect(api.donde()).toEqual({ pathname: '/titular/pedro/cobrar', state: { sustituye: 't120' } })
  })
  it('vencido el plazo, lo dice; ya sustituido, no ofrece nada', async () => {
    ticket({ ...ANULADO, plazoCobrarDeNuevo: { ...ANULADO.plazoCobrarDeNuevo, vencido: true } })
    expect(await screen.findByText('Ya no se puede entregar de nuevo.')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/cobrar de nuevo/i)
    cleanup()
    ticket({ ...ANULADO, sustituidoPor: { id: 't121', folio: 121, estado: 'vigente', puedeVerlo: true } })
    await screen.findByText(/^Sustituido por el/)
    expect(screen.queryByRole('button', { name: /de nuevo/ })).toBeNull()
  })
  it('un cajero no entrega de nuevo el TAG nuevo de un especial (la API lo rechaza), aunque se haya cobrado; el de una visita sí', async () => {
    api.rol = 'cajero'
    ticket({ ...ANULADO, totalCentavos: 20000, saldoSinDevolver: { centavos: 20000, venceEn: '2026-12-29T17:00:00.000Z', estado: 'disponible' } })
    expect(await screen.findByText('Lo cobra de nuevo un supervisor o un administrador.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /de nuevo/ })).toBeNull()
    cleanup()
    ticket({ ...ANULADO, entrega: { tipo: 'visita_programada', leyenda: 'Visita programada, sin cobro', deTag: true } })
    expect(await screen.findByRole('button', { name: 'Entregar de nuevo' })).toBeTruthy()
  })
})

describe('la ficha de quien no paga mensualidad', () => {
  const ficha = async () => { montar(<FichaTitular />, '/titular/pedro', '/titular/:id'); return screen.findByRole<HTMLButtonElement>('button', { name: /^Cobrar/ }) }
  it('Cobrar está encendido y su TAG se puede reponer', async () => {
    const cobrar = await ficha()
    await waitFor(() => expect(cobrar.disabled).toBe(false))
    fireEvent.click(screen.getByRole('button', { name: 'Reponer el TAG 10000100' }))
    expect(api.donde()).toEqual({ pathname: '/titular/pedro/cobrar', state: { reponer: 'te' } })
  })
  it('un cajero no ve «Agregar TAG» en un especial, y se le dice quién lo entrega; en una visita sí', async () => {
    api.rol = 'cajero'
    await ficha()
    expect((await screen.findAllByText(/Un TAG nuevo lo entrega un supervisor o un administrador\.$/)).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Agregar TAG' })).toBeNull()
    cleanup()
    api.ficha = { ...FICHA, tipo: 'visita_programada' }
    await ficha()
    expect(await screen.findByRole('button', { name: 'Agregar TAG' })).toBeTruthy()
  })
})

describe('los caminos a la entrega', () => {
  it('«Agregar TAG» dice que sigue la entrega', async () => {
    montar(<AgregarTag />, '/titular/pedro/agregar-tag', '/titular/:id/agregar-tag')
    await screen.findByRole('heading', { level: 1 })
    escribirTag('10000201')
    fireEvent.click(await screen.findByRole('button', { name: /^Ir a la entrega/ }))
    await waitFor(() => expect(api.donde().pathname).toBe('/titular/pedro/cobrar'))
    expect(loPorCobrar(api.donde().state, 'u', 'p1')).toMatchObject({ alta: { titularId: 'pedro', tags: [{ numero: '10000201' }] } })
  })

  const hastaResumen = async (conTag: boolean) => {
    montar(<Alta />, '/alta', '/alta')
    fireEvent.click(await screen.findByRole('button', { name: 'Personal especial' }))
    escribir('Nombre', 'Pedro Prueba')
    escribir('Teléfono (WhatsApp)', '5555550101')
    escribir('Dependencia o motivo', 'Policía municipal')
    clic(/^Siguiente/)
    await screen.findByText(/^Paso 2/)
    clic(/^Siguiente/)
    await screen.findByText(/^Paso 3/)
    if (conTag) { clic('Agregar TAG'); escribirTag('10000201') }
    clic(/^Siguiente/)
    // Sin almacén de documentos (spec 050): el paso 4 es el Resumen.
    await screen.findByText('Paso 4 de 4 · Resumen')
  }
  it('alta con TAG: no se guarda aquí, va a la entrega; el resumen dice la dependencia', async () => {
    await hastaResumen(true)
    expect(screen.getByText('Personal especial, sin cobro. Al registrar la entrega se guarda todo y sale un ticket en $0.00.')).toBeTruthy()
    expect(screen.getByText('Policía municipal')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Guardar/ })).toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: /^Ir a la entrega/ }))
    expect(api.donde().pathname).toBe('/alta/cobrar')
    expect(loPorCobrar(api.donde().state, 'u', 'p1')).toMatchObject({ alta: { titular: { tipo: 'personal_especial', dependenciaMotivo: 'Policía municipal' }, tags: [{ numero: '10000201' }] } })
    expect(api.posts).toEqual([])
  })
  it('alta sin TAG: se guarda como siempre', async () => {
    await hastaResumen(false)
    clic(/^Guardar/)
    await waitFor(() => expect(api.posts).toEqual(['/titulares']))
  })
  it('si el personal especial sí paga mensualidad, su alta se cobra', async () => {
    api.mensual = 5000
    await hastaResumen(true)
    expect(await screen.findByRole('button', { name: /^Cobrar el alta/ })).toBeTruthy()
  })
})
