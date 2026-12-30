// @vitest-environment jsdom
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ErrorDeApi } from '../../api/errores'
import { useFacturacion, useGuardarDatosFiscales } from './datos'

// ¿Hay facturación? Solo un 404, u otra forma de respuesta, dicen que no. Lo demás es no saber.
const CATALOGO = { regimenes: [{ clave: '612', nombre: 'Prueba', fisica: true, moral: false }], usos: [{ clave: 'G03', nombre: 'Prueba', regimenes: ['612'] }] }
let responde: (r: Request) => Response | Promise<Response> = () => json(200, CATALOGO)
const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
vi.mock('../../api/cliente', async (original) => {
  const m = await original<typeof import('../../api/cliente')>()
  return { ...m, api: m.crearCliente('http://localhost', (async (r: Request) => responde(r)) as typeof fetch) }
})
afterEach(() => { cleanup(); onlineManager.setOnline(true) })
function usar() {
  const clientes = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return renderHook(() => useFacturacion(true), { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={clientes}>{children}</QueryClientProvider> }).result
}

describe('useFacturacion', () => {
  it.each([['un 404', () => json(404, { codigo: 'NO_ENCONTRADO', mensaje: 'x' })], ['otra forma de respuesta', () => json(200, { regimenes: [] })]])('%s la apaga', async (_, r) => {
    responde = r
    const x = usar()
    await waitFor(() => expect(x.current.esperando).toBe(false))
    expect([x.current.catalogo, x.current.fallo]).toEqual([null, null])
  })
  it.each([['un 500', () => json(500, { codigo: 'ERROR_INTERNO', mensaje: 'x' })], ['un 403', () => json(403, { codigo: 'SIN_PERMISO', mensaje: 'x' })]])('%s es no saber', async (_, r) => {
    responde = r
    const x = usar()
    await waitFor(() => expect(x.current.fallo).not.toBeNull())
    expect([x.current.catalogo, x.current.esperando]).toEqual([null, false])
  })
  it('sin red también es no saber, y no se queda en pausa', async () => {
    onlineManager.setOnline(false)
    responde = () => { throw new TypeError('sin red') }
    const x = usar()
    await waitFor(() => expect(x.current.fallo).not.toBeNull())
    expect([x.current.catalogo, x.current.esperando]).toEqual([null, false])
    responde = () => json(200, CATALOGO)
    await act(async () => { expect(await x.current.reintentar()).toEqual(CATALOGO) })
    await waitFor(() => expect(x.current.fallo).toBeNull())
  })
})

describe('useGuardarDatosFiscales', () => {
  const DATOS = { rfc: 'EEMA800101AB1', razonSocial: 'MARIA EJEMPLO DEMO', regimenFiscal: '612', codigoPostal: '64000', usoCfdi: 'G03', correo: 'facturas@ejemplo.test' }
  const NUEVOS = { ...DATOS, codigoPostal: '64010' }
  function abrir(guardados: object[]) {
    const clientes = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    clientes.setQueryData(['titular', 'maria'], { id: 'maria', datosFiscales: guardados })
    clientes.setQueryData(['catalogo-fiscal'], { regimenes: [{ clave: '612', nombre: 'Prueba' }, { clave: '626', nombre: 'Confianza' }], usos: [{ clave: 'S01', nombre: 'Sin efectos' }] })
    for (const clave of [['facturas', { estado: 'por_atender' }, 1], ['ticket', 't1'], ['tarifas']]) clientes.setQueryData(clave, {})
    const cuerpos: unknown[] = []
    const guardo = vi.fn()
    const h = renderHook(() => useGuardarDatosFiscales('maria', guardo), { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={clientes}>{children}</QueryClientProvider> }).result
    const contesta = (f: () => Response) => { responde = async (r) => { cuerpos.push(await r.clone().json()); return f() } }
    act(() => h.current.reset())
    return { clientes, cuerpos, guardo, h, contesta }
  }
  it('manda lo que se veía al abrir, aunque la ficha se lea de nuevo, y refresca facturas y ticket', async () => {
    const x = abrir([{ id: 'v1', ...DATOS }])
    x.contesta(() => json(200, {}))
    act(() => { x.clientes.setQueryData(['titular', 'maria'], { id: 'maria', datosFiscales: [{ id: 'v2', ...DATOS, rfc: 'EEMA800101CD2' }] }) })
    act(() => x.h.current.mutate(NUEVOS))
    await waitFor(() => expect(x.guardo).toHaveBeenCalledOnce())
    expect(x.cuerpos).toEqual([{ ...NUEVOS, visto: DATOS }])
    const vieja = (c: unknown[]) => x.clientes.getQueryState(c)!.isInvalidated
    expect([['titular', 'maria'], ['facturas', { estado: 'por_atender' }, 1], ['ticket', 't1'], ['tarifas']].map(vieja)).toEqual([true, true, true, false])
  })
  it('manda los que recibió de la pantalla, aunque la ficha diga otra cosa', async () => {
    const x = abrir([])
    x.contesta(() => json(200, { id: 'maria' }))
    act(() => x.h.current.reset({ id: 'v1', ...DATOS }))
    act(() => x.h.current.mutate(NUEVOS))
    await waitFor(() => expect(x.guardo).toHaveBeenCalledWith({ id: 'maria' }))
    expect(x.cuerpos).toEqual([{ ...NUEVOS, visto: DATOS }])
  })
  it('el régimen y el uso que cambiaron se dicen con su nombre', async () => {
    const x = abrir([{ id: 'v1', ...DATOS }])
    x.contesta(() => json(409, { codigo: 'TITULAR_CAMBIO', mensaje: 'x', detalles: { campos: ['regimenFiscal', 'usoCfdi'], vigentes: { id: 'v2', ...DATOS, regimenFiscal: '626', usoCfdi: 'S01' } } }))
    act(() => x.h.current.mutate(NUEVOS))
    await waitFor(() => expect(x.h.current.error).toBeInstanceOf(ErrorDeApi))
    expect((x.h.current.error as ErrorDeApi).error.campos!.map((c) => c.mensaje)).toEqual([expect.stringContaining('626 · Confianza'), expect.stringContaining('S01 · Sin efectos')])
  })
  it('sin datos todavía, lo que se veía va nulo', async () => {
    const x = abrir([])
    x.contesta(() => json(200, {}))
    act(() => x.h.current.mutate(NUEVOS))
    await waitFor(() => expect(x.guardo).toHaveBeenCalled())
    expect(x.cuerpos).toMatchObject([{ visto: { rfc: null, correo: null } }])
  })
  it('si otra persona los cambió, lo dice en su campo; volver a guardar manda los que ya vio', async () => {
    const x = abrir([{ id: 'v1', ...DATOS }])
    const vigentes = { id: 'v2', ...DATOS, rfc: 'EEMA800101CD2', actualizadoEn: '2026-12-27T18:00:00.000Z' }
    x.contesta(() => json(409, { codigo: 'TITULAR_CAMBIO', mensaje: 'Otra persona cambió los datos de facturación.', detalles: { campos: ['rfc'], vigentes } }))
    act(() => x.h.current.mutate(NUEVOS))
    await waitFor(() => expect(x.h.current.error).toBeInstanceOf(ErrorDeApi))
    expect((x.h.current.error as ErrorDeApi).error.campos).toEqual([{ campo: 'rfc', codigo: 'cambio', mensaje: 'Otra persona lo cambió. Ahora dice: EEMA800101CD2. Revísalo y vuelve a guardar.' }])
    expect(x.guardo).not.toHaveBeenCalled()
    expect([['titular', 'maria'], ['facturas', { estado: 'por_atender' }, 1], ['ticket', 't1']].map((c) => x.clientes.getQueryState(c)!.isInvalidated)).toEqual([true, true, true])
    x.contesta(() => json(200, {}))
    act(() => x.h.current.mutate(NUEVOS))
    await waitFor(() => expect(x.guardo).toHaveBeenCalled())
    expect(x.cuerpos.at(-1)).toEqual({ ...NUEVOS, visto: { ...DATOS, rfc: 'EEMA800101CD2' } })
  })
})
