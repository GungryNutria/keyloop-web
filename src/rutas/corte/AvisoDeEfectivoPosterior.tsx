import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { textoDeEfectivoPosterior, type CierreDia } from './cierre'
import { AVISO } from './Etiquetas'

/** Día atrasado (spec 053): el efectivo que se movió después. Se dice antes de contar y se repite al confirmar. */
export function AvisoDeEfectivoPosterior({ d }: { d: CierreDia }) {
  const texto = textoDeEfectivoPosterior(d)
  if (!texto) return null
  return <Box role="note" sx={{ ...AVISO, my: 3 }}><Typography><b>{texto.que}</b> {texto.hacer}</Typography></Box>
}
