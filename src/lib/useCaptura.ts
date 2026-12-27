import { useState } from 'react'
import type { Capturar } from './captura'

/** Si se corrige lo escrito, React repone el valor y el cursor brinca al final: se regresa a donde estaba, contando desde la derecha. */
function conservarCursor(campo: HTMLInputElement, texto: string, valor: string) {
  const cola = texto.slice(campo.selectionEnd ?? texto.length)
  // React repone el valor al terminar el evento.
  queueMicrotask(() => {
    if (document.activeElement !== campo || campo.value !== valor || !valor.endsWith(cola)) return
    const cursor = valor.length - cola.length
    campo.setSelectionRange(cursor, cursor)
  })
}

/** Un campo que limpia lo que se escribe o se pega (`captura.ts`). `noCabe`: lo último pegado no entró. */
export function useCaptura(capturar: Capturar, valor: string, onCambio: (valor: string) => void) {
  const [noCabe, setNoCabe] = useState(false)
  const alEscribir = (campo: HTMLInputElement | HTMLTextAreaElement) => {
    const texto = campo.value
    const c = capturar(valor, texto)
    if (c.valor !== texto) conservarCursor(campo as HTMLInputElement, texto, c.valor)
    setNoCabe(c.noCabe)
    onCambio(c.valor)
  }
  /** Para un campo que se vuelve a abrir vacío. */
  const olvidar = () => setNoCabe(false)
  return { noCabe, alEscribir, olvidar }
}
