import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { api } from '../../api/cliente'
import type { components } from '../../api/tipos'
import { exigir } from '../../sesion/sesion'

export type CuerpoGasto = components['schemas']['CrearGastoDto']

export const claveGastos = ['gastos'] as const
export const claveCierre = ['cierre'] as const

/** Lo que cambia los gastos también cambia las cifras en vivo del cierre (spec 011). */
const refrescarCorte = (clientes: ReturnType<typeof useQueryClient>) => {
  void clientes.invalidateQueries({ queryKey: claveGastos })
  void clientes.invalidateQueries({ queryKey: claveCierre })
}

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
    onSettled: () => refrescarCorte(clientes),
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
      refrescarCorte(clientes)
      void clientes.invalidateQueries({ queryKey: ['solicitudes'] })
    },
  })
}

// --- Spec 011: cierre de caja ---

export type CuerpoCierre = components['schemas']['CerrarDiaDto']
export type CuerpoAjuste = components['schemas']['AjusteCierreDto']

/**
 * API-1: el corte de un día, en vivo si está abierto o del snapshot si está cerrado. Solo supervisor y admin (D-14: exige
 * `cierre.dia`). Se refresca al volver el foco a la ventana; sin sondeo periódico.
 */
export const useCierreDia = (dia: string, privadaId: string | undefined, habilitado: boolean) =>
  useQuery({
    queryKey: [...claveCierre, dia, privadaId],
    enabled: habilitado,
    refetchOnWindowFocus: true,
    queryFn: () => exigir(api.GET('/api/v1/cierres/dia', { params: { query: { fecha: dia } } })),
  })

/**
 * `POST /cierres` (201). Sin `Idempotency-Key`: la API no la lee en cierres, y el reintento ya es seguro (un segundo cierre del
 * mismo día da 409 `DIA_CERRADO`, que la pantalla trata como "ya quedó cerrado").
 */
export function useCerrarDia(privadaId: string | undefined) {
  const clientes = useQueryClient()
  return useMutation({
    mutationFn: (cuerpo: CuerpoCierre) => exigir(api.POST('/api/v1/cierres', { body: cuerpo })),
    onSuccess: (d) => clientes.setQueryData([...claveCierre, d.fecha, privadaId], d),
    // El día siguiente arrastra este saldo.
    onSettled: () => void clientes.invalidateQueries({ queryKey: claveCierre }),
  })
}

/** `POST /cierres/:id/ajuste` (D-6): el admin lo aplica; el supervisor crea una solicitud `cierre_ajuste`. */
export function useAjustarCierre(privadaId: string | undefined) {
  const clientes = useQueryClient()
  return useMutation({
    mutationFn: ({ id, cuerpo }: { id: string; cuerpo: CuerpoAjuste }) =>
      exigir(api.POST('/api/v1/cierres/{id}/ajuste', { params: { path: { id } }, body: cuerpo })),
    onSuccess: (d) => clientes.setQueryData([...claveCierre, d.fecha, privadaId], d),
    onSettled: () => {
      void clientes.invalidateQueries({ queryKey: claveCierre })
      void clientes.invalidateQueries({ queryKey: ['solicitudes'] })
    },
  })
}
