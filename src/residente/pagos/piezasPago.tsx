import Box from '@mui/material/Box'
import { alpha } from '@mui/material/styles'
import type { ReactNode } from 'react'
import { cobranza, colores } from '../../tema/tokens'
import { Mono, Tarjeta } from '../piezas'
import { COMERCIO } from './comercio'

// Piezas del pago en línea (spec 020 F2, diseño 020-f2): los datos del comercio y la tarjeta de resultado del regreso.

/** LFPC 76 Bis fr. III: quién cobra, domicilio y aclaraciones (diseño 025: atención las 24 horas). */
export function DatosDelComercio({ corto = false }: { corto?: boolean }) {
  const aclaraciones = <>Aclaraciones las 24 horas: <Mono>{COMERCIO.telefono}</Mono> · {COMERCIO.correo}</>
  if (corto) return <Box sx={{ fontSize: 13, color: 'text.secondary', textAlign: 'center' }}>{aclaraciones}</Box>
  return (
    <Box sx={{ fontSize: 13, color: 'text.secondary', borderTop: 1, borderColor: 'hairline', pt: 3 }}>
      <Box component="strong" sx={{ color: 'text.primary' }}>{COMERCIO.nombre}</Box> ({COMERCIO.razonSocial}) · {COMERCIO.domicilio} {aclaraciones}
    </Box>
  )
}

/**
 * El color de cada desenlace (decisión 5): azul confirmando, verde aplicado, rojo rechazado, violeta devuelto (el de la 019). Spec 025
 * (D-12): gris neutro para la referencia vencida o cancelada (no hubo cobro ni error).
 */
export const TONOS = {
  gris: { tinta: cobranza.sinPago.ink, fondo: cobranza.sinPago.bg },
  azul: { tinta: colores.primary, fondo: alpha(colores.primary, 0.12) },
  verde: { tinta: cobranza.ok.ink, fondo: cobranza.ok.bg },
  rojo: { tinta: colores.error, fondo: alpha(colores.error, 0.12) },
  violeta: { tinta: cobranza.suspendido.ink, fondo: cobranza.suspendido.bg },
} as const

export type Tono = keyof typeof TONOS

/** La tarjeta del regreso: centrada (600 px en md), con el borde superior y el ícono del color del desenlace. */
export function TarjetaResultado({ tono, icono, children }: { tono: Tono; icono: ReactNode; children: ReactNode }) {
  const t = TONOS[tono]
  return (
    <Tarjeta sx={{ width: '100%', maxWidth: 600, mx: 'auto', borderTop: `4px solid ${t.tinta}`, px: { xs: 3, sm: 5 }, py: 4, display: 'grid', gap: 2.5, justifyItems: 'center', textAlign: 'center' }}>
      <Box aria-hidden="true" sx={{ width: 56, height: 56, borderRadius: '50%', bgcolor: t.fondo, color: t.tinta, display: 'grid', placeItems: 'center', '& svg': { fontSize: 30 } }}>
        {icono}
      </Box>
      {children}
    </Tarjeta>
  )
}
