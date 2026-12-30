import { ErrorDeApi } from '../../api/errores'
import { borrarAltaEnCurso, CADUCA_MS, guardarAltaEnCurso, leerAltaGuardada } from '../../lib/altaEnCurso'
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
  desde: number
}

export const SIN_SABER = 'No sabemos si el ticket se guardó. Toca Reintentar: si ya se hizo, se abre ese mismo y no se cobra dos veces.'

/** Sin respuesta, o un 5xx: no se sabe si el ticket se guardó. */
export const esDudoso = (e: ErrorDeApi | null) => e !== null && (e.estado === 0 || e.estado >= 500)
/** La API ni miró el envío: si ya estaba en duda, sigue en duda. */
const SIN_MIRAR = new Set([401, 408, 429])
export const sigueEnDuda = (e: unknown, yaDudaba: boolean) => e instanceof ErrorDeApi && (esDudoso(e) || (yaDudaba && SIN_MIRAR.has(e.estado)))

/** De quién es el cobro: el titular o, en un alta, su referencia. Con cualquier cobro del mismo titular se resuelve primero la duda. */
export const deQuienEs = (titularId: string | undefined, ref: string | undefined) => (titularId ? `titular.${titularId}` : ref ? `alta.${ref}` : null)

const claveDeDudas = (clave: string, de: string) => `${clave}.duda.${de}`

export const leerDudas = (clave: string, de: string | null, ahora = Date.now()): Duda[] =>
  (de && leerAltaGuardada<Duda[]>(claveDeDudas(clave, de), ahora)?.filter((d) => ahora - d.desde <= CADUCA_MS)) || []

function escribir(clave: string, de: string, dudas: Duda[], ahora: number) {
  if (dudas.length) guardarAltaEnCurso(claveDeDudas(clave, de), de, dudas, ahora)
  else borrarAltaEnCurso(claveDeDudas(clave, de))
}

/** Antes de mandar. Un reintento conserva lo que ya estaba guardado. */
export function guardarDuda(clave: string, de: string | null, duda: Omit<Duda, 'desde'>, ahora = Date.now()) {
  const antes = leerDudas(clave, de, ahora)
  if (de && !antes.some((d) => d.envio.clave === duda.envio.clave)) escribir(clave, de, [...antes, { ...duda, desde: ahora }], ahora)
}

/** La API contestó que ese envío no se hizo. */
export function quitarDuda(clave: string, de: string | null, llave: string, ahora = Date.now()) {
  if (de) escribir(clave, de, leerDudas(clave, de, ahora).filter((d) => d.envio.clave !== llave), ahora)
}

/** Todas, o las que van hasta ese envío: el ticket que se guardó sustituye a los intentos de antes, no a uno posterior que siga en duda. */
export function borrarDudas(clave: string, de: string | null, hasta?: string, ahora = Date.now()) {
  if (!de) return
  if (!hasta) { borrarAltaEnCurso(claveDeDudas(clave, de)); return }
  const antes = leerDudas(clave, de, ahora)
  escribir(clave, de, antes.slice(antes.findIndex((d) => d.envio.clave === hasta) + 1), ahora)
}

/** El `state` con que se abre el ticket recién hecho. */
export const estadoDelTicket = (t: TicketCreado, { casa, alta }: Duda['llegada']) => ({
  tagsCreados: t.tagsCreados, solicitudDescuentoId: t.solicitudDescuentoId, solicitudDescuentoEstado: t.solicitudDescuentoEstado, casa, ...(alta ? { alta } : {}),
})
