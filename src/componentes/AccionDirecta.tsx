import ErrorIcon from '@mui/icons-material/Error'
import Box from '@mui/material/Box'
import Button, { type ButtonProps } from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import type { ReactNode } from 'react'
import { LIBRA_LA_BARRA, useALaVista } from '../lib/aLaVista'
import { esSinConexion } from '../lib/accionDirecta'

/**
 * Spec 035: el botón que aplica la acción de un administrador. Mientras envía queda `aria-disabled` (no `disabled`), para que el foco siga
 * en él si falla. Un Enter que se deja oprimido no cuenta: cada envío es un teclazo.
 */
export function BotonDirecto({ enviando, textoEnviando, enDuda = false, onClick, children, sx, ...resto }: Omit<ButtonProps, 'onClick'> & {
  enviando: boolean
  /** "Anulando…". */
  textoEnviando: string
  /** Quedó sin conexión: el botón dice "Reintentar". */
  enDuda?: boolean
  onClick: () => void
}) {
  return (
    <Button
      variant="contained"
      {...resto}
      {...(enviando ? { 'aria-disabled': true } : {})}
      onKeyDown={(e) => { if (e.key === 'Enter' && e.repeat) e.preventDefault() }}
      onClick={() => { if (!enviando) onClick() }}
      sx={{ whiteSpace: 'nowrap', ...(enviando ? { opacity: 0.6, cursor: 'default' } : {}), ...sx }}
    >
      {enviando ? textoEnviando : enDuda ? 'Reintentar' : children}
    </Button>
  )
}

/** El error de la acción, arriba de los botones. Sin conexión no afirma que no pasó nada: la respuesta pudo perderse después de guardar. */
export function ErrorDeAccion({ error, titulo, detalle, noSeRepite }: {
  error: unknown
  /** "No se anuló el ticket.": solo cuando la API contestó que no. */
  titulo: string
  detalle: ReactNode
  /** "No se anulará dos veces." */
  noSeRepite: string
}) {
  const aviso = useALaVista(error)
  if (!error) return null
  const red = esSinConexion(error)
  return (
    <Box ref={aviso} role="alert" sx={{ ...LIBRA_LA_BARRA, display: 'flex', gap: 2, border: 1, borderLeft: 4, borderColor: 'error.main', borderRadius: 1.5, bgcolor: 'background.paper', px: 3, py: 2.5 }}>
      <ErrorIcon color="error" aria-hidden="true" sx={{ fontSize: 20, mt: '1px' }} />
      <Box sx={{ minWidth: 0 }}>
        <Typography color="error" sx={{ fontWeight: 700 }}>{red ? 'No se pudo conectar con el servidor.' : titulo}</Typography>
        <Typography>{red ? `Revisa la conexión y reintenta. ${noSeRepite}` : detalle}</Typography>
      </Box>
    </Box>
  )
}
