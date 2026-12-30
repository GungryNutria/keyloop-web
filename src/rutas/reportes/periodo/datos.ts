import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from '../../../api/cliente'
import { exigir } from '../../../sesion/sesion'
import type { ReportePeriodo, TipoDePeriodo } from './textos'

const pedir = (tipo: TipoDePeriodo, periodo: string): Promise<ReportePeriodo> => (tipo === 'mes'
  ? exigir(api.GET('/api/v1/reportes/mes', { params: { query: { mes: periodo } } }))
  : exigir(api.GET('/api/v1/reportes/anio', { params: { query: { anio: periodo } } })))

export const claveReportePeriodo = ['reporte-periodo'] as const

/**
 * `GET /reportes/mes` y `/reportes/anio` (spec 054), calculados en vivo. Al cambiar de periodo, `data` sigue siendo el anterior con
 * `isPlaceholderData`: sirve para saber desde cuándo hay datos, nunca para mostrar sus cifras.
 * `alVolver`: se relee al volver a la ventana.
 */
export const useReportePeriodo = (tipo: TipoDePeriodo, periodo: string, privadaId: string | undefined, permitido: boolean, alVolver = false) =>
  useQuery({ queryKey: [...claveReportePeriodo, tipo, periodo, privadaId], enabled: permitido && !!periodo, placeholderData: keepPreviousData, refetchOnWindowFocus: alVolver, queryFn: () => pedir(tipo, periodo) })
