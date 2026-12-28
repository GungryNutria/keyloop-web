import { QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { faltanDocumentos } from './datos'

const get = vi.hoisted(() => vi.fn())
vi.mock('../../api/cliente', async (original) => ({ ...(await original<typeof import('../../api/cliente')>()), api: { GET: get } }))
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

const LISTA = { habilitado: true, acepta: [], requeridos: ['ine'], faltan: ['ine'], documentos: [] }
describe('al terminar un alta sin TAG: ¿siguen los documentos?', () => {
  it('si faltan, sí', async () => {
    get.mockResolvedValue({ data: LISTA, response: new Response() })
    expect(await faltanDocumentos(new QueryClient(), 'maria')).toBe(true)
  })
  it('si la API no contesta en unos segundos, el alta termina como siempre', async () => {
    vi.useFakeTimers()
    get.mockReturnValue(new Promise(() => {}))
    const r = vi.fn()
    void faltanDocumentos(new QueryClient(), 'maria').then(r)
    await vi.advanceTimersByTimeAsync(3_900)
    expect(r).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(200)
    expect(r).toHaveBeenCalledWith(false)
  })
})
