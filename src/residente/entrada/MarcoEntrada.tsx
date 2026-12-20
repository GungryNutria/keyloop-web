import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import type { ReactNode } from 'react'
import { Logo } from '../../componentes/Logo'
import { colores } from '../../tema/tokens'
import { PieResidente } from '../aviso-privacidad/PieResidente'

// Entrar y códigos (maquetas 01 a 10). xs: barra con el logo y el formulario a todo el ancho. sm: formulario de 400 px centrado.
// md: panel del riel de 520 px con la marca y el formulario de 400 px (el mismo patrón que el Entrar del personal).
// Spec 023 (maqueta 05): el pie con la liga al aviso, al final de la página en xs y al pie de la columna del formulario en md.
export function MarcoEntrada({ children }: { children: ReactNode }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, minHeight: '100dvh' }}>
      <Box component="header" sx={{ display: { xs: 'block', md: 'none' }, bgcolor: 'rail.main', p: 4 }}>
        <Logo alto={24} placa={{ pad: '4px 6px' }} />
      </Box>
      <Box
        component="aside"
        sx={{ display: { xs: 'none', md: 'flex' }, flexDirection: 'column', justifyContent: 'space-between', width: 520, flexShrink: 0, p: 12, bgcolor: 'rail.main', color: 'rail.text' }}
      >
        <Box>
          <Logo alto={56} placa={{ pad: '8px' }} />
        </Box>
        <Typography component="p" sx={{ fontSize: 22, lineHeight: 1.35, maxWidth: 360 }}>
          Tus TAGs, lo que debes y tus tickets, desde el celular o la compu.
        </Typography>
        <Typography variant="body2" sx={{ color: colores.railTextMuted }}>Portal del residente</Typography>
      </Box>
      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
      <Box component="main" sx={{ flex: 1, display: { xs: 'block', sm: 'grid' }, placeItems: 'center', p: { xs: 0, sm: 8 } }}>
        <Box
          sx={{
            width: { xs: '100%', sm: 400 },
            maxWidth: '100%',
            display: 'grid',
            gap: 4,
            alignContent: 'start',
            px: { xs: 4, sm: 8 },
            py: { xs: 6, sm: 8 },
            bgcolor: { xs: 'transparent', sm: 'background.paper' },
            border: { xs: 0, sm: 1 },
            borderColor: { sm: 'hairline' },
            borderRadius: 1.5,
            '& .MuiButton-sizeLarge': { minHeight: 48, fontSize: 16 },
            '& .MuiOutlinedInput-root': { minHeight: 48, fontSize: 17 },
          }}
        >
          {children}
        </Box>
      </Box>
      <PieResidente />
      </Box>
    </Box>
  )
}
