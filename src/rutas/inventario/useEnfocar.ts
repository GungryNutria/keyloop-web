import { useCallback, useEffect, useState } from 'react'

/**
 * Lleva el foco a un elemento **después** de pintar el cambio que se pide junto con él. Con un `setTimeout`, el diálogo que se cierra todavía
 * lo atrapa y luego lo regresa al botón que lo abrió, que ya no existe.
 */
export function useEnfocar(): (id: string) => void {
  const [destino, setDestino] = useState<{ id: string } | null>(null)
  useEffect(() => { if (destino) document.getElementById(destino.id)?.focus() }, [destino])
  return useCallback((id: string) => setDestino({ id }), [])
}
