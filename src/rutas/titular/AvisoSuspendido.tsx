import PauseCircleIcon from '@mui/icons-material/PauseCircleOutlined'
import Box from '@mui/material/Box'
import Link from '@mui/material/Link'
import Typography from '@mui/material/Typography'
import { Link as RouterLink } from 'react-router-dom'
import { formatoMes } from '../../lib/formato'
import { cobranza } from '../../tema/tokens'

/**
 * Spec 019 (UX-8, frames 13 a 15): en el cobro, un TAG o una casa suspendidos no se cobran (la API los manda como aviso `SUSPENDIDO`
 * y responde 422 `TAG_SUSPENDIDO`/`CASA_SUSPENDIDA` si se insiste). El cajero ve a quién pedírselo; el supervisor, el enlace a la ficha.
 */
export function AvisoSuspendido({ titulo, objetivo, titularId, supervisa }: {
  /** "El TAG 0003 1102 (Mazda 3) está suspendido desde oct 2026" o "La casa SM-12 está suspendida desde dic 2026". */
  titulo: string
  objetivo: 'tag' | 'casa'
  titularId?: string
  supervisa: boolean
}) {
  const v = cobranza.suspendido
  const cuerpo = objetivo === 'tag' ? 'No se cobra mientras esté suspendido.' : 'No se cobra la cuota ni sus TAGs mientras esté suspendida.'
  return (
    <Box role="note" sx={{ bgcolor: 'background.paper', border: 1, borderColor: '#B39DDB', borderLeft: `4px solid ${v.ink}`, borderRadius: 1.5, px: 3, py: 2 }}>
      <Typography sx={{ fontWeight: 700, color: v.ink, display: 'flex', alignItems: 'center', gap: 1 }}>
        <PauseCircleIcon aria-hidden="true" sx={{ fontSize: 18 }} />{titulo}
      </Typography>
      <Typography sx={{ mt: 0.5 }}>
        {cuerpo}{' '}
        {supervisa && titularId
          ? <Link component={RouterLink} to={`/titular/${titularId}`}>{objetivo === 'tag' ? 'Reanúdalo en la ficha' : 'Reanúdala en la ficha'}</Link>
          : objetivo === 'tag' ? 'Para cobrarlo, pídele a un supervisor que lo reanude en la ficha.' : 'Para cobrarla, pídele a un supervisor que la reanude en la ficha.'}
      </Typography>
    </Box>
  )
}

export const tituloTagSuspendido = (numero: string, vehiculo: string | null | undefined, desde: string | null | undefined) =>
  `El TAG ${numero}${vehiculo ? ` (${vehiculo})` : ''} está suspendido${desde ? ` desde ${formatoMes(desde)}` : ''}`

export const tituloCasaSuspendida = (clave: string, desde: string) => `La casa ${clave} está suspendida desde ${formatoMes(desde)}`

/**
 * Spec 027 (P1): el TAG o la casa suspendidos por no tener pagos sí se cobran en la caja (`reactivaSuspension` de la propuesta). El
 * ticket que incluye el mes en curso quita la suspensión; si no lo incluye, la API responde 422 con `detalles.automatica`.
 */
export function MarcaReactiva({ objetivo, periodoEnCurso }: { objetivo: 'tag' | 'casa'; periodoEnCurso: string }) {
  const v = cobranza.suspendido
  return (
    <Typography role="note" variant="body2" sx={{ mt: 1, display: 'flex', alignItems: 'flex-start', gap: 1 }}>
      <PauseCircleIcon aria-hidden="true" sx={{ fontSize: 18, color: v.ink, mt: '1px' }} />
      <span>
        <Box component="strong" sx={{ color: v.ink }}>{objetivo === 'tag' ? 'Reactiva el TAG' : 'Reactiva la casa'}</Box>
        {` · Está suspendid${objetivo === 'tag' ? 'o' : 'a'} por no tener pagos: se reactiva si el cobro incluye ${formatoMes(periodoEnCurso)}.`}
      </span>
    </Typography>
  )
}

/** Spec 027 (R2): aviso del talón antes de cobrar: los TAGs del alta sin ningún mes nacen suspendidos. */
export function AvisoNacenSuspendidos({ texto }: { texto: string }) {
  const v = cobranza.suspendido
  return (
    <Typography role="note" variant="body2" sx={{ mt: 2, display: 'flex', alignItems: 'flex-start', gap: 1, color: v.ink, fontWeight: 600 }}>
      <PauseCircleIcon aria-hidden="true" sx={{ fontSize: 18, mt: '1px' }} />
      <span>{texto}</span>
    </Typography>
  )
}
