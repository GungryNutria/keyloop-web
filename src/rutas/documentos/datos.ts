import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import { subirFormulario } from '../../lib/subirFormulario'
import { exigir } from '../../sesion/sesion'
import type { Clase, Documento, ListaDeDocumentos } from './textos'

// Spec 045: todo lo que se habla con la API de documentos. Los archivos y sus nombres no salen de aquí hacia la consola ni se guardan en el navegador.

const clave = (titularId: string, segun: string) => ['documentos', titularId, segun] as const
const leer = (id: string) => exigir(api.GET('/api/v1/titulares/{id}/documentos', { params: { path: { id } } }))
/** Una API anterior no tiene la ruta: es lo mismo que la función apagada. */
const APAGADA: ListaDeDocumentos = { habilitado: false, acepta: [], requeridos: [], faltan: [], documentos: [] }
const leerOApagada = (id: string) => leer(id).catch((e: unknown) => { if (e instanceof ErrorDeApi && e.estado === 404) return APAGADA; throw e })

/**
 * La lista de un titular. `segun`: su tipo y su tenencia, de los que depende lo que se le pide; al cambiar, se vuelve a leer. `vigente` es `null` si la
 * función está apagada o si no se pudo leer.
 */
export function useDocumentos(titularId: string, segun = '', activo = true) {
  const clientes = useQueryClient()
  const q = useQuery({ queryKey: clave(titularId, segun), enabled: activo && titularId !== '', queryFn: () => leerOApagada(titularId) })
  const poner = useCallback((d: ListaDeDocumentos) => {
    // Lo que diga la otra pantalla (la ficha, el ticket) se vuelve a leer.
    void clientes.invalidateQueries({ queryKey: ['documentos', titularId], refetchType: 'none' })
    clientes.setQueryData(clave(titularId, segun), d)
  }, [clientes, titularId, segun])
  const releer = useCallback(() => void clientes.invalidateQueries({ queryKey: ['documentos', titularId] }), [clientes, titularId])
  return useMemo(() => ({ q, vigente: q.data?.habilitado ? q.data : null, poner, releer }), [q, poner, releer])
}

/** Al terminar un alta sin TAG: ¿sigue el paso de documentos? Si no se puede saber, no. */
export const faltanDocumentos = (clientes: QueryClient, titularId: string): Promise<boolean> =>
  clientes.fetchQuery({ queryKey: clave(titularId, ''), queryFn: () => leerOApagada(titularId) }).then((d) => d.faltan.length > 0, () => false)

/** El archivo va con un nombre fijo: el original puede traer el de la persona. */
export type Archivos = { pdf: Blob } | { fotos: Blob[] }
export function subirDocumento(titularId: string, clase: Clase, archivos: Archivos, reemplaza: string | undefined, x: { onAvance?: (p: number) => void; senal?: AbortSignal }): Promise<ListaDeDocumentos> {
  const f = new FormData()
  // Los campos van antes que los archivos.
  f.append('clase', clase)
  if (reemplaza) f.append('reemplaza', reemplaza)
  if ('pdf' in archivos) f.append('archivo', archivos.pdf, 'documento.pdf')
  else archivos.fotos.forEach((b, i) => f.append('fotos', b, `foto-${i + 1}.jpg`))
  return subirFormulario(`/api/v1/titulares/${encodeURIComponent(titularId)}/documentos`, f, x) as Promise<ListaDeDocumentos>
}

/** Cada llamada queda registrada en la API: se hace una por clic, y lo descargado se reutiliza. */
export const useAbrirDocumento = () => useMutation({
  networkMode: 'always',
  mutationFn: async ({ doc }: { doc: Documento }) => {
    const datos = (await exigir(api.GET('/api/v1/documentos/{id}/archivo', { params: { path: { id: doc.id } }, parseAs: 'blob' }))) as unknown as Blob
    return new Blob([datos], { type: 'application/pdf' })
  },
})

export const useEliminarDocumento = (alTerminar: (d: ListaDeDocumentos) => void) => useMutation({
  networkMode: 'always',
  mutationFn: ({ id, motivo }: { id: string; motivo: string }) => exigir(api.DELETE('/api/v1/documentos/{id}', { params: { path: { id } }, body: { motivo } })),
  onSuccess: alTerminar,
})
