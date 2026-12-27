import { useQueries, useQuery } from '@tanstack/react-query'
import { api } from '../../api/cliente'
import type { components } from '../../api/tipos'
import { exigir } from '../../sesion/sesion'
import { NUMERO_DE_TAG } from '../alta/datos'
import { TAMANO_HISTORIAL, type Filtro } from './historial'

export type Ficha = components['schemas']['TitularFichaDto']
export type TagVista = components['schemas']['TagVistaDto']
export type Propuesta = components['schemas']['PropuestaDto']
export type VistaPrevia = components['schemas']['VistaPreviaDto']
export type TicketDetalle = components['schemas']['TicketDetalleDto']
export type Borrador = components['schemas']['BorradorDto']
export type TicketCreado = components['schemas']['TicketCreadoDto']

export const useFicha = (id: string, activo = true) =>
  useQuery({ queryKey: ['titular', id], queryFn: () => exigir(api.GET('/api/v1/titulares/{id}', { params: { path: { id } } })), enabled: activo })

/**
 * Historial del titular (spec 016). Solo se llama con `bitacora.ver` y la pestaña abierta: `HistorialDelTitular` solo se monta así (AC-2).
 * Al paginar o filtrar se conserva la página anterior del mismo titular para que el panel no salte (UX-D9).
 */
export const useHistorial = (id: string, tipo: Filtro, pagina: number) =>
  useQuery({
    queryKey: ['titular', id, 'historial', tipo, pagina],
    queryFn: () => exigir(api.GET('/api/v1/titulares/{id}/historial', { params: { path: { id }, query: { tipo, pagina, tamano: TAMANO_HISTORIAL } } })),
    placeholderData: (previa, consulta) => (consulta?.queryKey[1] === id ? previa : undefined),
  })

export const useTicket = (id: string, activo = true) =>
  useQuery({ queryKey: ['ticket', id], enabled: activo, queryFn: () => exigir(api.GET('/api/v1/tickets/{id}', { params: { path: { id } } })) })

/**
 * Entra a la carga al panel: activo, en OK, AVISAR o MOROSO (plan.md, estado de cobranza), sin suspensión vigente (spec 019, R-2) y sin
 * el acceso de padres suspendido (spec 028).
 */
export const entraEnLaCarga = (t: TagVista) =>
  t.estadoAdmin === 'activo' && !t.suspendido?.vigente && t.accesoPadresSuspendido !== true && (t.estadoCobranza === 'OK' || t.estadoCobranza === 'AVISAR' || t.estadoCobranza === 'MOROSO')

export const TIPO_TITULAR: Record<Ficha['tipo'], string> = {
  residente: 'Residente',
  proveedor: 'Proveedor',
  escolar: 'Escolar',
  visita_programada: 'Visita programada',
  personal_especial: 'Personal especial',
}

/**
 * A quién pertenece cada número de TAG completo (8 dígitos), buscado en la API como lo hace el alta (001/REQ-53).
 * Por número: `undefined` mientras busca, `null` si está libre (o si la búsqueda falló: el servidor lo vuelve a validar).
 */
export function useDuenosDeTags(numeros: string[]): Map<string, { nombre: string } | null | undefined> {
  const completos = [...new Set(numeros.filter((n) => NUMERO_DE_TAG.test(n)))]
  const consultas = useQueries({
    queries: completos.map((n) => ({
      queryKey: ['dueno-de-tag', n],
      retry: false,
      queryFn: async () => {
        const r = await exigir(api.GET('/api/v1/busqueda', { params: { query: { q: n, incluirBajas: true } } }))
        const dueno = r.resultados.find((x) => x.tipo === 'tag' && x.exacta)
        return dueno ? { nombre: dueno.titularNombre ?? 'otro titular' } : null
      },
    })),
  })
  return new Map(completos.map((n, i) => [n, consultas[i]!.isError ? null : consultas[i]!.data]))
}
