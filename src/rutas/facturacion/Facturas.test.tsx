// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { components } from '../../api/tipos'
import { AvisosProvider } from '../../componentes/Avisos'
import { DatosSinGuardarProvider } from '../../componentes/DatosSinGuardar'
import type { SesionVista } from '../../sesion/sesion'
import { tema } from '../../tema/tema'
import { Solicitudes } from '../solicitudes/Solicitudes'
import { Confirmacion } from '../titular/Confirmacion'

// Spec 044 (F5, frames 15 y 17 a 20): la pestaña Facturas y el bloque del ticket. API simulada; personas, RFC y folios inventados.
type Factura = components['schemas']['FacturaDto']
const DATOS = { id: 'v1', actualizadoEn: '2026-11-02T16:00:00.000Z', rfc: 'EEMA800101AB1', razonSocial: 'MARIA EJEMPLO DEMO', regimenFiscal: '612', codigoPostal: '64000', usoCfdi: 'G03', correo: 'facturas@ejemplo.test' as string | null }
const FOLIO = '11111111-2222-4333-8444-555555555555'
const factura = (folio: number, estado: Factura['estado'], x: Partial<Factura> = {}): Factura => ({
  id: `f${folio}`, estado, solicitadaEn: '2026-12-27T17:20:00.000Z', ticket: { id: `t${folio}`, folio, estado: 'vigente', metodo: 'efectivo' }, titular: { id: 'maria', nombre: `Persona ${folio}`, tipo: 'residente' }, datosFiscales: DATOS,
  subtotalCentavos: 9000, ivaCentavos: 1440, totalCentavos: 10440, folioFiscal: null, motivo: null, atendidaEn: null, atendidaPor: null, ...x,
})
const TICKET = {
  id: 't125', folio: 125, estado: 'vigente', metodo: 'efectivo', fecha: '2026-12-27T17:20:00.000Z', titular: { id: 'maria', nombre: 'María Ejemplo' }, tags: [], descuentoCentavos: 0, ajusteCentavos: 0, totalSinIvaCentavos: 9000, ivaBp: 1600, ivaCentavos: 1440, totalCentavos: 10440,
  renglones: [{ tipo: 'mensual', tagId: 'tm1', numero: '10000001', sinNumero: false, desdeMes: '2026-12', hastaMes: '2026-12', mesesCubiertos: 1, mesesCobrados: 1, mesesRegalo: 0, cantidadRegalo: 0, vigenteHasta: null, cantidad: 1, precioUnitarioCentavos: 9000, importeCentavos: 9000 }],
  requiereFactura: true, factura: { id: 'f125', estado: 'pendiente', datosFiscales: DATOS, cambiaronDespuesDelCobro: false, folioFiscal: null, motivo: null } as object | null, plazoAnular: { hasta: '2026-12-29T17:20:00.000Z', vencido: false }, sustituyeA: null, tagsReutilizables: [],
}
const inicial = () => ({ rol: 'supervisor', facturas: [factura(125, 'pendiente'), factura(112, 'por_cancelar', { folioFiscal: FOLIO })], ticket: TICKET as object, listas: [] as string[], posts: [] as { ruta: string; cuerpo: unknown }[], fallo: null as { estado: number; cuerpo: object } | null, conCatalogo: true, falloCatalogo: null as number | null, falloLista: false })
const api = inicial()

vi.mock('../../lib/impresion', () => ({ imprimirTicket: () => Promise.resolve() }))
vi.mock('../../lib/descarga', () => ({ descargarArchivo: (ruta: string, _: string, __: boolean, cuerpo: unknown) => { api.posts.push({ ruta, cuerpo }); return Promise.resolve() } }))
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
  const falsa = async (entrada: Request) => {
    const url = new URL(entrada.url)
    const ruta = url.pathname.replace('/api/v1', '')
    if (ruta === '/sesion') return json(200, { usuario: { id: 'u', nombre: 'Demo', rol: api.rol }, privadas: [], privadaActiva: { id: 'p1', nombre: 'Demo Norte' } })
    if (ruta === '/configuracion') return json(200, { zonaHoraria: 'America/Monterrey', periodoEnCurso: '2026-12', hoy: '2026-12-27' })
    if (ruta === '/catalogos/fiscales' && api.falloCatalogo !== null) {
      if (api.falloCatalogo === 0) throw new TypeError('red caída')
      return json(api.falloCatalogo, { codigo: 'ERROR_INTERNO', mensaje: 'Ocurrió un error inesperado.' })
    }
    if (ruta === '/catalogos/fiscales' && api.conCatalogo) return json(200, { regimenes: [{ clave: '612', nombre: 'Actividades empresariales', fisica: true, moral: false }], usos: [{ clave: 'G03', nombre: 'Gastos en general', regimenes: ['612'] }] })
    if (ruta === '/facturas') {
      api.listas.push(url.search)
      if (api.falloLista) return json(500, { codigo: 'ERROR_INTERNO', mensaje: 'Ocurrió un error inesperado.' })
      const estado = url.searchParams.get('estado') ?? 'por_atender'
      const items = api.facturas.filter((f) => estado === 'todas' || (estado === 'por_atender' ? ['pendiente', 'por_cancelar'].includes(f.estado) : f.estado === estado))
      return json(200, { items, total: items.length, pagina: 1, tamano: 25, porAtender: 1 })
    }
    if (ruta === '/titulares/maria/datos-fiscales') {
      const cuerpo = await entrada.clone().json() as object
      api.posts.push({ ruta, cuerpo })
      const nuevos = { ...DATOS, ...cuerpo, visto: undefined, id: 'v2' }
      api.facturas = api.facturas.map((f) => ({ ...f, datosFiscales: nuevos }))
      return json(200, { id: 'maria', datosFiscales: [nuevos] })
    }
    const accion = /^\/facturas\/([^/]+)\/(hecha|rechazar|cancelada)$/.exec(ruta)
    if (accion && entrada.method === 'POST') {
      const cuerpo = (await entrada.clone().json().catch(() => null)) as { folioFiscal?: string; motivo?: string } | null
      api.posts.push({ ruta, cuerpo })
      if (api.fallo) return json(api.fallo.estado, api.fallo.cuerpo)
      const estado = { hecha: 'hecha', rechazar: 'rechazada', cancelada: 'cancelada' }[accion[2]!] as Factura['estado']
      api.facturas = api.facturas.map((f) => (f.id === accion[1] ? { ...f, estado, folioFiscal: cuerpo?.folioFiscal ?? f.folioFiscal, motivo: cuerpo?.motivo ?? null } : f))
      return json(200, api.facturas.find((f) => f.id === accion[1]))
    }
    if (/^\/tickets\/t\d+$/.test(ruta)) return json(200, { ...api.ticket, id: ruta.split('/')[2] })
    if (ruta === '/solicitudes') return json(200, { items: [] })
    return json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})
afterEach(() => { cleanup(); Object.assign(api, inicial()) })

let clientes: QueryClient
function montar(ruta: string, state: object | null = null) {
  clientes = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const sesion = { usuario: { id: 'u', nombre: 'Demo', rol: api.rol }, privadas: [], privadaActiva: { id: 'p1', nombre: 'Demo Norte' } } as unknown as SesionVista
  const [pathname, search = ''] = ruta.split('?')
  render(
    <QueryClientProvider client={clientes}>
      <ThemeProvider theme={tema}><AvisosProvider><DatosSinGuardarProvider>
        <MemoryRouter initialEntries={[{ pathname, search, state }]}><Routes><Route path="/solicitudes" element={<Solicitudes sesion={sesion} />} /><Route path="/ticket/:id" element={<Confirmacion />} /></Routes></MemoryRouter>
      </DatosSinGuardarProvider></AvisosProvider></ThemeProvider>
    </QueryClientProvider>,
  )
}
const detalle = (folio: number) => screen.findByRole('region', { name: `Factura del ticket ${folio}` })
const lista = () => screen.getByRole('list', { name: 'Facturas' })
const clic = (el: HTMLElement) => fireEvent.click(el)

describe('la pestaña Facturas', () => {
  it('abre en «Por atender», con el detalle de la primera y su renglón', async () => {
    montar('/solicitudes?vista=facturas')
    const d = within(await detalle(125))
    expect(api.listas).toEqual(['?pagina=1&estado=por_atender'])
    expect(within(lista()).getAllByRole('button')).toHaveLength(2)
    expect(within(lista()).getAllByRole('button')[0]!.textContent).toContain('EEMA800101AB1 · pedida el 27 dic')
    expect(d.getByText('612 · Actividades empresariales')).toBeTruthy()
    expect(await d.findByText('TAG 10000001 · Mensualidad dic 2026')).toBeTruthy()
    expect(d.getByText('IVA 16 %')).toBeTruthy()
    expect(d.getByText('Pagó en efectivo')).toBeTruthy()
  })
  it('un cajero no la ve; sin facturación en la API, tampoco el supervisor', async () => {
    api.rol = 'cajero'
    montar('/solicitudes?vista=facturas')
    await screen.findByText(/^Mis solicitudes/)
    expect(screen.queryByRole('tab', { name: 'Facturas' })).toBeNull()
    expect(api.listas).toEqual([])
    cleanup()
    Object.assign(api, { rol: 'supervisor', conCatalogo: false })
    montar('/solicitudes?vista=facturas')
    await screen.findByRole('tab', { name: 'Por autorizar', selected: true })
    expect(screen.queryByRole('tab', { name: 'Facturas' })).toBeNull()
  })

  it('marcar hecha: pide el folio completo, lo manda con guiones y deja a la vista la misma, no la siguiente', async () => {
    montar('/solicitudes?vista=facturas')
    const d = within(await detalle(125))
    clic(d.getByRole('button', { name: 'Marcar hecha' }))
    const campo = d.getByRole<HTMLInputElement>('textbox', { name: 'Folio fiscal de la factura' })
    expect(document.activeElement).toBe(campo)
    fireEvent.change(campo, { target: { value: '1111' } })
    clic(d.getByRole('button', { name: 'Guardar como hecha' }))
    expect(d.getByText('El folio fiscal lleva 32 letras y números.')).toBeTruthy()
    expect(api.posts).toEqual([])
    fireEvent.change(campo, { target: { value: FOLIO.replaceAll('-', '') } })
    clic(d.getByRole('button', { name: 'Guardar como hecha' }))
    await waitFor(() => expect(within(lista()).getAllByRole('button')).toHaveLength(1))
    expect(api.posts).toEqual([{ ruta: '/facturas/f125/hecha', cuerpo: { folioFiscal: FOLIO, datosFiscalesId: 'v1' } }])
    const queda = within(await detalle(125))
    expect(queda.getByText('Hecha')).toBeTruthy()
    expect(queda.getByText(FOLIO)).toBeTruthy()
    expect(queda.queryByRole('button', { name: /Marcar hecha|Rechazar/ })).toBeNull()
  })
  it('un folio repetido lo dice en el campo, sin perder lo escrito', async () => {
    api.fallo = { estado: 409, cuerpo: { codigo: 'FOLIO_FISCAL_REPETIDO', mensaje: 'Ese folio fiscal ya está en el ticket 104.' } }
    montar('/solicitudes?vista=facturas')
    const d = within(await detalle(125))
    clic(d.getByRole('button', { name: 'Marcar hecha' }))
    fireEvent.change(d.getByRole('textbox'), { target: { value: FOLIO } })
    clic(d.getByRole('button', { name: 'Guardar como hecha' }))
    expect(await d.findByText('Ese folio fiscal ya está en el ticket 104.')).toBeTruthy()
    expect(d.getByRole<HTMLInputElement>('textbox').value).toBe(FOLIO)
  })
  it('rechazar: el motivo es obligatorio y se avisa que el cobro no cambia', async () => {
    montar('/solicitudes?vista=facturas')
    const d = within(await detalle(125))
    clic(d.getByRole('button', { name: 'Rechazar' }))
    expect(d.getByText(/^El cobro no cambia\./)).toBeTruthy()
    clic(d.getByRole('button', { name: 'Rechazar la factura' }))
    expect(d.getByText('Escribe por qué se rechaza.')).toBeTruthy()
    fireEvent.change(d.getByRole('textbox', { name: 'Motivo del rechazo (obligatorio)' }), { target: { value: ' El RFC no coincide ' } })
    clic(d.getByRole('button', { name: 'Rechazar la factura' }))
    expect(await within(await detalle(125)).findByText('Rechazada')).toBeTruthy()
    expect(api.posts).toEqual([{ ruta: '/facturas/f125/rechazar', cuerpo: { motivo: 'El RFC no coincide' } }])
  })
  it('por cancelar: un doble clic en «Ya la cancelé» no toca la siguiente', async () => {
    api.facturas = [factura(112, 'por_cancelar', { folioFiscal: FOLIO }), factura(110, 'por_cancelar', { folioFiscal: FOLIO })]
    montar('/solicitudes?vista=facturas')
    const d = within(await detalle(112))
    expect(d.getByText('El ticket 112 se anuló.')).toBeTruthy()
    // Los dos antes de que React repinte, y un tercero después.
    const boton = d.getByRole('button', { name: 'Ya la cancelé' })
    act(() => { boton.click(); boton.click() })
    clic(boton)
    await waitFor(() => expect(within(lista()).getAllByRole('button')).toHaveLength(1))
    expect(within(await detalle(112)).getByText('Cancelada')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Ya la cancelé' })).toBeNull()
    expect(api.posts.map((x) => x.ruta)).toEqual(['/facturas/f112/cancelada'])
  })
  it('si otra persona ya la atendió, se dice y se ve cómo quedó', async () => {
    api.fallo = { estado: 409, cuerpo: { codigo: 'FACTURA_YA_ATENDIDA', mensaje: 'Esa factura ya cambió: actualiza la lista.', detalles: { estado: 'hecha' } } }
    montar('/solicitudes?vista=facturas')
    const d = within(await detalle(125))
    clic(d.getByRole('button', { name: 'Marcar hecha' }))
    fireEvent.change(d.getByRole('textbox'), { target: { value: FOLIO } })
    api.ticket = { ...TICKET, factura: { ...TICKET.factura, estado: 'hecha', folioFiscal: 'AAAAAAAA-2222-4333-8444-555555555555' } }
    api.facturas = [factura(125, 'hecha', { folioFiscal: 'AAAAAAAA-2222-4333-8444-555555555555' })]
    clic(d.getByRole('button', { name: 'Guardar como hecha' }))
    const queda = within(await detalle(125))
    expect(await queda.findByText('AAAAAAAA-2222-4333-8444-555555555555')).toBeTruthy()
    expect(queda.getByRole('alert').textContent).toBe('Otra persona ya la atendió. Así quedó.')
  })

  const V2 = { ...DATOS, id: 'v2', rfc: 'EEMA800101CD2', actualizadoEn: '2026-12-27T18:00:00.000Z' }
  const cambiaron = { estado: 409, cuerpo: { codigo: 'DATOS_FISCALES_CAMBIARON', mensaje: 'Los datos de facturación cambiaron: revisa con cuáles se hizo la factura.', detalles: { anteriores: DATOS, vigentes: V2 } } }
  /** Corrigen los datos con la factura abierta, y la lista se vuelve a leer. */
  async function corregidos() {
    montar('/solicitudes?vista=facturas')
    await detalle(125)
    api.facturas = api.facturas.map((f) => (f.id === 'f125' ? { ...f, datosFiscales: V2 } : f))
    await act(() => clientes.invalidateQueries({ queryKey: ['facturas'] }))
    const d = within(await detalle(125))
    await d.findByText('EEMA800101CD2')
    clic(d.getByRole('button', { name: 'Marcar hecha' }))
    fireEvent.change(d.getByRole('textbox'), { target: { value: FOLIO } })
    api.fallo = cambiaron
    clic(d.getByRole('button', { name: 'Guardar como hecha' }))
    const g = within(await d.findByRole('group', { name: 'Los datos de facturación cambiaron' }))
    return { d, g }
  }
  it('la elegida muestra los datos nuevos al releer la lista, pero manda los que se vieron: 409 con las dos versiones', async () => {
    const { g } = await corregidos()
    expect(api.posts.map((x) => x.cuerpo)).toEqual([{ folioFiscal: FOLIO, datosFiscalesId: 'v1' }])
    expect(g.getByText('Antes:', { exact: false }).textContent).toBe('Antes: EEMA800101AB1')
    expect(g.getByText('Ahora:', { exact: false }).textContent).toBe('Ahora: EEMA800101CD2')
    expect(document.activeElement).toBe(g.getByRole('heading'))
  })
  it.each([
    ['La hice con los datos de antes', { folioFiscal: FOLIO, datosFiscalesId: 'v1', usarAnteriores: true }],
    ['La hice con los datos de ahora', { folioFiscal: FOLIO, datosFiscalesId: 'v2' }],
  ])('«%s» la guarda con esa versión', async (boton, cuerpo) => {
    const { g } = await corregidos()
    api.fallo = null
    clic(g.getByRole('button', { name: boton }))
    expect(await within(await detalle(125)).findByText('Hecha')).toBeTruthy()
    expect(api.posts.at(-1)!.cuerpo).toEqual(cuerpo)
  })
  it('«Volver sin guardar» no guarda nada, y la próxima vez manda los que ya vio', async () => {
    const { d, g } = await corregidos()
    clic(g.getByRole('button', { name: 'Volver sin guardar' }))
    expect(api.posts).toHaveLength(1)
    api.fallo = null
    clic(d.getByRole('button', { name: 'Marcar hecha' }))
    fireEvent.change(d.getByRole('textbox'), { target: { value: FOLIO } })
    clic(d.getByRole('button', { name: 'Guardar como hecha' }))
    expect(await within(await detalle(125)).findByText('Hecha')).toBeTruthy()
    expect(api.posts.at(-1)!.cuerpo).toEqual({ folioFiscal: FOLIO, datosFiscalesId: 'v2' })
  })
  it('si tras el 409 falla la relectura de la lista, siguen las dos versiones y el folio', async () => {
    api.facturas = [factura(125, 'pendiente')]
    montar('/solicitudes?vista=facturas')
    const d = within(await detalle(125))
    clic(d.getByRole('button', { name: 'Marcar hecha' }))
    fireEvent.change(d.getByRole('textbox'), { target: { value: FOLIO } })
    Object.assign(api, { fallo: cambiaron, falloLista: true })
    const leidas = api.listas.length
    clic(d.getByRole('button', { name: 'Guardar como hecha' }))
    await waitFor(() => expect(api.listas.length).toBeGreaterThan(leidas))
    await waitFor(() => expect(clientes.getQueryCache().findAll({ queryKey: ['facturas'] })[0]!.state.status).toBe('error'))
    const g = within(d.getByRole('group', { name: 'Los datos de facturación cambiaron' }))
    expect([g.getByText('Antes:', { exact: false }).textContent, g.getByText('Ahora:', { exact: false }).textContent]).toEqual(['Antes: EEMA800101AB1', 'Ahora: EEMA800101CD2'])
    // El folio no se perdió: se manda con la versión elegida.
    api.fallo = null
    clic(g.getByRole('button', { name: 'La hice con los datos de antes' }))
    await waitFor(() => expect(api.posts.at(-1)!.cuerpo).toEqual({ folioFiscal: FOLIO, datosFiscalesId: 'v1', usarAnteriores: true }))
  })
  it('elegir y que el folio esté repetido regresa al campo, con lo escrito', async () => {
    const { d, g } = await corregidos()
    api.fallo = { estado: 409, cuerpo: { codigo: 'FOLIO_FISCAL_REPETIDO', mensaje: 'Ese folio fiscal ya está en el ticket 104.' } }
    clic(g.getByRole('button', { name: 'La hice con los datos de ahora' }))
    expect(await d.findByText('Ese folio fiscal ya está en el ticket 104.')).toBeTruthy()
    expect(d.getByRole<HTMLInputElement>('textbox').value).toBe(FOLIO)
  })
  it.each([['escolar', DATOS], ['escolar', null], ['residente', DATOS]])('corrige los datos de una pendiente, también si ya no factura (%s)', async (tipo, datosFiscales) => {
    api.facturas = [factura(125, 'pendiente', { datosFiscales, titular: { id: 'maria', nombre: 'Persona 125', tipo } })]
    montar('/solicitudes?vista=facturas')
    const d = within(await detalle(125))
    clic(d.getByRole('button', { name: datosFiscales ? 'Corregir datos' : 'Agregar datos' }))
    const dialogo = within(await screen.findByRole('dialog', { name: 'Datos de facturación' }))
    if (!datosFiscales) {
      expect(dialogo.getByRole('button', { name: /^Escribir los datos/ })).toBeTruthy()
      return
    }
    expect(dialogo.getByText('Se usarán en todas sus facturas pendientes.')).toBeTruthy()
    fireEvent.change(dialogo.getByLabelText('Código postal'), { target: { value: '64010' } })
    clic(dialogo.getByRole('button', { name: 'Guardar datos' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(d.getByText('64010')).toBeTruthy()
    const { rfc, razonSocial, regimenFiscal, codigoPostal, usoCfdi, correo } = DATOS
    const visto = { rfc, razonSocial, regimenFiscal, codigoPostal, usoCfdi, correo }
    expect(api.posts).toEqual([{ ruta: '/titulares/maria/datos-fiscales', cuerpo: { ...visto, codigoPostal: '64010', visto } }])
    // Quien los corrigió ya los vio: no se le pregunta con cuáles.
    clic(d.getByRole('button', { name: 'Marcar hecha' }))
    fireEvent.change(d.getByRole('textbox'), { target: { value: FOLIO } })
    clic(d.getByRole('button', { name: 'Guardar como hecha' }))
    await waitFor(() => expect(api.posts.at(-1)!.cuerpo).toEqual({ folioFiscal: FOLIO, datosFiscalesId: 'v2' }))
  })
  it('sin datos de facturación no se puede marcar hecha, y sí rechazar', async () => {
    api.facturas = [factura(125, 'pendiente', { datosFiscales: null })]
    montar('/solicitudes?vista=facturas')
    const d = within(await detalle(125))
    expect(d.getByText('Faltan los datos de facturación')).toBeTruthy()
    expect(d.queryByRole('button', { name: 'Marcar hecha' })).toBeNull()
    expect(d.getByRole('button', { name: 'Rechazar' })).toBeTruthy()
    expect(within(lista()).getByRole('button').textContent).toContain('Faltan datos · pedida')
  })
  it('con la API anterior a las versiones manda solo el folio', async () => {
    api.facturas = [factura(125, 'pendiente', { datosFiscales: { ...DATOS, id: undefined, actualizadoEn: undefined } as unknown as typeof DATOS })]
    montar('/solicitudes?vista=facturas')
    const d = within(await detalle(125))
    clic(d.getByRole('button', { name: 'Marcar hecha' }))
    fireEvent.change(d.getByRole('textbox'), { target: { value: FOLIO } })
    clic(d.getByRole('button', { name: 'Guardar como hecha' }))
    await waitFor(() => expect(api.posts).toEqual([{ ruta: '/facturas/f125/hecha', cuerpo: { folioFiscal: FOLIO } }]))
  })
  it.each([['un 500', 500], ['la red', 0]])('%s no apaga la facturación: lo dice y deja reintentar', async (_, estado) => {
    api.falloCatalogo = estado
    montar('/solicitudes?vista=facturas')
    const reintentar = await screen.findByRole('button', { name: /Reintentar/ })
    expect(screen.getByRole('tab', { name: 'Facturas', selected: true })).toBeTruthy()
    api.falloCatalogo = null
    clic(reintentar)
    expect(await detalle(125)).toBeTruthy()
  })
  it('exportar manda lo filtrado', async () => {
    montar('/solicitudes?vista=facturas&estado=todas&mes=2026-12')
    await detalle(125)
    clic(screen.getByRole('button', { name: 'Exportar a Excel' }))
    await waitFor(() => expect(api.posts).toEqual([{ ruta: '/api/v1/facturas/exportar', cuerpo: { estado: 'todas', mes: '2026-12' } }]))
  })
  it('sin nada por atender, lo dice', async () => {
    api.facturas = []
    montar('/solicitudes?vista=facturas')
    expect(await screen.findByText('No hay facturas pendientes.')).toBeTruthy()
  })
})

describe('el ticket', () => {
  const hoja = async (x: object) => { api.ticket = { ...TICKET, ...x }; montar('/ticket/t125'); return screen.findByRole('region', { name: 'Ticket 125' }) }
  it('con factura: Subtotal e IVA antes del Total, «con factura» y su estado', async () => {
    const h = await hoja({})
    expect(h.textContent).toMatch(/Subtotal\$90\.00IVA 16 %\$14\.40Total\$104\.40Efectivo · con factura/)
    const bloque = within(within(h).getByRole('group', { name: 'Factura' }))
    expect(bloque.getByText('Pendiente')).toBeTruthy()
    expect(bloque.getByText('Correo: facturas@ejemplo.test')).toBeTruthy()
  })
  it('hecha dice el folio fiscal; rechazada, el motivo', async () => {
    expect((await hoja({ factura: { ...TICKET.factura, estado: 'hecha', folioFiscal: FOLIO } })).textContent).toContain(`Folio fiscal: ${FOLIO}`)
    cleanup()
    expect((await hoja({ factura: { ...TICKET.factura, estado: 'rechazada', motivo: 'El RFC no coincide' } })).textContent).toContain('Motivo: El RFC no coincide')
  })
  it('dice si los datos cambiaron después del cobro, y si faltan', async () => {
    expect((await hoja({})).textContent).not.toContain('cambiaron')
    cleanup()
    expect((await hoja({ factura: { ...TICKET.factura, cambiaronDespuesDelCobro: true } })).textContent).toContain('Los datos cambiaron después del cobro. El ticket impreso conserva los anteriores.')
    cleanup()
    const sin = (await hoja({ factura: { ...TICKET.factura, datosFiscales: null, cambiaronDespuesDelCobro: true } })).textContent
    expect(sin).toContain('Faltan los datos de facturación.')
    expect(sin).not.toContain('cambiaron')
  })
  it('sin factura queda como hoy', async () => {
    const h = await hoja({ requiereFactura: false, factura: null, ivaBp: 0, ivaCentavos: 0, totalCentavos: 9000 })
    expect(h.textContent).toContain('Efectivo · sin factura')
    expect(h.textContent).not.toMatch(/Subtotal|IVA/)
  })
})
