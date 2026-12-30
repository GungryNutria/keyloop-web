import { createContext, useContext, useEffect, type ReactNode } from 'react'
import { useBlocker, type Blocker, type Location } from 'react-router-dom'

/**
 * Salir de un pre-registro retomado (spec 051) pregunta y lo suelta. react-router solo consulta un `useBlocker`, el último: si dentro del alta se abre otra
 * pantalla con el suyo (firmar, las fotos, el cobro con su ticket en duda), el del alta se quita (`ceder`) y ella pregunta por las dos cosas, una sola vez.
 */
export interface SalidaDelAlta {
  /** ¿Ir ahí es salir del alta? */
  detiene: (a: Location) => boolean
  /** Ya se sale a propósito (se guardó, o se perdió): nadie pregunta nada. */
  yaSale: () => boolean
  ceder: () => () => void
  /** El diálogo de siempre, con la frase de lo que también se pierde. */
  pregunta: (salida: Blocker, pierde?: string) => ReactNode
}
export const ContextoSalidaDelAlta = createContext<SalidaDelAlta | null>(null)

/** El `useBlocker` de una pantalla que puede abrirse dentro del alta. `preguntaDelAlta`: si no es `null`, va en lugar de la pregunta propia. */
export function useBloqueoDeSalida(propio: () => boolean) {
  const alta = useContext(ContextoSalidaDelAlta)
  const bloqueo = useBlocker(({ nextLocation }) => (propio() && !alta?.yaSale()) || !!alta?.detiene(nextLocation))
  const ceder = alta?.ceder
  useEffect(() => ceder?.(), [ceder])
  const saleDelAlta = alta !== null && bloqueo.state === 'blocked' && alta.detiene(bloqueo.location)
  return { bloqueo, preguntaDelAlta: saleDelAlta ? (pierde?: string) => alta.pregunta(bloqueo, pierde) : null }
}
