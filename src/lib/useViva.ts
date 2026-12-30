import { useCallback, useLayoutEffect, useRef } from 'react'

/** ¿Sigue montada? Para preguntarlo después de un `await`: si la persona ya se fue, una respuesta tardía no navega ni toca lo que hace ahora. */
export function useViva(): () => boolean {
  const montada = useRef(true)
  useLayoutEffect(() => { montada.current = true; return () => { montada.current = false } }, [])
  return useCallback(() => montada.current, [])
}
