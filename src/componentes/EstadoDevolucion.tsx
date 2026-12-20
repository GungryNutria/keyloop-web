import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined'
import ScheduleIcon from '@mui/icons-material/Schedule'
import UndoIcon from '@mui/icons-material/Undo'
import WarningIcon from '@mui/icons-material/Warning'
import Box from '@mui/material/Box'
import type { ReactNode } from 'react'
import { ESTADO_DEVOLUCION, type EstadoDevolucion as Estado } from '../lib/devolucion'
import { cobranza, devolucionEnLinea, type ParDeEstado } from '../tema/tokens'

const ICONO: Record<Estado, typeof ScheduleIcon> = { pendiente: ScheduleIcon, hecha: UndoIcon, retenida: WarningIcon }

function Pildora({ par, icono, children }: { par: ParDeEstado; icono: ReactNode; children: ReactNode }) {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, height: 24, px: 1.25, borderRadius: 999, bgcolor: par.bg, color: par.ink, fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' }}>
      {icono}{children}
    </Box>
  )
}

/** T-0 019 (frames 04 a 07): la píldora de una devolución a la tarjeta, Pendiente / Devuelta / Retenida, con ícono y texto. */
export function EstadoDevolucion({ estado }: { estado: Estado }) {
  const Icono = ICONO[estado]
  return <Pildora par={devolucionEnLinea[estado]} icono={<Icono sx={{ fontSize: 16 }} aria-hidden="true" />}>{ESTADO_DEVOLUCION[estado]}</Pildora>
}

/** La parte en caja de un reembolso aprobado: «Salió de la caja» (efectivo) o «Registrado» (transferencia). */
export function EstadoDeLaCaja({ texto }: { texto: string }) {
  return <Pildora par={cobranza.ok} icono={<CheckCircleIcon sx={{ fontSize: 16 }} aria-hidden="true" />}>{texto}</Pildora>
}
