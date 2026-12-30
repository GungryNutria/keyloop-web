import { useEffect, useRef } from 'react'
import { ALTO_DE_LA_BARRA } from '../componentes/BarraDeAccion'

/** Aire abajo para que la barra fija de la pantalla, si hay, no tape lo que se lleva a la vista. */
export const LIBRA_LA_BARRA = { scrollMarginBottom: `calc(var(${ALTO_DE_LA_BARRA}, 0px) + 16px)` } as const

/** Al aparecer un error, lo lleva a la vista: en celular suele quedar debajo de lo que se ve. Va con `LIBRA_LA_BARRA`. */
export function useALaVista(error: unknown) {
  const aviso = useRef<HTMLDivElement>(null)
  // `?.`: jsdom no lo tiene.
  useEffect(() => { if (error) aviso.current?.scrollIntoView?.({ block: 'nearest' }) }, [error])
  return aviso
}
