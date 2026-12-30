import InputBase from '@mui/material/InputBase'
import { MONO } from './Etiquetas'

const MAX_CIFRAS = 4

/** Marca las casillas de cantidad: por ella las encuentran Enter y el teclado de la pantalla. */
export const CASILLA = '[data-cuenta]'

/** La casilla que sigue en el orden de la pantalla. */
export function siguienteCasilla(el: Element): HTMLElement | null {
  const todas = [...document.querySelectorAll<HTMLElement>(CASILLA)]
  return todas[todas.indexOf(el as HTMLElement) + 1] ?? null
}

/**
 * Cuántas piezas hay: entero de 0 a 9999. Al entrar, lo que tiene queda seleccionado y la primera tecla lo reemplaza (`data-fresco`: en iPad
 * tocar quita la selección, así que el teclado de la pantalla no puede fiarse de ella). Enter pasa a la siguiente, nunca envía.
 */
export function Casilla({ id, nombre, valor, onCambio, error = false, describe, conTeclado = false, autoFocus, ancho = 76 }: {
  id: string
  /** Para el lector de pantalla. */
  nombre: string
  valor: string
  onCambio: (v: string) => void
  error?: boolean
  describe?: string
  /** Hay teclado en la pantalla: que no salga el del sistema. */
  conTeclado?: boolean
  autoFocus?: boolean
  ancho?: number
}) {
  return (
    <InputBase
      id={id} value={valor} autoFocus={autoFocus} error={error}
      onChange={(e) => {
        e.target.dataset.fresco = ''
        onCambio(e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, MAX_CIFRAS))
      }}
      onFocus={(e) => { e.target.select(); e.target.dataset.fresco = '1' }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return
        e.preventDefault()
        siguienteCasilla(e.target as HTMLElement)?.focus()
      }}
      slotProps={{
        input: {
          inputMode: conTeclado ? 'none' : 'numeric', pattern: '[0-9]*', autoComplete: 'off', enterKeyHint: 'next', 'aria-label': nombre,
          'aria-invalid': error || undefined, 'aria-describedby': describe, 'data-cuenta': '',
        } as object,
      }}
      sx={{
        width: ancho, height: 44, border: 1, borderColor: error ? 'error.main' : 'inputBorder', borderRadius: 1.5, bgcolor: 'background.paper',
        '& input': { ...MONO, fontSize: 18, fontWeight: 600, textAlign: 'right', px: 2, py: 0, height: 1, outline: 'none' },
        '&.Mui-focused': { borderColor: error ? 'error.main' : 'primary.main', boxShadow: (t) => `inset 0 0 0 1px ${error ? t.palette.error.main : t.palette.primary.main}` },
      }}
    />
  )
}
