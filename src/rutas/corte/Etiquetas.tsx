import Box from '@mui/material/Box'
import { cobranza, colores, fuentes } from '../../tema/tokens'

// UX-D14: los estados del corte son texto en etiquetas rectangulares, nunca solo color.

export const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const

/** Una palabra donde iría una cifra («Sin retiro»): en la letra de la interfaz. */
export const TEXTO_EN_CIFRA = { fontFamily: fuentes.ui, color: 'text.secondary' } as const

/** Marco de los avisos del corte. */
export const AVISO = { border: 1, borderColor: 'text.primary', borderRadius: 1, px: 2, py: 1.5 } as const

const base = { display: 'inline-flex', alignItems: 'center', minHeight: 24, px: 1.5, borderRadius: '2px', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' } as const

/** "Día sin cerrar" en marco neutro; "Día cerrado" en tinta del riel sobre su texto claro. */
export function EstadoDelDia({ cerrado }: { cerrado: boolean }) {
  return cerrado
    ? <Box component="span" sx={{ ...base, bgcolor: colores.railText, color: colores.rail }}>Día cerrado</Box>
    : <Box component="span" sx={{ ...base, border: 1, borderColor: 'text.primary', color: 'text.primary' }}>Día sin cerrar</Box>
}

export function AjustePendiente() {
  return <Box component="span" sx={{ ...base, bgcolor: cobranza.avisar.bg, color: cobranza.avisar.ink }}>Ajuste pendiente de autorizar</Box>
}

export function Cuadra() {
  return <Box component="span" sx={{ ...base, bgcolor: cobranza.ok.bg, color: cobranza.ok.ink }}>Cuadra</Box>
}
