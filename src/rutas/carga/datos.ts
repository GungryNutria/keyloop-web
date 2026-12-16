import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/cliente'
import { exigir } from '../../sesion/sesion'

/** Bajo `['cargas']`: generar una carga invalida el historial y, con él, el aviso del corte (spec 017, W-4). */
export const claveHistorialDeCargas = ['cargas', 'historial'] as const

export const useHistorialDeCargas = (habilitado: boolean) =>
  useQuery({ queryKey: claveHistorialDeCargas, enabled: habilitado, queryFn: () => exigir(api.GET('/api/v1/cargas')) })
