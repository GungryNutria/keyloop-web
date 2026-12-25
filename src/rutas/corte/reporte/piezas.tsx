import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import type { ReactNode, Ref } from 'react'
import { colores, fuentes } from '../../../tema/tokens'

// Piezas que comparten los bloques del reporte (diseño 03): cifras mono, tabla compacta, región desplazable y notas al pie.

export const MONO = { fontFamily: fuentes.mono, fontVariantNumeric: 'tabular-nums', fontSize: 13 } as const

/** Celdas de cifra: mono, a la derecha y sin partirse. */
export const NUM = { ...MONO, textAlign: 'right', whiteSpace: 'nowrap' } as const

/**
 * Fila de total: negritas y borde superior de 2 px en tinta. Con `'& > *'` o `'& > th, & > td'` empata o pierde contra
 * `'& th, & td'` de `TABLA`, y como Emotion reutiliza la clase de `TOTAL` ya insertada, la `TABLA` de una tabla posterior
 * gana por orden y el borde sale en hairline (Recaudación). `&&` duplica la clase y gana siempre por especificidad.
 */
export const TOTAL = { fontWeight: 700, '&& > th, && > td': { borderTop: 2, borderTopColor: 'text.primary' } } as const

/** Estilo de tabla del reporte (filas de 40 px, separadores hairline). Se aplica a un `table` nativo. */
export const TABLA = {
  width: 1,
  borderCollapse: 'collapse',
  fontSize: 14,
  '& th, & td': { py: 1.25, px: 1.5, borderBottom: 1, borderColor: 'hairline', verticalAlign: 'middle' },
  // El tema parte palabras en cualquier punto por debajo de md (`overflow-wrap: anywhere`); dentro de una región que se
  // desplaza no hace falta, y "Tickets" no debe salir como "Ticket s".
  '& thead th': { fontSize: 13, fontWeight: 600, verticalAlign: 'bottom', overflowWrap: 'normal' },
  // Las cabeceras de fila heredan el peso de su fila: normales, salvo en la fila Total.
  // Sin partirse: en una tabla más ancha que su región la primera columna no se aplasta letra por letra.
  '& tbody th': { fontWeight: 'inherit', textAlign: 'left', whiteSpace: 'nowrap' },
} as const

/** Región que se desplaza sola cuando la tabla no cabe (axe `scrollable-region-focusable`: enfocable y con nombre). */
export function Desplazable({ nombre, ref, children }: { nombre: string; ref?: Ref<HTMLDivElement>; children: ReactNode }) {
  return (
    <Box ref={ref} role="region" aria-label={`${nombre}, desplazable`} tabIndex={0} sx={{ overflowX: 'auto', '&:focus-visible': { outline: 2, outlineColor: 'primary.main', outlineOffset: 2 } }}>
      {children}
    </Box>
  )
}

export function Nota({ children }: { children: ReactNode }) {
  return <Typography variant="body2" sx={{ mt: 2, color: 'text.secondary' }}>{children}</Typography>
}

export const CHIP = { display: 'inline-flex', alignItems: 'center', height: 24, px: 1.5, borderRadius: '2px', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' } as const

/** Marca de estado sin color propio: marco neutro ("Día sin cerrar", "Anulado"). */
export function ChipNeutro({ children }: { children: ReactNode }) {
  return <Box component="span" sx={{ ...CHIP, color: 'text.primary', border: 1, borderColor: colores.inputBorder }}>{children}</Box>
}

export const NOTA_REDONDEO = 'Los porcentajes se redondean por separado; su suma puede dar 99.9 % o 100.1 %.'
