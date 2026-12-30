import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import type { components } from '../../api/tipos'
import type { Domicilio } from '../../lib/domicilio'
import { exigir } from '../../sesion/sesion'

// Spec 058: las listas de donde se elige el domicilio. Cada consulta lleva en su clave la calle y el edificio: la respuesta tardía de una calle anterior se
// guarda en la suya y nunca se ve en la nueva.

export interface UnidadElegida {
  id: string
  clave: string
  /** Lo que se eligió, en palabras. Sin él (viene de una ficha o de un pre-registro) se le pregunta a la API. */
  domicilio?: Domicilio
}

export type Colonia = components['schemas']['ColoniaDto']
export type Calle = components['schemas']['CalleListaDto']
export type EdificiosDeCalle = components['schemas']['EdificiosDeCalleDto']
export type UnidadDeCalle = components['schemas']['UnidadDeCalleDto']
export type CuerpoCrear = components['schemas']['CrearUnidadDto']

// Sin red también se intenta, y falla: en pausa diría «Cargando…» para siempre.
const SIN_PAUSA = { networkMode: 'always' } as const

/** `null`: la API todavía no tiene domicilios (404) y se elige como antes. Un corte o un 500 no dicen eso: fallan, y se reintenta. */
const leerColonias = (): Promise<Colonia[] | null> => exigir(api.GET('/api/v1/colonias')).catch((e: unknown) => {
  if (e instanceof ErrorDeApi && e.estado === 404) return null
  throw e
})
const COLONIAS = { ...SIN_PAUSA, queryKey: ['colonias'], queryFn: leerColonias }
export const useColonias = () => useQuery(COLONIAS)

/** Todas las de la privada, con su colonia: así se reconocen también las que no tienen. Son pocas, y se filtran aquí. */
const CALLES = { ...SIN_PAUSA, queryKey: ['calles', 'detalle'], queryFn: (): Promise<Calle[]> => exigir(api.GET('/api/v1/calles', { params: { query: { detalle: true } } })) }
export const useCalles = (habilitado: boolean) => useQuery({ ...CALLES, enabled: habilitado })

export const useEdificios = (calleId: string | undefined) => useQuery({
  ...SIN_PAUSA, queryKey: ['calles', calleId, 'edificios'], enabled: !!calleId,
  queryFn: () => exigir(api.GET('/api/v1/calles/{id}/edificios', { params: { path: { id: calleId! } } })),
})

/** `edificioId` nulo: las casas de la calle que no están en un edificio. */
export const useUnidadesDe = (calleId: string | undefined, edificioId: string | null, habilitado: boolean) => useQuery({
  ...SIN_PAUSA, queryKey: ['calles', calleId, 'unidades', edificioId], enabled: !!calleId && habilitado,
  queryFn: () => exigir(api.GET('/api/v1/calles/{id}/unidades', { params: { path: { id: calleId! }, query: edificioId ? { edificioId } : {} } })),
})

const leerUnidad = (id: string) => exigir(api.GET('/api/v1/unidades/{id}', { params: { path: { id } } }))
export const domicilioDe = (id: string): Promise<Domicilio> => leerUnidad(id).then(({ calle, edificio, interior }) => ({ calle, edificio, interior }))

/** El domicilio en palabras de lo elegido; sin definir mientras no se sepa. Usa la misma consulta que la ficha de la casa. */
export function useDomicilio(u: UnidadElegida | null): Domicilio | undefined {
  const q = useQuery({ ...SIN_PAUSA, queryKey: ['unidad', u?.id], enabled: !!u && !u.domicilio, queryFn: () => leerUnidad(u!.id) })
  return u?.domicilio ?? (u ? q.data : undefined)
}

export function useListas() {
  const clientes = useQueryClient()
  return {
    /** Lo que hay ahora mismo: otra caja pudo agregar la calle desde que se leyó la lista. */
    deAhora: async () => {
      const [colonias, calles] = await Promise.all([clientes.fetchQuery(COLONIAS), clientes.fetchQuery(CALLES)])
      return { colonias: colonias ?? [], calles }
    },
    releer: () => { for (const queryKey of [['colonias'], ['calles'], ['busqueda'], ['unidades-buscar']]) void clientes.invalidateQueries({ queryKey }) },
  }
}

export const agregar = (body: CuerpoCrear) => exigir(api.POST('/api/v1/unidades', { body }))
