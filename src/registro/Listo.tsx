import Box from '@mui/material/Box'
import { Final, Marco } from '../firma-publica/piezas'
import { formatoFechaHora } from '../lib/formato'
import { SOLO_LECTOR } from '../rutas/documentos/piezas'
import { fuentes } from '../tema/tokens'
import type { Vista } from './api'
import { HOJA } from './Marcos'

/** Frame 38. Al abrir el enlace otra vez sale el mismo código. */
export const Listo = ({ vista: { privada, codigo, venceEn } }: { vista: Vista }) => (
  <Marco titulo={privada}>
    <Final icono="listo" titulo="Listo, ya terminaste">
      <div>Este es tu código. Enséñalo en la caja de {privada} para recoger tu TAG y pagar.</div>
      <Box sx={{ ...HOJA, position: 'relative', my: 4, py: 4, px: { xs: 2, sm: 6 } }}>
        <Box sx={{ color: 'text.secondary', fontSize: 14 }}>Código</Box>
        <Box aria-hidden="true" sx={{ fontFamily: fuentes.mono, fontWeight: 600, fontSize: { xs: 38, sm: 44 }, letterSpacing: 0, lineHeight: 1.2, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', columnGap: '16px', whiteSpace: 'nowrap' }}><span>{codigo?.slice(0, 3)}</span>{' '}<span>{codigo?.slice(3)}</span></Box>
        {/* Dígito por dígito, no como una cantidad. */}
        <Box component="span" sx={SOLO_LECTOR}>{codigo?.split('').join(' ')}</Box>
        <Box sx={{ color: 'text.secondary', fontSize: 14 }}>Sirve hasta el {formatoFechaHora(venceEn)}</Box>
      </Box>
      <Box sx={{ display: 'grid', gap: 2 }}><strong>Anótalo o toma una captura de pantalla.</strong><div>Si algo quedó mal, dilo en la caja: ahí lo corrigen.</div></Box>
    </Final>
  </Marco>
)
