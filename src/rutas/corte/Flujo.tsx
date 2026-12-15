import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import type { ReactNode } from 'react'
import { formatoMoneda } from '../../lib/formato'
import type { CifraDelFlujo } from './cierre'
import { MONO } from './Etiquetas'

export interface FilaDelFlujo {
  clave: CifraDelFlujo
  operador?: '+' | '−' | '='
  concepto: string
  sub?: ReactNode
  /** Bajo el concepto y a lo ancho de concepto + monto (el desglose del arrastre), con los montos en la columna del flujo. */
  detalle?: ReactNode
  /** Centavos; `null` se pinta "—" (sin saldo inicial todavía). */
  monto: number | null
}

/**
 * Flujo de efectivo del día abierto (frame 06): operador | concepto con su sublínea | monto. Los operadores son decorativos
 * (`aria-hidden`): el concepto ya dice si suma o resta. `resaltadas` marca las cifras que cambiaron tras un 409 `CIFRAS_CAMBIARON`.
 */
export function Flujo({ filas, resaltadas = [] }: { filas: FilaDelFlujo[]; resaltadas?: CifraDelFlujo[] }) {
  return (
    <Box role="group" aria-label="Efectivo esperado en caja" sx={{ display: 'grid', mb: 3 }}>
      {filas.map((f) => {
        const total = f.operador === '='
        return (
          <Box
            key={f.clave}
            data-cifra={f.clave}
            sx={{
              display: 'grid', gridTemplateColumns: '24px minmax(0, 1fr) auto', columnGap: 1, py: 1.5, px: 0.5,
              ...(total ? { borderTop: 1, borderColor: 'hairline', mt: 1, pt: 2 } : {}),
              ...(resaltadas.includes(f.clave) ? { bgcolor: 'action.selected' } : {}),
            }}
          >
            <Box component="span" aria-hidden="true" sx={{ color: 'text.secondary', textAlign: 'center' }}>{f.operador ?? ''}</Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: total ? 700 : 400 }}>{f.concepto}</Typography>
              {f.sub && <Box sx={{ fontSize: 13, color: 'text.secondary' }}>{f.sub}</Box>}
            </Box>
            <Typography sx={{ ...MONO, fontWeight: total ? 700 : 500, textAlign: 'right', whiteSpace: 'nowrap' }}>
              {f.monto === null ? '—' : formatoMoneda(f.monto)}
            </Typography>
            {f.detalle && <Box sx={{ gridColumn: '2 / -1', minWidth: 0 }}>{f.detalle}</Box>}
          </Box>
        )
      })}
    </Box>
  )
}
