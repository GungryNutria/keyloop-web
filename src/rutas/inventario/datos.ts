import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import type { components } from '../../api/tipos'
import { exigir } from '../../sesion/sesion'
import { MINIMO_DE_BUSQUEDA, POR_PAGINA, type Consulta } from './textos'
import type { VistaBase } from './textosBase'

/** Todo lo del inventario cuelga de aquí: un cambio lo vuelve a leer completo. */
const CLAVE = ['inventario'] as const

export const useInventario = ({ estado, q, pagina }: Consulta) => {
  const busca = q.length >= MINIMO_DE_BUSQUEDA ? q : undefined
  return useQuery({
    queryKey: [...CLAVE, 'lista', estado, busca, pagina],
    queryFn: () => exigir(api.GET('/api/v1/inventario/tags', { params: { query: { ...(estado ? { estado } : {}), ...(busca ? { q: busca } : {}), pagina, tamano: POR_PAGINA } } })),
    placeholderData: keepPreviousData,
  })
}

export const leerTag = (numero: string) => exigir(api.GET('/api/v1/inventario/tags/{numero}', { params: { path: { numero } } }))
export const useTagDeInventario = (numero: string) => useQuery({ queryKey: [...CLAVE, 'tag', numero], queryFn: () => leerTag(numero) })

export const leerBloques = () => exigir(api.GET('/api/v1/inventario/bloques'))
export const useBloques = () => useQuery({ queryKey: [...CLAVE, 'bloques'], queryFn: leerBloques })

export function useReleerInventario() {
  const clientes = useQueryClient()
  return () => clientes.invalidateQueries({ queryKey: CLAVE })
}

type Cuerpo<K extends 'CrearBloqueDto' | 'CrearBaseDto'> = components['schemas'][K]

/**
 * Un alta con `Idempotency-Key`: la misma llave mientras se reintente lo mismo (la respuesta pudo perderse) y otra en cuanto cambie el cuerpo o se
 * guarde; si se deshace y se agrega otra vez, es otro bloque.
 */
function useAlta<C, R>(mandar: (cuerpo: C, llave: { 'Idempotency-Key': string }) => Promise<R>) {
  const llave = useRef<{ cuerpo: string; clave: string } | null>(null)
  return useMutation({
    // Sin red también se intenta (y falla): en pausa, TanStack lo mandaría solo más tarde.
    networkMode: 'always',
    mutationFn: (cuerpo: C) => {
      const texto = JSON.stringify(cuerpo)
      if (llave.current?.cuerpo !== texto) llave.current = { cuerpo: texto, clave: crypto.randomUUID() }
      return mandar(cuerpo, { 'Idempotency-Key': llave.current.clave })
    },
    onSuccess: () => { llave.current = null },
  })
}
export const useCrearBloque = () => useAlta((body: Cuerpo<'CrearBloqueDto'>, headers) => exigir(api.POST('/api/v1/inventario/bloques', { body, headers })))

// ---------- Inventario base (spec 049) ----------

export const useCrearBase = () => useAlta((body: Cuerpo<'CrearBaseDto'>, headers) => exigir(api.POST('/api/v1/inventario/base', { body, headers })))

export type EntradaDeBase = components['schemas']['BaseDto']
/**
 * Qué pasaría; no escribe nada. Sin números nuevos la API lo rechaza, pero con las cifras: se muestran igual. No se vuelve a leer sola (al regresar la
 * red o a la pestaña): si la respuesta de crear se perdió, «Reintentar» tiene que mandar lo mismo.
 */
export const useVistaBase = (entrada: EntradaDeBase | null) => useQuery({
  queryKey: ['inventario-base', entrada], enabled: entrada !== null, networkMode: 'always', retry: false, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false,
  queryFn: async (): Promise<VistaBase> => {
    try {
      return await exigir(api.POST('/api/v1/inventario/base/vista-previa', { body: entrada! }))
    } catch (e) {
      if (e instanceof ErrorDeApi && e.error.codigo === 'BASE_SIN_NUEVOS' && typeof e.error.detalles?.registrados === 'number') return e.error.detalles as unknown as VistaBase
      throw e
    }
  },
})
