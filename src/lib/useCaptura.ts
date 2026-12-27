import { useState } from 'react'
import type { Capturar } from './captura'

/** Un campo que limpia lo que se escribe o se pega (`captura.ts`). `noCabe`: lo último pegado no entró. */
export function useCaptura(capturar: Capturar, valor: string, onCambio: (valor: string) => void) {
  const [noCabe, setNoCabe] = useState(false)
  const alEscribir = (texto: string) => {
    const c = capturar(valor, texto)
    setNoCabe(c.noCabe)
    onCambio(c.valor)
  }
  /** Para un campo que se vuelve a abrir vacío. */
  const olvidar = () => setNoCabe(false)
  return { noCabe, alEscribir, olvidar }
}
