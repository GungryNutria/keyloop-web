import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import { useEffect, useState } from 'react'
import { CASILLA, siguienteCasilla } from './Casilla'
import { MONO } from './Etiquetas'

const casillaActiva = () => document.activeElement?.closest<HTMLInputElement>(`input${CASILLA}`) ?? null

/** Escribe en la casilla como si se tecleara, para que React lo vea. */
function escribir(el: HTMLInputElement, valor: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, valor)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

function pulsar(tecla: string) {
  const el = casillaActiva()
  if (!el) return
  if (tecla === 'Siguiente') {
    const s = siguienteCasilla(el)
    if (s) s.focus()
    else el.blur()
    return
  }
  const habia = el.dataset.fresco === '1' ? '' : el.value
  escribir(el, tecla === 'Borrar' ? habia.slice(0, -1) : habia + tecla)
  // Si el valor no cambió (borrar una vacía, repetir el dígito que había), React no avisa y la casilla seguiría «recién tocada».
  el.dataset.fresco = ''
}

/** Teclado propio (spec 053): el del iPad tapa media pantalla. No le quita el foco a la casilla y el teclado físico sigue sirviendo. */
export function TecladoParaContar() {
  const [activo, setActivo] = useState(() => casillaActiva() !== null)
  useEffect(() => {
    const ver = () => setActivo(casillaActiva() !== null)
    ver()
    document.addEventListener('focusin', ver)
    document.addEventListener('focusout', ver)
    return () => { document.removeEventListener('focusin', ver); document.removeEventListener('focusout', ver) }
  }, [])
  return (
    <Box role="group" aria-label="Teclado para contar" sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 2 }}>
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Borrar', '0', 'Siguiente'].map((t) => (
        <Button
          key={t} variant="outlined" tabIndex={-1} aria-disabled={!activo || undefined}
          onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={() => pulsar(t)}
          sx={{ height: 52, minWidth: 0, px: 1, ...(t.length > 1 ? { fontSize: 15 } : { ...MONO, fontSize: 22 }), ...(t === 'Siguiente' ? {} : { color: 'text.primary', borderColor: 'inputBorder' }) }}
        >
          {t}
        </Button>
      ))}
    </Box>
  )
}
