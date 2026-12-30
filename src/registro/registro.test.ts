// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErrorDeApi, errorDeRed } from '../api/errores'
import { RegistroNoVigente, type Vista } from './api'
import { borrarEnlace, tomarEnlace } from './enlace'
import { crearPermisoDeFirma } from './firma'
import { crearLector } from './lector'
import { esTope, ESPERA_MS, falloDelRegistro, NoSeSubio, subirConCuidado, VUELTAS } from './subida'
import { bloqueoDeDocumentos, entradasHasta, erroresDeLaApi, pasoVisible, porGuardar, revisarDatos, type Datos } from './textos'

// Spec 051 (T-3): lo que no necesita pantalla. Personas y enlaces inventados.
const api = vi.hoisted(() => ({ subir: vi.fn(), pedirFirma: vi.fn() }))
vi.mock('./api', async (original) => ({ ...(await original<typeof import('./api')>()), ...api }))

const TOKEN = 'inventado-'.padEnd(43, 'Ab_9')
const mal = (estado: number, codigo: string, detalles?: Record<string, unknown>) => new ErrorDeApi(estado, { codigo, mensaje: 'De la API.', detalles })
const vista = (x: Partial<Vista> = {}, ids: string[] = []): Vista => ({
  estado: 'llenando', privada: 'Demo Norte', tipo: 'residente', unidad: 'UNO-A-102', venceEn: '2030-12-31T17:40:00.000Z', paso: 'documentos',
  datos: { nombre: 'María Ejemplo', celular: '8110000001', correo: null, tenencia: 'propietario', razonSocial: null, puesto: null, alumno: null, nivel: null, escuela: null }, vehiculos: [],
  documentos: { requeridos: ['ine'], faltan: ids.length ? [] : ['ine'], subidos: ids.map((id) => ({ id, clase: 'ine', origen: 'pdf', paginas: null, subidoEn: '2026-12-29T17:28:00.000Z' })) }, firmas: [], firmasPendientes: [], codigo: null, ...x,
})
beforeEach(() => { api.subir.mockReset(); api.pedirFirma.mockReset() })
afterEach(() => { vi.useRealTimers(); borrarEnlace() })

describe('el enlace', () => {
  const en = (url: string) => window.history.replaceState(null, '', url)
  it('sale de la dirección en el momento y se guarda solo con su vencimiento, en la pestaña', () => {
    en(`/registro#${TOKEN}`)
    expect(tomarEnlace()).toEqual({ en: 'bueno', token: TOKEN })
    expect(window.location.href).not.toContain(TOKEN)
    expect(Object.keys(JSON.parse(sessionStorage.getItem('registro.enlace')!) as object)).toEqual(['token', 'venceEn'])
    expect(localStorage).toHaveLength(0)
    // Al recargar.
    expect(tomarEnlace()).toEqual({ en: 'bueno', token: TOKEN })
  })
  it('vencido se borra; mal escrito no se guarda; sin nada, se pide abrirlo otra vez', () => {
    sessionStorage.setItem('registro.enlace', JSON.stringify({ token: TOKEN, venceEn: '2020-01-01T00:00:00.000Z' }))
    expect(tomarEnlace()).toEqual({ en: 'no sirve' })
    expect(sessionStorage).toHaveLength(0)
    expect(tomarEnlace()).toEqual({ en: 'ninguno' })
    // El de antes tampoco se queda: puede ser de otra persona.
    sessionStorage.setItem('registro.enlace', JSON.stringify({ token: TOKEN, venceEn: '2099-01-01T00:00:00.000Z' }))
    en('/registro#hola')
    expect(tomarEnlace()).toEqual({ en: 'no sirve' })
    expect(sessionStorage).toHaveLength(0)
    sessionStorage.setItem('registro.enlace', '{')
    expect(tomarEnlace()).toEqual({ en: 'ninguno' })
  })
})

describe('subir con cuidado', () => {
  const archivos = { pdf: new Blob(['%PDF-']) }
  const mandar = (releer: () => Promise<Vista>, x = {}, reemplaza?: string) => subirConCuidado(TOKEN, { clase: 'ine', reemplaza }, archivos, x, releer)
  const nunca = () => Promise.reject(new Error('no debía preguntar'))

  it('sin lugar: el mismo archivo, cada 10 segundos o lo que pida la API, y con límite', async () => {
    vi.useFakeTimers()
    const onEspera = vi.fn()
    api.subir.mockRejectedValueOnce(mal(429, 'SUBIDAS_OCUPADAS')).mockRejectedValueOnce(mal(429, 'SUBIDAS_OCUPADAS', { reintentarEn: 25 })).mockResolvedValueOnce(vista({}, ['n1']))
    const p = mandar(nunca, { onEspera })
    await vi.advanceTimersByTimeAsync(ESPERA_MS - 1)
    expect(api.subir).toHaveBeenCalledTimes(1)
    expect(onEspera).toHaveBeenLastCalledWith(expect.stringMatching(/^Hay muchas personas subiendo/))
    await vi.advanceTimersByTimeAsync(1)
    expect(api.subir).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(24_999)
    expect(api.subir).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(1)
    expect((await p).documentos.faltan).toEqual([])
    expect(onEspera).toHaveBeenLastCalledWith(null)
    expect(api.subir.mock.calls.every((c) => c[2] === archivos)).toBe(true)

    api.subir.mockReset().mockRejectedValue(mal(429, 'SUBIDAS_OCUPADAS'))
    const q = mandar(nunca).catch((e: unknown) => e)
    await vi.advanceTimersByTimeAsync(ESPERA_MS * (VUELTAS + 3))
    expect(falloDelRegistro(await q, 'pdf')).toMatchObject({ texto: 'Hay muchas personas subiendo. Espera un momento y reintenta.', reintenta: true })
    expect(api.subir).toHaveBeenCalledTimes(VUELTAS + 1)
  })
  it('cancelar mientras espera lugar ya no vuelve a mandar', async () => {
    vi.useFakeTimers()
    api.subir.mockRejectedValue(mal(429, 'SUBIDAS_OCUPADAS'))
    const c = new AbortController()
    const p = mandar(nunca, { senal: c.signal }).catch((e: unknown) => e)
    await vi.advanceTimersByTimeAsync(1_000)
    c.abort()
    expect(await p).toMatchObject({ name: 'AbortError' })
    await vi.advanceTimersByTimeAsync(60_000)
    expect(api.subir).toHaveBeenCalledTimes(1)
  })
  it.each([['sin respuesta', errorDeRed()], ['502', mal(502, 'ERROR')], ['504', mal(504, 'ERROR')], ['cortada', mal(400, 'SOLICITUD_CORTADA')], ['agotadas', mal(409, 'SUBIDAS_AGOTADAS')]])('%s: pregunta antes de decir que falló', async (_, error) => {
    api.subir.mockRejectedValue(error)
    expect((await mandar(async () => vista({}, ['n1']))).documentos.subidos).toHaveLength(1)
    // Al reemplazar, el de antes no es el nuevo.
    expect(await mandar(async () => vista({}, ['viejo']), {}, 'viejo').catch((e: unknown) => e)).toBeInstanceOf(NoSeSubio)
    // Sin poder preguntar, no se afirma que falló.
    const e = await mandar(() => Promise.reject(errorDeRed())).catch((y: unknown) => y)
    expect(e).toBe(error)
  })
  it('ya hay otro archivo: se lee la lista y no se da por subido', async () => {
    api.subir.mockRejectedValue(mal(409, 'DOCUMENTO_YA_EXISTE'))
    const e = await mandar(async () => vista({}, ['otro'])).catch((y: unknown) => y)
    expect(falloDelRegistro(e, 'pdf')).toMatchObject({ texto: 'Ya habías subido uno. Si quieres cambiarlo, toca Reemplazar.', reintenta: false, dudoso: false })
  })
  it('sin almacén o con un archivo que no sirve no hay nada que preguntar; un registro que murió sale tal cual', async () => {
    for (const e of [mal(503, 'ALMACEN_NO_DISPONIBLE'), mal(422, 'PDF_INVALIDO'), new RegistroNoVigente()]) {
      api.subir.mockRejectedValue(e)
      expect(await mandar(nunca).catch((y: unknown) => y)).toBe(e)
    }
    api.subir.mockRejectedValue(errorDeRed())
    expect(await mandar(() => Promise.reject(new RegistroNoVigente())).catch((y: unknown) => y)).toBeInstanceOf(RegistroNoVigente)
  })
  it('terminado mientras tanto: gana el registro terminado', async () => {
    api.subir.mockRejectedValue(mal(409, 'REGISTRO_TERMINADO'))
    expect((await mandar(async () => vista({ estado: 'terminado', codigo: '042913' }))).codigo).toBe('042913')
  })
  it('lo que se dice', () => {
    expect(falloDelRegistro(mal(429, 'DEMASIADOS_INTENTOS', { reintentarEn: 290 }), 'fotos')).toMatchObject({ texto: 'Demasiados intentos. Espera 5 minutos y vuelve a intentar, o pide ayuda en la caja.', reintenta: true })
    expect(falloDelRegistro(errorDeRed(), 'fotos')).toMatchObject({ dudoso: true, reintenta: true })
    expect(falloDelRegistro(new NoSeSubio(errorDeRed()), 'fotos')).toMatchObject({ dudoso: false, texto: 'Tus fotos siguen aquí. Revisa tu internet y reintenta.' })
    expect(esTope(new NoSeSubio(mal(409, 'SUBIDAS_AGOTADAS')))).toBe(true)
  })
})

describe('el enlace de firma', () => {
  it('uno para todo, sin pedir dos a la vez; con un 410 de /firma, otro y se repite lo mismo', async () => {
    let n = 0
    api.pedirFirma.mockImplementation(async () => ({ token: `e${++n}` }))
    const permiso = crearPermisoDeFirma(TOKEN)
    expect(await Promise.all([permiso(async (e) => e), permiso(async (e) => e)])).toEqual(['e1', 'e1'])
    const vencido = async (e: string) => { if (e === 'e1') throw mal(410, 'ENLACE_NO_VIGENTE'); return e }
    expect(await Promise.all([permiso(vencido), permiso(vencido)])).toEqual(['e2', 'e2'])
    expect(api.pedirFirma).toHaveBeenCalledTimes(2)
  })
  it('al firmar no se repite con otro enlace: el 410 regresa y el siguiente uso ya pide uno nuevo', async () => {
    let n = 0
    api.pedirFirma.mockImplementation(async () => ({ token: `e${++n}` }))
    const permiso = crearPermisoDeFirma(TOKEN)
    const firma = vi.fn(async () => { throw mal(410, 'ENLACE_NO_VIGENTE') })
    await expect(permiso(firma, { sinRepetir: true })).rejects.toMatchObject({ estado: 410 })
    expect(firma).toHaveBeenCalledTimes(1)
    expect(await permiso(async (e) => e)).toBe('e2')
  })
  it('si no se pudo pedir, la siguiente vez se pide otra vez', async () => {
    api.pedirFirma.mockRejectedValueOnce(errorDeRed()).mockResolvedValueOnce({ token: 'e1' })
    const permiso = crearPermisoDeFirma(TOKEN)
    await expect(permiso(async (e) => e)).rejects.toBeInstanceOf(ErrorDeApi)
    expect(await permiso(async (e) => e)).toBe('e1')
  })
})

describe('los pasos', () => {
  it('nunca más allá del primero incompleto, y tres sin documentos', () => {
    expect(pasoVisible(vista(), 'firmas')).toBe('documentos')
    expect(pasoVisible(vista(), 'datos')).toBe('datos')
    expect(pasoVisible(vista({ tipo: 'proveedor', paso: 'firmas' }), 'documentos')).toBe('firmas')
  })
  it('el historial trae los pasos de antes; al recargar no se repiten', () => {
    expect(entradasHasta(vista(), {})).toEqual([[{ paso: 'datos' }, true], [{ paso: 'vehiculos', desde: 'datos' }, false], [{ paso: 'documentos', desde: 'vehiculos' }, false]])
    expect(entradasHasta(vista(), { paso: 'documentos', desde: 'vehiculos' })).toEqual([[{ paso: 'documentos', desde: 'vehiculos' }, true]])
    expect(entradasHasta(vista({ paso: 'vehiculos' }), { paso: 'firmas', desde: 'documentos', ver: 'reglamento' })).toEqual([[{ paso: 'vehiculos' }, true]])
  })
  it('sin almacén, pero con todo subido, se puede seguir', () => {
    expect(bloqueoDeDocumentos(vista({}, ['n1']), { subiendo: false, caido: true })).toBeNull()
    expect(bloqueoDeDocumentos(vista(), { subiendo: false, caido: false })).toBe('Para seguir, sube la INE.')
  })
})

describe('tus datos', () => {
  const d: Datos = { nombre: ' María Ejemplo ', celular: '8110000001', correo: 'MARIA@correo.example', tenencia: 'inquilino', razonSocial: 'Jardines', puesto: 'docente', alumno: 'Leo', nivel: 'kinder', escuela: 'Escuela Ejemplo' }
  it('solo viaja lo de su tipo y, en escolar, lo de su relación', () => {
    const base = { nombre: 'María Ejemplo', celular: '8110000001', correo: 'maria@correo.example', tenencia: null, razonSocial: null, puesto: null, alumno: null, nivel: null, escuela: null }
    expect(porGuardar('residente', d)).toEqual({ ...base, tenencia: 'inquilino' })
    expect(porGuardar('proveedor', d)).toEqual({ ...base, razonSocial: 'Jardines' })
    expect(porGuardar('escolar', d)).toEqual({ ...base, puesto: 'docente', escuela: 'Escuela Ejemplo' })
    expect(porGuardar('escolar', { ...d, puesto: 'padre de familia' })).toEqual({ ...base, puesto: 'padre de familia', alumno: 'Leo', nivel: 'kinder' })
  })
  it('qué falta, por tipo y en el orden en que se ve', () => {
    const vacio = Object.fromEntries(Object.keys(d).map((k) => [k, ''])) as Datos
    expect(Object.keys(revisarDatos('residente', vacio))).toEqual(['nombre', 'celular', 'tenencia'])
    expect(Object.keys(revisarDatos('proveedor', { ...vacio, correo: 'x' }))).toEqual(['nombre', 'celular', 'correo'])
    expect(Object.keys(revisarDatos('escolar', vacio))).toEqual(['nombre', 'celular', 'alta-relacion'])
    expect(Object.keys(revisarDatos('escolar', { ...d, puesto: 'padre de familia', alumno: '', nivel: '' }))).toEqual(['alumno', 'nivel'])
    expect(revisarDatos('residente', { ...d, celular: '0'.repeat(10) })).toEqual({ celular: 'Escribe los 10 dígitos de tu teléfono.' })
  })
  it('los campos que rechaza la API, con las palabras de esta página', () => {
    const e = new ErrorDeApi(400, { codigo: 'VALIDACION', mensaje: '', campos: [{ campo: 'puesto', codigo: 'requerido', mensaje: 'x' }, { campo: 'celular', codigo: 'invalido', mensaje: 'x' }] })
    expect(Object.keys(erroresDeLaApi(e))).toEqual(['celular', 'alta-relacion'])
    expect(erroresDeLaApi(errorDeRed())).toEqual({})
  })
})

describe('releer y releerDeNuevo', () => {
  /** Cada petición se contesta a mano y trae su número. */
  const lector = () => {
    const pedidas: { bien: () => void; mal: () => void }[] = []
    const l = crearLector(() => new Promise<number>((ok, no) => { const n = pedidas.length + 1; pedidas.push({ bien: () => ok(n), mal: () => no(new Error('sin red')) }) }))
    return { ...l, pedidas }
  }
  it('`releer` comparte la que está en curso; `releerDeNuevo` espera y pide otra, aunque la primera falle', async () => {
    for (const como of ['bien', 'mal'] as const) {
      const { releer, releerDeNuevo, pedidas } = lector()
      const a = releer().catch(() => 'falló')
      const b = releer().catch(() => 'falló')
      const nueva = releerDeNuevo()
      expect(pedidas).toHaveLength(1)
      pedidas[0]![como]()
      expect(await a).toBe(await b)
      await vi.waitFor(() => expect(pedidas).toHaveLength(2))
      pedidas[1]!.bien()
      expect(await nueva).toBe(2)
    }
  })
  it('dos que esperan a la vez comparten la siguiente; quien llega con esa en camino pide otra', async () => {
    const { releer, releerDeNuevo, pedidas } = lector()
    void releer()
    const b = releerDeNuevo()
    const c = releerDeNuevo()
    pedidas[0]!.bien()
    await vi.waitFor(() => expect(pedidas).toHaveLength(2))
    const d = releerDeNuevo()
    pedidas[1]!.bien()
    expect(await Promise.all([b, c])).toEqual([2, 2])
    await vi.waitFor(() => expect(pedidas).toHaveLength(3))
    pedidas[2]!.bien()
    expect(await d).toBe(3)
  })
})
