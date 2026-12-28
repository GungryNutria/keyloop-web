import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import { useState } from 'react'
import { AvisoFiscal } from './piezas'

/** No se pudo saber si hay facturación (un 500 o un corte). No es lo mismo que estar apagada, así que se dice. */
export function SinSaberFacturacion({ titulo, texto, onReintentar }: { titulo: string; texto: string; onReintentar: () => Promise<unknown> }) {
  const [ocupado, setOcupado] = useState(false)
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2, justifyItems: { xs: 'stretch', md: 'start' } }}>
      <AvisoFiscal tono="rojo" titulo={titulo}>{texto}</AvisoFiscal>
      <Button variant="outlined" loading={ocupado} onClick={() => { setOcupado(true); void onReintentar().finally(() => setOcupado(false)) }} sx={{ minHeight: { xs: 44, md: 36 } }}>Reintentar</Button>
    </Box>
  )
}
