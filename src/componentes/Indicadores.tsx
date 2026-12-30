import CancelIcon from '@mui/icons-material/CancelOutlined'
import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined'
import DoNotDisturbOnIcon from '@mui/icons-material/DoNotDisturbOn'
import PauseCircleIcon from '@mui/icons-material/PauseCircleOutlined'
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked'
import ScheduleIcon from '@mui/icons-material/Schedule'
import SchoolIcon from '@mui/icons-material/School'
import WarningIcon from '@mui/icons-material/WarningAmber'
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import { useTheme } from '@mui/material/styles'
import type { components } from '../api/tipos'
import { etiquetaDeCobranza, type ClaveCobranza, type Suspendido, type Suspension } from '../lib/estadoCobranza'
import { colores, suspensionPendiente } from '../tema/tokens'

export type { EstadoCobranzaId } from '../lib/estadoCobranza'
export type EstadoAdminId = components['schemas']['TagVistaDto']['estadoAdmin']

const ICONO: Record<ClaveCobranza, typeof CheckCircleIcon> = {
  ok: CheckCircleIcon,
  avisar: ScheduleIcon,
  moroso: WarningIcon,
  suspenderMoroso: DoNotDisturbOnIcon,
  sinPago: RadioButtonUncheckedIcon,
  suspendido: PauseCircleIcon,
}

const MARCO = { display: 'inline-flex', alignItems: 'center', gap: 1, height: 24, px: 1.5, borderRadius: '2px', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' } as const

/**
 * Estado de cobranza: calculado, nadie lo edita. Píldora con ícono y texto, nunca solo color (DESIGN.md). `estado` es el enum de la
 * API (algunos DTO lo tipan como texto); todo SUSPENDER se ve "Moroso" (spec 017, decisión del Chief del 2026-12-18). Un TAG sin cobro
 * lleva la marca rectangular neutra "Sin cobro" en lugar de la píldora (UX-W2-1). `suspendido` (spec 019): solo la vigente.
 */
export function EstadoCobranza({ estado, suspension, suspendido, sinCobro = false }: { estado: string; suspension?: Suspension | null; suspendido?: Suspendido | null; sinCobro?: boolean }) {
  const { palette } = useTheme()
  if (sinCobro) return <Box component="span" sx={{ ...MARCO, color: 'text.secondary', border: 1, borderColor: 'text.secondary' }}>Sin cobro</Box>
  const { clave, texto } = etiquetaDeCobranza(estado, suspension, suspendido)
  const Icono = ICONO[clave]
  const par = palette.cobranza[clave]
  return (
    <Chip
      label={texto}
      icon={<Icono sx={{ fontSize: 16, color: 'inherit !important' }} aria-hidden="true" />}
      sx={{ bgcolor: par.bg, color: par.ink, // MUI acerca el ícono 6 px al texto: con este relleno se tocarían.
        '& .MuiChip-icon': { mr: 0 }, '& .MuiChip-label': { pl: 1, pr: 1.5 } }}
    />
  )
}

/**
 * Spec 019 (UX-1): "Suspensión pendiente", contorno punteado violeta sobre blanco con reloj. Va al lado de la píldora de cobranza,
 * nunca en su lugar (mientras no se aprueba, el estatus no cambia). `id`: lo cita el `aria-describedby` del botón deshabilitado.
 */
export function MarcaSuspensionPendiente({ id }: { id?: string }) {
  return (
    <Box component="span" id={id} sx={{ ...MARCO, height: 22, borderRadius: 999, border: `1px dashed ${suspensionPendiente.borde}`, bgcolor: '#FFFFFF', color: suspensionPendiente.ink }}>
      <ScheduleIcon sx={{ fontSize: 16 }} aria-hidden="true" /> Suspensión pendiente
    </Box>
  )
}

/**
 * Spec 028: «Acceso de padres suspendido», contorno en tinta con birrete; ni violeta (Suspendido) ni roja (Moroso). Acompaña a la
 * píldora de cobranza, nunca la sustituye. Solo va si la API dice `accesoPadresSuspendido` (el TAG entraría con el acceso abierto).
 */
export function MarcaAccesoPadres() {
  return (
    <Box component="span" sx={{ ...MARCO, borderRadius: 999, border: 1, borderColor: colores.ink, bgcolor: colores.surface, color: colores.ink, boxSizing: 'border-box' }}>
      <SchoolIcon sx={{ fontSize: 16 }} aria-hidden="true" /> Acceso de padres suspendido
    </Box>
  )
}

/** Estado administrativo: manual, etiqueta rectangular. "activo" no lleva etiqueta. */
export function EstadoAdministrativo({ estado }: { estado: EstadoAdminId }) {
  const { palette } = useTheme()
  if (estado === 'activo') return null
  // Spec 017 (D-8): ya no hay "sacado"; los sacados de antes llegan como cancelados con motivo "sacado".
  if (estado === 'cancelado') {
    return (
      <Box component="span" sx={{ ...MARCO, color: palette.administrativo.cancelado.ink, bgcolor: palette.administrativo.cancelado.bg }}>
        <CancelIcon sx={{ fontSize: 16 }} aria-hidden="true" /> CANCELADO
      </Box>
    )
  }
  // Otros estados: etiqueta neutra con borde en tinta secundaria, nunca los colores de cobranza.
  return (
    <Box component="span" sx={{ ...MARCO, color: 'text.secondary', border: 1, borderColor: 'text.secondary' }}>
      <ScheduleIcon sx={{ fontSize: 16 }} aria-hidden="true" /> SIN ACTIVAR
    </Box>
  )
}
