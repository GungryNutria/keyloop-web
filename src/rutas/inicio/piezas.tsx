import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { useId, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { colores } from '../../tema/tokens'

/** Tarjeta de Inicio (diseño 056, §3): título con su marca a la derecha, contenido y nota al pie. */
export function Tarjeta({ titulo, marca, nota, children }: { titulo: string; marca?: ReactNode; nota?: string; children: ReactNode }) {
  const id = useId()
  return (
    <Box component="section" aria-labelledby={id} sx={{ position: 'relative', minWidth: 0, p: 4, bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 3, minHeight: 28, mb: 2 }}>
        <Typography id={id} component="h2" sx={{ fontSize: 16, fontWeight: 700 }}>{titulo}</Typography>
        {marca}
      </Box>
      {children}
      {nota && <Typography variant="body2" sx={{ color: 'text.secondary', pt: 3 }}>{nota}</Typography>}
    </Box>
  )
}

export function Ir({ a, children }: { a: string; children: ReactNode }) {
  return <Box component={Link} to={a} sx={{ color: colores.primaryHover, fontWeight: 600, display: 'inline-flex', alignItems: 'center', minHeight: { xs: 44, md: 28 }, whiteSpace: 'nowrap' }}>{children}</Box>
}
