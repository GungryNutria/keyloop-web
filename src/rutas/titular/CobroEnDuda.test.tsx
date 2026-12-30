// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { focusManager, onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { createMemoryRouter, createRoutesFromElements, Route, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import { DatosSinGuardarProvider } from '../../componentes/DatosSinGuardar'
import { tema } from '../../tema/tema'
import { Cobro } from './Cobro'
import { estadoDelCobro } from './porCobrar.pruebas'

// Se perdió la respuesta de un ticket que sí se guardó: su TAG ya es de quien lo compró. Nada de lo que se revisa solo (al volver a la pestaña
// o a la red) puede pedir otro TAG: la cajera cobraría dos veces. API simulada y datos ficticios.
type Cuerpo = { alta?: { tags: { numero: string }[] }; extras?: { reposicion?: { numeroNuevo: string }[]; portaTag?: number }; renglones: { meses?: number }[] }
const NUEVO = '10000777'
const inicial = () => ({
  vendido: false, recibe: 'pierde' as 'pierde' | 'espera' | 'bien' | 'rechaza',
  catalogo: null as object | null, fiscales: [] as object[],
  tickets: [] as { cuerpo: Cuerpo; llave: string | null }[], revisados: [] as string[], soltar: () => {},
})
const api = inicial()
const YA = `El TAG ${NUEVO} ya existe y es de María Ejemplo.`
const lleva = (b: Cuerpo) => [...(b.alta?.tags ?? []).map((t) => t.numero), ...(b.extras?.reposicion ?? []).map((r) => r.numeroNuevo)].includes(NUEVO)
const vistaDe = (b: Cuerpo) => {
  const total = 9000 + (b.extras?.portaTag ?? 0) * 3000
  return { renglones: [], tags: [], subtotalCentavos: total, ajusteCentavos: 0, descuentoCentavos: 0, extrasCentavos: 0, totalSinIvaCentavos: total, ivaBp: 0, ivaCentavos: 0, totalCentavos: total, portaTagGratis: false }
}
vi.mock('../shell/Shell', () => ({ useAtajo: () => undefined }))
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
  const falsa = async (entrada: Request) => {
    const url = new URL(entrada.url)
    const ruta = url.pathname.replace('/api/v1', '')
    const cuerpo = entrada.method === 'POST' ? ((await entrada.clone().json()) as Cuerpo) : null
    if (ruta === '/configuracion') return json(200, { modalidadCobro: 'por_tag', periodoEnCurso: '2026-12', hoy: '2026-12-27', portaTagGratis: false, metodosPago: { activos: ['efectivo'], porOmision: 'efectivo' } })
    if (ruta === '/catalogos/fiscales') {
      // Tarda, como en la red: al instante no se vería que la pantalla se desmonta mientras se relee.
      await new Promise((r) => setTimeout(r, 40))
      return api.catalogo ? json(200, api.catalogo) : json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
    }
    if (ruta === '/tarifas/vigente') return json(200, { id: 'tf', mensualResidente: 9000, nuevoTag: 20000, reposicion: 15000, portaTag: 3000 })
    if (ruta === '/cobro/propuesta') {
      return json(200, { titularId: 'maria', nombre: 'María Ejemplo', avisos: [], renglones: [{ tagId: 'tm1', numero: '10000001', estadoActual: 'OK', suspensionActual: null, esquema: 'mensual', desdeMes: '2027-01', meses: 1, vigenteHastaSugerida: null, anualidad: null, reanuda: null }] })
    }
    if (ruta === '/titulares/maria') return json(200, { id: 'maria', nombre: 'María Ejemplo', tipo: 'proveedor', nota: null, vehiculos: [], tags: [], datosFiscales: api.fiscales })
    if (ruta === '/tags/disponibilidad') {
      const numero = url.searchParams.get('numero')!
      api.revisados.push(numero)
      const enUso = api.vendido && numero === NUEVO
      return json(200, { numero, disponible: !enUso, estado: enUso ? 'EN_USO' : 'LIBRE', persona: null, motivoBloqueo: null, mensaje: enUso ? YA : null })
    }
    if (ruta === '/cobro/vista-previa') return api.vendido && lleva(cuerpo!) ? json(409, { codigo: 'TAG_DUPLICADO', mensaje: YA, detalles: { numero: NUEVO } }) : json(200, vistaDe(cuerpo!))
    if (ruta === '/tickets') {
      api.tickets.push({ cuerpo: cuerpo!, llave: entrada.headers.get('Idempotency-Key') })
      if (api.recibe === 'rechaza') return json(409, { codigo: 'TAG_NO_DISPONIBLE', mensaje: `El TAG ${NUEVO} está bloqueado (robado). Usa otro.`, detalles: { numero: NUEVO } })
      api.vendido = true
      if (api.recibe === 'espera') await new Promise<void>((ok) => { api.soltar = ok })
      if (api.recibe === 'pierde') throw new TypeError('red caída')
      return json(201, { ...vistaDe(cuerpo!), id: 't1', tagsCreados: [] })
    }
    if (ruta === '/tags/libres') return json(200, { items: [], total: 0, limite: 20 })
    return json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})
afterEach(() => { cleanup(); sessionStorage.clear(); focusManager.setFocused(undefined); onlineManager.setOnline(true); Object.assign(api, inicial()) })

function montar(state: object | null = null, ruta = '/titular/maria/cobrar') {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } })}>
      <ThemeProvider theme={tema}><AvisosProvider><DatosSinGuardarProvider>
        <RouterProvider router={createMemoryRouter(createRoutesFromElements(<><Route path="/titular/:id/cobrar" element={<Cobro />} /><Route path="/alta/cobrar" element={<Cobro />} /><Route path="/ticket/:id" element={<p>Ticket guardado</p>} /></>), { initialEntries: [{ pathname: ruta, state: estadoDelCobro(state) }] })} />
      </DatosSinGuardarProvider></AvisosProvider></ThemeProvider>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}
const listo = () => waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: /^Confirmar/ }).disabled).toBe(false))
const confirmar = async (u: UserEvent) => { await listo(); await u.click(screen.getByRole('button', { name: /^Confirmar/ })) }
/** Lo que hace el navegador al volver a la pestaña y a la red; con tiempo para que llegue lo que se haya pedido. */
async function volver() {
  await act(async () => {
    focusManager.setFocused(false); focusManager.setFocused(true)
    onlineManager.setOnline(false); onlineManager.setOnline(true)
    await new Promise((r) => setTimeout(r, 250))
  })
}
const nadaPideOtro = () => {
  expect(document.body.textContent).not.toMatch(/ya existe|Usa otro/)
  expect(screen.queryByText('Libre')).toBeNull()
}
/** Reintentar manda lo mismo con la misma llave: se abre el ticket que ya se había hecho. */
async function reintentar(u: UserEvent) {
  api.recibe = 'bien'
  const boton = screen.getAllByRole<HTMLButtonElement>('button', { name: /^Reintentar/ })[0]!
  await waitFor(() => expect(boton.disabled).toBe(false))
  await u.click(boton)
  await screen.findByText('Ticket guardado')
  expect(api.tickets).toHaveLength(2)
  expect(api.tickets[1]).toEqual(api.tickets[0])
}
const agregar = async (u: UserEvent) => {
  await u.click(await screen.findByRole('button', { name: 'Agregar TAG nuevo' }))
  await u.type(screen.getByRole('combobox', { name: /^Número del TAG nuevo/ }), NUEVO)
}

describe('respuesta perdida de un ticket que entrega un TAG', () => {
  it('TAG nuevo: al volver a la pestaña y a la red sigue «Reintentar», sin pedir otro TAG', async () => {
    const u = montar()
    await agregar(u)
    await confirmar(u)
    await screen.findByRole('button', { name: /^Reintentar/ })
    const antes = api.revisados.length
    await volver()
    nadaPideOtro()
    expect(api.revisados).toHaveLength(antes)
    // Ni se desmontó: lo capturado sigue ahí.
    expect(screen.getByRole<HTMLInputElement>('combobox', { name: /^Número del TAG nuevo/ }).value).toBe(NUEVO)
    await reintentar(u)
  })

  it('reposición: igual', async () => {
    const u = montar({ reponer: 'tm1' })
    await u.type(await screen.findByRole('combobox', { name: /Número del TAG nuevo que repone/ }), NUEVO)
    await confirmar(u)
    await screen.findByRole('button', { name: /^Reintentar/ })
    await volver()
    nadaPideOtro()
    await reintentar(u)
  })

  it.each([
    ['alta', '/alta/cobrar', { alta: { nombre: 'Rosa Ficticia', titular: { tipo: 'proveedor', nombre: 'Rosa Ficticia' }, tags: [{ numero: NUEVO }] } }],
    ['Agregar TAG', '/titular/maria/cobrar', { alta: { nombre: 'María Ejemplo', titularId: 'maria', tags: [{ numero: NUEVO }] } }],
  ])('%s: igual', async (_, ruta, state) => {
    const u = montar(state, ruta)
    await screen.findByRole('region', { name: 'Vista previa del cobro' })
    await confirmar(u)
    await screen.findByRole('button', { name: /^Reintentar/ })
    await volver()
    nadaPideOtro()
    await reintentar(u)
  })

  it('alta: «Atrás» no sale mientras se envía ni mientras no se sabe si se guardó (otro Confirmar llevaría otra llave)', async () => {
    api.recibe = 'espera'
    const borrador = { tipo: 'proveedor', d: { nombre: 'Rosa Ficticia' }, unidad: null, vehiculos: [], tags: [{ numero: NUEVO, vehiculo: '' }] }
    const u = montar({ alta: { nombre: 'Rosa Ficticia', titular: { tipo: 'proveedor', nombre: 'Rosa Ficticia' }, tags: [{ numero: NUEVO }], borrador } }, '/alta/cobrar')
    expect(await screen.findByRole('button', { name: 'Atrás' })).toBeTruthy()
    await confirmar(u)
    expect(screen.queryByRole('button', { name: 'Atrás' })).toBeNull()
    act(() => api.soltar())
    await screen.findByText('Ticket guardado')
  })

  it('alta: con la respuesta perdida no hay «Atrás», solo Reintentar con la misma llave', async () => {
    const borrador = { tipo: 'proveedor', d: { nombre: 'Rosa Ficticia' }, unidad: null, vehiculos: [], tags: [{ numero: NUEVO, vehiculo: '' }] }
    const u = montar({ alta: { nombre: 'Rosa Ficticia', titular: { tipo: 'proveedor', nombre: 'Rosa Ficticia' }, tags: [{ numero: NUEVO }], borrador } }, '/alta/cobrar')
    await screen.findByRole('button', { name: 'Atrás' })
    await confirmar(u)
    await screen.findByRole('button', { name: /^Reintentar/ })
    expect(screen.queryByRole('button', { name: 'Atrás' })).toBeNull()
    await reintentar(u)
  })

  it('mientras se envía tampoco se revisa, ni cuenta lo que ya venía en camino', async () => {
    api.recibe = 'espera'
    const u = montar()
    await agregar(u)
    await confirmar(u)
    await volver()
    nadaPideOtro()
    act(() => api.soltar())
    await screen.findByText('Ticket guardado')
    expect(api.tickets).toHaveLength(1)
  })

  it('en duda no se cambia nada ni se cobra con otra llave: ni los campos, ni Enter, ni los atajos', async () => {
    const u = montar()
    await agregar(u)
    await listo()
    expect(screen.getByRole('button', { name: 'Un porta tag más' }).closest('[inert]')).toBeNull()
    await confirmar(u)
    await screen.findByRole('button', { name: /^Reintentar/ })
    for (const x of [screen.getByRole('button', { name: 'Un porta tag más' }), screen.getByRole('combobox', { name: /^Número del TAG nuevo/ })]) expect(x.closest('[inert]')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Confirmar/ })).toBeNull()
    // Un navegador sin `inert` dejaría cambiar el formulario: aun así, lo que se manda es lo mismo.
    await u.click(screen.getByRole('button', { name: 'Un porta tag más' }))
    await volver()
    nadaPideOtro()
    expect(screen.getByText(/^No sabemos si el ticket se guardó/)).toBeTruthy()
    api.recibe = 'bien'
    act(() => { (document.activeElement as HTMLElement).blur(); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })) })
    await screen.findByText('Ticket guardado')
    expect(api.tickets).toHaveLength(2)
    expect(api.tickets[1]).toEqual(api.tickets[0])
  })

  it('si entretanto la API empieza a facturar, la pregunta no aparece a medio cobro ni apaga «Reintentar»', async () => {
    const u = montar()
    await agregar(u)
    await confirmar(u)
    await screen.findByRole('button', { name: /^Reintentar/ })
    api.catalogo = { regimenes: [{ clave: '612', nombre: 'Prueba', fisica: true, moral: false }], usos: [{ clave: 'G03', nombre: 'Prueba', regimenes: ['612'] }] }
    api.fiscales = [{ id: 'df1', rfc: 'EEMA800101AB1', razonSocial: 'MARIA EJEMPLO', regimenFiscal: '612', codigoPostal: '64000', usoCfdi: 'G03', correo: 'facturas@ejemplo.test' }]
    await volver()
    expect(screen.queryByRole('group', { name: '¿Requiere factura?' })).toBeNull()
    await reintentar(u)
  })

  it('si otra caja le agrega sus datos de facturación, tampoco', async () => {
    api.catalogo = { regimenes: [{ clave: '612', nombre: 'Prueba', fisica: true, moral: false }], usos: [{ clave: 'G03', nombre: 'Prueba', regimenes: ['612'] }] }
    const u = montar()
    await agregar(u)
    await confirmar(u)
    await screen.findByRole('button', { name: /^Reintentar/ })
    api.fiscales = [{ id: 'df1', rfc: 'EEMA800101AB1', razonSocial: 'MARIA EJEMPLO', regimenFiscal: '612', codigoPostal: '64000', usoCfdi: 'G03', correo: 'facturas@ejemplo.test' }]
    await volver()
    await reintentar(u)
  })

  it('si la API contesta que no se guardó, se desbloquea y lo corregido lleva otra llave', async () => {
    const u = montar()
    await agregar(u)
    await confirmar(u)
    await screen.findByRole('button', { name: /^Reintentar/ })
    api.vendido = false
    api.recibe = 'rechaza'
    await u.click(screen.getByRole('button', { name: /^Reintentar/ }))
    await screen.findByText(/está bloqueado \(robado\)/)
    const campo = screen.getByRole('combobox', { name: /^Número del TAG nuevo/ })
    expect(campo.closest('[inert]')).toBeNull()
    await u.clear(campo)
    await u.type(campo, '10000888')
    expect(await screen.findByText('Libre')).toBeTruthy()
    api.recibe = 'bien'
    await confirmar(u)
    await screen.findByText('Ticket guardado')
    expect(api.tickets).toHaveLength(3)
    expect(api.tickets[1]).toEqual(api.tickets[0])
    expect(api.tickets[2]!.llave).not.toBe(api.tickets[0]!.llave)
    expect(api.tickets[2]!.cuerpo.alta!.tags[0]!.numero).toBe('10000888')
  })

  it('si la API contesta que ese TAG no se vende, se dice y se vuelve a revisar', async () => {
    api.recibe = 'rechaza'
    const u = montar()
    await agregar(u)
    await listo()
    const antes = api.revisados.length
    await confirmar(u)
    expect((await screen.findByText(/está bloqueado \(robado\)/)).closest('[role=alert]')).toBeTruthy()
    await waitFor(() => expect(api.revisados.length).toBeGreaterThan(antes))
    expect(screen.queryByRole('button', { name: /^Reintentar/ })).toBeNull()
  })
})
