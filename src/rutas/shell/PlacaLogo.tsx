import Box from '@mui/material/Box'
import { useState } from 'react'
import type { SesionVista } from '../../sesion/sesion'

type PrivadaActiva = NonNullable<SesionVista['privadaActiva']>

// Placa blanca de 40 x 32 con el logo resuelto de la privada activa (REQ-118). Sin logo, o si el
// archivo no carga, no se dibuja nada: el nombre en texto ya está al lado, y nunca va un ícono genérico.
// GET /configuracion/logo es de T-6; hasta que exista responde 404 y la placa queda fuera.
export function PlacaLogo({ privada }: { privada: PrivadaActiva }) {
  const [fallo, setFallo] = useState(false)
  if (!privada.tieneLogo || fallo) return null
  return (
    <Box sx={{ width: 40, height: 32, flexShrink: 0, bgcolor: '#fff', borderRadius: '4px', display: 'grid', placeItems: 'center', overflow: 'hidden' }}>
      <img
        // El parámetro p cambia la URL al cambiar de privada, para que el navegador no reuse el logo anterior.
        src={`/api/v1/configuracion/logo?variante=color&p=${encodeURIComponent(privada.id)}`}
        alt=""
        onError={() => setFallo(true)}
        style={{ maxWidth: 40, maxHeight: 32, objectFit: 'contain' }}
      />
    </Box>
  )
}
