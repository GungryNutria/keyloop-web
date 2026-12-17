import BlockIcon from '@mui/icons-material/Block'
import CancelIcon from '@mui/icons-material/CancelOutlined'
import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined'
import DoNotDisturbOnIcon from '@mui/icons-material/DoNotDisturbOn'
import LogoutIcon from '@mui/icons-material/Logout'
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked'
import ScheduleIcon from '@mui/icons-material/Schedule'
import WarningIcon from '@mui/icons-material/WarningAmber'
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import { useTheme } from '@mui/material/styles'
import type { components } from '../api/tipos'
import { etiquetaDeCobranza, type ClaveCobranza, type Suspension } from '../lib/estadoCobranza'

export type { EstadoCobranzaId } from '../lib/estadoCobranza'
export type EstadoAdminId = components['schemas']['TagVistaDto']['estadoAdmin']

const ICONO: Record<ClaveCobranza, typeof BlockIcon> = {
  ok: CheckCircleIcon,
  avisar: ScheduleIcon,
  moroso: WarningIcon,
  suspender: BlockIcon,
  suspenderMoroso: DoNotDisturbOnIcon,
  sinPago: RadioButtonUncheckedIcon,
}

const MARCO = { display: 'inline-flex', alignItems: 'center', gap: 0.5, height: 24, px: 1.5, borderRadius: '2px', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' } as const

/**
 * Estado de cobranza: calculado, nadie lo edita. Píldora con ícono y texto, nunca solo color (DESIGN.md). `estado` es el enum de la
 * API (algunos DTO lo tipan como texto); `suspension` parte SUSPENDER en Suspendido o Moroso (spec 017, D-3). Un TAG sin cobro
 * lleva la marca rectangular neutra "Sin cobro" en lugar de la píldora (UX-W2-1).
 */
export function EstadoCobranza({ estado, suspension, sinCobro = false }: { estado: string; suspension?: Suspension | null; sinCobro?: boolean }) {
  const { palette } = useTheme()
  if (sinCobro) return <Box component="span" sx={{ ...MARCO, color: 'text.secondary', border: 1, borderColor: 'text.secondary' }}>Sin cobro</Box>
  const { clave, texto } = etiquetaDeCobranza(estado, suspension)
  const Icono = ICONO[clave]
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
  const marco = MARCO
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
      <ScheduleIcon sx={{ fontSize: 16 }} aria-hidden="true" /> SIN ACTIVAR
    </Box>
  )
}
