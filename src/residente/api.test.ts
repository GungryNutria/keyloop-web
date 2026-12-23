import { afterEach, describe, expect, it, vi } from 'vitest'
import { ACEPTAR_AVISO, crearClienteResidente, descargarTicket, ELEGIR_TITULAR, eventosResidente, SESION_VENCIDA } from './api'
import { AVISO_VIGENTE } from './aviso-privacidad/versiones'
import { TERMINOS_CONDICIONES_VIGENTES } from './terminos/versiones'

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
  const c = () => vistos.push(ACEPTAR_AVISO)
  eventosResidente.addEventListener(SESION_VENCIDA, a)
  eventosResidente.addEventListener(ELEGIR_TITULAR, b)
  eventosResidente.addEventListener(ACEPTAR_AVISO, c)
  try {
    await llamada().catch(() => undefined)
  } finally {
    eventosResidente.removeEventListener(SESION_VENCIDA, a)
    eventosResidente.removeEventListener(ELEGIR_TITULAR, b)
    eventosResidente.removeEventListener(ACEPTAR_AVISO, c)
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

  it('401 al cambiar la contraseña con la actual incorrecta no es sesión vencida (spec 031, AC-17)', async () => {
    const c = cliente(respuesta(401, { codigo: 'CONTRASENA_INCORRECTA', mensaje: 'x' }))
    expect(await eventosDe(() => c.POST('/api/v1/residente/cuenta/contrasena', { body: { actual: 'x', nueva: 'y' } }))).toEqual([])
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

  it('409 ACEPTAR_AVISO (spec 023) pide aceptar el aviso; AVISO_DESACTUALIZADO lo atiende la pantalla, no la compuerta', async () => {
    expect(await eventosDe(() => cliente(respuesta(409, { codigo: 'ACEPTAR_AVISO', mensaje: 'x' })).GET('/api/v1/residente/adeudo'))).toEqual([ACEPTAR_AVISO])
    expect(await eventosDe(() => cliente(respuesta(409, { codigo: 'AVISO_DESACTUALIZADO', mensaje: 'x' })).POST('/api/v1/residente/aviso-privacidad', { body: { version: 'x', sha256: 'y' } }))).toEqual([])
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

  const aviso = { version: AVISO_VIGENTE.version, sha256: AVISO_VIGENTE.sha256 }
  // Spec 025 (T-5): los términos y condiciones vigentes del manifiesto, también solo al activar.
  const terminos = { version: TERMINOS_CONDICIONES_VIGENTES.version, sha256: TERMINOS_CONDICIONES_VIGENTES.sha256 }

  it('al recuperar nunca manda aceptaAvisos ni avisoPrivacidad, aunque llegue en true', async () => {
    expect(await cuerpoDe('recuperar', true)).toEqual({ celular: '5512345678', proposito: 'recuperar', verificacion: 'verif-demo', contrasena: 'Nueva-clave-9' })
  })

  it('al activar con la casilla marcada lo manda en true; desmarcada no lo manda', async () => {
    expect(await cuerpoDe('activar', true)).toEqual({ celular: '5512345678', proposito: 'activar', verificacion: 'verif-demo', contrasena: 'Nueva-clave-9', aceptaAvisos: true, avisoPrivacidad: aviso, terminos })
    expect(await cuerpoDe('activar', false)).not.toHaveProperty('aceptaAvisos')
  })

  it('al activar manda la versión y el sha256 vigentes del aviso (spec 023, AC-15) y de los T&C (spec 025, T-5)', async () => {
    expect(await cuerpoDe('activar', false)).toEqual({ celular: '5512345678', proposito: 'activar', verificacion: 'verif-demo', contrasena: 'Nueva-clave-9', avisoPrivacidad: aviso, terminos })
    expect(terminos).toEqual({ version: '2026-12-21', sha256: 'b866e8056fcf1a92cdcf05917ba0c7bda4b8b51bcf51c8295d060311e8e6decb' })
  })
})

describe('Pagar: el POST /residente/pagos (spec 020 F2, T-2b; mutante M1 del tester)', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

  it('manda solo la versión vigente de los términos y condiciones del portal y la Idempotency-Key del intento', async () => {
    const pedidos: { cuerpo: unknown; llave: string | null; metodo: string; ruta: string }[] = []
    vi.stubGlobal('fetch', async (r: Request) => {
      pedidos.push({ cuerpo: await r.clone().json(), llave: r.headers.get('Idempotency-Key'), metodo: r.method, ruta: new URL(r.url).pathname })
      return new Response(JSON.stringify({ id: 'p1' }), { status: 201, headers: { 'content-type': 'application/json' } })
    })
    const Base = globalThis.Request
    vi.stubGlobal('Request', class extends Base { constructor(url: string, init?: RequestInit) { super(new URL(url, 'http://localhost'), init) } })
    vi.resetModules()
    const { pagos } = await import('./api')
    await pagos.crear('llave-demo-1')
    await pagos.crear('llave-demo-2', ['tag-1'])
    await pagos.crear('llave-demo-3', [])
    const cuerpo = (extra: object) => ({ terminos: { version: TERMINOS_CONDICIONES_VIGENTES.version }, ...extra })
    // `null`: la selección del servidor (Q-3 B); con anualidad, `anual`; sin ninguna, `anual: []` (no la de una división pendiente).
    expect(pedidos).toEqual([
      { metodo: 'POST', ruta: '/api/v1/residente/pagos', llave: 'llave-demo-1', cuerpo: cuerpo({}) },
      { metodo: 'POST', ruta: '/api/v1/residente/pagos', llave: 'llave-demo-2', cuerpo: cuerpo({ anual: ['tag-1'] }) },
      { metodo: 'POST', ruta: '/api/v1/residente/pagos', llave: 'llave-demo-3', cuerpo: cuerpo({ anual: [] }) },
    ])
  })

  // Con keyloop-api #118, otra versión (la vieja de `TERMINOS_PAGO_VIGENTES`, 2026-12-19, o una escrita a mano) da 409 en todo Pagar.
  it('la versión de los términos sale del manifiesto de los T&C del portal, no de una copia', async () => {
    const cuerpos: { terminos: { version: string } }[] = []
    vi.stubGlobal('fetch', async (r: Request) => {
      cuerpos.push(await r.clone().json())
      return new Response(JSON.stringify({ id: 'p1' }), { status: 201, headers: { 'content-type': 'application/json' } })
    })
    const Base = globalThis.Request
    vi.stubGlobal('Request', class extends Base { constructor(url: string, init?: RequestInit) { super(new URL(url, 'http://localhost'), init) } })
    vi.resetModules()
    vi.doMock('./terminos/versiones', () => ({ TERMINOS_CONDICIONES_VIGENTES: { version: '2099-01-31', sha256: 'f'.repeat(64) } }))
    try {
      const { pagos } = await import('./api')
      await pagos.crear('llave-demo-4')
    } finally {
      vi.doUnmock('./terminos/versiones')
    }
    expect(cuerpos.map((c) => c.terminos)).toEqual([{ version: '2099-01-31' }])
  })
})
