import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined'
import Box from '@mui/material/Box'
import { useQueries, useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { api } from '../../api/cliente'
import type { components } from '../../api/tipos'
import { exigir } from '../../sesion/sesion'
import { cobranza } from '../../tema/tokens'
import { NUMERO_DE_TAG } from '../alta/datos'
import type { Borrador } from './datos'

// Spec 041 (frames 15 a 19): si la caja puede vender un número, al completar sus 8 dígitos. Lo decide la API: aquí se lee `disponible`, no
// `estado`, y se muestra su `mensaje` tal como llega (ya dice qué hacer según el rol).

export type Disponibilidad = components['schemas']['DisponibilidadTagDto']

/** El ticket anulado al que sustituye el cobro (spec 043) o el vigente que se anula al confirmarlo (spec 052): los TAGs que cancela esa
 * anulación sí se pueden usar. */
export type Ligado = { sustituyeTicketId: string } | { anulaTicketId: string }

export const leerDisponibilidad = (numero: string, ligado?: Ligado) =>
  exigir(api.GET('/api/v1/tags/disponibilidad', { params: { query: { numero, ...ligado } } }))

export const CLAVE_DISPONIBILIDAD = 'disponibilidad-de-tag'

const consultaDe = (n: string, ligado?: Ligado) => ({
  queryKey: [CLAVE_DISPONIBILIDAD, n, ligado ?? null],
  retry: false as const,
  // Lo que se supo de un número en otro cobro ya no vale: pudo venderse en ese.
  gcTime: 0,
  queryFn: () => leerDisponibilidad(n, ligado),
})

/** Vuelve a revisar un número en el momento y actualiza lo que dice su campo; `null` si no se pudo. */
export function useRevisarNumero() {
  const clientes = useQueryClient()
  return (n: string) => clientes.fetchQuery(consultaDe(n)).catch(() => null)
}

/**
 * Los números que entrega un ticket. Con un envío en camino, o del que no se supo, no se revisan: si se guardó, ya son de quien los compró, y
 * decir «ya existe, usa otro» haría cobrar dos veces lo que «Reintentar» resuelve.
 */
export const numerosDelEnvio = (b: Pick<Borrador, 'alta' | 'extras'> | null | undefined): string[] =>
  [...(b?.alta?.tags ?? []).map((t) => t.numero), ...(b?.extras?.reposicion ?? []).map((r) => r.numeroNuevo)]

/** Por número completo: `undefined` mientras se revisa, `null` si no se pudo (al cobrar, la API lo vuelve a revisar). */
export function useDisponibilidad(numeros: string[], ligado?: Ligado): Map<string, Disponibilidad | null | undefined> {
  const completos = [...new Set(numeros.filter((n) => NUMERO_DE_TAG.test(n)))]
  const consultas = useQueries({
    queries: completos.map((n) => ({
      ...consultaDe(n, ligado),
      // El supervisor lo arregla en otra pestaña y la cajera no tiene que volver a escribirlo.
      refetchOnWindowFocus: 'always' as const,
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

/** Junto al botón que se apaga. El porqué, y qué hacer según el rol, lo dice la API junto al número. */
export const TAG_QUE_NO_SIRVE = 'Ese TAG no se puede usar: mira el aviso junto a su número.'
export const hayQueNoSirve = (d: Map<string, Disponibilidad | null | undefined>): boolean => [...d.values()].some((x) => x && !x.disponible)

export const REPETIDO = 'Este TAG está repetido en la lista.'

/** Error y ayuda del campo en el alta y en «Agregar TAG». El inventario se vuelve a leer solo, así que manda sobre lo que dijo el último intento. */
export function ayudaDeNumero(d: Disponibilidad | null | undefined, error: string | undefined): { error: boolean; helperText: ReactNode } {
  if (error === REPETIDO || !d) return { error: !!error, helperText: error }
  return d.disponible ? { error: false, helperText: <SeVende /> } : { error: true, helperText: d.mensaje }
}
