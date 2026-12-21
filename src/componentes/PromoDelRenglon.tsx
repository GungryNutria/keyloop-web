import CardGiftcardOutlinedIcon from '@mui/icons-material/CardGiftcardOutlined'
import Box from '@mui/material/Box'
import type { components } from '../api/tipos'
import { textoDePromo } from '../lib/renglones'

type Renglon = components['schemas']['RenglonVistaDto']

/**
 * Spec 024 (D-7): «Promo: 1 mes de regalo · 12 meses por 11» bajo el renglón anual que la lleva, en el color primario (no es un estado
 * de cobranza) y sin monto: el importe del renglón ya es el de los meses cobrados. Sin regalo no pinta nada.
 */
export function PromoDelRenglon({ renglon }: { renglon: Renglon }) {
  const promo = textoDePromo(renglon)
  if (!promo) return null
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, fontSize: 14, lineHeight: '20px' }}>
      <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, color: 'primary.main', fontWeight: 600 }}>
        <CardGiftcardOutlinedIcon aria-hidden="true" sx={{ fontSize: 16 }} />
        {promo.titulo}
      </Box>
      <Box component="span" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>{promo.detalle}</Box>
    </Box>
  )
}
