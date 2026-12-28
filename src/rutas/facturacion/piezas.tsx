import Box from '@mui/material/Box'
import type { ReactNode } from 'react'
import { cobranza, colores } from '../../tema/tokens'

const TONO = {
  verde: { bgcolor: cobranza.ok.bg, borderLeft: `4px solid ${cobranza.ok.ink}` },
  azul: { bgcolor: '#EEF2F9', borderLeft: `4px solid ${colores.primary}` },
  rojo: { bgcolor: 'background.paper', border: `1px solid ${colores.error}`, borderLeft: `4px solid ${colores.error}` },
} as const

/** Los avisos del diálogo (frames 06, 07, 09 y 10). */
export const AvisoFiscal = ({ tono, titulo, children }: { tono: keyof typeof TONO; titulo?: string; children: ReactNode }) => (
  <Box role={tono === 'rojo' ? 'alert' : 'note'} sx={{ ...TONO[tono], borderRadius: 1, px: 3, py: 2 }}>
    {titulo && <Box component="strong" sx={{ display: 'block', fontWeight: 700 }}>{titulo}</Box>}
    {children}
  </Box>
)
