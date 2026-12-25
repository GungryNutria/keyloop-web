import Box from '@mui/material/Box'
import { colores } from '../../tema/tokens'

export type ClaveDeRelleno = 'efectivo' | 'tarjeta' | 'transferencia' | 'en_linea' | 'sin_metodo'

// UX-D13: legibles en gris. La transferencia lleva rayado a 45°: nunca solo color. "Sin método asignado" (spec 014) va en blanco
// con contorno, como en el PDF. "En línea" (spec 020 F2) va en el azul primario.
/** Relleno de cada forma de pago en las gráficas; el de la transferencia es el fondo de `Rayado`. */
export const RELLENO: Record<ClaveDeRelleno, string> = { efectivo: colores.rail, tarjeta: colores.railBlockBorder, transferencia: colores.hairline, en_linea: colores.primary, sin_metodo: colores.surface }

const MUESTRA: Record<ClaveDeRelleno, string> = { ...RELLENO, transferencia: `repeating-linear-gradient(45deg, ${colores.hairline} 0 3px, ${colores.inkMuted} 3px 4px)` }

/** Patrón de la transferencia; va en `defs` con un id sin caracteres especiales (se usa en `url(#…)`). */
export function Rayado({ id }: { id: string }) {
  return (
    <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="6" height="6" fill={colores.hairline} />
      <line x1="0" y1="0" x2="0" y2="6" stroke={colores.inkMuted} strokeWidth="1.5" />
    </pattern>
  )
}

/** Cuadro de la leyenda, junto al nombre de la forma de pago. */
export function MuestraDeMetodo({ clave }: { clave: ClaveDeRelleno }) {
  return <Box component="span" aria-hidden="true" sx={{ display: 'inline-block', width: 11, height: 11, mr: 1, verticalAlign: '-1px', background: MUESTRA[clave], outline: `1px solid ${colores.inkMuted}`, outlineOffset: -1 }} />
}
