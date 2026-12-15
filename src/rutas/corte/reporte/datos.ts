import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../../api/cliente'
import { ErrorDeApi } from '../../../api/errores'
import { descargarArchivo } from '../../../lib/descarga'
import { exigir } from '../../../sesion/sesion'
import { nombrePdf } from './textos'

const clave = (fecha: string, privadaId: string | undefined) => ['reporte-cierre', fecha, privadaId] as const
const pedir = (fecha: string) => exigir(api.GET('/api/v1/reportes/cierre', { params: { query: { fecha } } }))

/** `GET /reportes/cierre?fecha=` (API-5): el reporte del día, recalculado en vivo (D-8). Solo supervisor y admin (D-9, D-14). */
export const useReporteCierre = (fecha: string, privadaId: string | undefined, permitido: boolean) =>
  useQuery({ queryKey: clave(fecha, privadaId), enabled: permitido, queryFn: () => pedir(fecha) })

/**
 * Pide otro día antes de cambiar la URL: si la API lo rechaza (422 `FECHA_FUTURA`, 400 fecha inválida) se conserva el último día
 * válido en pantalla y el `mensaje` va bajo el campo Día.
 */
export function usePrecargarDia(privadaId: string | undefined) {
  const clientes = useQueryClient()
  return (fecha: string) => clientes.fetchQuery({ queryKey: clave(fecha, privadaId), queryFn: () => pedir(fecha) })
}

/** Un rechazo de la fecha (no de red ni de permiso): se muestra bajo el campo Día. */
export const esErrorDeFecha = (e: unknown): e is ErrorDeApi => e instanceof ErrorDeApi && (e.estado === 422 || e.estado === 400)

/** El PDF lo genera el servidor (R-9): se baja con `descargarArchivo` y el nombre de su `Content-Disposition` (patrón del ticket). */
export const useDescargarPdf = (fecha: string) =>
  useMutation({ mutationFn: () => descargarArchivo(`/api/v1/reportes/cierre/pdf?fecha=${encodeURIComponent(fecha)}`, nombrePdf(fecha)) })

/** El `mensaje` de la API o, si no vino uno, el genérico del diseño. */
export const mensajeDelPdf = (e: unknown) =>
  e instanceof ErrorDeApi && e.error.codigo !== 'ERROR' ? e.message : 'No se pudo generar el PDF. Reintenta.'
