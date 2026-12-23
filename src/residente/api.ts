import { keepPreviousData, useQuery } from '@tanstack/react-query'
import createClient, { type Middleware } from 'openapi-fetch'
import { comoErrorDeApi, ErrorDeApi, errorDeRed, esErrorApi } from '../api/errores'
import type { components, paths } from '../api/tipos'
import { descargarArchivo } from '../lib/descarga'
import { exigir } from '../sesion/sesion'
import { AVISO_VIGENTE } from './aviso-privacidad/versiones'
import { TERMINOS_CONDICIONES_VIGENTES } from './terminos/versiones'

// Cliente del portal del residente (spec 020). Va aparte del cliente del panel: su sesión es la cookie HttpOnly
// `__Host-keyloop-residente` (la pone la API; el token nunca llega al JavaScript) y sus avisos de sesión tienen sus propios
// eventos, para que un 401 del residente nunca saque al personal de su sesión, ni al revés.

export type Yo = components['schemas']['YoDto']
export type SesionResidente = components['schemas']['SesionResidenteDto']

export const eventosResidente = new EventTarget()
export const SESION_VENCIDA = 'residente-sesion-vencida'
export const ELEGIR_TITULAR = 'residente-elegir-titular'
/** Spec 023 (R-4): la cuenta no ha aceptado la versión vigente del aviso de privacidad (409 `ACEPTAR_AVISO`). */
export const ACEPTAR_AVISO = 'residente-aceptar-aviso'
/** Spec 025 (T-5): la cuenta no ha aceptado la versión vigente de los términos y condiciones (409 `ACEPTAR_TERMINOS`). */
export const ACEPTAR_TERMINOS = 'residente-aceptar-terminos'

/** 409 de las compuertas de la API (`ResidenteGuard`) → evento que atiende `RaizResidente`. */
const COMPUERTAS: Record<string, string> = { ELEGIR_TITULAR, ACEPTAR_AVISO, ACEPTAR_TERMINOS }

/** Las que comprueban una contraseña responden 401 si no es correcta; `/yo` lo atiende el guardián de rutas. Ninguna es "sesión vencida". */
const SIN_AVISO_401 = /\/residente\/(acceso\/|sesion$|yo$|cuenta\/(eliminar|contrasena)$)/

const avisos: Middleware = {
  async onResponse({ request, response }) {
    if (response.status === 401 && !SIN_AVISO_401.test(new URL(request.url).pathname)) {
      eventosResidente.dispatchEvent(new Event(SESION_VENCIDA))
    } else if (response.status === 409) {
      const cuerpo: unknown = await response.clone().json().catch(() => null)
      const evento = esErrorApi(cuerpo) ? COMPUERTAS[cuerpo.codigo] : undefined
      if (evento) eventosResidente.dispatchEvent(new Event(evento))
    }
  },
}

/**
 * `credentials: 'include'`: la cookie del residente viaja en cada llamada. Con la cookie, la API (OrigenGuard) exige `Origin` solo en las
 * escrituras (POST, PUT, DELETE), y el navegador lo manda en ellas; las lecturas pasan con la cookie sola.
 */
export function crearClienteResidente(baseUrl = '', fetch?: typeof globalThis.fetch) {
  const cliente = createClient<paths>({ baseUrl, credentials: 'include', fetch })
  cliente.use(avisos)
  return cliente
}

export const apiR = crearClienteResidente()

/** Claves de TanStack Query del residente: todas bajo `residente`, para borrarlas juntas al salir sin tocar las del panel. */
export const claves = {
  todo: ['residente'] as const,
  yo: ['residente', 'yo'] as const,
  inicio: ['residente', 'inicio'] as const,
  adeudo: ['residente', 'adeudo'] as const,
  tag: (id: string) => ['residente', 'tag', id] as const,
  tickets: ['residente', 'tickets'] as const,
  vehiculos: ['residente', 'vehiculos'] as const,
  perfil: ['residente', 'perfil'] as const,
  avisos: ['residente', 'avisos'] as const,
  pago: (id: string) => ['residente', 'pago', id] as const,
  /** Todas las vistas previas del Pagar (para invalidarlas juntas). */
  aPagar: ['residente', 'a-pagar'] as const,
  /** Spec 025: la vista previa con una selección de anualidad; `null` = la que decida el servidor (Q-3 B: la de una división pendiente). */
  aPagarCon: (anual: readonly string[] | null) => ['residente', 'a-pagar', anual === null ? 'servidor' : [...anual].sort().join(',')] as const,
}

/** Quién entró. `null` = sin sesión (401: nunca entró, salió o venció). */
export async function pedirYo(): Promise<Yo | null> {
  let r: { data?: Yo; error?: unknown; response: Response }
  try {
    r = await apiR.GET('/api/v1/residente/yo')
  } catch {
    throw errorDeRed()
  }
  if (r.response.status === 401) return null
  if (!r.response.ok) throw comoErrorDeApi(r.response.status, r.error)
  return r.data as Yo
}

export function useYo() {
  return useQuery({ queryKey: claves.yo, queryFn: pedirYo, staleTime: Infinity })
}

/** El titular que se está viendo (barra superior y saludo). */
export function titularActivo(yo: Yo) {
  return yo.titulares.find((t) => t.id === yo.titularActivoId) ?? null
}

/** Los documentos que acepta quien crea su cuenta, con la versión que se le mostró (aviso: spec 023, R-2; términos: spec 025, T-5). */
const documentosAceptados = () => ({
  avisoPrivacidad: { version: AVISO_VIGENTE.version, sha256: AVISO_VIGENTE.sha256 },
  terminos: { version: TERMINOS_CONDICIONES_VIGENTES.version, sha256: TERMINOS_CONDICIONES_VIGENTES.sha256 },
})

export const acceso = {
  celular: (celular: string) => exigir(apiR.POST('/api/v1/residente/acceso/celular', { body: { celular } })),
  codigo: (celular: string, proposito: 'activar' | 'recuperar') => exigir(apiR.POST('/api/v1/residente/acceso/codigo', { body: { celular, proposito } })),
  verificar: (celular: string, proposito: 'activar' | 'recuperar', codigo: string) =>
    exigir(apiR.POST('/api/v1/residente/acceso/verificar', { body: { celular, proposito, codigo } })),
  crearContrasena: (celular: string, proposito: 'activar' | 'recuperar', verificacion: string, contrasena: string, aceptaAvisos = false) => {
    // Spec 021 (cambio del Chief, 2026-12-19): `aceptaAvisos` solo viaja si el residente marcó la casilla al activar (la API lo ignora
    // en recuperar). Con `forbidNonWhitelisted`, la API se despliega primero.
    // Spec 023 (R-2): al activar, la versión del aviso que se mostró; la pantalla no deja crear la cuenta sin marcar su casilla.
    // Spec 025 (T-5): igual con los términos y condiciones (versión y hash; sin ellos, 400 VALIDACION y no se crea la cuenta).
    const activar = proposito === 'activar'
    const body: components['schemas']['CrearContrasenaDto'] = {
      celular, proposito, verificacion, contrasena,
      ...(aceptaAvisos && activar ? { aceptaAvisos: true } : {}),
      ...(activar ? documentosAceptados() : {}),
    }
    return exigir(apiR.POST('/api/v1/residente/acceso/contrasena', { body }))
  },
  /** Spec 031: la primera vez sin código (`siguiente: 'crear'`). «Repite la contraseña» se compara en la pantalla; aquí va una. */
  crearCuenta: (celular: string, contrasena: string, aceptaAvisos: boolean) =>
    exigir(apiR.POST('/api/v1/residente/acceso/crear', { body: { celular, contrasena, ...(aceptaAvisos ? { aceptaAvisos: true } : {}), ...documentosAceptados() } })),
  /** Spec 031: con la contraseña actual, en todos los modos. Un 401 que no sea por ella sí es la sesión vencida. */
  cambiarContrasena: async (actual: string, nueva: string): Promise<void> => {
    try {
      await exigir(apiR.POST('/api/v1/residente/cuenta/contrasena', { body: { actual, nueva } }))
    } catch (e) {
      if (e instanceof ErrorDeApi && e.estado === 401 && e.error.codigo !== 'CONTRASENA_INCORRECTA') eventosResidente.dispatchEvent(new Event(SESION_VENCIDA))
      throw e
    }
  },
  entrar: (celular: string, contrasena: string) => exigir(apiR.POST('/api/v1/residente/sesion', { body: { celular, contrasena } })),
  salir: () => exigir(apiR.DELETE('/api/v1/residente/sesion')),
  elegirTitular: (titularId: string) => exigir(apiR.PUT('/api/v1/residente/sesion/titular', { body: { titularId } })),
  /** Spec 023 (R-4): acepta la versión vigente del aviso; responde el `yo` con `avisoPrivacidad.aceptado = true`. */
  aceptarAviso: (aviso: components['schemas']['AvisoPrivacidadDto']) => exigir(apiR.POST('/api/v1/residente/aviso-privacidad', { body: aviso })),
  /** Spec 025 (T-5): acepta la versión vigente de los términos y condiciones (idempotente); responde el `yo` con `terminos.aceptado`. */
  aceptarTerminos: () =>
    exigir(apiR.POST('/api/v1/residente/terminos', { body: { version: TERMINOS_CONDICIONES_VIGENTES.version, sha256: TERMINOS_CONDICIONES_VIGENTES.sha256 } })),
  eliminarCuenta: (contrasena: string) => exigir(apiR.POST('/api/v1/residente/cuenta/eliminar', { body: { contrasena } })),
}

export const consultas = {
  inicio: () => exigir(apiR.GET('/api/v1/residente/inicio')),
  adeudo: () => exigir(apiR.GET('/api/v1/residente/adeudo')),
  tag: (id: string) => exigir(apiR.GET('/api/v1/residente/tags/{id}', { params: { path: { id } } })),
  tickets: (pagina: number, tamano: number) => exigir(apiR.GET('/api/v1/residente/tickets', { params: { query: { pagina, tamano } } })),
  vehiculos: () => exigir(apiR.GET('/api/v1/residente/vehiculos')),
  perfil: () => exigir(apiR.GET('/api/v1/residente/perfil')),
  avisos: () => exigir(apiR.GET('/api/v1/residente/avisos')),
  cambiarAvisos: (acepta: boolean) => exigir(apiR.PUT('/api/v1/residente/avisos', { body: { acepta } })),
  completar: (tenencia: string) => exigir(apiR.POST('/api/v1/residente/completar', { body: { tenencia } })),
  completarVehiculo: (id: string, body: { placas?: string; marcaModelo?: string }) =>
    exigir(apiR.POST('/api/v1/residente/vehiculos/{id}/completar', { params: { path: { id } }, body })),
}

/**
 * Pago en línea (spec 020 F2; spec 025: solo SPEI). `crear`: el monto lo decide la API; viaja la versión de los términos y condiciones
 * del portal, los que liga la casilla del Pagar (409 `TERMINOS_DESACTUALIZADOS` si ya no es la vigente), la `Idempotency-Key` del intento y, desde la 025, `anual`: los TAGs con
 * anualidad (sin `anual`, la API sigue la selección de una división pendiente, Q-3 B). `aPagar`: lo que congelaría el POST ahora con esa
 * selección (`null`: la del servidor; `[]`: ninguna, `sinAnual`, porque `openapi-fetch` no manda un arreglo vacío). `cancelar` (Q2-A):
 * la referencia abierta pasa a `expirado` con motivo `CANCELADO`.
 */
export const pagos = {
  aPagar: (anual: readonly string[] | null = null) =>
    exigir(apiR.GET('/api/v1/residente/pagos/a-pagar', {
      params: { query: anual === null ? {} : anual.length === 0 ? { sinAnual: true } : { anual: [...anual] } },
    })),
  crear: (llave: string, anual: readonly string[] | null = null) =>
    exigir(apiR.POST('/api/v1/residente/pagos', {
      params: { header: { 'Idempotency-Key': llave } },
      body: { terminos: { version: TERMINOS_CONDICIONES_VIGENTES.version }, ...(anual === null ? {} : { anual: [...anual] }) },
    })),
  ver: (id: string) => exigir(apiR.GET('/api/v1/residente/pagos/{id}', { params: { path: { id } } })),
  cancelar: (id: string) => exigir(apiR.POST('/api/v1/residente/pagos/{id}/cancelar', { params: { path: { id } } })),
}

/**
 * Spec 020 F2 (T-2b): lo que se pagaría en línea ahora. `habilitado`: solo si la privada tiene el pago en línea (`pagosEnLinea` de
 * Inicio); si no, la API responde 422 y no vale la pena preguntar. Sus 422 (`NADA_QUE_PAGAR`, `TOPE_EXCEDIDO`) son respuestas, no fallas.
 * Spec 025: `anual` es la selección de anualidad (`null`: la del servidor). Al cambiarla se conserva la anterior mientras llega la nueva
 * (`isPlaceholderData`: «Calculando…»).
 */
export function useAPagar(habilitado = true, anual: readonly string[] | null = null) {
  return useQuery({ queryKey: claves.aPagarCon(anual), queryFn: () => pagos.aPagar(anual), enabled: habilitado, placeholderData: keepPreviousData })
}

/**
 * El PDF de un ticket propio (el mismo que da la caja). Un 401 aquí también es sesión vencida. El nombre lo da la API (con el folio); el
 * de aquí es solo por si no lo manda (el regreso de un pago en línea conoce el id del ticket, no su folio).
 */
export async function descargarTicket(id: string, folio?: number): Promise<void> {
  try {
    await descargarArchivo(`/api/v1/residente/tickets/${id}/pdf`, `ticket-${folio ?? id}.pdf`)
  } catch (e) {
    if (e instanceof ErrorDeApi && e.estado === 401) eventosResidente.dispatchEvent(new Event(SESION_VENCIDA))
    throw e
  }
}

// El navegador recuerda solo el celular (nunca la contraseña) y si había una sesión abierta, para distinguir
// "Tu sesión venció" de una primera visita. Sin almacenamiento, solo no se recuerda.
const CLAVE_CELULAR = 'residente.celular'
const CLAVE_ACTIVA = 'residente.sesionAbierta'

function leer(clave: string): string | null {
  try {
    return localStorage.getItem(clave)
  } catch {
    return null
  }
}
function escribir(clave: string, valor: string | null): void {
  try {
    if (valor === null) localStorage.removeItem(clave)
    else localStorage.setItem(clave, valor)
  } catch {
    // sin almacenamiento
  }
}

export const celularRecordado = (): string => leer(CLAVE_CELULAR) ?? ''

/**
 * La marca de sesión abierta solo se baja al salir (o al eliminar la cuenta), nunca por un 401: así varios 401 en paralelo, o una
 * recarga a media navegación, siguen diciendo "Tu sesión venció" hasta que el residente vuelva a entrar.
 */
export const haySesionAbierta = (): boolean => leer(CLAVE_ACTIVA) === '1'

/** Al entrar: recuerda el celular y marca la sesión como abierta. */
export function sesionAbierta(celular: string): void {
  escribir(CLAVE_CELULAR, celular)
  escribir(CLAVE_ACTIVA, '1')
}

/** Al salir: baja la marca (Entrar ya no dice "Tu sesión venció"). */
export function sesionCerrada(): void {
  escribir(CLAVE_ACTIVA, null)
}

/** Eliminar la cuenta también olvida el celular. */
export function olvidarCelular(): void {
  escribir(CLAVE_CELULAR, null)
  escribir(CLAVE_ACTIVA, null)
}
