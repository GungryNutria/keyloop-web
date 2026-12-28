// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErrorDeApi } from '../api/errores'
import { ELEGIR_PRIVADA, eventosApi, NO_AUTENTICADO } from '../api/cliente'
import { subirFormulario } from './subirFormulario'

// Spec 045: subir con avance y poder cancelar. `fetch` no dice cuánto va subido; esto sí.
class Xhr {
  static ultimo: Xhr
  upload: { onprogress?: (e: { lengthComputable: boolean; loaded: number; total: number }) => void } = {}
  status = 0; responseText = ''; withCredentials = false; abortado = false
  onload?: () => void; onerror?: () => void; onabort?: () => void
  pedido: unknown[] = []; cuerpo: unknown
  constructor() { Xhr.ultimo = this }
  open(...x: unknown[]) { this.pedido = x }
  send(c: unknown) { this.cuerpo = c }
  abort() { this.abortado = true; this.onabort?.() }
  responde(status: number, cuerpo: string) { this.status = status; this.responseText = cuerpo; this.onload?.() }
}
beforeEach(() => { vi.stubGlobal('XMLHttpRequest', Xhr) })
afterEach(() => { vi.unstubAllGlobals() })
const error = (p: Promise<unknown>) => p.then(() => { throw new Error('debía fallar') }, (e: unknown) => e as ErrorDeApi)

describe('subirFormulario', () => {
  it('manda por POST, avisa el avance y devuelve lo que contesta la API', async () => {
    const avances: number[] = []
    const cuerpo = new FormData()
    const p = subirFormulario('/api/v1/x', cuerpo, { onAvance: (x) => avances.push(x) })
    Xhr.ultimo.upload.onprogress!({ lengthComputable: true, loaded: 1, total: 4 })
    Xhr.ultimo.upload.onprogress!({ lengthComputable: false, loaded: 2, total: 0 })
    Xhr.ultimo.responde(201, '{"a":1}')
    await expect(p).resolves.toEqual({ a: 1 })
    expect(Xhr.ultimo.pedido).toEqual(['POST', '/api/v1/x'])
    expect(Xhr.ultimo.cuerpo).toBe(cuerpo)
    expect(avances).toEqual([0.25])
  })
  it('un rechazo de la API, la red caída y lo que contesta el proxy', async () => {
    let p = subirFormulario('/x', new FormData())
    Xhr.ultimo.responde(422, '{"codigo":"PDF_INVALIDO","mensaje":"No."}')
    expect(await error(p)).toMatchObject({ estado: 422, error: { codigo: 'PDF_INVALIDO' } })
    p = subirFormulario('/x', new FormData())
    Xhr.ultimo.onerror!()
    expect(await error(p)).toMatchObject({ estado: 0 })
    p = subirFormulario('/x', new FormData())
    Xhr.ultimo.responde(413, '<html>413</html>')
    expect(await error(p)).toMatchObject({ estado: 413 })
    expect(await error(p)).toBeInstanceOf(ErrorDeApi)
  })
  it('cancelar corta el envío; ya cancelado, ni empieza', async () => {
    const c = new AbortController()
    const p = subirFormulario('/x', new FormData(), { senal: c.signal })
    c.abort()
    expect(await error(p)).toMatchObject({ name: 'AbortError' })
    expect(Xhr.ultimo.abortado).toBe(true)
    expect(await error(subirFormulario('/x', new FormData(), { senal: c.signal }))).toMatchObject({ name: 'AbortError' })
  })
  it('avisa como las demás llamadas que la sesión venció o que falta elegir privada', async () => {
    const vistos: string[] = []
    for (const n of [NO_AUTENTICADO, ELEGIR_PRIVADA]) eventosApi.addEventListener(n, () => vistos.push(n), { once: true })
    let p = subirFormulario('/x', new FormData())
    Xhr.ultimo.responde(401, '{"codigo":"NO_AUTENTICADO","mensaje":"x"}')
    await error(p)
    p = subirFormulario('/x', new FormData())
    Xhr.ultimo.responde(409, '{"codigo":"ELEGIR_PRIVADA","mensaje":"x"}')
    await error(p)
    expect(vistos).toEqual([NO_AUTENTICADO, ELEGIR_PRIVADA])
  })
})
