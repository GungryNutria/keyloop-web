import HomeIcon from '@mui/icons-material/Home'
import Box from '@mui/material/Box'

/**
 * "Cubierto por la casa" (spec 008, D-6): marco neutro como SIN ACTIVAR. No es un estado de cobranza (ese sigue en su chip),
 * sino de dónde viene el pago; por eso nunca lleva colores de cobranza. El texto se lee; el ícono es decorativo.
 */
export function CubiertoPorCasa() {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, height: 24, px: 1.5, borderRadius: '2px', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', color: 'text.secondary', border: 1, borderColor: 'text.secondary' }}>
      <HomeIcon sx={{ fontSize: 16 }} aria-hidden="true" /> Cubierto por la casa
    </Box>
  )
}
