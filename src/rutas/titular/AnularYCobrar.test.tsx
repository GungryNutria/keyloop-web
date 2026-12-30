// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useEffect } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import { DatosSinGuardarProvider } from '../../componentes/DatosSinGuardar'
import { tema } from '../../tema/tema'
import { Confirmacion } from './Confirmacion'
import { loPorCobrar } from './porCobrar.pruebas'

// Spec 052 (docs/diseno/052, frames 01 a 04, 10, 11 y 15): «Anular y cobrar de nuevo» en el ticket. El 98 se cobró por $500.00 en efectivo.
// API simulada; datos ficticios.
const RENGLON = { tipo: 'mensual', tagId: 'tm1', numero: '10000001', sinNumero: false, desdeMes: '2026-11', hastaMes: '2027-03', mesesCubiertos: 5, mesesCobrados: 5, mesesRegalo: 0, cantidadRegalo: 0, vigenteHasta: null, cantidad: 5, precioUnitarioCentavos: 10000, importeCentavos: 50000 }
const TICKET = {
  id: 't98', folio: 98, estado: 'vigente', metodo: 'efectivo', fecha: '2026-12-28T17:10:00.000Z', titular: { id: 'maria', nombre: 'María Ejemplo' }, totalCentavos: 50000, descuentoCentavos: 0, ivaCentavos: 0, tags: [], casa: null, ajusteCentavos: 0,
  renglones: [RENGLON], entrega: null, anulacionSinAutorizacion: false, anuladoPor: null, anuladoAutorizoPor: null, anuladoEn: null, anuladoMotivo: null,
  plazoAnular: { hasta: '2026-12-30T17:10:00.000Z', vencido: false }, plazoCobrarDeNuevo: null, saldoSinDevolver: null, sustituidoPor: null, sustituyeA: null, devolucion: null, devolucionSobrante: null, anulacionPendiente: null, tagsReutilizables: [],
}
const inicial = () => ({ rol: 'cajero', ticket: TICKET as object, posts: [] as string[], donde: () => ({ pathname: '', state: null as unknown }) })
const api = inicial()

vi.mock('../../lib/impresion', () => ({ imprimirTicket: () => Promise.resolve() }))
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
  const falsa = async (entrada: Request) => {
    const ruta = new URL(entrada.url).pathname.replace('/api/v1', '')
    if (entrada.method === 'POST') api.posts.push(ruta)
    if (ruta === '/sesion') return json(200, { usuario: { id: 'u', nombre: 'caja.norte', rol: api.rol }, empresa: { id: 'e1', nombre: 'Demo' }, privadas: [], privadaActiva: { id: 'p1', nombre: 'Demo Norte' }, requiereElegirPrivada: false })
    if (ruta === '/titulares/maria') return json(200, { id: 'maria', nombre: 'María Ejemplo', tipo: 'residente', estado: 'activo', tags: [], vehiculos: [] })
    if (ruta === '/tickets/t98') return json(200, api.ticket)
    if (ruta === '/tickets/t98/regresos') return json(200, { regresos: [], regresoCasa: null })
    if (ruta === '/solicitudes') return json(200, { items: [] })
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
function montar(cambio: object = {}, rol = 'cajero') {
  Object.assign(api, { rol, ticket: { ...TICKET, ...cambio } })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ThemeProvider theme={tema}><AvisosProvider><DatosSinGuardarProvider>
        <MemoryRouter initialEntries={['/ticket/t98']}><Aqui /><Routes><Route path="/ticket/:id" element={<Confirmacion />} /><Route path="*" element={null} /></Routes></MemoryRouter>
      </DatosSinGuardarProvider></AvisosProvider></ThemeProvider>
    </QueryClientProvider>,
  )
}
const boton = (nombre: string) => screen.queryByRole('button', { name: nombre })

describe('el botón, junto a la anulación de siempre', () => {
  it.each([['cajero', 'Solicitar anulación'], ['supervisor', 'Solicitar anulación'], ['administrador', 'Anular ticket']])('%s: «%s» y debajo «Anular y cobrar de nuevo»', async (rol, otro) => {
    montar({}, rol)
    const nuevo = await screen.findByRole('button', { name: 'Anular y cobrar de nuevo' })
    const anterior = screen.getByRole('button', { name: otro })
    expect(anterior.compareDocumentPosition(nuevo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(document.getElementById(nuevo.getAttribute('aria-describedby')!)!.textContent).toBe('Para corregirlo ya: se anula al confirmar el cobro nuevo, sin autorización.')
  })

  it('el formulario pide el motivo y lleva al cobro sin llamar a la API; la otra anulación se va mientras', async () => {
    montar()
    fireEvent.click(await screen.findByRole('button', { name: 'Anular y cobrar de nuevo' }))
    const form = screen.getByRole('region', { name: 'Anular y cobrar de nuevo el ticket 98' })
    expect(boton('Solicitar anulación')).toBeNull()
    expect(form.textContent).toContain('El ticket 98 se anula al confirmar el cobro nuevo. Si no lo confirmas, sigue vigente.')
    expect(form.textContent).toContain('Los $500.00 que pagó cuentan a favor')
    expect(form.textContent).toContain('No pide autorización. Queda en el corte del día con tu nombre y el motivo.')
    expect(form.textContent).not.toContain('Openpay')
    const seguir = within(form).getByRole<HTMLButtonElement>('button', { name: 'Seguir al cobro' })
    expect(seguir.disabled).toBe(true)
    fireEvent.change(within(form).getByRole('textbox', { name: 'Motivo (obligatorio)' }), { target: { value: '   ' } })
    expect(seguir.disabled).toBe(true)
    fireEvent.change(within(form).getByRole('textbox', { name: 'Motivo (obligatorio)' }), { target: { value: ' Se cobraron 5 meses y solo eran 2 ' } })
    fireEvent.click(seguir)
    expect(api.donde().pathname).toBe('/titular/maria/cobrar')
    // El historial lleva solo la referencia: el motivo se guarda por usuario y privada.
    expect(Object.keys(api.donde().state as object)).toEqual(['ref'])
    expect(loPorCobrar(api.donde().state, 'u', 'p1')).toEqual({ anula: 't98', motivo: 'Se cobraron 5 meses y solo eran 2' })
    expect(api.posts).toEqual([])
  })

  it('Escape y Volver cierran el formulario y regresa «Solicitar anulación»', async () => {
    montar()
    fireEvent.click(await screen.findByRole('button', { name: 'Anular y cobrar de nuevo' }))
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Motivo (obligatorio)' }), { key: 'Escape' })
    expect(screen.queryByRole('region', { name: /^Anular y cobrar de nuevo/ })).toBeNull()
    expect(boton('Solicitar anulación')).toBeTruthy()
  })

  it('al abrir «Solicitar anulación» se va el botón nuevo', async () => {
    montar()
    fireEvent.click(await screen.findByRole('button', { name: 'Solicitar anulación' }))
    expect(boton('Anular y cobrar de nuevo')).toBeNull()
  })

  it('al abrir «Anular ticket» (administrador) también', async () => {
    montar({}, 'administrador')
    fireEvent.click(await screen.findByRole('button', { name: 'Anular ticket' }))
    expect(boton('Anular y cobrar de nuevo')).toBeNull()
  })

  it.each([['en_linea', 'Se pagó en línea: lo que sobre no se regresa por Openpay; se devuelve en efectivo o por transferencia.'], ['tarjeta', 'Se pagó con tarjeta: lo que sobre se devuelve en efectivo o por transferencia.']])('pagado %s: lo dice el formulario', async (metodo, texto) => {
    montar({ metodo, autor: metodo === 'en_linea' ? 'residente' : 'usuario' })
    fireEvent.click(await screen.findByRole('button', { name: 'Anular y cobrar de nuevo' }))
    expect(screen.getByRole('region', { name: 'Anular y cobrar de nuevo el ticket 98' }).textContent).toContain(texto)
  })

  it('con una anulación pendiente se ve, pero no hace nada y dice por qué', async () => {
    montar({ anulacionPendiente: { solicitudId: 's1', solicitadaPor: { id: 'u9', nombre: 'caja.sur' }, solicitadaEn: '2026-12-29T16:00:00.000Z', motivo: 'Error', devolucion: null } })
    const nuevo = await screen.findByRole('button', { name: 'Anular y cobrar de nuevo' })
    expect(nuevo.getAttribute('aria-disabled')).toBe('true')
    expect(document.getElementById(nuevo.getAttribute('aria-describedby')!)!.textContent).toBe('No se puede mientras haya una anulación pendiente de este ticket.')
    fireEvent.click(nuevo)
    expect(screen.queryByRole('region', { name: /^Anular y cobrar de nuevo/ })).toBeNull()
  })

  it('fuera de plazo no sale; queda «Ya no se puede anular»', async () => {
    montar({ plazoAnular: { hasta: '2026-12-30T17:10:00.000Z', vencido: true } })
    expect(await screen.findByText('Ya no se puede anular')).toBeTruthy()
    expect(boton('Anular y cobrar de nuevo')).toBeNull()
  })

  it('una entrega en $0.00 no habla de dinero', async () => {
    const entrega = { tipo: 'visita', leyenda: 'Visita, sin cobro', deTag: true }
    montar({ entrega, totalCentavos: 0, renglones: [{ ...RENGLON, tipo: 'nuevo_tag', tagId: null, numero: null, importeCentavos: 0, precioUnitarioCentavos: 0, cantidad: 1 }] }, 'supervisor')
    fireEvent.click(await screen.findByRole('button', { name: 'Anular y entregar de nuevo' }))
    const form = screen.getByRole('region', { name: 'Anular y entregar de nuevo el ticket 98' })
    expect(form.textContent).not.toMatch(/\$|a favor/)
    expect(within(form).getByRole('button', { name: 'Seguir a la entrega' })).toBeTruthy()
  })

  it('al cajero no le sale si es la entrega de un TAG nuevo a un personal especial: no se lo puede entregar', async () => {
    const entrega = { tipo: 'personal_especial', leyenda: 'Personal especial, sin cobro', deTag: true }
    montar({ entrega, totalCentavos: 0, renglones: [{ ...RENGLON, tipo: 'nuevo_tag', tagId: null, numero: null, importeCentavos: 0, precioUnitarioCentavos: 0, cantidad: 1 }] })
    expect(await screen.findByRole('button', { name: 'Solicitar anulación' })).toBeTruthy()
    expect(boton('Anular y entregar de nuevo')).toBeNull()
  })
})

describe('el ticket anulado al cobrar de nuevo', () => {
  it('dice quién lo anuló sin autorización, el motivo y el ticket que lo sustituye; ni «Se devolvieron» ni «Cobrar de nuevo»', async () => {
    montar({
      estado: 'anulado', anulacionSinAutorizacion: true, anuladoPor: { id: 'u1', nombre: 'caja.norte' }, anuladoAutorizoPor: null, anuladoEn: '2026-12-29T17:20:00.000Z', anuladoMotivo: 'Se cobraron 5 meses y solo eran 2',
      plazoAnular: null, sustituidoPor: { id: 't101', folio: 101, estado: 'vigente', puedeVerlo: true }, devolucion: { montoCentavos: 0, metodo: null, en: '2026-12-29T17:20:00.000Z', autorizo: null },
      plazoCobrarDeNuevo: { hasta: '2026-12-30T17:20:00.000Z', vencido: false },
    })
    const recuadro = (await screen.findByText('ANULADO')).closest('[role="note"]')!
    expect(recuadro.textContent).toContain('Anuló caja.norte sin autorización, al cobrar de nuevo · 29 dic 2026, 11:20')
    expect(within(recuadro as HTMLElement).getByText('sin autorización').tagName).toBe('STRONG')
    expect(recuadro.textContent).toContain('Motivo: Se cobraron 5 meses y solo eran 2')
    expect(recuadro.textContent).toContain('Sustituido por el ticket 101')
    expect(recuadro.textContent).not.toMatch(/Solicitó|autorizó|Se devolvieron/)
    expect(boton('Cobrar de nuevo')).toBeNull()
    expect(boton('Anular y cobrar de nuevo')).toBeNull()
  })
})
