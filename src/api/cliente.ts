import createClient, { type Middleware } from 'openapi-fetch'
import { esErrorApi } from './errores'
import type { paths } from './tipos'

// Eventos de sesión que cualquier llamada puede disparar; los escucha el proveedor de sesión.
export const eventosApi = new EventTarget()
export const NO_AUTENTICADO = 'no-autenticado'
export const ELEGIR_PRIVADA = 'elegir-privada'

const RUTA_ENTRAR = '/api/v1/sesion'

// 401 fuera de la pantalla de entrada: la sesión venció. 409 ELEGIR_PRIVADA: falta elegir privada (FX-27).
const avisos: Middleware = {
  async onResponse({ request, response }) {
    if (response.status === 401) {
      const esEntrar = request.method === 'POST' && new URL(request.url).pathname === RUTA_ENTRAR
      if (!esEntrar) eventosApi.dispatchEvent(new Event(NO_AUTENTICADO))
    } else if (response.status === 409) {
      const cuerpo: unknown = await response.clone().json().catch(() => null)
      if (esErrorApi(cuerpo) && cuerpo.codigo === 'ELEGIR_PRIVADA') eventosApi.dispatchEvent(new Event(ELEGIR_PRIVADA))
    }
  },
}

// Un solo origen: nginx (y el proxy de Vite en desarrollo) lleva /api a la API. Las rutas del
// contrato ya traen el prefijo /api/v1. La cookie de sesión es HttpOnly y SameSite=Strict.
// `baseUrl` y `fetch` solo se cambian en las pruebas.
export function crearCliente(baseUrl = '', fetch?: typeof globalThis.fetch) {
  const cliente = createClient<paths>({ baseUrl, credentials: 'same-origin', fetch })
  cliente.use(avisos)
  return cliente
}

export const api = crearCliente()
