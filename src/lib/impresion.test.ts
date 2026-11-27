// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErrorDeApi } from '../api/errores'
import { imprimirPdf, imprimirTicket } from './impresion'

beforeEach(() => {
  vi.useFakeTimers()
  URL.createObjectURL = vi.fn(() => 'blob:prueba')
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

// jsdom no carga PDFs: se simula la carga del iframe y se observa print().
function cargarIframe(print: () => void) {
  const marco = document.querySelector('iframe')!
  Object.defineProperty(marco, 'contentWindow', { value: { focus: vi.fn(), print } })
  marco.dispatchEvent(new Event('load'))
}

describe('imprimirPdf (opción a: iframe oculto y print)', () => {
  it('carga el PDF en un iframe oculto, imprime y lo limpia después', async () => {
    const print = vi.fn()
    const promesa = imprimirPdf(new Blob(['%PDF'], { type: 'application/pdf' }))
    const marco = document.querySelector('iframe')!
    expect(marco.getAttribute('aria-hidden')).toBe('true')
    expect(marco.src).toBe('blob:prueba')
    cargarIframe(print)
    await promesa
    expect(print).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(60_000)
    expect(document.querySelector('iframe')).toBeNull()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:prueba')
  })

  it('rechaza y limpia si el PDF no carga a tiempo', async () => {
    const promesa = imprimirPdf(new Blob(['x']))
    const rechazo = expect(promesa).rejects.toThrow('no cargó')
    vi.advanceTimersByTime(15_000)
    await rechazo
    expect(document.querySelector('iframe')).toBeNull()
  })

  it('rechaza si print falla', async () => {
    const promesa = imprimirPdf(new Blob(['x']))
    const rechazo = expect(promesa).rejects.toThrow('sin impresora')
    cargarIframe(() => {
      throw new Error('sin impresora')
    })
    await rechazo
    expect(document.querySelector('iframe')).toBeNull()
  })
})

describe('imprimirTicket', () => {
  it('pide el PDF del ticket por su ruta del contrato y lo manda a imprimir', async () => {
    const fetchFalso = vi.fn(() => Promise.resolve(new Response(new Blob(['%PDF']), { status: 200 })))
    vi.stubGlobal('fetch', fetchFalso)
    const promesa = imprimirTicket('t-1')
    await vi.waitFor(() => expect(document.querySelector('iframe')).not.toBeNull())
    cargarIframe(vi.fn())
    await promesa
    expect(fetchFalso).toHaveBeenCalledWith('/api/v1/tickets/t-1/pdf', { credentials: 'same-origin' })
  })

  it('con un error de la API rechaza con su mensaje, para ofrecer "Reimprimir"', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(new Response(JSON.stringify({ codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' }), { status: 404 })),
      ),
    )
    await expect(imprimirTicket('x')).rejects.toBeInstanceOf(ErrorDeApi)
    await expect(imprimirTicket('x')).rejects.toMatchObject({ estado: 404, error: { codigo: 'NO_ENCONTRADO' } })
  })

  it('sin red rechaza con SIN_CONEXION', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))))
    await expect(imprimirTicket('x')).rejects.toMatchObject({ estado: 0, error: { codigo: 'SIN_CONEXION' } })
  })
})
