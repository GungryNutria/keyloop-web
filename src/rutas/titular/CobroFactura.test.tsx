// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { createMemoryRouter, createRoutesFromElements, Route, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { components } from '../../api/tipos'
import { AvisosProvider } from '../../componentes/Avisos'
import { DatosSinGuardarProvider } from '../../componentes/DatosSinGuardar'
import { claveDeAlta, guardarAltaEnCurso, leerAltaGuardada } from '../../lib/altaEnCurso'
import type { SesionVista } from '../../sesion/sesion'
import { tema } from '../../tema/tema'
import { Cobro } from './Cobro'
import { estadoDelCobro } from './porCobrar.pruebas'

// Spec 044 (F5, frames 12 a 14): «¿Requiere factura?» al cobrar. El IVA y el total los pone la API simulada, como la real. Datos inventados.
type Cuerpo = components['schemas']['CrearTicketDto']
const DATOS = { rfc: 'EEMA800101AB1', razonSocial: 'MARIA EJEMPLO DEMO', regimenFiscal: '612', codigoPostal: '64000', usoCfdi: 'G03', correo: 'facturas@ejemplo.test' }
const inicial = () => ({
  tipo: 'residente', rol: 'cajero', ivaBp: 1600, conCatalogo: true, falloCatalogo: false, fiscales: null as object | null, anulado: null as object | null, saldo: 0,
  vistas: [] as Cuerpo[], tickets: [] as Cuerpo[], guardados: [] as unknown[],
})
const api = inicial()
const vistaDe = (b: Cuerpo) => {
  const base = b.renglones.reduce((t, r) => t + (r.meses ?? 1) * 9000, 0) + (b.extras?.portaTag ?? 0) * 3000 + (b.extras?.nuevoTag ?? 0) * 20000
  const iva = b.requiereFactura ? Math.round((base * api.ivaBp) / 10000) : 0
  const total = base + iva
  const saldo = b.sustituyeTicketId ? api.saldo : 0
  return {
    renglones: [], tags: [], subtotalCentavos: base, ajusteCentavos: 0, descuentoCentavos: 0, extrasCentavos: 0, totalSinIvaCentavos: base, ivaBp: b.requiereFactura ? api.ivaBp : 0, ivaCentavos: iva, totalCentavos: total, portaTagGratis: false,
    ...(saldo ? { saldoAFavorCentavos: saldo, porCobrarCentavos: Math.max(0, total - saldo), porDevolverCentavos: Math.max(0, saldo - total) } : {}),
  }
}
vi.mock('../shell/Shell', () => ({ useAtajo: () => undefined }))
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
  const falsa = async (entrada: Request) => {
    const url = new URL(entrada.url)
    const ruta = url.pathname.replace('/api/v1', '')
    const cuerpo = entrada.method === 'GET' ? null : ((await entrada.clone().json()) as Cuerpo)
    if (ruta === '/configuracion') return json(200, { modalidadCobro: 'por_tag', periodoEnCurso: '2026-12', hoy: '2026-12-27', portaTagGratis: false, metodosPago: { activos: ['efectivo', 'tarjeta'], porOmision: 'efectivo' } })
    if (ruta === '/tarifas/vigente') return json(200, { id: 'tf', mensualResidente: 9000, mensualPersonalEspecial: 5000, nuevoTag: 20000, reposicion: 15000, portaTag: 3000 })
    if (ruta === '/catalogos/fiscales' && api.falloCatalogo) return json(500, { codigo: 'ERROR_INTERNO', mensaje: 'x' })
    if (ruta === '/catalogos/fiscales' && api.conCatalogo) {
      return json(200, { regimenes: [{ clave: '612', nombre: 'Actividades empresariales', fisica: true, moral: false }], usos: [{ clave: 'G03', nombre: 'Gastos en general', regimenes: ['612'] }] })
    }
    if (ruta === '/cobro/propuesta') {
      return json(200, { titularId: 'maria', nombre: 'María Ejemplo', avisos: [], renglones: [{ tagId: 'tm1', numero: '10000001', estadoActual: 'OK', suspensionActual: null, esquema: 'mensual', desdeMes: '2026-12', meses: 1, vigenteHastaSugerida: null, anualidad: null, reanuda: null }] })
    }
    if (ruta === '/titulares/maria/datos-fiscales') { api.guardados.push(cuerpo); api.fiscales = { id: 'df1', ...cuerpo }; return json(200, {}) }
    if (ruta === '/titulares/maria') return json(200, { id: 'maria', nombre: 'María Ejemplo', tipo: api.tipo, nota: null, vehiculos: [], tags: [{ id: 'tm1', numero: '10000001', estadoAdmin: 'activo', estadoCobranza: 'OK', pagadoHasta: '2026-11', sinCobro: false, vehiculo: null }], datosFiscales: api.fiscales ? [api.fiscales] : [] })
    if (ruta === '/tickets/t120' && api.anulado) return json(200, api.anulado)
    if (ruta === '/tags/disponibilidad') return json(200, { numero: url.searchParams.get('numero'), disponible: true, estado: 'LIBRE', persona: null, motivoBloqueo: null, mensaje: null })
    if (ruta === '/cobro/vista-previa') {
      api.vistas.push(cuerpo!)
      return cuerpo!.requiereFactura && api.ivaBp === 0 ? json(422, { codigo: 'IVA_SIN_CONFIGURAR', mensaje: 'Falta configurar el IVA. Avisa al administrador.' }) : json(200, vistaDe(cuerpo!))
    }
    if (ruta === '/tickets') { api.tickets.push(cuerpo!); return json(201, { ...vistaDe(cuerpo!), id: 't1', tagsCreados: [] }) }
    return json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})
afterEach(() => { cleanup(); sessionStorage.clear(); Object.assign(api, inicial()) })

function montar(state: object | null = null, ruta = '/titular/maria/cobrar') {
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
const queda = async (nombre: string) => {
  await screen.findByRole('region', { name: 'Vista previa del cobro' })
  await waitFor(() => expect(within(talon()).getByRole('status').getAttribute('aria-label')).toBe(nombre))
  await waitFor(() => expect(talon().querySelector('[aria-busy]')!.getAttribute('aria-busy')).toBe('false'))
}
const pregunta = () => screen.getByRole('group', { name: '¿Requiere factura?' })
const opcion = (n: 'Sí' | 'No') => within(pregunta()).getByRole('button', { name: n })
const marcada = () => within(pregunta()).getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent)
const boton = (nombre: RegExp | string) => screen.getByRole<HTMLButtonElement>('button', { name: nombre })
const efectivo = (u: UserEvent) => u.click(boton('Efectivo'))
const confirmar = async (u: UserEvent) => {
  await waitFor(() => expect(boton(/^Confirmar/).disabled).toBe(false))
  await u.click(boton(/^Confirmar/))
  await screen.findByText('Ticket guardado')
}
async function escribirDatos(u: UserEvent) {
  await u.click(boton('Agregar datos'))
  const d = within(await screen.findByRole('dialog', { name: 'Datos de facturación' }))
  await u.click(d.getByRole('button', { name: /Escribir los datos/ }))
  for (const [campo, valor] of [['RFC', DATOS.rfc], ['Código postal', DATOS.codigoPostal], ['Nombre o razón social', DATOS.razonSocial], ['Correo para la factura', DATOS.correo]] as const) await u.type(d.getByRole('textbox', { name: campo }), valor)
  for (const [lista, valor] of [['Régimen fiscal', /^612/], ['Uso de CFDI', /^G03/]] as const) {
    await u.click(d.getByRole('combobox', { name: lista }))
    await u.click(await screen.findByRole('option', { name: valor }))
  }
  await u.click(d.getByRole('button', { name: 'Guardar datos' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}

describe('con datos de facturación guardados', () => {
  it('abre sin marcar y es obligatorio elegir; con Sí se ve el IVA de la API y el ticket la pide', async () => {
    api.fiscales = { id: 'df1', ...DATOS }
    const u = montar()
    await queda('Total $90.00')
    expect(marcada()).toEqual([])
    expect(screen.getByText('Falta elegir.')).toBeTruthy()
    await efectivo(u)
    expect(within(talon()).getByText('Elige si requiere factura para confirmar')).toBeTruthy()
    expect(boton(/^Confirmar/).disabled).toBe(true)
    expect(api.vistas.some((v) => v.requiereFactura)).toBe(false)
    await u.click(opcion('Sí'))
    await queda('Total $104.40')
    expect(talon().textContent).toContain('Subtotal$90.00')
    expect(talon().textContent).toContain('IVA 16 %$14.40')
    expect(within(talon()).getByText('Efectivo · con factura')).toBeTruthy()
    expect(screen.getByText('EEMA800101AB1')).toBeTruthy()
    expect(screen.getByText('Correo: facturas@ejemplo.test')).toBeTruthy()
    // La respuesta se conserva al cambiar los meses.
    await u.click(boton(/^Un mes más/))
    await queda('Total $208.80')
    expect(marcada()).toEqual(['Sí'])
    await confirmar(u)
    expect(api.tickets).toMatchObject([{ requiereFactura: true, totalEsperadoCentavos: 20880 }])
  })

  it('con No se cobra sin IVA y sin pedirla', async () => {
    api.fiscales = { id: 'df1', ...DATOS }
    const u = montar()
    await queda('Total $90.00')
    await u.click(opcion('No'))
    await efectivo(u)
    expect(within(talon()).getByText('Efectivo · sin factura')).toBeTruthy()
    await confirmar(u)
    expect(api.tickets).toHaveLength(1)
    expect(api.tickets[0]).not.toHaveProperty('requiereFactura')
  })

  it('Confirmar justo después de cambiar la respuesta no cobra lo de antes', async () => {
    api.fiscales = { id: 'df1', ...DATOS }
    const u = montar()
    await queda('Total $90.00')
    await u.click(opcion('Sí'))
    await efectivo(u)
    await queda('Total $104.40')
    fireEvent.click(opcion('No'))
    fireEvent.click(boton(/^Confirmar/))
    fireEvent.click(opcion('Sí'))
    fireEvent.click(opcion('No'))
    fireEvent.click(boton(/^Confirmar/))
    expect(api.tickets).toEqual([])
    await queda('Total $90.00')
    await confirmar(u)
    expect(api.tickets).toHaveLength(1)
    expect(api.tickets[0]).toMatchObject({ totalEsperadoCentavos: 9000 })
    expect(api.tickets[0]).not.toHaveProperty('requiereFactura')
  })

  it('«Ver datos» los enseña; un cajero no los edita', async () => {
    api.fiscales = { id: 'df1', ...DATOS }
    const u = montar()
    await queda('Total $90.00')
    await u.click(opcion('Sí'))
    await u.click(boton('Ver datos'))
    const d = within(await screen.findByRole('dialog', { name: 'Datos de facturación' }))
    expect(d.getByText('612 · Actividades empresariales')).toBeTruthy()
    expect(d.queryByRole('button', { name: 'Editar' })).toBeNull()
  })
})

describe('sin datos guardados', () => {
  it('abre en No, sin un clic de más', async () => {
    const u = montar()
    await queda('Total $90.00')
    expect(marcada()).toEqual(['No'])
    await efectivo(u)
    await confirmar(u)
    expect(api.tickets[0]).not.toHaveProperty('requiereFactura')
  })

  it('con Sí faltan los datos: se agregan ahí mismo, sin perder lo capturado', async () => {
    const u = montar()
    await queda('Total $90.00')
    await u.click(boton('Un porta tag más'))
    await efectivo(u)
    await u.click(opcion('Sí'))
    expect(screen.getByText('Faltan los datos de facturación')).toBeTruthy()
    await queda('Total $120.00')
    expect(within(talon()).getByText('Agrega los datos de facturación para confirmar')).toBeTruthy()
    expect(boton(/^Confirmar/).disabled).toBe(true)
    await escribirDatos(u)
    await queda('Total $139.20')
    expect(api.guardados).toEqual([{ ...DATOS, visto: { rfc: null, razonSocial: null, regimenFiscal: null, codigoPostal: null, usoCfdi: null, correo: null } }])
    await confirmar(u)
    expect(api.tickets).toMatchObject([{ requiereFactura: true, extras: { portaTag: 1 }, metodo: 'efectivo', totalEsperadoCentavos: 13920 }])
  }, 15_000)

  it('guardados a medias (de antes): los completa un supervisor, no el cajero', async () => {
    api.fiscales = { id: 'df1', ...DATOS, correo: null }
    const u = montar()
    await queda('Total $90.00')
    expect(marcada()).toEqual(['No'])
    await u.click(opcion('Sí'))
    expect(screen.getByText('Los completa un supervisor o un administrador, en su ficha.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /datos/ })).toBeNull()
    cleanup()
    api.rol = 'supervisor'
    const u2 = montar()
    await queda('Total $90.00')
    await u2.click(opcion('Sí'))
    await u2.click(boton('Completar datos'))
    expect((await screen.findByRole<HTMLInputElement>('textbox', { name: 'RFC' })).value).toBe(DATOS.rfc)
  })

  it('sin IVA configurado lo dice, y se puede cobrar sin factura', async () => {
    Object.assign(api, { ivaBp: 0, fiscales: { id: 'df1', ...DATOS } })
    const u = montar()
    await queda('Total $90.00')
    await u.click(opcion('Sí'))
    await efectivo(u)
    expect(await within(talon()).findByText('Falta configurar el IVA. Avisa al administrador.')).toBeTruthy()
    expect(boton(/^Confirmar/).disabled).toBe(true)
    await u.click(opcion('No'))
    await confirmar(u)
    expect(api.tickets).toMatchObject([{ totalEsperadoCentavos: 9000 }])
  })
})

describe('a quién se le pregunta', () => {
  it.each(['escolar', 'personal_especial'])('a un %s no', async (tipo) => {
    api.tipo = tipo
    montar()
    await screen.findByRole('region', { name: 'Vista previa del cobro' })
    expect(screen.queryByRole('group', { name: '¿Requiere factura?' })).toBeNull()
  })
  it('no se pudo saber y tiene datos: Confirmar espera a que lo decida la cajera', async () => {
    Object.assign(api, { falloCatalogo: true, fiscales: { id: 'df1', ...DATOS } })
    const u = montar()
    await queda('Total $90.00')
    expect(screen.queryByRole('group', { name: '¿Requiere factura?' })).toBeNull()
    expect(screen.getByRole('alert').textContent).toBe('No se pudo preguntar por la facturaReintenta, o cobra sin factura.')
    await efectivo(u)
    expect(within(talon()).getByText('Reintenta o elige cobrar sin factura para confirmar')).toBeTruthy()
    expect(boton(/^Confirmar/).disabled).toBe(true)
    expect(document.body.textContent).not.toContain('· sin factura')
    // Reintentar y que vuelva a fallar no decide nada.
    await u.click(boton('Reintentar'))
    await waitFor(() => expect(boton('Reintentar').getAttribute('aria-busy') ?? 'false').toBe('false'))
    expect(boton(/^Confirmar/).disabled).toBe(true)
    await u.click(boton('Cobrar sin factura'))
    expect(within(talon()).getByText('Efectivo · sin factura')).toBeTruthy()
    await confirmar(u)
    expect(api.tickets).toHaveLength(1)
    expect(api.tickets[0]).not.toHaveProperty('requiereFactura')
  })
  it('sin decidirlo, Enter lleva al grupo y no a «Cobrar sin factura»: otro Enter no decide', async () => {
    Object.assign(api, { falloCatalogo: true, fiscales: { id: 'df1', ...DATOS } })
    const u = montar()
    await queda('Total $90.00')
    await efectivo(u)
    act(() => (document.activeElement as HTMLElement).blur())
    await u.keyboard('{Enter}')
    expect(document.activeElement).toBe(screen.getByRole('group', { name: 'Factura' }))
    await u.keyboard('{Enter}')
    expect(boton('Cobrar sin factura').getAttribute('aria-pressed')).toBe('false')
    expect(api.tickets).toEqual([])
  })
  it('reintentar con éxito trae la pregunta, aunque ya se hubiera elegido cobrar sin factura', async () => {
    Object.assign(api, { falloCatalogo: true, fiscales: { id: 'df1', ...DATOS } })
    const u = montar()
    await queda('Total $90.00')
    await u.click(boton('Cobrar sin factura'))
    api.falloCatalogo = false
    await u.click(boton('Reintentar'))
    await screen.findByRole('group', { name: '¿Requiere factura?' })
    expect(marcada()).toEqual([])
    await efectivo(u)
    expect(boton(/^Confirmar/).disabled).toBe(true)
  })
  it('no se pudo saber y no tiene datos: se dice, y se cobra sin un clic de más', async () => {
    api.falloCatalogo = true
    const u = montar()
    await queda('Total $90.00')
    expect(screen.getByRole('alert').textContent).toBe('No se pudo preguntar por la facturaPuedes cobrar sin factura, o reintentar.')
    expect(screen.queryByRole('button', { name: 'Cobrar sin factura' })).toBeNull()
    await efectivo(u)
    await confirmar(u)
    expect(api.tickets).toHaveLength(1)
  })
  it('si la API todavía no factura, no se pregunta y el cobro es el de siempre', async () => {
    Object.assign(api, { conCatalogo: false, fiscales: { id: 'df1', rfc: DATOS.rfc, razonSocial: DATOS.razonSocial } })
    const u = montar()
    await queda('Total $90.00')
    expect(screen.queryByRole('group', { name: '¿Requiere factura?' })).toBeNull()
    await efectivo(u)
    await confirmar(u)
  })
})

describe('en el alta', () => {
  const alta = (datosFiscales?: object) => ({ alta: { nombre: 'Rosa Ficticia', titular: { tipo: 'proveedor', nombre: 'Rosa Ficticia', celular: '5555550102', ...(datosFiscales ? { datosFiscales } : {}) }, tags: [{ numero: '10000201' }] } })
  it('con datos hay que elegir', async () => {
    const u = montar(alta(DATOS), '/alta/cobrar')
    await queda('Total $290.00')
    expect(marcada()).toEqual([])
    await u.click(opcion('Sí'))
    await queda('Total $336.40')
  })
  // Recargar el cobro: el estado de la ruta trae lo de antes de cobrar; lo capturado aquí está en lo guardado (`altaEnCurso`).
  const borrador = (nombre: string) => ({ tipo: 'proveedor', d: { nombre }, unidad: null, vehiculos: [], tags: [{ numero: '10000201', vehiculo: '' }] })
  const conBorrador = () => ({ alta: { ...alta().alta, borrador: borrador('Rosa Ficticia') } })
  const clave = claveDeAlta('u', 'p1')
  it('al recargar, los capturados en el cobro salen de lo guardado si es la misma alta', async () => {
    guardarAltaEnCurso(clave, 'k1', { ...borrador('Rosa Ficticia'), fiscales: DATOS })
    const u = montar(conBorrador(), '/alta/cobrar')
    await queda('Total $290.00')
    expect(marcada()).toEqual([])
    await u.click(opcion('Sí'))
    expect(await screen.findByText(DATOS.rfc)).toBeTruthy()
  })
  it('si lo guardado es de otra alta, salen los de la ruta y no se le escribe encima', async () => {
    guardarAltaEnCurso(clave, 'k1', { ...borrador('Otra Persona'), fiscales: DATOS })
    const u = montar(conBorrador(), '/alta/cobrar')
    await queda('Total $290.00')
    expect(marcada()).toEqual(['No'])
    await u.click(opcion('Sí'))
    expect(screen.queryByText(DATOS.rfc)).toBeNull()
    expect(leerAltaGuardada<{ fiscales: unknown }>(clave)?.fiscales).toEqual(DATOS)
  })
  it('los que se agregan al cobrar viajan con el alta', async () => {
    const u = montar(alta(), '/alta/cobrar')
    await queda('Total $290.00')
    await efectivo(u)
    await u.click(opcion('Sí'))
    await escribirDatos(u)
    await queda('Total $336.40')
    await confirmar(u)
    expect(api.guardados).toEqual([])
    expect(api.tickets).toMatchObject([{ requiereFactura: true, alta: { titular: { nombre: 'Rosa Ficticia', datosFiscales: DATOS } }, totalEsperadoCentavos: 33640 }])
  }, 15_000)
})

it('pidió la factura después: con el saldo del anulado solo se cobra el IVA', async () => {
  Object.assign(api, {
    fiscales: { id: 'df1', ...DATOS }, saldo: 9000,
    anulado: {
      id: 't120', folio: 120, estado: 'anulado', metodo: 'efectivo', totalCentavos: 9000, sustituidoPor: null, saldoSinDevolver: { centavos: 9000, venceEn: '2026-12-29T16:52:00.000Z', estado: 'disponible' }, plazoCobrarDeNuevo: { hasta: '2026-12-29T16:52:00.000Z', vencido: false }, tagsReutilizables: [],
      tags: [{ tagId: 'tm1', numero: '10000001' }], renglones: [{ tipo: 'mensual', tagId: 'tm1', numero: '10000001', cantidad: 1, mesesCubiertos: 1, importeCentavos: 9000 }],
    },
  })
  const u = montar({ sustituye: 't120' })
  await queda('A cobrar $0.00')
  // Aunque no haya nada que cobrar, hay que contestar.
  expect(boton(/^Confirmar/).disabled).toBe(true)
  await u.click(opcion('Sí'))
  await queda('A cobrar $14.40')
  await efectivo(u)
  await confirmar(u)
  expect(api.tickets).toMatchObject([{ sustituyeTicketId: 't120', requiereFactura: true, totalEsperadoCentavos: 10440 }])
})
