// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { components } from '../../api/tipos'
import { AvisosProvider } from '../../componentes/Avisos'
import type { CierreDia } from './cierre'
import { MoverDinero } from './MoverDinero'
import { borrarDuda, comprobar, guardarDuda, leerDuda, type MovimientoEnDuda } from './movimientoEnDuda'

vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  return { ...m, api: m.crearCliente('http://localhost', (r) => globalThis.fetch(r)) }
})

type Solicitud = components['schemas']['SolicitudDto']
const FECHA = '2026-12-29'
const dia = (version: number, x: object = {}): CierreDia => ({
  estado: 'cerrado', fecha: FECHA, esUltimoCierre: true, efectoPosteriorCentavos: 0, movimientosPosteriores: [], ajustePendiente: null,
  cierre: { id: 'c29', fecha: FECHA, version, saldoAContinuarCentavos: 940000, ajusteSaldoCentavos: 0, ajusteDesglose: null, ajuste: null, contadoDesglose: null, saldoDesglose: null }, ...x,
}) as unknown as CierreDia
const m: MovimientoEnDuda = { corte: { id: 'c29', fecha: FECHA, version: 3 }, cuerpo: { ajusteCentavos: -50000, motivo: 'Banco', versionVista: 3 }, centavos: -50000, antes: ['s1'], enviadoEn: Date.parse('2026-12-30T15:00:00Z') }
const sol = (id: string, a: object = {}, x: object = {}) => ({ id, estado: 'aprobada', creadaEn: '2026-12-30T15:00:00Z', cierreAjuste: { cierreId: 'c29', ajusteCentavos: -50000, ...a }, ...x }) as unknown as Solicitud

describe('¿se guardó?', () => {
  const estado = (d: CierreDia, mias: Solicitud[]) => comprobar(m, d, mias).estado
  it('sí, si está mi solicitud, aunque después alguien más moviera la caja', () => expect([estado(dia(4), [sol('s2')]), estado(dia(9), [sol('s2')]), estado(dia(3), [sol('s2', {}, { estado: 'pendiente' })])]).toEqual(['si', 'si', 'si']))
  it('una igual de antes, de otro corte o de otro monto no cuenta', () => expect(estado(dia(4), [sol('s1'), sol('s2', { cierreId: 'c28' }), sol('s3', { ajusteCentavos: 50000 })])).toBe('no'))
  it('no, si no está y la API ya no lo aceptaría: cambió la versión o hay otro corte', () => expect([estado(dia(4), []), estado(dia(3, { esUltimoCierre: false }), [])]).toEqual(['no', 'no']))
  it('mientras el corte siga igual, todavía podría llegar', () => expect(estado(dia(3), [])).toBe('sinRastro'))
  it('si la lista viene llena y no alcanza a ese día, no se niega', () => {
    const llena = (creadaEn: string) => Array.from({ length: 200 }, (_, i) => sol(`x${i}`, { cierreId: 'otro' }, { creadaEn }))
    expect([estado(dia(4), llena('2026-12-30T16:00:00Z')), estado(dia(4), llena('2026-12-20T16:00:00Z'))]).toEqual(['sinRastro', 'no'])
  })
})

describe('la anotación', () => {
  afterEach(() => { localStorage.clear(); vi.restoreAllMocks() })
  it('es de una persona en una privada', () => {
    guardarDuda('u4', 'p1', m)
    expect([leerDuda('u4', 'p1'), leerDuda('u4', 'p2'), leerDuda('u9', 'p1')]).toEqual([m, null, null])
    borrarDuda('u4', 'p1')
    expect(leerDuda('u4', 'p1')).toBeNull()
  })
  it('sin almacenamiento, queda en memoria', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('lleno') })
    guardarDuda('u4', 'p1', m)
    expect(leerDuda('u4', 'p1')).toEqual(m)
    borrarDuda('u4', 'p1')
    expect(leerDuda('u4', 'p1')).toBeNull()
  })
})

describe('cerrar la ventana sin saber y abrirla otra vez', () => {
  let red: 'bien' | 'caida'
  let envios: number
  const json = (x: unknown) => new Response(JSON.stringify(x), { status: 200, headers: { 'content-type': 'application/json' } })
  beforeEach(() => {
    ;[red, envios] = ['bien', 0]
    vi.stubGlobal('fetch', vi.fn(async (r: Request) => {
      if (red === 'caida') throw new TypeError('sin red')
      if (r.method === 'POST') { envios++; red = 'caida'; throw new TypeError('se perdió la respuesta') }
      return json(r.url.includes('/solicitudes') ? { pendientes: 0, items: envios ? [sol('s2')] : [] } : dia(envios ? 4 : 3))
    }))
  })
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear() })
  const abrir = () => render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><AvisosProvider>
      <MoverDinero d={dia(3)} privadaId="p1" usuarioId="u4" admin onCerrar={() => {}} />
    </AvisosProvider></MemoryRouter></QueryClientProvider>,
  )
  it('no deja escribir otro; al volver la red dice que sí se guardó y no lo manda dos veces', async () => {
    const v = abrir()
    fireEvent.click(screen.getByRole('button', { name: 'Quitar dinero' }))
    fireEvent.change(document.getElementById('ajuste-50000')!, { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText('Motivo (obligatorio)'), { target: { value: 'Banco' } })
    await waitFor(() => expect((screen.getByRole('button', { name: 'Quitar $500' }) as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(screen.getByRole('button', { name: 'Quitar $500' }))
    await screen.findByText(/no sabemos si se guardó/i)
    v.unmount()
    abrir()
    expect(screen.queryByRole('button', { name: 'Quitar dinero' })).toBeNull()
    await screen.findByText('No hay conexión. Lo comprobamos solos cuando vuelva.')
    red = 'bien'
    window.dispatchEvent(new Event('online'))
    await screen.findByText('Sí se guardó tu movimiento.')
    expect([envios, leerDuda('u4', 'p1')]).toEqual([1, null])
  })
})
