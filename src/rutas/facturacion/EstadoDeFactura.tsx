import Chip from '@mui/material/Chip'
import { cobranza } from '../../tema/tokens'
import type { EstadoFactura } from './datos'
import { ETIQUETA_DE_ESTADO } from './filtros'

const PAR: Record<EstadoFactura, { bg: string; ink: string }> = { pendiente: cobranza.avisar, hecha: cobranza.ok, rechazada: cobranza.sinPago, cancelada: cobranza.sinPago, por_cancelar: cobranza.suspenderMoroso }

export const EstadoDeFactura = ({ estado }: { estado: EstadoFactura }) =>
  <Chip label={ETIQUETA_DE_ESTADO[estado]} sx={{ bgcolor: PAR[estado].bg, color: PAR[estado].ink, flexShrink: 0, '& .MuiChip-label': { px: 2 } }} />
