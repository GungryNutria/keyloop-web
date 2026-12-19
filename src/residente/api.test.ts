import { afterEach, describe, expect, it, vi } from 'vitest'
import { crearClienteResidente, descargarTicket, ELEGIR_TITULAR, eventosResidente, SESION_VENCIDA } from './api'

function respuesta(estado: number, cuerpo?: unknown) {
  return () =>
    Promise.resolve(
      new Response(cuerpo === undefined ? null : JSON.stringify(cuerpo), {
        status: estado,
        headers: { 'content-type': 'application/json' },
      }),
    )
}

const NO_AUTENTICADO = { codigo: 'NO_AUTENTICADO', mensaje: 'Inicia sesión para continuar.' }

// Anota qué eventos de sesión del residente dispara una llamada.
async function eventosDe(llamada: () => Promise<unknown>) {
  const vistos: string[] = []
  const a = () => vistos.push(SESION_VENCIDA)
  const b = () => vistos.push(ELEGIR_TITULAR)
  eventosResidente.addEventListener(SESION_VENCIDA, a)
  eventosResidente.addEventListener(ELEGIR_TITULAR, b)
  try {
    await llamada().catch(() => undefined)
  } finally {
    eventosResidente.removeEventListener(SESION_VENCIDA, a)
    eventosResidente.removeEventListener(ELEGIR_TITULAR, b)
  }
  return vistos
}

const cliente = (fetch: () => Promise<Response>) => crearClienteResidente('http://api.prueba', fetch)

describe('cliente del residente: eventos de sesión', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('401 al entrar (POST /residente/sesion) es contraseña incorrecta, no sesión vencida', async () => {
    const c = cliente(respuesta(401, { codigo: 'CONTRASENA_INCORRECTA', mensaje: 'x' }))
    expect(await eventosDe(() => c.POST('/api/v1/residente/sesion', { body: { celular: '5512345678', contrasena: 'x' } }))).toEqual([])
  })

  it('401 en /residente/yo lo atiende el guardián de rutas, no el aviso', async () => {
    const c = cliente(respuesta(401, NO_AUTENTICADO))
    expect(await eventosDe(() => c.GET('/api/v1/residente/yo'))).toEqual([])
  })

  it('401 al eliminar la cuenta es contraseña incorrecta', async () => {
    const c = cliente(respuesta(401, { codigo: 'CONTRASENA_INCORRECTA', mensaje: 'x' }))
    expect(await eventosDe(() => c.POST('/api/v1/residente/cuenta/eliminar', { body: { contrasena: 'x' } }))).toEqual([])
  })

  it('401 en las rutas de entrada (acceso/*) no avisa', async () => {
    const c = cliente(respuesta(401, NO_AUTENTICADO))
    expect(await eventosDe(() => c.POST('/api/v1/residente/acceso/celular', { body: { celular: '5512345678' } }))).toEqual([])
  })

  it('401 en tickets avisa que la sesión venció', async () => {
    const c = cliente(respuesta(401, NO_AUTENTICADO))
    expect(await eventosDe(() => c.GET('/api/v1/residente/tickets'))).toEqual([SESION_VENCIDA])
  })

  it('401 al bajar el PDF de un ticket también avisa', async () => {
    vi.stubGlobal('fetch', respuesta(401, NO_AUTENTICADO))
    expect(await eventosDe(() => descargarTicket('c2222222-0000-4000-8000-000000000001', 1342))).toEqual([SESION_VENCIDA])
  })

  it('409 ELEGIR_TITULAR pide elegir titular; otro 409 no', async () => {
    expect(await eventosDe(() => cliente(respuesta(409, { codigo: 'ELEGIR_TITULAR', mensaje: 'x' })).GET('/api/v1/residente/inicio'))).toEqual([ELEGIR_TITULAR])
    expect(await eventosDe(() => cliente(respuesta(409, { codigo: 'CUENTA_YA_EXISTE', mensaje: 'x' })).GET('/api/v1/residente/inicio'))).toEqual([])
  })

  it('manda la cookie siempre (credentials: include)', async () => {
    let credenciales: RequestCredentials | undefined
    const c = crearClienteResidente('http://api.prueba', (r: RequestInfo | URL) => {
      credenciales = (r as Request).credentials
      return respuesta(200, {})()
    })
    await c.GET('/api/v1/residente/inicio')
    expect(credenciales).toBe('include')
  })
})

describe('crear contraseña: aceptaAvisos (spec 021, W3)', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

  // `apiR` toma `fetch` al cargar el módulo: se sustituye antes de importarlo de nuevo.
  async function cuerpoDe(proposito: 'activar' | 'recuperar', aceptaAvisos: boolean) {
    const pedidos: unknown[] = []
    vi.stubGlobal('fetch', async (r: Request) => {
      pedidos.push(await r.clone().json())
      return new Response(JSON.stringify({ celular: '5512345678', titulares: [], titularActivoId: null, requiereElegirTitular: false }), { status: 200, headers: { 'content-type': 'application/json' } })
    })
    // La app usa rutas relativas (mismo origen); en Node, `Request` las exige absolutas.
    const Base = globalThis.Request
    vi.stubGlobal('Request', class extends Base { constructor(url: string, init?: RequestInit) { super(new URL(url, 'http://localhost'), init) } })
    vi.resetModules()
    const { acceso } = await import('./api')
    await acceso.crearContrasena('5512345678', proposito, 'verif-demo', 'Nueva-clave-9', aceptaAvisos)
    return pedidos[0]
  }

  it('al recuperar nunca manda aceptaAvisos, aunque llegue en true', async () => {
    expect(await cuerpoDe('recuperar', true)).toEqual({ celular: '5512345678', proposito: 'recuperar', verificacion: 'verif-demo', contrasena: 'Nueva-clave-9' })
  })

  it('al activar con la casilla marcada lo manda en true; desmarcada no lo manda', async () => {
    expect(await cuerpoDe('activar', true)).toEqual({ celular: '5512345678', proposito: 'activar', verificacion: 'verif-demo', contrasena: 'Nueva-clave-9', aceptaAvisos: true })
    expect(await cuerpoDe('activar', false)).not.toHaveProperty('aceptaAvisos')
  })
})
