import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useTheme } from '@mui/material/styles'
import { formatoFecha, formatoMes, formatoMoneda } from './lib/formato'

// Página temporal para comprobar el tema (tipografía y tokens). No es una pantalla de Keyloop:
// la reemplaza el shell de T-23 cuando pase la puerta de diseño.
export function MuestraDelTema() {
  const { palette } = useTheme()
  const estadosCobranza = [
    ['OK', palette.cobranza.ok],
    ['AVISAR', palette.cobranza.avisar],
    ['MOROSO', palette.cobranza.moroso],
    ['SUSPENDER', palette.cobranza.suspender],
    ['SIN PAGO', palette.cobranza.sinPago],
  ] as const

  return (
    <Box component="main" sx={{ p: 6, maxWidth: 960 }}>
      <Typography variant="h1" component="h1" gutterBottom>
        Muestra del tema
      </Typography>
      <Typography gutterBottom>Dirección A, Papel de seguridad. Cuerpo a 15 px.</Typography>
      <Typography variant="body2" gutterBottom>
        Datos a 14 px, para tablas y listas.
      </Typography>
      <Typography variant="subtitle2" gutterBottom>
        Etiqueta a 13 px
      </Typography>

      <Box sx={{ display: 'flex', gap: 8, alignItems: 'baseline', my: 4 }}>
        <Typography variant="identificador">TAG 20481937 · 5S0O1lI</Typography>
        <Typography variant="cifra">{formatoMoneda(150000)}</Typography>
        <Typography variant="body2">
          {formatoFecha('2026-12-05')} · {formatoMes('2026-12')}
        </Typography>
      </Box>

      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', my: 4 }}>
        {estadosCobranza.map(([texto, par]) => (
          <Chip key={texto} label={texto} sx={{ backgroundColor: par.bg, color: par.ink }} />
        ))}
      </Box>

      <Box sx={{ display: 'flex', gap: 3, alignItems: 'center' }}>
        <TextField label="Buscar" placeholder="TAG, nombre o unidad" />
        <Button variant="contained">Cobrar</Button>
        <Button variant="outlined">Cancelar</Button>
        <Button variant="text">Ver historial</Button>
      </Box>
    </Box>
  )
}
