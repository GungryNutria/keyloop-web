import Box from '@mui/material/Box'
import type { ReactNode } from 'react'

/** Pie de un campo de texto largo: su error y cuánto lleva escrito, que no se parte en dos renglones en el celular. */
export function ConContador({ largo, maximo, children }: { largo: number; maximo: number; children: ReactNode }) {
  return (
    <Box component="span" sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
      <span>{children}</span>
      <Box component="span" sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}>{largo}/{maximo}</Box>
    </Box>
  )
}
