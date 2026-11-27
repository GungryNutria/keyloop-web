import { useState, type ComponentProps } from 'react'
import { formatoMoneda, leerMonto } from '../lib/formato'
import { Campo } from './Campo'

type Props = Omit<ComponentProps<typeof Campo>, 'value' | 'onChange' | 'type'> & {
  /** Centavos, o `null` si el campo está vacío o inválido. */
  valor: number | null
  onCambio: (centavos: number | null) => void
}

// Monto alineado a la derecha, en monoespaciada. Acepta 50, 50.00 y $50.00 y al salir muestra $50.00 (AC-UX-16).
export function CampoMonto({ valor, onCambio, error, helperText, slotProps, ...resto }: Props) {
  const [texto, setTexto] = useState(valor === null ? '' : formatoMoneda(valor))
  const invalido = texto.trim() !== '' && leerMonto(texto) === null
  return (
    <Campo
      {...resto}
      value={texto}
      error={error || invalido}
      helperText={invalido ? 'Escribe un monto, por ejemplo 50 o $50.00.' : helperText}
      onChange={(e) => {
        setTexto(e.target.value)
        onCambio(leerMonto(e.target.value))
      }}
      onBlur={() => {
        const c = leerMonto(texto)
        if (c !== null) setTexto(formatoMoneda(c))
      }}
      slotProps={{
        ...slotProps,
        htmlInput: { inputMode: 'decimal', style: { textAlign: 'right', fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } },
      }}
    />
  )
}
