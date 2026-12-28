import { afterEach, describe, expect, it, vi } from 'vitest'

// Revisión de la 044: pdf.js no escucha el error de un trabajador que se le da por `port`. Si el navegador no lo deja cargar, la lectura se quedaba
// esperando para siempre. Aquí el trabajador y pdf.js son de mentira; el e2e bloquea el de verdad.
class Trabajador extends EventTarget {
  static ultimo: Trabajador
  static alCrear: () => void = () => undefined
  terminado = false
  constructor() { super(); Trabajador.alCrear(); Trabajador.ultimo = this }
  terminate() { this.terminado = true }
}
const nunca = () => new Promise<never>(() => undefined)
let documento: () => Promise<unknown> = nunca
vi.mock('pdfjs-dist/legacy/build/pdf.worker.mjs?worker', () => ({ default: Trabajador }))
vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({
  VerbosityLevel: { ERRORS: 0 }, PDFWorker: { create: () => ({ destroy: () => undefined }) },
  // `destroy` tampoco contesta si el trabajador no arrancó.
  getDocument: () => ({ promise: documento(), destroy: nunca }),
}))
const { leerPdf, LectorCaido } = await import('./pdf')
const archivo = () => new Blob(['%PDF-1.4 inventado'])
afterEach(() => { documento = nunca; Trabajador.alCrear = () => undefined; vi.useRealTimers() })

describe('leerPdf', () => {
  it('el trabajador no carga: lo dice, no se queda esperando', async () => {
    const p = leerPdf(archivo())
    setTimeout(() => Trabajador.ultimo.dispatchEvent(new Event('error')), 0)
    await expect(p).rejects.toBeInstanceOf(LectorCaido)
    expect(Trabajador.ultimo.terminado).toBe(true)
  })
  it('ni siquiera se puede crear: igual', async () => {
    Trabajador.alCrear = () => { throw new Error('bloqueado') }
    await expect(leerPdf(archivo())).rejects.toBeInstanceOf(LectorCaido)
  })
  it('no contesta nunca: tiene un tope', async () => {
    vi.useFakeTimers()
    const p = leerPdf(archivo())
    const fin = expect(p).rejects.toBeInstanceOf(LectorCaido)
    await vi.advanceTimersByTimeAsync(30_000)
    await fin
    expect(Trabajador.ultimo.terminado).toBe(true)
  })
  it('se cierra el diálogo a media lectura: el trabajador se termina', async () => {
    const c = new AbortController()
    const p = leerPdf(archivo(), c.signal)
    await Promise.resolve()
    c.abort()
    await expect(p).rejects.toBeInstanceOf(LectorCaido)
    expect(Trabajador.ultimo.terminado).toBe(true)
  })
  it('un PDF dañado, o un archivo que no se puede leer, no es culpa del lector', async () => {
    documento = () => Promise.reject(new Error('dañado'))
    await expect(leerPdf(archivo())).resolves.toBeNull()
    const roto = archivo()
    roto.arrayBuffer = () => Promise.reject(new Error('ya no está'))
    await expect(leerPdf(roto)).resolves.toBeNull()
    expect(Trabajador.ultimo.terminado).toBe(true)
  })
})
