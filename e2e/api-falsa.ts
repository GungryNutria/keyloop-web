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
      return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
    })
  }
}
