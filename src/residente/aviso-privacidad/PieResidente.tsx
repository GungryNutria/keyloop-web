import Box from '@mui/material/Box'
import { Link } from 'react-router-dom'
import { RUTA_AVISO, RUTA_TERMINOS } from '../Shell'

/**
 * Pie del portal (spec 023, maquetas 05 y 06; spec 025, frame 02): la marca y las ligas al aviso y a los términos y condiciones, en la
 * misma pestaña. Va al final del contenido, nunca fijo, hasta 1200 px de ancho. En la página de cada documento su liga lleva
 * `aria-current="page"`.
 */
export function PieResidente({ actual }: { actual?: 'aviso' | 'terminos' }) {
  const liga = { minHeight: 44, display: 'inline-flex', alignItems: 'center', color: 'primary.main', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: '2px' } as const
  return (
    <Box
      component="footer"
      sx={{
        width: '100%', maxWidth: 1200, mx: 'auto', flexShrink: 0, minHeight: 52, px: 4, py: 1, borderTop: 1, borderColor: 'hairline',
        display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', columnGap: 4, rowGap: 1, fontSize: 13, color: 'text.secondary',
      }}
    >
      <span>InnovAccess · Portal del residente</span>
      <Box component={Link} to={RUTA_AVISO} aria-current={actual === 'aviso' ? 'page' : undefined} sx={liga}>Aviso de privacidad</Box>
      <Box component={Link} to={RUTA_TERMINOS} aria-current={actual === 'terminos' ? 'page' : undefined} sx={liga}>Términos y condiciones</Box>
    </Box>
  )
}
