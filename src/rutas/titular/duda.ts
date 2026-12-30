import { ErrorDeApi } from '../../api/errores'
import { borrarAltaEnCurso, guardarAltaEnCurso, leerAltaGuardada } from '../../lib/altaEnCurso'
import type { Borrador, TicketCreado } from './datos'

// SCRUM-76: el envío de un cobro se guarda antes de mandarlo y se borra cuando la API contesta. Si la cajera sale o recarga sin saber si se guardó, al
// regresar solo puede reintentar ese mismo envío, con su llave: con otra podría cobrar dos veces. Lleva datos de la persona: va en el almacén del alta en
// curso (por usuario y privada, caduca igual y se borra al salir), nunca en el historial.

/** Un ticket tal como se mandó: para reintentarlo igual. */
export interface Envio { borrador: Borrador; total: number; clave: string }

export interface Duda {
  envio: Envio
  nombre: string
  /** Lo que el ticket recién hecho necesita y la API no contesta. */
  llegada: { casa: { estadoNuevo: string; pagadoHastaNuevo: string | null } | null; alta?: 'Entrega' | 'Cobro' }
}

export const SIN_SABER = 'No sabemos si el ticket se guardó. Toca Reintentar: si ya se hizo, se abre ese mismo y no se cobra dos veces.'

/** Sin respuesta, o un 5xx: no se sabe si el ticket se guardó. */
export const esDudoso = (e: ErrorDeApi | null) => e !== null && (e.estado === 0 || e.estado >= 500)
/** La API ni miró el envío: si ya estaba en duda, sigue en duda. */
const SIN_MIRAR = new Set([401, 408, 429])
export const sigueEnDuda = (e: unknown, yaDudaba: boolean) => e instanceof ErrorDeApi && (esDudoso(e) || (yaDudaba && SIN_MIRAR.has(e.estado)))

/** De quién es el cobro: el titular o, en un alta, su referencia. Con cualquier cobro del mismo titular se resuelve primero la duda. */
export const deQuienEs = (titularId: string | undefined, ref: string | undefined) => (titularId ? `titular.${titularId}` : ref ? `alta.${ref}` : null)

const claveDeDuda = (clave: string, de: string) => `${clave}.duda.${de}`

export const leerDuda = (clave: string, de: string | null, ahora = Date.now()): Duda | null => (de ? leerAltaGuardada<Duda>(claveDeDuda(clave, de), ahora) : null)

/** Antes de mandar. Un reintento no cambia lo guardado ni le alarga la vida. */
export function guardarDuda(clave: string, de: string | null, duda: Duda, ahora = Date.now()) {
  if (de && leerDuda(clave, de, ahora)?.envio.clave !== duda.envio.clave) guardarAltaEnCurso(claveDeDuda(clave, de), de, duda, ahora)
}

/** Con `llave`, solo si es la de ese envío: el que contesta tarde no borra uno posterior. */
export function borrarDuda(clave: string, de: string | null, llave?: string) {
  if (de && (!llave || leerDuda(clave, de)?.envio.clave === llave)) borrarAltaEnCurso(claveDeDuda(clave, de))
}

/** El `state` con que se abre el ticket recién hecho. */
export const estadoDelTicket = (t: TicketCreado, { casa, alta }: Duda['llegada']) => ({
  tagsCreados: t.tagsCreados, solicitudDescuentoId: t.solicitudDescuentoId, solicitudDescuentoEstado: t.solicitudDescuentoEstado, casa, ...(alta ? { alta } : {}),
})
