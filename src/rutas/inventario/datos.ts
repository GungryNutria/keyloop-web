import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { api } from '../../api/cliente'
import type { Cabeceras } from '../../api/sondeo'
import { exigir } from '../../sesion/sesion'
import { MINIMO_DE_BUSQUEDA, POR_PAGINA, type Consulta } from './textos'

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

export const leerTag = (numero: string, headers?: Cabeceras) => exigir(api.GET('/api/v1/inventario/tags/{numero}', { params: { path: { numero } }, headers }))
export const useTagDeInventario = (numero: string) => useQuery({ queryKey: [...CLAVE, 'tag', numero], queryFn: () => leerTag(numero) })

export const leerBloques = (headers?: Cabeceras) => exigir(api.GET('/api/v1/inventario/bloques', { headers }))
export const useBloques = () => useQuery({ queryKey: [...CLAVE, 'bloques'], queryFn: () => leerBloques() })

export function useReleerInventario() {
  const clientes = useQueryClient()
  return () => clientes.invalidateQueries({ queryKey: CLAVE })
}

interface CuerpoDeBloque { primero: string; cantidad: number; nuevosEsperados: number }

/**
 * `POST /inventario/bloques` con `Idempotency-Key`: la misma llave mientras se reintente lo mismo (la respuesta pudo perderse) y otra en
 * cuanto cambie el cuerpo o se guarde; si se deshace y se agrega otra vez, es otro bloque.
 */
export function useCrearBloque() {
  const llave = useRef<{ cuerpo: string; clave: string } | null>(null)
  return useMutation({
    // Sin red también se intenta (y falla): en pausa, TanStack lo mandaría solo más tarde.
    networkMode: 'always',
    mutationFn: (cuerpo: CuerpoDeBloque) => {
      const texto = JSON.stringify(cuerpo)
      if (llave.current?.cuerpo !== texto) llave.current = { cuerpo: texto, clave: crypto.randomUUID() }
      return exigir(api.POST('/api/v1/inventario/bloques', { body: cuerpo, headers: { 'Idempotency-Key': llave.current.clave } }))
    },
    onSuccess: () => { llave.current = null },
  })
}
