import { queryOptions, skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import { descargarArchivo } from '../../lib/descarga'
import { exigir } from '../../sesion/sesion'
import { nombrePdf, type Proyeccion } from './textosProyeccion'

export type Alcance = 'privada' | 'todas'

const claveProyeccion = (privadaId: string | undefined, alcance: Alcance) => ['proyeccion', privadaId, alcance] as const
const claveHistorial = (privadaId: string | undefined) => ['proyeccion-historial', privadaId] as const

const correr = (alcance: Alcance) => exigir(api.POST('/api/v1/proyecciones', { body: { alcance } }))

/**
 * La última corrida de la sesión. `POST /proyecciones` no tiene un GET de "la última corrida": el resultado vive en la caché, que
 * solo llena el mutation (`setQueryData`). `skipToken`: la consulta no tiene `queryFn`, así que un `refetch` no puede crear una
 * corrida fantasma. `gcTime: Infinity`: con los 5 min por omisión se perdería al salir de la pantalla. La borra `clientes.clear()`
 * al salir de la sesión o cambiar de privada.
 */
export const opcionesProyeccion = (privadaId: string | undefined, alcance: Alcance) =>
  queryOptions<Proyeccion>({ queryKey: claveProyeccion(privadaId, alcance), queryFn: skipToken, staleTime: Infinity, gcTime: Infinity })

export const useProyeccion = (privadaId: string | undefined, alcance: Alcance) => useQuery(opcionesProyeccion(privadaId, alcance))

/** Botón "Correr proyección": guarda el resultado en la caché de su alcance y refresca el histórico (la corrida se guardó ahí). */
export function useCorrerProyeccion(privadaId: string | undefined, alcance: Alcance, alTerminar: () => void) {
  const clientes = useQueryClient()
  return useMutation({
    mutationFn: () => correr(alcance),
    onSuccess: (dto) => {
      clientes.setQueryData(claveProyeccion(privadaId, alcance), dto)
      void clientes.invalidateQueries({ queryKey: claveHistorial(privadaId) })
      alTerminar()
    },
  })
}

export interface Rango {
  desde?: string
  hasta?: string
}

const pedirHistorial = (r: Rango) => exigir(api.GET('/api/v1/proyecciones/historial', { params: { query: r } }))

/** `GET /proyecciones/historial` de la privada activa. Sin rango, la API usa M−11..M+2 y responde cuál usó. */
export const useHistorialProyeccion = (privadaId: string | undefined, rango: Rango, permitido: boolean) =>
  useQuery({ queryKey: [...claveHistorial(privadaId), rango.desde ?? '', rango.hasta ?? ''], enabled: permitido, queryFn: () => pedirHistorial(rango) })

/** Pide otro rango antes de aplicarlo: si la API lo rechaza (422 `RANGO_INVALIDO`) se conserva la última tabla válida. */
export function usePrecargarHistorial(privadaId: string | undefined) {
  const clientes = useQueryClient()
  return (r: Rango) => clientes.fetchQuery({ queryKey: [...claveHistorial(privadaId), r.desde ?? '', r.hasta ?? ''], queryFn: () => pedirHistorial(r) })
}

/** PDF de una corrida (el de B0 o el de cada fila del histórico), con el nombre que mande el servidor. */
export const useDescargarPdfProyeccion = () =>
  useMutation({ mutationFn: ({ corridaId, fechaCorrida }: { corridaId: string; fechaCorrida: string }) => descargarArchivo(`/api/v1/proyecciones/${encodeURIComponent(corridaId)}/pdf`, nombrePdf(fechaCorrida)) })

export const esCodigo = (e: unknown, codigo: string): e is ErrorDeApi => e instanceof ErrorDeApi && e.error.codigo === codigo
