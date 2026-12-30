import { ErrorDeApi, esDeLaApi, noSeGuardo, SOLICITUD_EN_CURSO } from '../../api/errores'
import { borrarAltaEnCurso, claveDeDuda, guardarAltaEnCurso, leerAltaGuardada } from '../../lib/altaEnCurso'
import type { Borrador, TicketCreado } from './datos'

// SCRUM-76: el envío de un cobro se guarda antes de mandarlo y se borra cuando la API contesta. Si la cajera sale o recarga sin saber si se guardó, al
// regresar solo puede reintentar ese mismo envío, con su llave: con otra podría cobrar dos veces. Lleva datos de la persona: va en el almacén del alta en
// curso (por usuario y privada, caduca igual y se borra al salir; si vence la sesión, espera a la misma persona), nunca en el historial.

/** Un ticket tal como se mandó: para reintentarlo igual. */
export interface Envio { borrador: Borrador; total: number; clave: string }

export interface Duda {
  envio: Envio
  nombre: string
  /** El id del pre-registro que se da de alta con este ticket (spec 051). */
  preRegistro?: string
  /** Lo que el ticket recién hecho necesita y la API no contesta. */
  llegada: { casa: { estadoNuevo: string; pagadoHastaNuevo: string | null } | null; alta?: 'Entrega' | 'Cobro' }
}

export const SIN_SABER = 'No sabemos si el ticket se guardó. Toca Reintentar: si ya se guardó, se abre; si no, se guarda ahora. No se cobra dos veces.'

/** De un primer envío: sin respuesta, un 5xx, o la API dice que otro con esta llave ya se registró. */
const dejaEnDuda = (e: ErrorDeApi) => e.estado === 0 || e.estado >= 500 || e.error.codigo === SOLICITUD_EN_CURSO
/** Una vez en duda, solo la quita que la API diga que ese envío no se guardó. Un 403, un 404 o un 429 no dicen nada del anterior. */
export const sigueEnDuda = (e: unknown, yaDudaba: boolean) => e instanceof ErrorDeApi && (yaDudaba ? !(noSeGuardo(e) && esDeLaApi(e)) : dejaEnDuda(e))
/** Al reintentar, por qué no se resolvió: lo que dijo la API, si sirve de algo. */
export const porQueSigue = (e: ErrorDeApi) => (dejaEnDuda(e) || !esDeLaApi(e) ? 'Sigue sin respuesta. Revisa la conexión y reintenta.' : e.message)

/** De quién es el cobro: el titular o, en un alta, su referencia. Con cualquier cobro del mismo titular se resuelve primero la duda. */
export const deQuienEs = (titularId: string | undefined, ref: string | undefined) => (titularId ? `titular.${titularId}` : ref ? `alta.${ref}` : null)

export const leerDuda = (clave: string, de: string | null, ahora = Date.now()): Duda | null => (de ? leerAltaGuardada<Duda>(claveDeDuda(clave, de), ahora) : null)

/** Antes de mandar. Un reintento no cambia lo guardado ni le alarga la vida. */
export function guardarDuda(clave: string, de: string | null, duda: Duda, ahora = Date.now()) {
  if (de && leerDuda(clave, de, ahora)?.envio.clave !== duda.envio.clave) guardarAltaEnCurso(claveDeDuda(clave, de), de, duda, ahora)
}

/** Con `llave`, solo si es la de ese envío, aunque ya haya caducado: el que contesta tarde no borra uno posterior. */
export function borrarDuda(clave: string, de: string | null, llave?: string) {
  if (de && (!llave || leerDuda(clave, de, 0)?.envio.clave === llave)) borrarAltaEnCurso(claveDeDuda(clave, de))
}

/** El `state` con que se abre el ticket recién hecho. */
export const estadoDelTicket = (t: TicketCreado, { casa, alta }: Duda['llegada']) => ({
  tagsCreados: t.tagsCreados, solicitudDescuentoId: t.solicitudDescuentoId, solicitudDescuentoEstado: t.solicitudDescuentoEstado, casa, ...(alta ? { alta } : {}),
})

/** La pantalla de la duda espera la respuesta de su envío, aunque la haya pedido el cobro del que se salió: con la misma llave es el mismo ticket. */
const esperan = new Map<string, (t: TicketCreado) => void>()
export function esperarTicket(llave: string, abrir: (t: TicketCreado) => void): () => void {
  esperan.set(llave, abrir)
  return () => { if (esperan.get(llave) === abrir) esperan.delete(llave) }
}
/** `false`: nadie lo espera, y se avisa como siempre. */
export function abrirSiLoEsperan(llave: string, t: TicketCreado): boolean {
  const abrir = esperan.get(llave)
  abrir?.(t)
  return !!abrir
}
