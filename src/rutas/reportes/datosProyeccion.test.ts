// @vitest-environment jsdom
import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../api/cliente'
import { opcionesProyeccion } from './datosProyeccion'
import type { Proyeccion } from './textosProyeccion'

// jsdom: en el entorno node TanStack se cree servidor y su gcTime por omisión ya es Infinity (la prueba no discriminaría).
vi.mock('../../api/cliente', () => ({ api: { POST: vi.fn(), GET: vi.fn() } }))

const dto = { corridaId: 'c1', alcance: 'privada', privadas: [], total: null, matriz: null, omitidas: [], supuestos: [] } as Proyeccion

afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('caché de la última corrida (spec 014, sin GET de la última corrida)', () => {
  it('sobrevive más de 5 min sin observadores (gcTime: Infinity): al volver a la pantalla sigue el resultado', () => {
    vi.useFakeTimers()
    const clientes = new QueryClient()
    const opciones = opcionesProyeccion('p1', 'privada')
    // La pantalla monta la consulta, el mutation la llena y la pantalla se desmonta.
    const quitar = new QueryObserver(clientes, opciones).subscribe(() => {})
    clientes.setQueryData(opciones.queryKey, dto)
    quitar()
    vi.advanceTimersByTime(6 * 60_000)
    expect(clientes.getQueryData(opciones.queryKey)).toEqual(dto)
  })

  it('un refetch no corre la proyección (skipToken): ninguna llamada a la API', async () => {
    // Sin reintentos: con skipToken el refetch se rechaza, y con 3 reintentos la prueba esperaría 7 s.
    const clientes = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const observador = new QueryObserver(clientes, opcionesProyeccion('p1', 'todas'))
    const quitar = observador.subscribe(() => {})
    await observador.refetch().catch(() => undefined)
    quitar()
    expect(api.POST).not.toHaveBeenCalled()
  })
})
