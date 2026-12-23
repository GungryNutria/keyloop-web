import ErrorIcon from '@mui/icons-material/Error'
import InfoIcon from '@mui/icons-material/InfoOutlined'
import StorefrontIcon from '@mui/icons-material/Storefront'
import WarningIcon from '@mui/icons-material/WarningAmber'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Skeleton from '@mui/material/Skeleton'
import Typography from '@mui/material/Typography'
import type { SxProps, Theme } from '@mui/material/styles'
import { useEffect, useState, type ReactNode } from 'react'
import { ErrorDeApi } from '../api/errores'
import { colores, fuentes } from '../tema/tokens'

// Piezas del portal del residente (spec 020, maquetas 12 a 22): tarjeta, encabezado de pantalla, montos y estados.

export function Tarjeta({ titulo, accion, children, sx, etiqueta }: { titulo?: ReactNode; accion?: ReactNode; children: ReactNode; sx?: SxProps<Theme>; etiqueta?: string }) {
  return (
    <Box component="section" aria-label={etiqueta} sx={[{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, minWidth: 0 }, ...(Array.isArray(sx) ? sx : [sx])]}>
      {titulo && (
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, minHeight: 44, px: 4, borderBottom: 1, borderColor: 'hairline' }}>
          <Subtitulo>{titulo}</Subtitulo>
          {accion}
        </Box>
      )}
      {children}
    </Box>
  )
}

export function Subtitulo({ children }: { children: ReactNode }) {
  return <Typography component="h2" sx={{ fontSize: 16, fontWeight: 700, m: 0 }}>{children}</Typography>
}

/** El h1 de cada pantalla con su línea de apoyo. */
export function Encabezado({ titulo, apoyo }: { titulo: string; apoyo?: ReactNode }) {
  return (
    <Box>
      <Typography variant="h1">{titulo}</Typography>
      {apoyo && <Typography sx={{ color: 'text.secondary', fontSize: 14, mt: 0.5 }}>{apoyo}</Typography>}
    </Box>
  )
}

export const estiloMonto = { fontFamily: fuentes.mono, fontVariantNumeric: 'tabular-nums', fontWeight: 700 } as const

export function Monto({ children, sx }: { children: ReactNode; sx?: SxProps<Theme> }) {
  return <Box component="span" sx={[estiloMonto, ...(Array.isArray(sx) ? sx : [sx])]}>{children}</Box>
}

export function Mono({ children }: { children: ReactNode }) {
  return <Box component="span" sx={{ fontFamily: fuentes.mono, fontVariantNumeric: 'tabular-nums' }}>{children}</Box>
}

/** Lo que se resuelve en la caja: qué pasa y a quién pedírselo. Es texto, no un botón. */
export function AyudaDeCaja({ titulo, children, sx }: { titulo: string; children?: ReactNode; sx?: SxProps<Theme> }) {
  return (
    <Box sx={[{ display: 'flex', gap: 2.5, alignItems: 'flex-start', bgcolor: 'paper', borderRadius: 1.5, px: 3, py: 2.5, fontSize: 14 }, ...(Array.isArray(sx) ? sx : [sx])]}>
      <StorefrontIcon aria-hidden="true" sx={{ fontSize: 20, color: 'primary.main', mt: '1px' }} />
      <Box>
        <Box component="strong" sx={{ display: 'block', fontSize: 15 }}>{titulo}</Box>
        {children}
      </Box>
    </Box>
  )
}

/**
 * «Para pagar, acércate a la caja.» (F1). Con la F2 ya no dice «muy pronto» (diseño 020-f2, frame 01): sale cuando la privada no tiene el
 * pago en línea o el monto no se puede pagar en línea (`texto`: el porqué de la API, p. ej. el tope).
 */
export function AvisoCaja({ sx, texto }: { sx?: SxProps<Theme>; texto?: string | null }) {
  return <AyudaDeCaja titulo="Para pagar, acércate a la caja." sx={sx}>{texto}</AyudaDeCaja>
}

/** Vacío de una sección (22): ícono, qué falta y "acércate a la caja". */
export function Vacio({ icono, titulo, texto }: { icono: ReactNode; titulo: string; texto: string }) {
  return (
    <Tarjeta>
      <Box sx={{ textAlign: 'center', py: 8, px: 4, color: 'text.secondary', '& svg': { fontSize: 40, color: colores.inputBorder, mb: 2 } }}>
        {icono}
        <Box component="strong" sx={{ display: 'block', color: 'text.primary', fontSize: 16, mb: 1 }}>{titulo}</Box>
        {texto}
      </Box>
    </Tarjeta>
  )
}

/** Error por bloque (21): si falla una parte, lo demás sigue visible. */
export function ErrorDeBloque({ error, texto, onReintentar }: { error: unknown; texto: string; onReintentar: () => void }) {
  const sinConexion = error instanceof ErrorDeApi && error.estado === 0
  return (
    <Tarjeta sx={{ borderColor: 'error.main' }}>
      <Box sx={{ p: 4 }}>
        <Typography sx={{ fontSize: 13, fontWeight: 700, color: 'error.main', mb: 1.5 }}>Error</Typography>
        <Typography role="alert" sx={{ mb: 3 }}>{sinConexion ? 'Sin conexión. Reintenta cuando tengas señal.' : texto}</Typography>
        <Button variant="contained" onClick={onReintentar}>Reintentar</Button>
      </Box>
    </Tarjeta>
  )
}

/** Esqueleto que solo aparece si la carga tarda más de 300 ms (20), como `Cargando` del panel. */
export function Esqueleto({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setVisible(true), 300)
    return () => clearTimeout(t)
  }, [])
  if (!visible) return null
  return <Box role="status" aria-label="Cargando">{children}</Box>
}

export function Hueso({ ancho, alto = 16 }: { ancho: string; alto?: number }) {
  return <Skeleton variant="rounded" animation={false} height={alto} sx={{ width: ancho, bgcolor: colores.skeleton }} />
}

/** Renglón de datos (dt/dd) de 44 px o más. */
export function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 3, minHeight: 44, px: 4, py: 1.5, borderBottom: 1, borderColor: 'hairline', '&:last-of-type': { borderBottom: 0 } }}>
      <Box component="dt" sx={{ color: 'text.secondary', flexShrink: 0 }}>{etiqueta}</Box>
      <Box component="dd" sx={{ m: 0, textAlign: 'right', minWidth: 0 }}>{children}</Box>
    </Box>
  )
}

export function Datos({ children }: { children: ReactNode }) {
  return <Box component="dl" sx={{ m: 0 }}>{children}</Box>
}

export const textoSutil = { fontSize: 13, color: 'text.secondary' } as const

/** Texto solo para lector de pantalla (no ocupa espacio ni ensancha la página). */
export const soloLector = { position: 'absolute', width: '1px', height: '1px', margin: '-1px', padding: 0, border: 0, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const

/** Un error junto al control que lo causó (el botón o el campo del código). */
export function ErrorEnLinea({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <Box id={id} role="alert" sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', color: 'error.main', fontWeight: 600, fontSize: 14 }}>
      <ErrorIcon aria-hidden="true" sx={{ fontSize: 16, mt: '2px' }} />
      {children}
    </Box>
  )
}

/** Alerta con título (error: rojo, `role=alert`; info: azul, `role=status`). La usan Entrar y la re-aceptación del aviso. */
export function Alerta({ tipo, titulo, children }: { tipo: 'error' | 'info'; titulo: string; children?: ReactNode }) {
  const color = tipo === 'error' ? colores.error : colores.primary
  const Icono = tipo === 'error' ? WarningIcon : InfoIcon
  return (
    <Box role={tipo === 'error' ? 'alert' : 'status'} sx={{ display: 'flex', gap: 2.5, alignItems: 'flex-start', border: `1px solid ${color}`, borderLeft: `4px solid ${color}`, bgcolor: 'background.paper', borderRadius: 1.5, p: 3 }}>
      <Icono aria-hidden="true" sx={{ fontSize: 20, color, mt: '1px' }} />
      <Box>
        <Box component="strong" sx={{ display: 'block' }}>{titulo}</Box>
        {children}
      </Box>
    </Box>
  )
}
