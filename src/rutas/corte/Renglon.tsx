import Box from '@mui/material/Box'
import type { ReactNode } from 'react'
import { diferenciaDe } from './cierre'
import { Cuadra, MONO } from './Etiquetas'

/** Un renglón de una cuenta (dentro de un `dl`): concepto con su sublínea y monto. El operador es decorativo. */
export function Renglon({ op, etiqueta, sub, fuerte, vivo, children }: {
  op?: '+' | '−'
  etiqueta: ReactNode
  sub?: string
  /** El resultado: letra más grande y línea arriba. */
  fuerte?: boolean
  /** Se anuncia cuando cambia. */
  vivo?: boolean
  children: ReactNode
}) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 2, py: 0.75, ...(fuerte ? { borderTop: 2, borderColor: 'text.primary', mt: 1, pt: 1.5 } : {}) }}>
      <Box component="dt" sx={{ fontWeight: fuerte ? 700 : 400 }}>
        {op && <span aria-hidden="true">{op} </span>}{etiqueta}
        {sub && <Box component="span" sx={{ display: 'block', fontSize: 13, fontWeight: 400, color: 'text.secondary' }}>{sub}</Box>}
      </Box>
      <Box component="dd" aria-live={vivo ? 'polite' : undefined} sx={{ m: 0, ...MONO, fontWeight: fuerte ? 700 : 500, fontSize: fuerte ? 18 : 15, whiteSpace: 'nowrap', textAlign: 'right' }}>{children}</Box>
    </Box>
  )
}

/** «Cuadra», «Faltan $X» o «Sobran $X» (UX-D14: texto, sin rojo). */
export function Diferencia({ contado, esperado }: { contado: number; esperado: number | null }) {
  const dif = diferenciaDe(contado, esperado)
  if (dif.tipo === 'vacia') return '—'
  return dif.tipo === 'cuadra' ? <Cuadra /> : <b>{dif.texto}</b>
}
