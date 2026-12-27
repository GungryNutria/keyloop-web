import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined'
import Box from '@mui/material/Box'
import { useQueries } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { api } from '../../api/cliente'
import type { components } from '../../api/tipos'
import { exigir } from '../../sesion/sesion'
import { cobranza } from '../../tema/tokens'
import { NUMERO_DE_TAG } from '../alta/datos'

// Spec 041 (frames 15 a 19): si la caja puede vender un número, al completar sus 8 dígitos. Lo decide la API: aquí se lee `disponible`, no
// `estado`, y se muestra su `mensaje` tal como llega (ya dice qué hacer según el rol).

export type Disponibilidad = components['schemas']['DisponibilidadTagDto']

/** `sustituyeTicketId`: en el cobro que sustituye a un anulado, el TAG que canceló esa anulación sí se puede usar. */
export const leerDisponibilidad = (numero: string, sustituyeTicketId?: string) =>
  exigir(api.GET('/api/v1/tags/disponibilidad', { params: { query: { numero, ...(sustituyeTicketId ? { sustituyeTicketId } : {}) } } }))

export const CLAVE_DISPONIBILIDAD = 'disponibilidad-de-tag'

/** Por número completo: `undefined` mientras se revisa, `null` si no se pudo (al cobrar, la API lo vuelve a revisar). */
export function useDisponibilidad(numeros: string[], sustituyeTicketId?: string): Map<string, Disponibilidad | null | undefined> {
  const completos = [...new Set(numeros.filter((n) => NUMERO_DE_TAG.test(n)))]
  const consultas = useQueries({
    queries: completos.map((n) => ({
      queryKey: [CLAVE_DISPONIBILIDAD, n, sustituyeTicketId ?? null],
      retry: false,
      // Lo que se supo de un número en otro cobro ya no vale: pudo venderse en ese.
      gcTime: 0,
      // El supervisor lo arregla en otra pestaña y la cajera no tiene que volver a escribirlo.
      refetchOnWindowFocus: 'always' as const,
      queryFn: () => leerDisponibilidad(n, sustituyeTicketId),
    })),
  })
  return new Map(completos.map((n, i) => [n, consultas[i]!.data ?? (consultas[i]!.isError ? null : undefined)]))
}

/** Bajo el número, en verde y con palomita. */
export const SeVende = ({ children = 'Libre' }: { children?: ReactNode }) => (
  <Box component="span" role="status" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, color: cobranza.ok.ink, fontWeight: 600 }}>
    <CheckCircleIcon aria-hidden="true" sx={{ fontSize: 16 }} />{children}
  </Box>
)

export const REPETIDO = 'Este TAG está repetido en la lista.'

/** Error y ayuda del campo en el alta y en «Agregar TAG». El inventario se vuelve a leer solo, así que manda sobre lo que dijo el último intento. */
export function ayudaDeNumero(d: Disponibilidad | null | undefined, error: string | undefined): { error: boolean; helperText: ReactNode } {
  if (error === REPETIDO || !d) return { error: !!error, helperText: error }
  return d.disponible ? { error: false, helperText: <SeVende /> } : { error: true, helperText: d.mensaje }
}
