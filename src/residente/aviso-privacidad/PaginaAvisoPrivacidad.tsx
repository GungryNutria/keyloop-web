import EditIcon from '@mui/icons-material/Edit'
import LoginIcon from '@mui/icons-material/Login'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { Link } from 'react-router-dom'
import { formatoFecha } from '../../lib/formato'
import { colores } from '../../tema/tokens'
import { Mono } from '../piezas'
import { BarraResidente, RUTA_BASE } from '../Shell'
import { PieResidente } from './PieResidente'
import { TextoAviso } from './TextoAviso'
import { textoVigente } from './texto'
import { AVISO_VIGENTE, type VersionAviso } from './versiones'

/** «Versión vigente: 2026-12-20 · publicada el 20 dic 2026» y la marca «Borrador» solo si la versión es borrador (AC-13). */
export function VersionDelAviso({ aviso, prefijo = 'Versión vigente:', publicada = 'publicada el ' }: { aviso: VersionAviso; prefijo?: string; publicada?: string }) {
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2.5, rowGap: 1.5, alignItems: 'center', fontSize: 14, color: 'text.secondary' }}>
      <span>
        {prefijo} <Box component="strong" sx={{ color: 'text.primary' }}><Mono>{aviso.version}</Mono></Box> · {publicada}{formatoFecha(aviso.publicadoEl)}
      </span>
      {aviso.borrador && <MarcaBorrador />}
    </Box>
  )
}

/** La marca «Borrador» de un texto legal provisional (el aviso en borrador y, en la F2, los T&C y la política de reembolsos). */
export function MarcaBorrador() {
  return (
    <Box
      component="span"
      sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, height: 24, px: 2, border: `1px solid ${colores.faltaDato}`, borderRadius: 3, color: colores.faltaDato, bgcolor: '#FFF8E6', fontSize: 13, fontWeight: 700 }}
    >
      <EditIcon aria-hidden="true" sx={{ fontSize: 16 }} />
      Borrador
    </Box>
  )
}

/**
 * Página pública del aviso (spec 023, R-1, maqueta 03): fuera de la sesión y sin llamadas a la API (el texto va empaquetado).
 * Columna de lectura de 720 px. «Entrar al portal» lleva a /residente (con sesión, Inicio; sin ella, Entrar).
 */
export function PaginaAvisoPrivacidad() {
  const entrar = (
    <Box
      component={Link}
      to={RUTA_BASE}
      sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.5, minHeight: 44, px: 2, color: 'rail.text', fontWeight: 600, textDecoration: 'none' }}
    >
      <span>Entrar<Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}> al portal</Box></span>
      <LoginIcon aria-hidden="true" sx={{ fontSize: 20 }} />
    </Box>
  )
  return (
    <Box sx={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <BarraResidente yo={null} navegacion={false} accion={entrar} />
      <Box component="main" sx={{ flex: 1, width: '100%', maxWidth: 720 + 48, mx: 'auto', p: { xs: 4, sm: 6 }, pb: { xs: 8, sm: 12 }, display: 'grid', gap: 3, alignContent: 'start' }}>
        <Typography variant="h1" sx={{ fontSize: 24 }}>Aviso de privacidad</Typography>
        <VersionDelAviso aviso={AVISO_VIGENTE} />
        <TextoAviso texto={textoVigente} />
      </Box>
      <PieResidente actual="aviso" />
    </Box>
  )
}
