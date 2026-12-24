import PauseCircleIcon from '@mui/icons-material/PauseCircleOutlined'
import Box from '@mui/material/Box'
import Link from '@mui/material/Link'
import Typography from '@mui/material/Typography'
import type { ReactNode } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { formatoMes } from '../../lib/formato'
import { cobranza, suspendidoBorde } from '../../tema/tokens'

/**
 * Un TAG o una casa suspendidos que este ticket no cobra. Sin `children` (spec 019, UX-8): se entró por «Cobrar» y se manda a la ficha, que
 * es donde se reanuda. Con `children` (spec 036, 08): se quitó del ticket que lo iba a reanudar y se puede volver a agregar.
 */
export function AvisoSuspendido({ titulo, objetivo, titularId, children }: {
  /** "El TAG 0003 1102 (Mazda 3) está suspendido desde oct 2026" o "La casa SM-12 está suspendida desde dic 2026". */
  titulo: string
  objetivo: 'tag' | 'casa'
  titularId?: string
  children?: ReactNode
}) {
  const v = cobranza.suspendido
  const tag = objetivo === 'tag'
  return (
    <Box role="note" sx={{ bgcolor: 'background.paper', border: 1, borderColor: suspendidoBorde, borderLeft: `4px solid ${v.ink}`, borderRadius: 1.5, px: 3, py: 2 }}>
      <Typography sx={{ fontWeight: 700, color: v.ink, display: 'flex', alignItems: 'center', gap: 1 }}>
        <PauseCircleIcon aria-hidden="true" sx={{ fontSize: 18 }} />{titulo}
      </Typography>
      {children ? (
        <>
          <Typography sx={{ mt: 0.5 }}>{tag ? 'Sigue suspendido' : 'Sigue suspendida'}: no se cobra en este ticket.</Typography>
          {children}
        </>
      ) : (
        <Typography sx={{ mt: 0.5 }}>
          {tag ? 'No se cobra mientras esté suspendido.' : 'No se cobra la cuota ni sus TAGs mientras esté suspendida.'}{' '}
          {titularId && <Link component={RouterLink} to={`/titular/${titularId}`}>{tag ? 'Reanúdalo en la ficha' : 'Reanúdala en la ficha'}</Link>}
        </Typography>
      )}
    </Box>
  )
}

export const tituloTagSuspendido = (numero: string, vehiculo: string | null | undefined, desde: string | null | undefined) =>
  `El TAG ${numero}${vehiculo ? ` (${vehiculo})` : ''} está suspendido${desde ? ` desde ${formatoMes(desde)}` : ''}`

export const tituloCasaSuspendida = (clave: string, desde: string) => `La casa ${clave} está suspendida desde ${formatoMes(desde)}`
