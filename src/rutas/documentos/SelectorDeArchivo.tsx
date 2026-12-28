import type { Ref, RefObject } from 'react'

export const tomar = (x: RefObject<HTMLInputElement | null>) => x.current?.click()

/**
 * «Tomar fotos» abre la cámara donde se toca con el dedo (iPad y celular), de una en una; en computadora, el selector, con varias a la vez. El campo se
 * vacía al elegir: el mismo archivo se puede volver a usar, y nadie más lee su nombre.
 */
export function SelectorDeArchivo({ ref, etiqueta, que, una = false, onElegir }: { ref: Ref<HTMLInputElement>; etiqueta: string; que: 'fotos' | 'pdf'; una?: boolean; onElegir: (archivos: File[]) => void }) {
  const conDedo = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
  return (
    <input ref={ref} type="file" hidden aria-label={etiqueta} {...(que === 'pdf' ? { accept: 'application/pdf,.pdf' } : { accept: 'image/*,.heic,.heif', ...(conDedo ? { capture: 'environment' as const } : { multiple: !una }) })}
      onChange={(e) => {
        const archivos = [...(e.currentTarget.files ?? [])]
        try { e.currentTarget.value = '' } catch { /* en las pruebas `files` es fijo */ }
        if (archivos.length > 0) onElegir(una || que === 'pdf' ? archivos.slice(0, 1) : archivos)
      }} />
  )
}
