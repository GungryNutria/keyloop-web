import type { Page, Route } from '@playwright/test'

// API simulada para las E2E del shell: responde con la forma del contrato de keyloop-api (T-5),
// con las personas del escenario ficticio F1. No toca una API real ni una base de datos.

const EMPRESA = { id: 'e1', nombre: 'Accesos Demo' }
const PRIVADAS = {
  norte: { id: '11111111-1111-4111-8111-111111111111', nombre: 'Demo Norte' },
  sur: { id: '22222222-2222-4222-8222-222222222222', nombre: 'Demo Sur' },
  poniente: { id: '33333333-3333-4333-8333-333333333333', nombre: 'Demo Poniente' },
}

type Rol = 'cajero' | 'supervisor' | 'administrador' | 'operador'
interface Persona {
  id: string
  nombre: string
  rol: Rol
  privadas: (keyof typeof PRIVADAS)[]
}

export const PERSONAS: Record<string, Persona> = {
  'caja.norte': { id: 'u1', nombre: 'caja.norte', rol: 'cajero', privadas: ['norte'] },
  'caja.ambas': { id: 'u2', nombre: 'caja.ambas', rol: 'cajero', privadas: ['norte', 'sur'] },
  'super.norte': { id: 'u3', nombre: 'super.norte', rol: 'supervisor', privadas: ['norte'] },
  'admin.demo': { id: 'u4', nombre: 'admin.demo', rol: 'administrador', privadas: ['norte', 'sur', 'poniente'] },
  'caja.vacia': { id: 'u5', nombre: 'caja.vacia', rol: 'cajero', privadas: [] },
}

export const CONTRASENA = 'Clave-demo-1'

// Campos opcionales (REQ-129): los datos que /completar acepta y su validación, como en keyloop-api.
const OPCIONALES_TITULAR = ['celular', 'correo', 'tenencia', 'razonSocial', 'escuela', 'alumno', 'nivel'] as const
const OPCIONALES_VEHICULO = ['marcaModelo', 'placas'] as const
type Ficha = Record<string, unknown> & { id: string; vehiculos: { id: string; marcaModelo: string | null; placas: string | null; marbete: null }[] }

/** Titular residente sin datos opcionales, sin TAGs y con un vehículo sin placas (Rosa Pendiente, AC-120). */
export function fichaDeRosa(): Ficha {
  return {
    id: 'rosa', tipo: 'residente', nombre: 'Rosa Pendiente', celular: null, correo: null, estado: 'activo', motivoBaja: null,
    tenencia: null, razonSocial: null, conFactura: false, escuela: null, puesto: null, alumno: null, nivel: null,
    dependenciaMotivo: null, comentarios: null, unidad: { id: 'u102', clave: 'UNO-A-102' },
    vehiculos: [{ id: 'v1', marcaModelo: 'Auto Demo', placas: null, marbete: null }],
    tags: [], ultimosTickets: [], datosFiscales: [],
  }
}

export class ApiFalsa {
  persona: Persona | null = null
  activa: keyof typeof PRIVADAS | null = null
  /** Cada llamada a /api/v1/sesion/privada que llegó, en orden. */
  cambios: string[] = []
  /** Si es true, toda llamada autenticada responde 409 ELEGIR_PRIVADA. */
  exigirElegir = false
  /** Si es true, toda llamada autenticada responde 401 (la sesión venció). */
  vencida = false
  /** Contraseña vigente; la cambia PUT /sesion/contrasena. */
  contrasena = CONTRASENA
  /** Cuerpos recibidos por PUT /sesion/contrasena y su cabecera Origin, en orden. */
  cambiosContrasena: { actual: string; nueva: string; origin: string | undefined }[] = []
  /** Fichas de titular que responde GET /titulares/:id. */
  titulares = new Map<string, Ficha>()
  /** Cuerpos recibidos por POST /titulares y por los /completar, en orden. */
  altas: unknown[] = []
  completados: { ruta: string; cuerpo: unknown }[] = []
  /** Lo que responde POST /importaciones (la vista previa). */
  importacion: unknown = null
  private fallidos = 0

  private vista() {
    const p = this.persona!
    return {
      usuario: { id: p.id, nombre: p.nombre, rol: p.rol },
      empresa: p.rol === 'operador' ? null : EMPRESA,
      privadas: p.privadas.map((k) => PRIVADAS[k]),
      privadaActiva: this.activa ? { ...PRIVADAS[this.activa], tieneLogo: false } : null,
      requiereElegirPrivada: p.privadas.length > 1 && this.activa === null,
    }
  }

  private json(ruta: Route, estado: number, cuerpo?: unknown) {
    return ruta.fulfill({
      status: estado,
      contentType: 'application/json',
      body: cuerpo === undefined ? '' : JSON.stringify(cuerpo),
    })
  }

  private noAutenticado(ruta: Route) {
    return this.json(ruta, 401, { codigo: 'NO_AUTENTICADO', mensaje: 'Entra con tu usuario y contraseña.' })
  }

  async instalar(page: Page) {
    await page.route('**/api/v1/**', async (ruta) => {
      const req = ruta.request()
      const url = new URL(req.url())
      const metodo = req.method()

      if (url.pathname === '/api/v1/sesion' && metodo === 'POST') {
        const { usuario, contrasena } = req.postDataJSON() as { usuario: string; contrasena: string }
        const p = PERSONAS[usuario]
        if (!p || contrasena !== this.contrasena) {
          return this.json(ruta, 401, { codigo: 'NO_AUTENTICADO', mensaje: 'Usuario o contraseña incorrectos.' })
        }
        this.persona = p
        this.vencida = false
        this.activa = p.privadas.length === 1 ? p.privadas[0]! : null
        return this.json(ruta, 200, this.vista())
      }

      if (url.pathname === '/api/v1/configuracion/logo') return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'Sin logo.' })

      if (!this.persona || this.vencida) return this.noAutenticado(ruta)
      if (this.exigirElegir && url.pathname !== '/api/v1/sesion') {
        return this.json(ruta, 409, { codigo: 'ELEGIR_PRIVADA', mensaje: 'Elige una privada para continuar.' })
      }

      if (url.pathname === '/api/v1/sesion' && metodo === 'GET') return this.json(ruta, 200, this.vista())
      if (url.pathname === '/api/v1/sesion' && metodo === 'DELETE') {
        this.persona = null
        this.activa = null
        return this.json(ruta, 204)
      }
      if (url.pathname === '/api/v1/sesion/contrasena' && metodo === 'PUT') {
        // Misma lógica que keyloop-api: 429 tras 5 fallos, 422 si la actual no coincide, 400 si no cambia.
        const { actual, nueva } = req.postDataJSON() as { actual: string; nueva: string }
        this.cambiosContrasena.push({ actual, nueva, origin: req.headers()['origin'] })
        if (this.fallidos >= 5) return this.json(ruta, 429, { codigo: 'DEMASIADOS_INTENTOS', mensaje: 'Demasiados intentos fallidos; espera 15 minutos.' })
        if (actual !== this.contrasena) {
          this.fallidos++
          return this.json(ruta, 422, { codigo: 'CONTRASENA_INCORRECTA', mensaje: 'La contraseña actual no es correcta.' })
        }
        this.fallidos = 0
        this.contrasena = nueva
        return this.json(ruta, 200, { sesionesCerradas: 1 })
      }
      if (url.pathname === '/api/v1/sesion/privada' && metodo === 'PUT') {
        const { privadaId } = req.postDataJSON() as { privadaId: string }
        const clave = this.persona.privadas.find((k) => PRIVADAS[k].id === privadaId)
        if (!clave) return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
        this.activa = clave
        this.exigirElegir = false
        this.cambios.push(PRIVADAS[clave].nombre)
        return this.json(ruta, 200, this.vista())
      }
      const titulares = this.titularesApi(ruta, url.pathname, metodo)
      if (titulares) return titulares
      if (url.pathname === '/api/v1/importaciones' && metodo === 'POST' && this.importacion) return this.json(ruta, 200, this.importacion)
      return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
    })
  }

  private error400(ruta: Route, campo: string, mensaje: string) {
    return this.json(ruta, 400, { codigo: 'VALIDACION', mensaje, campos: [{ campo, codigo: 'INVALIDO', mensaje }] })
  }

  /** Titulares y su "completar" (REQ-129): solo escribe lo vacío; un dato ya capturado da 409 y no se escribe nada. */
  private titularesApi(ruta: Route, ruta_: string, metodo: string): Promise<void> | undefined {
    const req = ruta.request()
    if (ruta_ === '/api/v1/calles' && metodo === 'GET') return this.json(ruta, 200, [{ id: 'c1', nombre: 'Calle Uno', claveCorta: 'UNO' }])
    if (ruta_ === '/api/v1/busqueda' && metodo === 'GET') {
      // Solo la unidad del escenario: lo que el alta necesita para elegir el domicilio del residente.
      const q = (new URL(req.url()).searchParams.get('q') ?? '').toLowerCase()
      const unidad = { tipo: 'unidad', id: 'u102', titulo: 'UNO-A-102', coincide: 'clave', exacta: false, titularId: null, titularNombre: null, tipoTitular: null, domicilio: 'Calle Uno · Torre A · 102', numeroDeTags: 0, tagsEnSuspender: 0 }
      return this.json(ruta, 200, { resultados: q.includes('uno') ? [unidad] : [] })
    }
    const cuerpo = () => (req.postDataJSON() ?? {}) as Record<string, unknown>
    if (ruta_ === '/api/v1/titulares' && metodo === 'POST') {
      const b = cuerpo()
      this.altas.push(b)
      const vehiculos = (b.vehiculos ?? []) as { marcaModelo?: string; placas?: string }[]
      const malo = vehiculos.findIndex((v) => !v.marcaModelo && !v.placas)
      if (malo >= 0) return this.error400(ruta, `vehiculos.${malo}`, 'Escriba la marca o las placas, o quite este vehículo.')
      const f: Ficha = {
        ...fichaDeRosa(), id: `nuevo-${this.altas.length}`, nombre: String(b.nombre), tipo: String(b.tipo), celular: (b.celular as string) ?? null,
        correo: (b.correo as string) ?? null, tenencia: (b.tenencia as string) ?? null, unidad: { id: String(b.unidadId ?? 'u102'), clave: 'UNO-A-102' },
        vehiculos: vehiculos.map((v, i) => ({ id: `nv${i}`, marcaModelo: v.marcaModelo ?? null, placas: v.placas ?? null, marbete: null })),
      }
      this.titulares.set(f.id, f)
      return this.json(ruta, 201, f)
    }
    const titular = /^\/api\/v1\/titulares\/([^/]+)(\/completar)?$/.exec(ruta_)
    if (titular && metodo === 'GET' && !titular[2]) {
      const f = this.titulares.get(titular[1]!)
      return f ? this.json(ruta, 200, f) : this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
    }
    const vehiculo = /^\/api\/v1\/vehiculos\/([^/]+)\/completar$/.exec(ruta_)
    if ((titular?.[2] || vehiculo) && metodo === 'POST') {
      const b = cuerpo()
      this.completados.push({ ruta: ruta_, cuerpo: b })
      const f = titular ? this.titulares.get(titular[1]!) : [...this.titulares.values()].find((t) => t.vehiculos.some((v) => v.id === vehiculo![1]))
      if (!f) return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
      const destino: Record<string, unknown> = titular ? f : f.vehiculos.find((v) => v.id === vehiculo![1])!
      const campos = Object.keys(b).filter((k) => (titular ? OPCIONALES_TITULAR : OPCIONALES_VEHICULO).includes(k as never))
      const ocupados = campos.filter((k) => destino[k] !== null && destino[k] !== '')
      if (ocupados.length) return this.json(ruta, 409, { codigo: 'DATO_YA_CAPTURADO', mensaje: 'Ese dato ya está capturado: cambiarlo lo hace un supervisor.', detalles: { campos: ocupados } })
      for (const k of campos) {
        if (k === 'celular' && !/^\d{10}$/.test(String(b[k]))) return this.error400(ruta, k, 'El celular tiene 10 dígitos.')
        if (k === 'correo' && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(String(b[k]))) return this.error400(ruta, k, 'El correo no tiene formato válido.')
      }
      for (const k of campos) destino[k] = b[k]
      return this.json(ruta, 200, f)
    }
    return undefined
  }
}
