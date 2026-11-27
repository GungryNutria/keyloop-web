import Box from '@mui/material/Box'
import type { SesionVista } from '../../sesion/sesion'
import { useLogo } from './useLogo'

type PrivadaActiva = NonNullable<SesionVista['privadaActiva']>

// Placa blanca de 40 x 32 con el logo resuelto de la privada activa (REQ-118). Sin logo, o si no
// carga, no se dibuja nada: el nombre en texto ya está al lado, y nunca va un ícono genérico.
export function PlacaLogo({ privada }: { privada: PrivadaActiva }) {
  const src = useLogo('color', privada.tieneLogo, privada.id)
  if (!src) return null
  return (
    <Box sx={{ width: 40, height: 32, flexShrink: 0, bgcolor: '#fff', borderRadius: '4px', display: 'grid', placeItems: 'center', overflow: 'hidden' }}>
      <img src={src} alt="" style={{ maxWidth: 40, maxHeight: 32, objectFit: 'contain' }} />
    </Box>
  )
}
