import Box from '@mui/material/Box'
import logo from '../assets/logo-innovaccess.png'

// Logo provisional de InnovAccess (UX-T1: baja resolución, tomado del ticket). Se sustituye cuando llegue el original.
// Sobre el riel o cualquier fondo de color va siempre en su placa blanca (guía de marca, sección 4).
interface Props {
  /** Alto del logo en px: 32 en el riel, 56 en Entrar, 32 en Elegir privada. */
  alto: number
  /** Con placa blanca (obligatoria sobre el riel). `pad` es el relleno de la placa. */
  placa?: { pad: string }
  /** Logo propio de una privada: conserva su proporción. Sin él se usa el de InnovAccess. */
  src?: string
  /** Texto alternativo del logo propio: el nombre de la privada. */
  alt?: string
}

export function Logo({ alto, placa, src, alt }: Props) {
  const img = src
    ? <Box component="img" src={src} alt={alt ?? ''} sx={{ display: 'block', height: alto, width: 'auto', maxWidth: '100%', objectFit: 'contain' }} />
    : <Box component="img" src={logo} alt="InnovAccess" sx={{ display: 'block', height: alto, width: alto * 5 }} />
  if (!placa) return img
  return <Box sx={{ display: 'inline-block', maxWidth: '100%', boxSizing: 'border-box', bgcolor: 'background.paper', borderRadius: 1.5, p: placa.pad, lineHeight: 0 }}>{img}</Box>
}
