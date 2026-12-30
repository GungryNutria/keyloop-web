import { useMutation } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useRef } from 'react'
import { ErrorDeApi, errorDeRed } from '../api/errores'
import { DE_SONDEO, type Cabeceras } from '../api/sondeo'

// Spec 035 (R1, R5): lo que hace un administrador queda aplicado en una sola llamada. Si la respuesta se pierde, la web no sabe si se
// guardó: nunca lo afirma ni lo niega; relee el estado real y solo entonces muestra el resultado. No se manda dos veces a ciegas.

/** ¿La respuesta deja en duda si la API guardó? Sin respuesta (red caída o cortada) o un 5xx. */
export const enDuda = (e: ErrorDeApi) => e.estado === 0 || e.estado >= 500
/** Sin respuesta de la API: la red, o un 5xx que no es suyo (el proxy). Un 5xx con su forma sí es suyo: revirtió todo. */
export const sinRespuesta = (e: ErrorDeApi) => e.estado === 0 || (e.estado >= 500 && e.error.codigo === 'ERROR')

export interface Envio<R> {
  enviar: () => Promise<R>
  /** El estado real: el resultado si la acción ya quedó hecha, o `null` si no. Rechaza si no se pudo leer. */
  releer: () => Promise<R | null>
  /** Códigos con los que la API dice que ya no aplica (doble clic, o el primer envío sí se guardó): también se relee. */
  yaHecha: readonly string[]
  /** El intento anterior quedó en duda: antes de mandar otra vez se relee. */
  habiaDuda: boolean
}

/** Manda la acción y resuelve con lo que de verdad pasó. Rechaza con `SIN_CONEXION` si no se sabe, o con el rechazo de la API si no se hizo. */
export async function enviarSinRepetir<R>({ enviar, releer, yaHecha, habiaDuda }: Envio<R>): Promise<R> {
  if (habiaDuda) {
    const ya = await releer().catch(() => { throw errorDeRed() })
    if (ya) return ya
  }
  try {
    return await enviar()
  } catch (e) {
    if (!(e instanceof ErrorDeApi) || !(enDuda(e) || yaHecha.includes(e.error.codigo))) throw e
    let leido = true
    const ya = await releer().catch(() => { leido = false; return null })
    if (ya) return ya
    throw !leido || sinRespuesta(e) ? errorDeRed() : e
  }
}

export const esSinConexion = (e: unknown): boolean => e instanceof ErrorDeApi && e.estado === 0

const CADA_MS = 5_000

/**
 * Una acción que se aplica al enviarla. Un segundo clic o Enter mientras se envía no hace nada. Mientras quede en duda, relee el estado
 * cada 5 s y al volver la red; si ya cambió, termina como si la respuesta hubiera llegado. Eso lo pregunta sola la página: `releer` recibe
 * entonces las cabeceras de `X-Sondeo`, que van en lo que pida, para no renovar la sesión (SCRUM-73).
 */
export function useAccionDirecta<D, R>({ enviar, releer, yaHecha, alTerminar, alFallar }: {
  enviar: (datos: D) => Promise<R>
  releer: (cabeceras?: Cabeceras) => Promise<R | null>
  yaHecha: readonly string[]
  alTerminar: (r: R) => void
  alFallar?: (e: unknown) => void
}) {
  const ocupado = useRef(false)
  const duda = useRef(false)
  const accion = useMutation({
    // Sin red también se intenta (y falla): en pausa, TanStack la mandaría sola más tarde, sin que nadie la vea.
    networkMode: 'always',
    mutationFn: (datos: D) => enviarSinRepetir({ enviar: () => enviar(datos), releer, yaHecha, habiaDuda: duda.current }),
    onSuccess: (r) => { duda.current = false; alTerminar(r) },
    onError: (e) => { duda.current = esSinConexion(e); alFallar?.(e) },
    onSettled: () => { ocupado.current = false },
  })

  const enEspera = esSinConexion(accion.error)
  const comprobar = useEffectEvent(async (vigente: () => boolean) => {
    const ya = await releer(DE_SONDEO).catch(() => null)
    if (!ya || !vigente() || ocupado.current) return
    duda.current = false
    accion.reset()
    alTerminar(ya)
  })
  useEffect(() => {
    if (!enEspera) return
    let vivo = true
    const revisar = () => void comprobar(() => vivo)
    const reloj = setInterval(revisar, CADA_MS)
    window.addEventListener('online', revisar)
    return () => { vivo = false; clearInterval(reloj); window.removeEventListener('online', revisar) }
  }, [enEspera])

  return {
    enviando: accion.isPending,
    /** No se sabe si se guardó. */
    enDuda: enEspera,
    error: accion.error,
    /** Quita el rechazo al cerrar el formulario; lo que está en duda se conserva hasta saberse. */
    olvidarRechazo: () => { if (!enEspera) accion.reset() },
    enviar: (datos: D) => {
      if (ocupado.current) return
      ocupado.current = true
      accion.mutate(datos)
    },
  }
}
