import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { formatoMoneda } from '../../lib/formato'
import { APAGADO_CON_FOCO, BOTON_DE_PASO } from './botonDePaso'

/** El tope de `extras.portaTag` en keyloop-api. */
export const TOPE_PORTA_TAG = 50
const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const

/** Spec 040 (A3, frame 10): cuántos porta tag sueltos se venden. Al llegar a un tope el botón se apaga sin soltar el foco. */
export function CantidadPortaTag({ cantidad, precioCentavos, onCambio }: { cantidad: number; precioCentavos: number | undefined; onCambio: (n: number) => void }) {
  const boton = (signo: string, nombre: string, siguiente: number) => {
    const apagado = siguiente < 0 || siguiente > TOPE_PORTA_TAG
    return (
      <Button variant="outlined" aria-label={nombre} aria-disabled={apagado || undefined} onClick={() => { if (!apagado) onCambio(siguiente) }} sx={{ ...BOTON_DE_PASO, ...APAGADO_CON_FOCO }}>{signo}</Button>
    )
  }
  return (
    <Box role="group" aria-label="Porta tag suelto" sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', columnGap: 1.5, rowGap: 1, width: '100%', mt: { xs: 2, md: 0 } }}>
      <Typography component="span" sx={{ width: { xs: '100%', md: 'auto' }, mr: { md: 1.5 } }}>
        Porta tag suelto {precioCentavos !== undefined && <Box component="span" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>{formatoMoneda(precioCentavos)} c/u</Box>}
      </Typography>
      {boton('−', 'Un porta tag menos', cantidad - 1)}
      <Box component="span" sx={{ width: '5ch', textAlign: 'center', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>{cantidad}</Box>
      {boton('+', 'Un porta tag más', cantidad + 1)}
      {precioCentavos !== undefined && (
        <Box component="span" sx={{ ...MONO, ml: { xs: 'auto', md: 3 }, minWidth: '9ch', textAlign: 'right', color: cantidad === 0 ? 'text.secondary' : 'text.primary' }}>{formatoMoneda(precioCentavos * cantidad)}</Box>
      )}
    </Box>
  )
}
