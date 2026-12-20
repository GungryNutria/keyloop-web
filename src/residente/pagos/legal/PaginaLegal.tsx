import LoginIcon from '@mui/icons-material/Login'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { Link } from 'react-router-dom'
import { MarcaBorrador } from '../../aviso-privacidad/PaginaAvisoPrivacidad'
import { PieResidente } from '../../aviso-privacidad/PieResidente'
import { TextoAviso } from '../../aviso-privacidad/TextoAviso'
import { BarraResidente, RUTA_BASE } from '../../Shell'
import reembolsos from './reembolsos.md?raw'
import { TERMINOS_VIGENTES } from './terminos'
import terminos from './terminos.md?raw'

// Términos y condiciones y política de reembolsos del pago en línea (spec 020 F2, 023 Q7). Públicas, como el aviso de privacidad:
// sin sesión ni llamadas a la API. Los textos son de ejemplo y van marcados «Borrador» (manifiesto `terminos.ts`) hasta que InnovAccess entregue los definitivos.

function PaginaLegal({ titulo, texto }: { titulo: string; texto: string }) {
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
        <Typography variant="h1" sx={{ fontSize: 24 }}>{titulo}</Typography>
        {TERMINOS_VIGENTES.borrador && <Box><MarcaBorrador /></Box>}
        <TextoAviso texto={texto} />
      </Box>
      <PieResidente />
    </Box>
  )
}

export const PaginaTerminos = () => <PaginaLegal titulo="Términos y condiciones del pago en línea" texto={terminos} />
export const PaginaReembolsos = () => <PaginaLegal titulo="Política de reembolsos del pago en línea" texto={reembolsos} />
