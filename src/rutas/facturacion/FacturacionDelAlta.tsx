import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import type { DatosFiscales } from './datos'

/** Frames 01 y 02: al final del paso Titular. El diálogo lo pinta el alta, fuera de su formulario. */
export function FacturacionDelAlta({ datos, onAbrir, onQuitar }: { datos: DatosFiscales | null; onAbrir: () => void; onQuitar: () => void }) {
  if (!datos) {
    return (
      <Box>
        <Typography variant="subtitle2" sx={{ mb: 1 }}>Datos de facturación (opcional)</Typography>
        <Button id="alta-facturacion" variant="outlined" onClick={onAbrir} sx={{ width: { xs: '100%', sm: 'auto' }, minHeight: { xs: 44, md: 36 } }}>Agregar datos de facturación</Button>
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>También se pueden agregar después, en su ficha.</Typography>
      </Box>
    )
  }
  return (
    <Box role="group" aria-labelledby="alta-facturacion-titulo" sx={{ border: 1, borderColor: 'hairline', borderRadius: 1.5, px: 3.5, py: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography id="alta-facturacion-titulo" sx={{ fontWeight: 700 }}>Datos de facturación</Typography>
        <Box sx={{ overflowWrap: 'anywhere' }}><span style={{ fontFamily: "'Atkinson Hyperlegible Mono', monospace" }}>{datos.rfc}</span> · {datos.razonSocial}</Box>
      </Box>
      <Box sx={{ display: 'flex', gap: 1, '& .MuiButton-root': { minHeight: { xs: 44, md: 36 } } }}>
        <Button id="alta-facturacion" variant="text" aria-label="Editar datos de facturación" onClick={onAbrir}>Editar</Button>
        <Button variant="text" aria-label="Quitar datos de facturación" onClick={onQuitar}>Quitar</Button>
      </Box>
    </Box>
  )
}
