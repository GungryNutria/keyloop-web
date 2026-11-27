import BlockIcon from '@mui/icons-material/Block'
import CancelIcon from '@mui/icons-material/CancelOutlined'
import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined'
import LogoutIcon from '@mui/icons-material/Logout'
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked'
import ScheduleIcon from '@mui/icons-material/Schedule'
import WarningIcon from '@mui/icons-material/WarningAmber'
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import { useTheme } from '@mui/material/styles'
import type { components } from '../api/tipos'

export type EstadoCobranzaId = components['schemas']['TagVistaDto']['estadoCobranza']
export type EstadoAdminId = components['schemas']['TagVistaDto']['estadoAdmin']

const COBRANZA = {
  OK: { clave: 'ok', texto: 'OK', Icono: CheckCircleIcon },
  AVISAR: { clave: 'avisar', texto: 'AVISAR', Icono: ScheduleIcon },
  MOROSO: { clave: 'moroso', texto: 'MOROSO', Icono: WarningIcon },
  SUSPENDER: { clave: 'suspender', texto: 'SUSPENDER', Icono: BlockIcon },
  SIN_PAGO: { clave: 'sinPago', texto: 'SIN PAGO', Icono: RadioButtonUncheckedIcon },
} as const

/** Estado de cobranza: calculado, nadie lo edita. Píldora con ícono y texto, nunca solo color (DESIGN.md). */
export function EstadoCobranza({ estado }: { estado: EstadoCobranzaId }) {
  const { palette } = useTheme()
  const { clave, texto, Icono } = COBRANZA[estado]
  const par = palette.cobranza[clave]
  return (
    <Chip
      label={texto}
      icon={<Icono sx={{ fontSize: 16, color: 'inherit !important' }} aria-hidden="true" />}
      sx={{ bgcolor: par.bg, color: par.ink, '& .MuiChip-label': { px: 1.5 } }}
    />
  )
}

/** Estado administrativo: manual, etiqueta rectangular. "activo" no lleva etiqueta. */
export function EstadoAdministrativo({ estado }: { estado: EstadoAdminId }) {
  const { palette } = useTheme()
  if (estado === 'activo') return null
  const marco = { display: 'inline-flex', alignItems: 'center', gap: 0.5, height: 24, px: 1.5, borderRadius: '2px', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' } as const
  if (estado === 'sacado') {
    return (
      <Box component="span" sx={{ ...marco, color: palette.administrativo.sacado.ink, border: 1, borderColor: palette.administrativo.sacado.ink, bgcolor: palette.administrativo.sacado.bg }}>
        <LogoutIcon sx={{ fontSize: 16 }} aria-hidden="true" /> SACADO
      </Box>
    )
  }
  if (estado === 'cancelado') {
    return (
      <Box component="span" sx={{ ...marco, color: palette.administrativo.cancelado.ink, bgcolor: palette.administrativo.cancelado.bg }}>
        <CancelIcon sx={{ fontSize: 16 }} aria-hidden="true" /> CANCELADO
      </Box>
    )
  }
  // Otros estados: etiqueta neutra con borde en tinta secundaria, nunca los colores de cobranza.
  return (
    <Box component="span" sx={{ ...marco, color: 'text.secondary', border: 1, borderColor: 'text.secondary' }}>
      <ScheduleIcon sx={{ fontSize: 16 }} aria-hidden="true" /> PENDIENTE DE ACTIVAR
    </Box>
  )
}
