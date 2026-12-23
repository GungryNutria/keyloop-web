import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { fuentes } from '../../tema/tokens'
import { formatoCelular } from '../textos'

export function Titulo({ children, apoyo }: { children: string; apoyo?: string }) {
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Typography variant="h1" sx={{ fontSize: 24 }}>{children}</Typography>
      {apoyo && <Typography sx={{ color: 'text.secondary' }}>{apoyo}</Typography>}
    </Box>
  )
}

export function CelularFijo({ celular, onCambiar }: { celular: string; onCambiar?: () => void }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, pl: 3, pr: 1, minHeight: 48 }}>
      <span>
        Celular <Box component="span" sx={{ fontFamily: fuentes.mono, fontWeight: 600 }}>{formatoCelular(celular)}</Box>
      </span>
      {onCambiar && <Button onClick={onCambiar} sx={{ minWidth: 44, minHeight: 44 }}>Cambiar</Button>}
    </Box>
  )
}
