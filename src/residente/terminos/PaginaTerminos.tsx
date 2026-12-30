import LoginIcon from '@mui/icons-material/Login'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { Link } from 'react-router-dom'
import { VersionDelAviso } from '../aviso-privacidad/PaginaAvisoPrivacidad'
import { PieResidente } from '../aviso-privacidad/PieResidente'
import { TextoAviso } from '../aviso-privacidad/TextoAviso'
import { BarraResidente, RUTA_BASE } from '../Shell'
import { textoTerminosVigente } from './texto'
import { TERMINOS_CONDICIONES_VIGENTES } from './versiones'

/**
 * Página pública de los términos y condiciones (spec 025, T-8): como la del aviso (spec 023), fuera de la sesión y sin llamadas a la API
 * (el texto va empaquetado). La liga de la casilla del registro, de la re-aceptación y de la casilla del Pagar abre aquí.
 */
export function PaginaTerminos() {
  const entrar = (
    <Box component={Link} to={RUTA_BASE} sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.5, minHeight: 44, px: 2, color: 'rail.text', fontWeight: 600, textDecoration: 'none' }}>
      <span>Entrar<Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}> al portal</Box></span>
      <LoginIcon aria-hidden="true" sx={{ fontSize: 20 }} />
    </Box>
  )
  return (
    <Box sx={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <BarraResidente yo={null} navegacion={false} accion={entrar} />
      <Box component="main" sx={{ flex: 1, width: '100%', maxWidth: 720 + 48, mx: 'auto', p: { xs: 4, sm: 6 }, pb: { xs: 8, sm: 12 }, display: 'grid', gap: 3, alignContent: 'start' }}>
        <Typography variant="h1" sx={{ fontSize: 24 }}>Términos y condiciones</Typography>
        <VersionDelAviso aviso={TERMINOS_CONDICIONES_VIGENTES} />
        <TextoAviso texto={textoTerminosVigente} />
      </Box>
      <PieResidente actual="terminos" />
    </Box>
  )
}
