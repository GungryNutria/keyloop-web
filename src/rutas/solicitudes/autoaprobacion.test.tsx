// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AvisosProvider } from '../../componentes/Avisos'
import type { SesionVista } from '../../sesion/sesion'
import { tema } from '../../tema/tema'
import { ListaDeGastos } from '../corte/ListaDeGastos'
import { Confirmacion } from '../titular/Confirmacion'
import { DialogoSuspender } from '../titular/DialogoSuspender'
import { Solicitudes } from './Solicitudes'

// Spec 035 (AC-10 a AC-14, AC-18 y AC-19): lo que pide un administrador queda hecho en la misma llamada. La API es simulada: cada ruta
// responde con lo que diga `api.rutas`; una función que rechaza es la red caída. Datos ficticios.

type Respuesta = { estado?: number; cuerpo: unknown }
type Manejador = (cuerpo: unknown, url: URL) => Respuesta | Promise<Respuesta>
const api = vi.hoisted(() => ({ rutas: {} as Record<string, Manejador>, llamadas: [] as { ruta: string; cuerpo: unknown }[] }))

vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  const falsa = async (entrada: Request) => {
    const url = new URL(entrada.url)
    const ruta = `${entrada.method} ${url.pathname.replace('/api/v1', '')}`
    const texto = entrada.method === 'POST' ? await entrada.text() : ''
    const cuerpo: unknown = texto ? JSON.parse(texto) : null
    api.llamadas.push({ ruta: `${ruta}${url.search}`, cuerpo })
    const r = api.rutas[ruta]
    const { estado = 200, cuerpo: respuesta } = r ? await r(cuerpo, url) : { estado: 404, cuerpo: { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' } }
    return new Response(JSON.stringify(respuesta), { status: estado, headers: { 'Content-Type': 'application/json' } })
  }
  return { ...m, api: m.crearCliente('http://localhost', falsa as typeof fetch) }
})
vi.mock('../../lib/impresion', () => ({ imprimirTicket: () => Promise.resolve() }))
vi.mock('../shell/Shell', () => ({ useAtajo: () => undefined }))

const YO = { id: 'u4', nombre: 'Elena Prueba' }
const OTRO = { id: 'u3', nombre: 'Luis Prueba' }
const sesion = (rol: string) => ({ usuario: { ...YO, rol }, empresa: { id: 'e1', nombre: 'Demo' }, privadas: [], privadaActiva: { id: 'p1', nombre: 'Demo Norte' }, requiereElegirPrivada: false }) as unknown as SesionVista
const caida = () => Promise.reject(new TypeError('red caída'))
const no = (estado: number, codigo: string, mensaje: string) => () => ({ estado, cuerpo: { codigo, mensaje } })
const mandadas = (ruta: string) => api.llamadas.filter((x) => x.ruta === ruta)

function Url() {
  return <output data-testid="url">{useLocation().search}</output>
}
function montar(elemento: ReactNode, { rol = 'administrador', entrada = '/', ruta = '*' }: { rol?: string; entrada?: string | { pathname: string; state: unknown }; ruta?: string } = {}) {
  const clientes = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  clientes.setQueryData(['sesion'], sesion(rol))
  render(
    <QueryClientProvider client={clientes}>
      <ThemeProvider theme={tema}>
        <AvisosProvider>
          <MemoryRouter initialEntries={[entrada]}><Routes><Route path={ruta} element={<>{elemento}<Url /></>} /></Routes></MemoryRouter>
        </AvisosProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  // Un escritorio de 1366: en jsdom no hay `matchMedia`.
  vi.stubGlobal('matchMedia', (q: string) => {
    const max = /max-width:\s*([\d.]+)px/.exec(q)
    const min = /min-width:\s*([\d.]+)px/.exec(q)
    return { matches: (!!max || !!min) && (!max || 1366 <= Number(max[1])) && (!min || 1366 >= Number(min[1])), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }
  })
  api.rutas = {
    'GET /configuracion': () => ({ cuerpo: { zonaHoraria: 'America/Monterrey', periodoEnCurso: '2026-12', hoy: '2026-12-23' } }),
    'GET /solicitudes': () => ({ cuerpo: { items: [], pendientes: 0 } }),
  }
  api.llamadas = []
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// ---------- Ticket ----------

const TICKET = {
  id: 't1', folio: 1357, estado: 'vigente', fecha: '2026-12-24T00:10:00.000Z', titular: { id: 'maria', nombre: 'María Ejemplo' }, cajero: YO, autor: 'usuario', metodo: 'efectivo',
  renglones: [{ tipo: 'mensual', descripcion: 'Mensualidad', tagId: 'g1', numero: '00051290', cantidad: 1, cantidadRegalo: 0, desde: '2026-12', hasta: '2026-12', meses: 1, importeCentavos: 35000, precioUnitarioCentavos: 35000 }],
  tags: [{ tagId: 'g1', numero: '00051290', pagadoHastaAnterior: '2026-11', pagadoHastaNuevo: '2026-12', estadoNuevo: 'OK', suspensionNueva: null }],
  subtotalCentavos: 35000, ajusteCentavos: 0, descuentoCentavos: 5000, extrasCentavos: 0, totalSinIvaCentavos: 30000, ivaBp: 0, ivaCentavos: 0, totalCentavos: 30000,
  anuladoEn: null, anuladoMotivo: null, anuladoPor: null, anuladoAutorizoPor: null, descuento: null,
}
const ANULADO = { ...TICKET, estado: 'anulado', anuladoEn: '2026-12-24T00:25:00.000Z', anuladoMotivo: 'Titular equivocado', anuladoPor: YO, anuladoAutorizoPor: YO }
const ANULAR = 'POST /tickets/t1/solicitar-anulacion'

describe('anular un ticket', () => {
  beforeEach(() => {
    api.rutas['GET /tickets/t1'] = () => ({ cuerpo: TICKET })
    api.rutas['GET /tickets/t1/regresos'] = () => ({
      cuerpo: {
        regresos: [
          { tagId: 'g1', numero: '00051290', efecto: 'regresa_pagado', pagadoHasta: '2026-11', estadoAdminNuevo: null },
          { tagId: 'g2', numero: '00051322', efecto: 'se_cancela', pagadoHasta: null, estadoAdminNuevo: null },
          { tagId: 'g3', numero: '00050988', efecto: 'vuelve_a_estado', pagadoHasta: '2026-11', estadoAdminNuevo: 'activo' },
        ],
      },
    })
    api.rutas[ANULAR] = () => ({ cuerpo: { solicitudId: 's1', regresos: [], estado: 'aprobada' } })
  })
  // Spec 043: hay que contestar si se devuelve dinero; con `contesta: null` no se contesta.
  const abrir = async (contesta: 'Sí' | 'No' | null = 'No') => {
    montar(<Confirmacion />, { entrada: '/ticket/t1', ruta: '/ticket/:id' })
    fireEvent.click(await screen.findByRole('button', { name: 'Anular ticket' }))
    const formulario = await screen.findByRole('region', { name: 'Anular el ticket 1357' })
    fireEvent.change(within(formulario).getByRole('textbox', { name: 'Motivo (obligatorio)' }), { target: { value: ' Titular equivocado ' } })
    if (contesta) fireEvent.click(within(formulario).getByRole('radio', { name: contesta }))
    return formulario
  }
  const confirmar = () => screen.getByRole('button', { name: /^Anular (ticket|sin devolver|y devolver .*)$/ })

  it('AC-10 y AC-12: un clic, una llamada; ANULADO sin recargar aunque la relectura falle, con el foco en el recuadro', async () => {
    const formulario = await abrir()
    await within(formulario).findByText('Al anularlo:')
    expect(within(formulario).getAllByRole('listitem').map((x) => x.textContent)).toEqual([
      '00051290 regresa a pagado hasta nov 2026', '00051322 se cancelará', '00050988 vuelve a activo con pagado hasta nov 2026',
    ])
    api.rutas['GET /tickets/t1'] = caida
    // Doble clic: el segundo no manda nada.
    const boton = confirmar()
    boton.focus()
    fireEvent.click(boton)
    fireEvent.click(boton)
    expect(await screen.findByText('Ticket 1357 anulado.')).toBeTruthy()
    expect(screen.getByText('ANULADO').closest('[role=note]')!.textContent).toBe('ANULADOAnuló Elena PruebaMotivo: Titular equivocado')
    expect(mandadas(ANULAR)).toEqual([{ ruta: ANULAR, cuerpo: { motivo: 'Titular equivocado', devolucion: { montoCentavos: 0 } } }])
    expect(screen.queryByRole('region', { name: 'Anular el ticket 1357' })).toBeNull()
    expect(screen.queryByText(/Pagado hasta .* ahora/)).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('note', { name: 'ANULADO' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('spec 043: sin contestar no se envía; con «Sí» se manda el monto corregido y se dice cuánto entregar', async () => {
    const formulario = await abrir(null)
    fireEvent.click(confirmar())
    expect(within(formulario).getByText('Elige si se devuelve dinero.')).toBeTruthy()
    expect(mandadas(ANULAR)).toEqual([])
    fireEvent.click(within(formulario).getByRole('radio', { name: 'Sí' }))
    // Se propone todo lo cobrado, en la forma en que se pagó.
    expect(confirmar().textContent).toContain('Anular y devolver $300.00')
    expect(within(formulario).getByRole('radio', { name: 'Efectivo' }).getAttribute('aria-checked')).toBe('true')
    const monto = within(formulario).getByRole('textbox', { name: 'Cuánto se devuelve' })
    fireEvent.change(monto, { target: { value: '300.01' } })
    fireEvent.click(confirmar())
    expect(within(formulario).getByText('Escribe un monto de $0.01 a $300.00.')).toBeTruthy()
    expect(mandadas(ANULAR)).toEqual([])
    fireEvent.change(monto, { target: { value: '40' } })
    expect(within(formulario).getByText('No se devuelven $260.00.')).toBeTruthy()
    fireEvent.click(confirmar())
    expect(await screen.findByText('Ticket 1357 anulado. Entrega $40.00 en efectivo.')).toBeTruthy()
    expect(mandadas(ANULAR)).toEqual([{ ruta: ANULAR, cuerpo: { motivo: 'Titular equivocado', devolucion: { montoCentavos: 4000, metodo: 'efectivo' } } }])
    expect(document.body.textContent).not.toMatch(/a favor/i)
  })

  it('spec 043: con la caja de hoy cerrada dice cuándo se puede devolver, y sin devolver sí se anula', async () => {
    const formulario = await abrir('Sí')
    api.rutas[ANULAR] = no(409, 'DIA_CERRADO', 'La caja de este día ya se cerró: no se puede registrar la devolución.')
    fireEvent.click(confirmar())
    expect((await within(formulario).findByRole('alert')).textContent).toBe('No se anuló el ticket.La caja de hoy ya está cerrada. Podrás devolver mañana.')
    api.rutas[ANULAR] = () => ({ cuerpo: { solicitudId: 's1', regresos: [], estado: 'aprobada' } })
    fireEvent.click(within(formulario).getByRole('radio', { name: 'No' }))
    fireEvent.click(confirmar())
    expect(await screen.findByText('Ticket 1357 anulado.')).toBeTruthy()
    expect(mandadas(ANULAR).at(-1)!.cuerpo).toEqual({ motivo: 'Titular equivocado', devolucion: { montoCentavos: 0 } })
  })

  it('un Enter que se deja oprimido no anula, y sin motivo el botón no hace nada', async () => {
    const formulario = await abrir()
    // Un `keydown` cancelado no llega a ser clic.
    expect(fireEvent.keyDown(confirmar(), { key: 'Enter', repeat: true })).toBe(false)
    expect(fireEvent.keyDown(confirmar(), { key: 'Enter' })).toBe(true)
    fireEvent.change(within(formulario).getByRole('textbox'), { target: { value: '\n\n' } })
    expect((confirmar() as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(confirmar())
    expect(mandadas(ANULAR)).toEqual([])
  })

  it('respuesta perdida: relee; si ya quedó anulado muestra el resultado, sin error ni segundo envío', async () => {
    await abrir()
    api.rutas[ANULAR] = () => { api.rutas['GET /tickets/t1'] = () => ({ cuerpo: ANULADO }); return caida() }
    fireEvent.click(confirmar())
    expect(await screen.findByText('Ticket 1357 anulado.')).toBeTruthy()
    expect(screen.getByText(/Anuló Elena Prueba · 23 dic 2026, 18:25/)).toBeTruthy()
    expect(screen.queryByText(/No se pudo conectar|No se anuló/)).toBeNull()
    expect(mandadas(ANULAR)).toHaveLength(1)
  })

  it('sin conexión no afirma nada; al volver la red, si ya estaba anulado lo muestra solo', async () => {
    const formulario = await abrir()
    api.rutas[ANULAR] = caida
    api.rutas['GET /tickets/t1'] = caida
    const boton = confirmar()
    boton.focus()
    fireEvent.click(boton)
    const alerta = await within(formulario).findByRole('alert')
    expect(alerta.textContent).toBe('No se pudo conectar con el servidor.Revisa la conexión y reintenta. No se anulará dos veces.')
    expect(screen.queryByText(/anulado\./)).toBeNull()
    expect(document.activeElement).toBe(within(formulario).getByRole('button', { name: 'Reintentar' }))
    expect((within(formulario).getByRole('textbox') as HTMLTextAreaElement).value).toBe(' Titular equivocado ')
    api.rutas['GET /tickets/t1'] = () => ({ cuerpo: ANULADO })
    fireEvent(window, new Event('online'))
    expect(await screen.findByText('Ticket 1357 anulado.')).toBeTruthy()
    expect(mandadas(ANULAR)).toHaveLength(1)
  })

  it('un rechazo dice qué pasó y conserva el motivo', async () => {
    const formulario = await abrir()
    api.rutas[ANULAR] = no(409, 'ANULAR_POSTERIOR_PRIMERO', 'Primero hay que anular el ticket 1361.')
    fireEvent.click(confirmar())
    expect((await within(formulario).findByRole('alert')).textContent).toBe('No se anuló el ticket.Primero hay que anular el ticket 1361.')
    expect((within(formulario).getByRole('textbox') as HTMLTextAreaElement).value).toBe(' Titular equivocado ')
    expect(screen.queryByText('ANULADO')).toBeNull()
  })

  it('manda la respuesta, no el rol: si queda `pendiente` no dice que se anuló', async () => {
    await abrir()
    api.rutas[ANULAR] = () => ({ cuerpo: { solicitudId: 's1', regresos: [], estado: 'pendiente' } })
    fireEvent.click(confirmar())
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Anular el ticket 1357' })).toBeNull())
    expect(screen.queryByText(/anulado\.|ANULADO/)).toBeNull()
  })

  describe.each(['cajero', 'supervisor'])('%s solicita (AC-13, AC-14 y spec 036)', (rol) => {
    const abrirSolicitud = async () => {
      montar(<Confirmacion />, { rol, entrada: '/ticket/t1', ruta: '/ticket/:id' })
      fireEvent.click(await screen.findByRole('button', { name: 'Solicitar anulación' }))
      const formulario = await screen.findByRole('region', { name: 'Solicitar anulación del ticket 1357' })
      expect(formulario.textContent).toContain('Mientras no se autorice, el ticket sigue vigente y cuenta.')
      expect(screen.queryByRole('button', { name: 'Anular ticket' })).toBeNull()
      return formulario
    }

    it('lo que pasaría sale de la API y no del ticket: el TAG que se reactivó y luego se canceló no vuelve a quedar suspendido', async () => {
      api.rutas['GET /tickets/t1'] = () => ({ cuerpo: { ...TICKET, tags: [{ ...TICKET.tags[0], reanuda: { desde: '2026-10', pagadoHasta: '2026-09', adeudoPrevio: null } }] } })
      api.rutas['GET /tickets/t1/regresos'] = () => ({ cuerpo: { regresos: [{ tagId: 'g1', numero: '00051290', efecto: 'regresa_pagado', pagadoHasta: '2026-11', estadoAdminNuevo: null, suspendidoDesde: null }], regresoCasa: null } })
      const formulario = await abrirSolicitud()
      expect((await within(formulario).findByRole('list', { name: 'Si se autoriza:' })).textContent).toBe('00051290 regresa a pagado hasta nov 2026')
      expect(formulario.textContent).not.toContain('suspendido')
    })

    it('doble clic en «Solicitar anulación»: un solo envío; si falla, se puede volver a intentar', async () => {
      const formulario = await abrirSolicitud()
      fireEvent.change(within(formulario).getByRole('textbox', { name: 'Motivo (obligatorio)' }), { target: { value: 'Titular equivocado' } })
      fireEvent.click(within(formulario).getByRole('radio', { name: 'No' }))
      const enviar = within(formulario).getByRole('button', { name: 'Solicitar anulación' })
      api.rutas[ANULAR] = no(500, 'ERROR_INTERNO', 'Algo salió mal.')
      fireEvent.click(enviar)
      fireEvent.click(enviar)
      await within(formulario).findByRole('alert')
      expect(mandadas(ANULAR)).toHaveLength(1)
      api.rutas[ANULAR] = () => ({ cuerpo: { solicitudId: 's1', regresos: [], regresoCasa: null, estado: 'pendiente' } })
      fireEvent.click(enviar)
      fireEvent.click(enviar)
      await waitFor(() => expect(screen.queryByRole('region', { name: 'Solicitar anulación del ticket 1357' })).toBeNull())
      expect(mandadas(ANULAR)).toHaveLength(2)
    })

    it('con la API anterior (403) no dice qué pasaría, pero se puede solicitar', async () => {
      api.rutas['GET /tickets/t1/regresos'] = () => ({ estado: 403, cuerpo: { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' } })
      api.rutas[ANULAR] = () => ({ cuerpo: { solicitudId: 's1', regresos: [], regresoCasa: null, estado: 'pendiente' } })
      const formulario = await abrirSolicitud()
      await waitFor(() => expect(api.llamadas.some((x) => x.ruta.includes('/regresos'))).toBe(true))
      await waitFor(() => expect(within(formulario).queryByRole('status')).toBeNull())
      expect(formulario.textContent).not.toMatch(/Si se autoriza|permiso/)
      fireEvent.change(within(formulario).getByRole('textbox', { name: 'Motivo (obligatorio)' }), { target: { value: 'Titular equivocado' } })
      fireEvent.click(within(formulario).getByRole('radio', { name: 'No' }))
      fireEvent.click(within(formulario).getByRole('button', { name: 'Solicitar anulación' }))
      await waitFor(() => expect(mandadas(ANULAR)).toEqual([{ ruta: ANULAR, cuerpo: { motivo: 'Titular equivocado', devolucion: { montoCentavos: 0 } } }]))
    })
  })

  it('AC-10: el aviso del descuento sale del `estado` de la respuesta del cobro', async () => {
    const state = { tagsCreados: [], solicitudDescuentoId: 'sd1', solicitudDescuentoEstado: 'aprobada', casa: null }
    montar(<Confirmacion />, { entrada: { pathname: '/ticket/t1', state }, ruta: '/ticket/:id' })
    expect((await screen.findByText('Descuento de $50.00 aprobado.')).getAttribute('role')).toBe('status')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Siguiente/ }))
    cleanup()
    montar(<Confirmacion />, { entrada: { pathname: '/ticket/t1', state: { ...state, solicitudDescuentoEstado: 'pendiente' } }, ruta: '/ticket/:id' })
    expect(await screen.findByText('Se envió la solicitud de descuento a revisión.')).toBeTruthy()
    expect(screen.queryByText(/aprobado\./)).toBeNull()
  })
})

// ---------- Suspensión ----------

const SUGERIDO = {
  desde: '2027-01', hasta: '2027-03', meses: 3, mesesSinTicket: 0, centavos: 105000, cajaCentavos: 105000, enLineaCentavos: 0,
  desglose: [{ ticketId: 't9', folio: 1342, en: '2026-11-14T18:00:00.000Z', tipo: 'mensual', desde: '2027-01', hasta: '2027-03', meses: 3, porMesCentavos: 35000, subtotalCentavos: 105000, metodo: 'efectivo', retenido: false, motivoRetenido: null }],
}
const SUSPENDER = 'POST /tags/g7/solicitar-suspension'
const ficha = (suspendido: boolean) => () => ({ cuerpo: { id: 'jorge', tags: [{ id: 'g7', suspendido: suspendido ? { desde: '2026-12', vigente: true, adeudoPrevio: null } : null }] } })

describe('suspender con reembolso', () => {
  const onSuspendida = vi.fn()
  const onCerrar = vi.fn()
  const dialogo = <DialogoSuspender objetivo={{ tipo: 'tag', id: 'g7', numero: '00051147', pagadoHasta: '2027-03' }} encabezado="Jorge Ejemplo · CN-031" periodoEnCurso="2026-12" titularId="jorge" onCerrar={onCerrar} onSuspendida={onSuspendida} />
  beforeEach(() => {
    onSuspendida.mockClear()
    onCerrar.mockClear()
    api.rutas['GET /tags/g7/reembolso-sugerido'] = () => ({ cuerpo: SUGERIDO })
    api.rutas[SUSPENDER] = () => ({ estado: 201, cuerpo: { solicitudId: 's1', sugerido: SUGERIDO, estado: 'aprobada' } })
    api.rutas['GET /titulares/jorge'] = ficha(false)
  })
  const abrir = async () => {
    montar(dialogo)
    const d = await screen.findByRole('dialog', { name: 'Suspender el TAG 00051147' })
    fireEvent.change(within(d).getByRole('textbox', { name: 'Justificación (obligatoria)' }), { target: { value: 'Vendió el coche' } })
    await within(d).findByText('Reembolso')
    return d
  }
  const boton = (d: HTMLElement, name: string | RegExp) => within(d).getByRole('button', { name })

  it('AC-11: justificación y reembolso en una sola llamada, con el sugerido que se vio', async () => {
    const d = await abrir()
    fireEvent.change(within(d).getByRole('textbox', { name: /Monto en caja/ }), { target: { value: '1000' } })
    fireEvent.click(boton(d, 'Suspender y reembolsar $1,000.00'))
    expect(await screen.findByText('TAG 00051147 suspendido · reembolso $1,000.00 en efectivo.')).toBeTruthy()
    expect(mandadas(SUSPENDER).map((x) => x.cuerpo)).toEqual([{ motivo: 'Vendió el coche', reembolso: { montoCentavos: 100000, metodo: 'efectivo', sugeridoCentavos: 105000, enLineaCentavos: 0 } }])
    expect(onSuspendida).toHaveBeenCalledOnce()
  })

  it('AC-11: no envía si falta el método (el foco va al dato) y se apaga si el monto pasa del tope', async () => {
    api.rutas['GET /tags/g7/reembolso-sugerido'] = () => ({ cuerpo: { ...SUGERIDO, desglose: [SUGERIDO.desglose[0], { ...SUGERIDO.desglose[0], ticketId: 't8', metodo: 'transferencia' }] } })
    const d = await abrir()
    fireEvent.click(boton(d, /^Suspender y reembolsar/))
    expect(await within(d).findByText('Elige cómo se devuelve: efectivo o transferencia.')).toBeTruthy()
    expect(document.activeElement?.id).toBe('metodo-efectivo')
    const monto = within(d).getByRole('textbox', { name: /Monto en caja/ })
    fireEvent.change(monto, { target: { value: '2000' } })
    expect(within(d).getByText('No puede pasar de $1,050.00.')).toBeTruthy()
    expect(boton(d, /^Suspender y reembolsar/)).toHaveProperty('disabled', true)
    fireEvent.click(boton(d, /^Suspender y reembolsar/))
    fireEvent.change(monto, { target: { value: '1050' } })
    expect(within(d).queryByText(/No puede pasar de/)).toBeNull()
    expect(boton(d, /^Suspender y reembolsar/)).toHaveProperty('disabled', false)
    expect(mandadas(SUSPENDER)).toEqual([])
  })

  it('sin reembolso manda las dos partes en 0', async () => {
    const d = await abrir()
    fireEvent.click(within(d).getByRole('radio', { name: 'Sin reembolso' }))
    fireEvent.click(boton(d, 'Suspender sin reembolso'))
    expect(await screen.findByText('TAG 00051147 suspendido sin reembolso.')).toBeTruthy()
    expect(mandadas(SUSPENDER)[0]!.cuerpo).toEqual({ motivo: 'Vendió el coche', reembolso: { montoCentavos: 0, sugeridoCentavos: 105000, enLineaCentavos: 0 } })
  })

  it('lo pagado en línea pudo ser por SPEI (spec 025): el aviso no promete la tarjeta', async () => {
    api.rutas['GET /tags/g7/reembolso-sugerido'] = () => ({ cuerpo: { ...SUGERIDO, centavos: 135000, enLineaCentavos: 30000, desglose: [...SUGERIDO.desglose, { ...SUGERIDO.desglose[0], ticketId: 't8', metodo: 'en_linea', subtotalCentavos: 30000 }] } })
    const d = await abrir()
    expect(within(d).getByRole('textbox', { name: 'Monto en línea (hasta $300.00)' })).toBeTruthy()
    fireEvent.click(boton(d, 'Suspender y reembolsar $1,350.00'))
    expect(await screen.findByText('TAG 00051147 suspendido · reembolso $1,050.00 en efectivo y $300.00 de lo pagado en línea.')).toBeTruthy()
  })

  it('SUGERIDO_CAMBIO: vuelve a pedir el sugerido, reinicia el monto y conserva la justificación', async () => {
    const d = await abrir()
    fireEvent.change(within(d).getByRole('textbox', { name: /Monto en caja/ }), { target: { value: '500' } })
    api.rutas[SUSPENDER] = no(409, 'SUGERIDO_CAMBIO', 'El reembolso sugerido cambió.')
    // El mismo tope en caja y otro en línea: el campo de la caja también debe volver a su tope, para que diga lo que se manda.
    api.rutas['GET /tags/g7/reembolso-sugerido'] = () => ({ cuerpo: { ...SUGERIDO, centavos: 135000, enLineaCentavos: 30000, desglose: [...SUGERIDO.desglose, { ...SUGERIDO.desglose[0], ticketId: 't8', metodo: 'en_linea', subtotalCentavos: 30000 }] } })
    fireEvent.click(boton(d, 'Suspender y reembolsar $500.00'))
    expect((await within(d).findByText('No se suspendió el TAG ni se reembolsó nada.')).closest('[role=alert]')!.textContent).toContain('El reembolso sugerido cambió.')
    await within(d).findByRole('button', { name: 'Suspender y reembolsar $1,350.00' })
    expect((within(d).getByRole('textbox', { name: /Monto en caja/ }) as HTMLInputElement).value).toBe('$1,050.00')
    expect((within(d).getByRole('textbox', { name: /Justificación/ }) as HTMLTextAreaElement).value).toBe('Vendió el coche')
  })

  it('DIA_CERRADO: dice que lo haga mañana', async () => {
    const d = await abrir()
    api.rutas[SUSPENDER] = no(409, 'DIA_CERRADO', 'La caja de este día ya se cerró: no se puede registrar el reembolso.')
    fireEvent.click(boton(d, /^Suspender y/))
    expect((await within(d).findByRole('alert')).textContent).toBe('No se suspendió el TAG ni se reembolsó nada.La caja de este día ya se cerró: no se puede registrar el reembolso. Hazlo mañana.')
  })

  it('respuesta perdida: no reembolsa dos veces y el aviso dice lo que de verdad se devolvió', async () => {
    const d = await abrir()
    api.rutas[SUSPENDER] = caida
    api.rutas['GET /titulares/jorge'] = caida
    fireEvent.click(boton(d, 'Suspender y reembolsar $1,050.00'))
    expect((await within(d).findByRole('alert')).textContent).toBe('No se pudo conectar con el servidor.Revisa la conexión y reintenta. No se suspenderá dos veces.')
    // Reintentar sin poder leer el TAG no manda nada.
    const lecturas = mandadas('GET /titulares/jorge').length
    fireEvent.click(boton(d, 'Reintentar'))
    await waitFor(() => expect(mandadas('GET /titulares/jorge').length).toBeGreaterThan(lecturas))
    await within(d).findByRole('button', { name: 'Reintentar' })
    expect(mandadas(SUSPENDER)).toHaveLength(1)
    // El primer envío sí se había guardado; en la solicitud quedaron $1,050.00 por transferencia.
    api.rutas['GET /titulares/jorge'] = ficha(true)
    api.rutas['GET /solicitudes/historial'] = () => ({ cuerpo: { total: 1, pagina: 1, tamano: 200, items: [{ suspension: { objetivo: 'tag', tagId: 'g7' }, reembolso: { montoCentavos: 105000, metodo: 'transferencia' }, devolucionesEnLinea: [] }] } })
    fireEvent.click(boton(d, 'Reintentar'))
    expect(await screen.findByText('TAG 00051147 suspendido · reembolso $1,050.00 por transferencia.')).toBeTruthy()
    expect(mandadas(SUSPENDER)).toHaveLength(1)
    expect(onSuspendida).toHaveBeenCalledOnce()
  })

  it('el 422 «ya está suspendido» muestra el estado real; sin poder leer la solicitud, no inventa el reembolso', async () => {
    const d = await abrir()
    api.rutas[SUSPENDER] = no(422, 'TRANSICION_INVALIDA', 'Ya está suspendido.')
    api.rutas['GET /titulares/jorge'] = ficha(true)
    fireEvent.click(boton(d, /^Suspender y/))
    expect(await screen.findByText('TAG 00051147 suspendido. Consulta el reembolso en el Historial de Solicitudes.')).toBeTruthy()
  })

  it('mientras se envía, Escape no cierra', async () => {
    const d = await abrir()
    let soltar: (r: Respuesta) => void = () => undefined
    api.rutas[SUSPENDER] = () => new Promise<Respuesta>((r) => { soltar = r })
    fireEvent.click(boton(d, /^Suspender y/))
    expect(await within(d).findByRole('button', { name: 'Suspendiendo…' })).toBeTruthy()
    fireEvent.keyDown(d, { key: 'Escape' })
    expect(onCerrar).not.toHaveBeenCalled()
    soltar({ cuerpo: { solicitudId: 's1', sugerido: SUGERIDO, estado: 'aprobada' } })
    await waitFor(() => expect(onSuspendida).toHaveBeenCalled())
  })

  it('sin el sugerido no se puede suspender', async () => {
    api.rutas['GET /tags/g7/reembolso-sugerido'] = no(500, 'ERROR_INTERNO', 'Ocurrió un error inesperado.')
    montar(dialogo)
    expect(await screen.findByText('Ocurrió un error inesperado.')).toBeTruthy()
    fireEvent.change(screen.getByRole('textbox', { name: /Justificación/ }), { target: { value: 'x' } })
    expect((screen.getByRole('button', { name: 'Suspender' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

// ---------- Gasto ----------

describe('cancelar un gasto', () => {
  const lista = (estado: string) => () => ({
    cuerpo: { dia: '2026-12-23', totalCentavos: 12000, items: [{ id: 'x84', folio: 84, montoCentavos: 12000, concepto: 'Garrafones de agua', autorizo: null, estado, registradoPor: YO, creadoEn: '2026-12-23T16:00:00.000Z', cancelacion: null, solicitudCancelacionId: null }] },
  })
  const CANCELAR = 'POST /gastos/x84/solicitar-cancelacion'
  beforeEach(() => { api.rutas['GET /gastos'] = lista('registrado') })
  const abrir = async (admin: boolean) => {
    montar(<ListaDeGastos dia="2026-12-23" privadaId="p1" usuarioId="u1" zona="America/Monterrey" deSupervision admin={admin} esHoy agrega={false} contar={null} conteo={null} onAgregado={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar el gasto 84' }))
    const d = await screen.findByRole('dialog', { name: 'Cancelar el gasto 84' })
    fireEvent.change(within(d).getByRole('textbox'), { target: { value: 'Se capturó dos veces' } })
    return d
  }

  it('AC-10: queda cancelado en la misma llamada', async () => {
    api.rutas[CANCELAR] = () => ({ cuerpo: { solicitudId: 's1', estado: 'aprobada' } })
    const d = await abrir(true)
    expect(d.textContent).toContain('El gasto deja de contar en la caja. No se puede deshacer.')
    fireEvent.click(within(d).getByRole('button', { name: 'Cancelar gasto' }))
    expect(await screen.findByText('Gasto 84 cancelado.')).toBeTruthy()
    expect(mandadas(CANCELAR)).toHaveLength(1)
  })

  it('respuesta perdida: si la lista ya lo trae cancelado, es el resultado; si no, no afirma nada', async () => {
    const d = await abrir(true)
    api.rutas[CANCELAR] = caida
    fireEvent.click(within(d).getByRole('button', { name: 'Cancelar gasto' }))
    expect((await within(d).findByRole('alert')).textContent).toContain('No se cancelará dos veces.')
    expect(screen.queryByText('Gasto 84 cancelado.')).toBeNull()
    api.rutas['GET /gastos'] = lista('cancelado')
    fireEvent.click(within(d).getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Gasto 84 cancelado.')).toBeTruthy()
    expect(mandadas(CANCELAR)).toHaveLength(1)
  })

  it('AC-13 y AC-14: los demás roles la piden, como hoy', async () => {
    api.rutas[CANCELAR] = () => ({ cuerpo: { solicitudId: 's1', estado: 'pendiente' } })
    const d = await abrir(false)
    expect(d.textContent).toContain('Otra persona autoriza la cancelación en Solicitudes.')
    fireEvent.click(within(d).getByRole('button', { name: 'Pedir cancelación' }))
    expect(await screen.findByText('Cancelación del gasto 84 enviada a Solicitudes.')).toBeTruthy()
  })
})

// ---------- Solicitudes ----------

const fila = (x: Record<string, unknown>) => ({
  id: 's1', tipo: 'anulacion', estado: 'aprobada', ticketId: null, ticketFolio: 1357, ticketEstado: 'anulado', tagId: null, tagNumero: null, montoCentavos: null, descuento: null, gasto: null, cierreAjuste: null,
  suspension: null, reembolso: null, devolucionesEnLinea: [], motivo: 'Titular equivocado', solicitadaPor: YO, resueltaPor: YO, resueltaEn: '2026-12-24T00:17:00.000Z', motivoRechazo: null,
  creadaEn: '2026-12-24T00:17:00.000Z', regresos: [], autorizable: false, autoaprobada: true, ticketTotalCentavos: 55000, ...x,
})
const MARCA = 'Aprobada automáticamente (administrador)'

describe('Solicitudes', () => {
  it('la marca sale de `autoaprobada`, no de comparar nombres; en Mis solicitudes sustituye a «La aprobó»', async () => {
    api.rutas['GET /solicitudes'] = () => ({ cuerpo: { pendientes: 0, items: [fila({}), fila({ id: 's2', ticketFolio: 1302, autoaprobada: false }), fila({ id: 's3', ticketFolio: 1290, autoaprobada: false, resueltaPor: OTRO })] } })
    montar(<Solicitudes sesion={sesion('administrador')} />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Mis solicitudes' }))
    const lista = await screen.findByRole('list', { name: 'Mis solicitudes' })
    const [auto, misma, otra] = within(lista).getAllByRole('listitem').map((x) => x.textContent!)
    expect(auto).toContain(MARCA)
    expect(auto).not.toContain('La aprobó')
    expect(misma).not.toContain(MARCA)
    expect(misma).toContain('La aprobó Elena Prueba')
    expect(otra).toContain('La aprobó Luis Prueba')
  })

  it('AC-14: entre Por autorizar y Mis solicitudes la URL no cambia; «Atrás» del Historial vuelve a donde estaba', async () => {
    api.rutas['GET /solicitudes/historial'] = () => ({ cuerpo: { total: 0, pagina: 1, tamano: 25, items: [] } })
    const router = createMemoryRouter([{ path: '/', element: 'Caja' }, { path: '/solicitudes', element: <Solicitudes sesion={sesion('supervisor')} /> }], { initialEntries: ['/', '/solicitudes'] })
    const clientes = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    clientes.setQueryData(['sesion'], sesion('supervisor'))
    render(<QueryClientProvider client={clientes}><ThemeProvider theme={tema}><AvisosProvider><RouterProvider router={router} /></AvisosProvider></ThemeProvider></QueryClientProvider>)
    const entradas: string[] = []
    router.subscribe((x) => { entradas.push(`${x.historyAction} ${x.location.pathname}${x.location.search}`) })
    const ir = (name: string) => fireEvent.click(screen.getByRole('tab', { name }))
    ir('Mis solicitudes')
    ir('Por autorizar')
    ir('Mis solicitudes')
    expect(entradas).toEqual([])
    ir('Historial')
    await screen.findByText('Aquí aparecen al aprobarse o rechazarse.')
    await act(() => router.navigate(-1))
    expect(screen.getByRole('tab', { name: 'Mis solicitudes' }).getAttribute('aria-selected')).toBe('true')
    await act(() => router.navigate(-1))
    expect(await screen.findByText('Caja')).toBeTruthy()
  })

  it('AC-18: filas del Historial, filtros y página en la URL', async () => {
    api.rutas['GET /solicitudes/historial'] = (_, url) => ({
      cuerpo: { total: 60, pagina: Number(url.searchParams.get('pagina')), tamano: 25, items: [fila({}), fila({ id: 's2', ticketFolio: 1330, estado: 'rechazada', autoaprobada: false, resueltaPor: OTRO, motivoRechazo: 'El mes es correcto', ticketTotalCentavos: 35000 })] },
    })
    montar(<Solicitudes sesion={sesion('supervisor')} />, { rol: 'supervisor' })
    fireEvent.click(await screen.findByRole('tab', { name: 'Historial' }))
    const tabla = await screen.findByRole('table', { name: 'Solicitudes resueltas' })
    const [, primera, segunda] = within(tabla).getAllByRole('row').map((x) => within(x).queryAllByRole('cell').map((c) => c.textContent))
    expect(primera).toEqual(['Anulación del ticket 1357Motivo: Titular equivocado', '$550.00', 'Elena Prueba23 dic 2026, 18:17', `Aprobada · Elena Prueba23 dic 2026, 18:17${MARCA}`])
    expect(segunda![3]).toBe('Rechazada · Luis Prueba23 dic 2026, 18:17 · Motivo del rechazo: El mes es correcto')
    expect(screen.getByText('1–25 de 60 solicitudes')).toBeTruthy()
    const url = () => screen.getByTestId('url').textContent
    fireEvent.click(screen.getByRole('button', { name: 'Ir a la página 3' }))
    await waitFor(() => expect(url()).toBe('?vista=historial&pagina=3'))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Solo aprobadas automáticamente' }))
    await waitFor(() => expect(url()).toBe('?vista=historial&resultado=aprobada&auto=1'))
    await waitFor(() => expect(mandadas('GET /solicitudes/historial?resultado=aprobada&autoaprobada=true&pagina=1&tamano=25')).toHaveLength(1))
    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtros' }))
    await waitFor(() => expect(url()).toBe('?vista=historial'))
    // Fechas al revés: lo dice y no pregunta.
    fireEvent.change(screen.getByLabelText('Resueltas desde'), { target: { value: '2026-12-23' } })
    await waitFor(() => expect(url()).toContain('desde=2026-12-23'))
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-12-01' } })
    expect(await screen.findByText('La fecha inicial es posterior a la final.')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
    expect(api.llamadas.filter((x) => x.ruta.includes('hasta='))).toEqual([])
  })

  it('AC-18: los vacíos', async () => {
    api.rutas['GET /solicitudes/historial'] = () => ({ cuerpo: { total: 0, pagina: 1, tamano: 25, items: [] } })
    montar(<Solicitudes sesion={sesion('administrador')} />, { entrada: '/?vista=historial&tipo=cierre_ajuste' })
    expect(await screen.findByText('Ninguna solicitud coincide con estos filtros.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtros' }))
    expect(await screen.findByText('Aquí aparecen al aprobarse o rechazarse.')).toBeTruthy()
  })

  it('AC-19: el cajero no ve la pestaña ni se pide el historial, aunque la URL lo diga', async () => {
    montar(<Solicitudes sesion={sesion('cajero')} />, { rol: 'cajero', entrada: '/?vista=historial' })
    expect(await screen.findByText('Todavía no pides nada en Demo Norte.')).toBeTruthy()
    expect(screen.queryByRole('tab')).toBeNull()
    expect(api.llamadas.some((x) => x.ruta.includes('historial'))).toBe(false)
  })
})
