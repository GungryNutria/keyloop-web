import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import { subirFormulario } from '../../lib/subirFormulario'
import { exigir } from '../../sesion/sesion'
import { cuantosFaltan } from './textos'
import type { Clase, DocumentosAlta, ListaDeDocumentos } from './textos'

// Spec 045: todo lo que se habla con la API de documentos. Los archivos y sus nombres no salen de aquí hacia la consola ni se guardan en el navegador.

const clave = (titularId: string, segun: string) => ['documentos', titularId, segun] as const
/** Una API sin firmas no manda esos campos. */
const completa = (d: ListaDeDocumentos): ListaDeDocumentos => ({ ...d, firmas: d.firmas ?? [], firmasPendientes: d.firmasPendientes ?? [] })
export const leerDocumentos = (id: string) => exigir(api.GET('/api/v1/titulares/{id}/documentos', { params: { path: { id } } })).then(completa)
/** La lista de un alta en espera (spec 050), antes de que exista el titular. */
export const leerAlta = (altaId: string): Promise<DocumentosAlta> => exigir(api.GET('/api/v1/altas-en-espera/{altaId}', { params: { path: { altaId } } }))

/** De quién es lo que se firma: de un titular o, antes de que exista, de su alta en espera (spec 050, F2). */
export type Persona = { titularId: string; altaId?: undefined } | { altaId: string; titularId?: undefined }
export const idDe = (p: Persona): string => p.titularId ?? p.altaId
export const leerLista = (p: Persona): Promise<ListaDeDocumentos> => (p.titularId === undefined ? leerAlta(p.altaId) : leerDocumentos(p.titularId))
/** Una API anterior no tiene la ruta: es lo mismo que la función apagada. */
const APAGADA: ListaDeDocumentos = { habilitado: false, acepta: [], requeridos: [], faltan: [], documentos: [], firmas: [], firmasPendientes: [] }
const leerOApagada = (id: string) => leerDocumentos(id).catch((e: unknown) => { if (e instanceof ErrorDeApi && e.estado === 404) return APAGADA; throw e })

/**
 * La lista de un titular. `segun`: su tipo y su tenencia, de los que depende lo que se le pide; al cambiar, se vuelve a leer. `vigente` es `null` si la
 * función está apagada o si no se pudo leer; `fallo`, por qué no se pudo: no es lo mismo que apagada, así que se dice.
 */
export function useDocumentos(titularId: string, segun = '', activo = true) {
  const clientes = useQueryClient()
  const q = useQuery({ queryKey: clave(titularId, segun), enabled: activo && titularId !== '',
    // Sin red también se intenta, y falla: en pausa parecería apagada.
    networkMode: 'always', queryFn: () => leerOApagada(titularId) })
  const poner = useCallback((d: ListaDeDocumentos) => {
    // Lo que diga la otra pantalla (la ficha, el ticket) se vuelve a leer.
    void clientes.invalidateQueries({ queryKey: ['documentos', titularId], refetchType: 'none' })
    clientes.setQueryData(clave(titularId, segun), completa(d))
  }, [clientes, titularId, segun])
  const releer = useCallback(() => void clientes.invalidateQueries({ queryKey: ['documentos', titularId] }), [clientes, titularId])
  return useMemo(() => ({ q, vigente: q.data?.habilitado ? q.data : null, fallo: activo && !q.data ? q.error : null, poner, releer }), [q, activo, poner, releer])
}

const TOPE_MS = 4_000
/** Al terminar un alta sin TAG: ¿sigue el paso de documentos? Si no se puede saber en unos segundos, no: el alta ya se guardó y la ficha lo dice. */
export const faltanDocumentos = (clientes: QueryClient, titularId: string): Promise<boolean> =>
  Promise.race([
    clientes.fetchQuery({ queryKey: clave(titularId, ''), networkMode: 'always', queryFn: () => leerOApagada(titularId) }).then((d) => cuantosFaltan(d) > 0, () => false),
    new Promise<boolean>((listo) => { setTimeout(() => listo(false), TOPE_MS) }),
  ])

/** El archivo va con un nombre fijo: el original puede traer el de la persona. */
export type Archivos = { pdf: Blob } | { fotos: Blob[] }
export interface Seguimiento { onAvance?: (p: number) => void; senal?: AbortSignal }
function subirA(ruta: string, campos: Record<string, string | undefined>, archivos: Archivos, x: Seguimiento): Promise<unknown> {
  const f = new FormData()
  // Los campos van antes que los archivos.
  for (const [k, v] of Object.entries(campos)) if (v) f.append(k, v)
  if ('pdf' in archivos) f.append('archivo', archivos.pdf, 'documento.pdf')
  else archivos.fotos.forEach((b, i) => f.append('fotos', b, `foto-${i + 1}.jpg`))
  return subirFormulario(ruta, f, x)
}
/** `descripcion`: solo la del adicional (spec 050), obligatoria para esa clase. */
export const subirDocumento = (titularId: string, clase: Clase, archivos: Archivos, reemplaza: string | undefined, x: Seguimiento, descripcion?: string) =>
  subirA(`/api/v1/titulares/${encodeURIComponent(titularId)}/documentos`, { clase, reemplaza, descripcion }, archivos, x) as Promise<ListaDeDocumentos>
/** Spec 050: lo que se sube en el alta, antes de que exista el titular. `descripcion`, solo la del adicional. */
export const subirAlAlta = (altaId: string, campos: { clase: Clase; reemplaza?: string; descripcion?: string }, archivos: Archivos, x: Seguimiento) =>
  subirA(`/api/v1/altas-en-espera/${encodeURIComponent(altaId)}/documentos`, campos, archivos, x) as Promise<DocumentosAlta>
/** Lo firmado con pluma: va con la impresión que se firmó o, al corregirlo, con el que reemplaza. */
export const subirFirmado = (p: Persona, de: { impresionId: string } | { reemplaza: string }, archivos: Archivos, x: Seguimiento) =>
  subirA(`/api/v1/${p.titularId === undefined ? 'altas-en-espera' : 'titulares'}/${encodeURIComponent(idDe(p))}/firmas/papel`, { ...de }, archivos, x) as Promise<ListaDeDocumentos>

/** Cada llamada queda registrada en la API: se hace una por clic, y lo descargado se reutiliza. Quien la usa hace `reset()` al cerrar: con `gcTime` en 0, el archivo sale de la memoria. */
export const useAbrirDocumento = (preRegistroId?: string) => useMutation({
  gcTime: 0,
  networkMode: 'always',
  mutationFn: async (id: string) => {
    // Lo de un pre-registro (spec 051) todavía no es de un titular: se abre por su propia ruta, también el cajero.
    const datos = (await exigir(preRegistroId
      ? api.GET('/api/v1/pre-registros/{id}/documentos/{documentoId}/archivo', { params: { path: { id: preRegistroId, documentoId: id } }, parseAs: 'blob' })
      : api.GET('/api/v1/documentos/{id}/archivo', { params: { path: { id } }, parseAs: 'blob' }))) as unknown as Blob
    return new Blob([datos], { type: 'application/pdf' })
  },
})

export const useEliminarDocumento = (alTerminar: (d: ListaDeDocumentos) => void) => useMutation({
  networkMode: 'always',
  mutationFn: ({ id, motivo }: { id: string; motivo: string }) => exigir(api.DELETE('/api/v1/documentos/{id}', { params: { path: { id } }, body: { motivo } })),
  onSuccess: alTerminar,
})
