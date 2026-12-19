import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import Box from '@mui/material/Box'
import { soloLector } from '../piezas'
import { RUTA_AVISO } from '../Shell'

/**
 * Liga al aviso de privacidad a mitad de un flujo (spec 023): el registro y, en la F2, la pantalla Pagar. Abre en otra pestaña para no
 * perder lo que se lleva (la verificación de 15 min del registro). Dentro de la etiqueta de una casilla, tocarla no marca la casilla.
 */
export function EnlaceAvisoPrivacidad({ children = 'aviso de privacidad' }: { children?: string }) {
  return (
    <Box
      component="a"
      href={RUTA_AVISO}
      target="_blank"
      rel="noopener noreferrer"
      sx={{ color: 'primary.main', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: '2px', whiteSpace: 'nowrap' }}
    >
      {children}
      <OpenInNewIcon aria-hidden="true" sx={{ fontSize: 16, ml: 0.5, verticalAlign: '-2px' }} />
      <Box component="span" sx={soloLector}>(se abre en otra pestaña)</Box>
    </Box>
  )
}
