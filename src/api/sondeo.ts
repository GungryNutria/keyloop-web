import type { QueryClient, QueryKey, RefetchOptions, UseQueryResult } from '@tanstack/react-query'
import { focusManager } from '@tanstack/react-query'
import { useEffect } from 'react'

/**
 * Lo que la página pregunta sola, por reloj, lleva `X-Sondeo: 1`: la API contesta sin renovar la sesión, y una caja abandonada se cierra a las 4 h
 * (SCRUM-73). Lo demás (abrir la pantalla, «Reintentar», releer tras guardar) no la lleva. TanStack no dice por qué se pide algo, así que la vuelta
 * del reloj va marcada en el `meta` del `fetch`, que la consulta guarda en `fetchMeta`; `refetchInterval` no deja marcarla.
 */
const MARCA = { sondeo: true }
export type Cabeceras = Record<string, string>
export const DE_SONDEO: Cabeceras = { 'X-Sondeo': '1' }

/** Las cabeceras de una consulta que usa `useSondeoDe`, desde el contexto de su `queryFn`. */
export function cabecerasDeSondeo({ client, queryKey }: { client: QueryClient; queryKey: QueryKey }): Cabeceras {
  const meta: unknown = client.getQueryCache().find({ queryKey, exact: true })?.state.fetchMeta
  return meta === MARCA ? DE_SONDEO : {}
}

/** Vuelve a pedir la consulta `cada` ms desde la última respuesta, mientras la pestaña esté a la vista. Sin `cada`, no. */
export function useSondeoDe({ refetch, dataUpdatedAt, errorUpdatedAt }: UseQueryResult, cada: number | undefined) {
  useEffect(() => {
    if (!cada) return
    const reloj = setInterval(() => {
      if (focusManager.isFocused()) void refetch({ cancelRefetch: false, meta: MARCA } as RefetchOptions)
    }, cada)
    return () => clearInterval(reloj)
  }, [cada, refetch, dataUpdatedAt, errorUpdatedAt])
}
