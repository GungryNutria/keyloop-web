import { useCallback, useEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

/** De qué renglón se salió, por entrada del historial. */
const dejados = new Map<string, string>()

/** «Atrás» desde un día o un mes regresa al renglón que se tocó: a la vista y con el foco. El renglón se busca por `data-clave`. */
export function useRegreso() {
  const { key } = useLocation()
  const tipo = useNavigationType()
  const region = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const clave = tipo === 'POP' ? dejados.get(key) : undefined
    if (!clave) return
    dejados.delete(key)
    const enlace = region.current?.querySelector<HTMLElement>(`[data-clave="${clave}"]`)
    enlace?.focus({ preventScroll: true })
    enlace?.scrollIntoView({ block: 'center' })
  }, [key, tipo])
  const salirPor = useCallback((clave: string) => { dejados.set(key, clave) }, [key])
  return { region, salirPor }
}
