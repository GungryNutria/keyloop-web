import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import type { components } from '../../api/tipos'
import { exigir } from '../../sesion/sesion'
import { leerAlta } from '../documentos/datos'
import type { DocumentosAlta } from '../documentos/textos'

// Spec 050: la «ancla» del alta en keyloop-api. La web genera el `altaId`, lo guarda en el borrador del alta y lo manda en `documentosAlta`;
// lo subido y lo firmado viven allá (24 horas) y aquí solo se lee: ni archivos ni nombres en el navegador.

export type DatosDelAlta = components['schemas']['PrepararAltaDto']

/** Sin almacén en la privada (D1): el alta sigue como antes, sin el paso. */
const APAGADA: DocumentosAlta = { habilitado: false, venceEn: null, vencida: false, vencidos: [], acepta: [], requeridos: [], faltan: [], documentos: [], firmas: [], firmasPendientes: [], enlaceFirma: null }

/**
 * `PUT` crea la ancla o cambia sus datos (de ellos sale lo que se pide). Vencida (410), se lee: así llega `vencidos`. Solo `DOCUMENTOS_APAGADOS` quita
 * el paso: un 404 es una unidad o una ancla de otra privada, y se queda como error (`anclaAjena`).
 */
async function preparar(altaId: string, datos: DatosDelAlta): Promise<DocumentosAlta> {
  try {
    return await exigir(api.PUT('/api/v1/altas-en-espera/{altaId}', { params: { path: { altaId } }, body: datos }))
  } catch (e) {
    if (e instanceof ErrorDeApi && e.estado === 410) return leerAlta(altaId)
    if (e instanceof ErrorDeApi && e.error.codigo === 'DOCUMENTOS_APAGADOS') return APAGADA
    throw e
  }
}

/** 404 al preparar la ancla: la unidad o la ancla no son de esta privada (p. ej. un borrador de otra pestaña). Se estrena otra una sola vez. */
export const anclaAjena = (e: unknown) => e instanceof ErrorDeApi && e.estado === 404

/** La ancla ya se ligó a un alta guardada: el id de ese titular (409 `ALTA_YA_REGISTRADA`, `detalles.titularId`); si no, `null`. */
export function yaGuardadaEn(e: unknown): string | null {
  if (!(e instanceof ErrorDeApi) || e.error.codigo !== 'ALTA_YA_REGISTRADA') return null
  const id = e.error.detalles?.titularId
  return typeof id === 'string' ? id : ''
}

/**
 * ¿La privada guarda documentos? Se sabe desde el paso 1 para contar bien los pasos: con el almacén apagado el `GET` responde
 * `habilitado: false` sin buscar la ancla; encendido, una ancla que aún no existe da 404. `null`: todavía no se sabe (o falló).
 */
export function useAlmacenDelAlta(altaId: string, activo = true) {
  const q = useQuery({
    queryKey: ['altaEnEspera', 'almacen', altaId], enabled: activo, staleTime: Infinity, retry: false,
    queryFn: async () => {
      try {
        return (await leerAlta(altaId)).habilitado
      } catch (e) {
        if (e instanceof ErrorDeApi && e.error.codigo === 'DOCUMENTOS_APAGADOS') return false
        if (e instanceof ErrorDeApi && e.estado === 404) return true
        throw e
      }
    },
  })
  return q.data ?? null
}

/**
 * Lo subido y lo firmado en el alta, y lo que falta. Se pide solo con `activo` (del paso «Documentos» en adelante). Cambiar los datos (tipo, tenencia,
 * nombre o unidad) los vuelve a mandar. `comprobar` y `releer` también los mandan, y no solo leen: el `GET` responde con los datos que la ancla tiene, y si
 * el `PUT` del nombre corregido no llegó, daría por buenas las firmas del de antes. Siguiente usa `comprobar` en «Documentos» y en «Firmas».
 * `preRegistro` (spec 051): aquí solo se lee, nunca se prepara: con el `PUT` del alta la API responde 404 y se estrenaría otra ancla, sin lo firmado. Sus
 * datos los guarda `Alta.tsx` con `PUT /pre-registros/:id` antes de pasar de paso; si no se guardaron, no se llega a «Documentos» ni a «Firmas».
 */
export function useDocumentosDelAlta(altaId: string, datos: DatosDelAlta, activo: boolean, preRegistro = false) {
  const clientes = useQueryClient()
  const firma = preRegistro ? 'preRegistro' : JSON.stringify(datos)
  const clave = useMemo(() => ['altaEnEspera', altaId, firma] as const, [altaId, firma])
  // Sin red también se intenta, y falla: en pausa parecería que no hay nada que subir.
  const pedir = useCallback(() => (preRegistro ? leerAlta(altaId) : preparar(altaId, JSON.parse(firma) as DatosDelAlta)), [preRegistro, altaId, firma])
  const q = useQuery({ queryKey: clave, enabled: activo, networkMode: 'always', queryFn: pedir })
  const poner = useCallback((d: DocumentosAlta) => clientes.setQueryData(clave, d), [clientes, clave])
  const comprobar = useCallback(() => clientes.fetchQuery({ queryKey: clave, networkMode: 'always', staleTime: 0, queryFn: pedir }), [clientes, clave, pedir])
  const releer = useCallback(() => void comprobar().catch(() => {}), [comprobar])
  return { q, poner, comprobar, releer }
}

/** Quitar algo subido en esta alta (un adicional que ya no va). Lo quitado se borra solo a las 24 horas. */
export const useQuitarDelAlta = (altaId: string, alTerminar: (d: DocumentosAlta) => void) => useMutation({
  networkMode: 'always',
  mutationFn: (documentoId: string) => exigir(api.DELETE('/api/v1/altas-en-espera/{altaId}/documentos/{documentoId}', { params: { path: { altaId, documentoId } } })),
  onSuccess: alTerminar,
})
