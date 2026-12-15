import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { api } from '../../api/cliente'
import type { components } from '../../api/tipos'
import { exigir } from '../../sesion/sesion'

export type CuerpoGasto = components['schemas']['CrearGastoDto']

export const claveGastos = ['gastos'] as const

/** Gastos de un día local de la privada (R-8). El cajero solo recibe los suyos (Q4, lo fuerza la API). */
export const useGastos = (dia: string | undefined, privadaId: string | undefined) =>
  useQuery({
    queryKey: [...claveGastos, dia, privadaId],
    enabled: !!dia,
    queryFn: () => exigir(api.GET('/api/v1/gastos', { params: { query: { dia } } })),
  })

/**
 * `POST /gastos` con `Idempotency-Key` (D-5). La API devuelve el gasto de una llave ya usada sin comparar el cuerpo, así que la
 * llave va atada al cuerpo (patrón de Cobro): reenviar lo mismo reusa la llave (una red caída no duplica) y editar el gasto
 * estrena otra (el corregido sí se registra). Después de un alta se descarta.
 */
export function useRegistrarGasto() {
  const clientes = useQueryClient()
  const llave = useRef<{ cuerpo: string; clave: string } | null>(null)
  return useMutation({
    mutationFn: (cuerpo: CuerpoGasto) => {
      const texto = JSON.stringify(cuerpo)
      if (llave.current?.cuerpo !== texto) llave.current = { cuerpo: texto, clave: crypto.randomUUID() }
      return exigir(api.POST('/api/v1/gastos', { body: cuerpo, headers: { 'Idempotency-Key': llave.current.clave } }))
    },
    onSuccess: () => { llave.current = null },
    // También si falla: con la respuesta perdida, el gasto pudo quedar registrado.
    onSettled: () => void clientes.invalidateQueries({ queryKey: claveGastos }),
  })
}

/** Cancelar es siempre una solicitud (D-1, UX-D4), para cualquier rol. */
export function useSolicitarCancelacion() {
  const clientes = useQueryClient()
  return useMutation({
    mutationFn: ({ id, motivo }: { id: string; motivo: string }) =>
      exigir(api.POST('/api/v1/gastos/{id}/solicitar-cancelacion', { params: { path: { id } }, body: { motivo } })),
    // También si falla: un 409 (ya hay una pendiente o ya se canceló) deja la lista vieja.
    onSettled: () => {
      void clientes.invalidateQueries({ queryKey: claveGastos })
      void clientes.invalidateQueries({ queryKey: ['solicitudes'] })
    },
  })
}
